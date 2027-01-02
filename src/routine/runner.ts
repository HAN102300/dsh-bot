/**
 * RoutineRunner — 执行引擎
 *
 * 这是「收得回」落地的核心：所有副作用在分发前经过 dry-run 判定。
 */

import {
  BotError,
  isCuaToolName,
  shouldBlockInDryRun,
  sideEffectOf,
  type GoalState,
  type RunRecord,
  type DryRunPreview,
  type RunTrigger,
  type StepRecord,
  type RunUsage,
  type BotIdentity,
  type BotModelFallback,
  type ReasoningEffort,
} from '../types.js';
import type { BotService } from '../service.js';
import type { LlmCallInput, LlmCallOutput, NormalizedTool } from '../llm/bridge.js';
import { normalizeToolEntry } from '../llm/bridge.js';
import {
  interpolate,
  evalAssert,
  type Routine,
  type RoutineStep,
} from './schema.js';
import {
  applyAssessment,
  goalStatusLabel,
  goalTypeLabel,
  parseAssessment,
  ASSESSMENT_OPEN,
  ASSESSMENT_CLOSE,
} from '../goal/state.js';

/** 执行选项 */
export interface RunFlags {
  dryRun: boolean;
  trigger: RunTrigger;
}

/** LLM 调用器接口（由插件注入，便于测试替换） */
export interface LlmInvoker {
  (input: LlmCallInput): Promise<LlmCallOutput>;
}

/** 工具调用器接口 */
export interface ToolInvoker {
  /** 工具是否存在 */
  has(name: string): boolean;
  /** 调用工具 */
  call(name: string, args: unknown, signal?: AbortSignal): Promise<unknown>;
  /** 宿主工具清单；元素形状不保证（字符串/对象都可能），消费端归一化 */
  list?(): unknown[];
}

export interface RunnerDeps {
  service: BotService;
  llm: LlmInvoker;
  tools: ToolInvoker;
  /** 用于生成 ID 与时间戳 */
  newId(prefix: string): string;
  nowIso(): string;
  /** 是否在运行前打快照（默认 true） */
  snapshotEnabled?: boolean;
  /**
   * 运行时模型兜底：Bot 绑定的 provider 在当前环境不可用时的替代项。
   *
   * 背景：宿主重启可能把 Bot 模型重置为 profile 默认（如 zcode），
   * 而 Bot 桥未必有对应适配器，运行必然失败。提供此回调时，
   * 运行前校验 provider 可用性，不可用则兜底并记录告警（不写回 identity，
   * 下次仍以 identity 为准）。
   */
  /**
   * 返回 null 表示「一个可用 provider 都拿不到」——此时运行器应保持原绑定，
   * 让原有的失败路径报错，而不是被兜底逻辑静默改写（issue #3）。
   */
  resolveRunnableModel?: (bot: BotIdentity) => Promise<{
    provider: string;
    model: string;
    reasoningEffort: ReasoningEffort;
    fallbackUsed: boolean;
    note?: string;
  } | null>;
  /** issue #9：验证并解析 Bot 的可选备用模型；不可用/与主模型相同返回 null。 */
  resolveModelFallback?: (bot: BotIdentity, fallback: BotModelFallback) => Promise<{
    provider: string;
    model: string;
    reasoningEffort?: ReasoningEffort;
  } | null>;
}

/** 工具循环的轮数上限：防模型无限循环调用 */
const MAX_TOOL_ROUNDS = 8;

/**
 * 从模型文本里解析工具调用标记。
 *
 * 为什么是文本协议（0.2.0 真机教训）：原生 tools 选项被当前适配器
 * 静默丢弃（模型自述「没有可用工具」）。文本协议不赌适配器能力——
 * 工具目录进系统提示，模型用 ```tool 块发起调用，任何模型都可用。
 * 原生 toolUses 仍然兼容（见 runTaskLocked：native 优先）。
 *
 * 识别规则：任何围栏代码块，内容是 JSON 且含字符串字段 tool/name
 * （工具名不允许空白）。解析成功的块从总结文本中剥除。
 */
export function parseToolCallMarkers(text: string): {
  calls: Array<{ name: string; args: unknown }>;
  cleaned: string;
  /** 有工具意图（块里出现 tool/name 键）但一个调用都没解析出来的块数 */
  unparsed: number;
} {
  const calls: Array<{ name: string; args: unknown }> = [];
  let unparsed = 0;

  const cleaned = text
    .replace(/\`\`\`[\w-]*[ \t]*\r?\n([\s\S]*?)\`\`\`/g, (full, body: string) => {
      const trimmed = String(body).trim();
      if (!trimmed) return full;

      // 形态 1：整块就是一个 JSON（对象或数组）——0.2.x 的约定
      const whole = tryParseJson(trimmed);
      if (whole.ok) {
        const items = Array.isArray(whole.value) ? whole.value : [whole.value];
        const taken = items.map((o) => pushCall(o, calls)).filter(Boolean).length;
        if (taken > 0) return '';
        return full;
      }

      // 形态 2：JSON Lines —— 一行一个对象（0.3.4 真实故障：模型把 4 个调用
      // 塞进同一个块，整块 JSON.parse 失败后 4 个调用被无声丢弃，运行还记 success）
      const lineItems: unknown[] = [];
      for (const line of trimmed.split(/\r?\n/)) {
        const s = line.trim().replace(/,$/, '');
        if (!s) continue;
        const one = tryParseJson(s);
        if (!one.ok) {
          lineItems.length = 0;
          break;
        }
        if (Array.isArray(one.value)) lineItems.push(...one.value);
        else lineItems.push(one.value);
      }
      const takenLines = lineItems.map((o) => pushCall(o, calls)).filter(Boolean).length;
      if (takenLines > 0) return '';

      if (looksLikeToolCall(trimmed)) unparsed++;
      return full;
    })
    .trim();

  return { calls, cleaned, unparsed };
}

function tryParseJson(s: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(s) };
  } catch {
    return { ok: false };
  }
}

function pushCall(obj: unknown, out: Array<{ name: string; args: unknown }>): boolean {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const o = obj as Record<string, unknown>;
  const name =
    typeof o.tool === 'string' ? o.tool : typeof o.name === 'string' ? o.name : undefined;
  if (!name || /\s/.test(name)) return false;
  out.push({ name, args: (o.args ?? o.input ?? o.arguments ?? {}) as unknown });
  return true;
}

function looksLikeToolCall(body: string): boolean {
  return /"tool"\s*:/.test(body) || /"name"\s*:/.test(body);
}

/** 把工具目录渲染进系统提示（每行截断，防 prompt 失控） */
function renderToolDirectory(tools: NormalizedTool[]): string {
  return tools
    .map((t) => {
      let params = '';
      if (t.parameters !== undefined) {
        try {
          params = JSON.stringify(t.parameters);
        } catch {
          params = '';
        }
      }
      if (params.length > 400) params = params.slice(0, 400) + '…';
      const desc = (t.description ?? '').split('\n')[0];
      const line = `- ${t.name}${desc ? `：${desc}` : ''}${params ? `（参数：${params}）` : ''}`;
      return line.length > 600 ? line.slice(0, 600) + '…' : line;
    })
    .join('\n');
}

/**
 * 工具 schema 转成宿主 ToolSchema 形状。
 * 宿主契约里 description / parameters 是必填，缺失会被部分适配器拒绝。
 */
function toWireToolSchema(t: NormalizedTool): {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
} {
  const p = t.parameters;
  const parameters =
    p && typeof p === 'object' && !Array.isArray(p)
      ? (p as Record<string, unknown>)
      : { type: 'object', properties: {}, additionalProperties: false };
  return { name: t.name, description: t.description ?? '', parameters };
}

/** 工具入参 → 原生 tool-call 的 arguments 字段（宿主契约要求是字符串） */
function toToolArguments(input: unknown): string {
  if (typeof input === 'string') return input;
  try {
    return JSON.stringify(input ?? {});
  } catch {
    return '{}';
  }
}

/**
 * 输出里出现了「工具调用语法」，但解析器一个调用都没认出来 —— 不能当成功。
 * 只在正文很短时判定，避免误伤引用该语法的长报告。
 */
function looksLikeToolXml(text: string): boolean {
  const hasMarker = /<\/?tool_call\b|<function\s*=|\|\s*tool_call\s*\|>|<invoke\b/i.test(text);
  if (!hasMarker) return false;
  const prose = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return prose.length < 200;
}

/**
 * 纯确认语 / 占位回复：不是有效的最终报告。
 * 只匹配「没有任何信息量」的短句，避免把「一切正常」这类真实结论误判。
 */
function isPlaceholderOutput(text: string): boolean {
  const t = text.trim().replace(/^[#>*\-·\s]+/, '');
  if (!t) return true;
  const compact = t.replace(/[\s。.!！,，、~～:：;；\-]/g, '');
  if (compact.length === 0 || compact.length > 24) return false;
  // 先去掉确认语前缀，再看剩下的是不是「继续处理」这类占位动作。
  // 不把英文 ok 算进来：它可能是简短但有效的完成，误判代价比漏判高。
  const rest = compact.replace(/^(收到|好的|明白了|明白|了解|已收到|知道了)/, '');
  if (rest === '') return true;
  return /^(继续|继续处理|处理中|正在处理|马上|稍后|跟进|稍后汇报|马上处理|稍后再报)$/.test(rest);
}

/** 白名单模式匹配：`read` 精确，`web_*` 前缀通配 */
function matchToolPattern(pattern: string, name: string): boolean {
  if (pattern.endsWith('*')) return name.startsWith(pattern.slice(0, -1));
  return pattern === name;
}

/**
 * 工具策略拒绝原因；undefined = 允许。
 *
 * 三道默认门（未显式授权时）：
 *   1. allowedTools 已配置 → 名单外一律拒绝
 *   2. bot_ 与 routine_ 前缀的自管理工具 → 拒绝（运行中管理 Bot = 无界递归与自我提权）
 *   3. 外部副作用工具（sideEffectOf === 'external'）→ 拒绝（渐进放权）
 */
export function toolPolicyDenyReason(
  bot: { capabilities?: { allowedTools?: string[]; allowComputerUse?: boolean } } | undefined,
  name: string,
): string | undefined {
  const allowed = bot?.capabilities?.allowedTools;
  const explicitlyAllowed =
    allowed?.some((pat) => matchToolPattern(pat, name)) ?? false;

  // ⭐ D2 v1：CUA 必须默认关闭 + Bot 显式开关 + allowedTools 精确包含 cua；
  //    不能靠未配置白名单或 cua* 通配授权。CUA 固定 external，不参与普通 external 豁免。
  if (isCuaToolName(name)) {
    if (bot?.capabilities?.allowComputerUse !== true) {
      return '电脑操作（CUA）默认关闭，需在 Bot 配置中显式开启 allowComputerUse';
    }
    if (allowed === undefined || allowed.indexOf(name) < 0) {
      return 'CUA 必须显式精确列入 allowedTools（未配置或通配符不足）';
    }
    if (name !== 'cua') {
      return 'v0.4 仅支持原始 cua；cua_run_code 程序化 CUA 未在本版开放';
    }
  }

  if (allowed !== undefined && !explicitlyAllowed) {
    return '不在该 Bot 的工具白名单（allowedTools）里';
  }
  if (!explicitlyAllowed && (name.startsWith('bot_') || name.startsWith('routine_'))) {
    return 'Bot 运行中不可调用 bot_*/routine_* 自管理工具（递归防护）';
  }
  if (!explicitlyAllowed && sideEffectOf(name) === 'external') {
    return '外部副作用工具默认不授权（可在 Bot 的 allowedTools 里显式放开）';
  }
  return undefined;
}

/** CUA 仅在手动真实运行开放；目标轮 / 定时 / Routine 自动触发的真实执行一律拒绝 */
function cuaTriggerDeny(name: string, trigger: RunTrigger): string | undefined {
  if (isCuaToolName(name) && trigger !== 'manual') {
    return 'v0.4 的 CUA 仅支持手动真实运行（当前触发：' + trigger + '）';
  }
  return undefined;
}

/** 暴露给 Routine 的环境变量白名单：仅 DSH_BOT_* 前缀 */
function safeEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith('DSH_BOT_') && typeof v === 'string') out[k] = v;
  }
  return out;
}

function emptyUsage(): RunUsage {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cacheHitTokens: 0,
    cacheMissTokens: 0,
    reasoningTokens: 0,
    costCny: 0,
  };
}

function addUsage(a: RunUsage, b: RunUsage): RunUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheHitTokens: a.cacheHitTokens + b.cacheHitTokens,
    cacheMissTokens: a.cacheMissTokens + b.cacheMissTokens,
    reasoningTokens: a.reasoningTokens + b.reasoningTokens,
    ...mergeCost(a, b),
  };
}

/**
 * 成本合并。规则（与「0 ≠ 未知」的展示原则一致）：
 * - 任何一侧是 unknown，或金额缺失/NaN → 合计 unknown（金额 undefined）
 *   （undefined + undefined 曾把这里算成 NaN，落盘再读回变 null，
 *    预算统计就把「算不出来」当成了「免费」）
 * - 两侧都 free → free
 * - 其余（exact、或无 kind 的历史数据）→ 数值相加，kind 标 exact
 */
function mergeCost(
  a: RunUsage,
  b: RunUsage,
): Pick<RunUsage, 'costCny' | 'costKind' | 'costNote'> {
  // ⭐ 空累计（emptyUsage 的产物：没有 costKind、金额 0）必须视为「中性」，
  //    否则第一次合并就会掉进下面的数值相加分支，把「整轮都是免费调用」
  //    标成 exact ¥0.0000 —— 正是本函数注释里要避免的「分不清免费和算不出来」。
  //    （issue #4：本地/自建模型打上 free 后，合计仍显示 exact ¥0）
  const isNeutral = (u: RunUsage) =>
    u.costKind === undefined && (u.costCny === undefined || u.costCny === 0);
  if (isNeutral(a) && isNeutral(b)) return { costCny: 0 };
  if (isNeutral(a)) return { costCny: b.costCny, costKind: b.costKind, costNote: b.costNote };
  if (isNeutral(b)) return { costCny: a.costCny, costKind: a.costKind, costNote: a.costNote };
  if (a.costKind === 'unknown' || b.costKind === 'unknown') {
    return {
      costCny: undefined,
      costKind: 'unknown',
      costNote: a.costNote ?? b.costNote ?? '部分调用无价格数据',
    };
  }
  if (a.costKind === 'free' && b.costKind === 'free') {
    return { costCny: 0, costKind: 'free' };
  }
  const av = a.costKind === 'free' ? 0 : a.costCny;
  const bv = b.costKind === 'free' ? 0 : b.costCny;
  if (
    av === undefined ||
    bv === undefined ||
    Number.isNaN(av) ||
    Number.isNaN(bv)
  ) {
    return {
      costCny: undefined,
      costKind: 'unknown',
      costNote: '部分调用无价格数据',
    };
  }
  return { costCny: av + bv, costKind: 'exact' };
}

/** A2：把本地写工具的 dry-run 参数转成可读预览（不执行工具） */
export function buildDryRunPreview(name: string, args: any): DryRunPreview | undefined {
  const a = args && typeof args === 'object' ? args : {};
  const effect = sideEffectOf(name);
  if (effect === 'none') return undefined;
  const target = a.path ?? a.file_path ?? a.target ?? a.dir;
  if (name === 'write' || name === 'edit') {
    const oldText = name === 'edit' ? String(a.old_string ?? a.oldText ?? '') : '';
    const newText = name === 'edit' ? String(a.new_string ?? a.newText ?? '') : String(a.content ?? a.text ?? '');
    const lines: string[] = [];
    for (const line of oldText ? oldText.split(/\r?\n/) : []) lines.push('- ' + line);
    for (const line of newText ? newText.split(/\r?\n/) : []) lines.push('+ ' + line);
    let diff = lines.join('\n');
    const truncated = diff.length > 2000;
    if (truncated) diff = diff.slice(0, 2000);
    return { tool: name, effect, target: target ? String(target) : undefined, diff, truncated };
  }
  if (name === 'bash' || name === 'pwsh') {
    return { tool: name, effect, target: target ? String(target) : undefined, note: '命令类工具无法预览影响；请先人工确认命令原文。', diff: String(a.command ?? a.cmd ?? '').slice(0, 2000) };
  }
  return { tool: name, effect, target: target ? String(target) : undefined, note: '该工具会修改状态或调用外部资源；演习只拦截，不预演结果。' };
}

export class RoutineRunner {
  /**
   * dry-run 期间「某工具被拦截了几次」。
   * 只用于把重复拦截升级成更明确的停止指令（issue #5）：
   * 模型在演习下拿不到数据时会反复重试同一个工具，直到 TOOL_LOOP_LIMIT。
   * 每轮 run 开始时清空。
   */
  private dryRunBlocked = new Map<string, number>();

  constructor(private readonly deps: RunnerDeps) {}

  /**
   * dry-run 拦截文案（issue #5）。两处拦截点（Routine 工具步骤 / 模型自主工具调用）
   * 共用这一份，避免文案再次分叉。
   *
   * 旧文案只说「将调用 X，参数：{…}」。模型读到的语义是「这次调用没成功」，
   * 于是换个工具或重复同一调用，直到 TOOL_LOOP_LIMIT（连续 8 轮）才中止——
   * 对依赖第三方只读工具（如 mail_inbox）的 Bot，演习等于必然失败。
   *
   * 新文案必须讲清三件事：
   *   ① 这是演习，工具没有真实执行；
   *   ② 拿不到数据是预期的，不是失败；
   *   ③ 立即基于已有信息总结，不要重试。
   * 另外同一工具被反复拦截时升级提示，帮助模型跳出循环。
   */
  private dryRunReason(name: string, args: unknown): string {
    const effect = sideEffectOf(name);
    const lines = [
      `[dry-run] 演习模式：工具 ${name} 未真实执行，参数：${shortJson(args)}`,
      '演习不会产生真实调用，因此你拿不到任何返回数据——这是预期的，不是失败。',
      '请立即基于已有信息给出总结或结论，不要重复调用同一工具，也不要换工具继续试探。',
    ];
    if (effect === 'external') {
      lines.push('（该工具被判定为外部副作用，演习下一律不执行。）');
    }

    const hits = (this.dryRunBlocked.get(name) ?? 0) + 1;
    this.dryRunBlocked.set(name, hits);
    if (hits >= 2) {
      lines.push(
        `⚠️ 该工具在演习中已被拦截 ${hits} 次。继续调用只会继续被拦截，并且会消耗工具轮次直至中止。现在就停止调用并给出结论。`,
      );
    }
    return lines.join('\n');
  }

  /**
   * ⭐ 预算收口：RoutineRunner 是所有执行路径（工具调用 / 调度器 / 面板 HTTP）
   * 共同经过的唯一入口，预算门必须设在这里。
   *
   * 之前只有两个工具入口做 checkBudget——定时触发和面板「执行」
   * 可以无限花钱；且检查发生在运行前，运行中失控照样花完。
   * 现在：运行开始校验存量，每个步骤后按「本运行累计」增量熔断。
   */
  private async budgetBaseline(botId: string): Promise<{ day: number; month: number }> {
    const [day, month] = await Promise.all([
      this.deps.service.spentToday(botId),
      this.deps.service.spentThisMonth(botId),
    ]);
    return { day, month };
  }

  /** 存量 + 本运行累计是否越线；越线返回错误对象，否则 null */
  private overBudget(
    bot: { budget: { dailyCny: number; monthlyCny: number } },
    baseline: { day: number; month: number },
    runCostCny: number | undefined,
  ): { code: string; message: string } | null {
    // 本轮成本算不出来（无价格数据）时无法增量判断——
    // 宁可放行也不误杀（存量门在运行开始已把过关）。
    if (runCostCny === undefined) return null;
    if (baseline.day + runCostCny > bot.budget.dailyCny) {
      return {
        code: 'BUDGET_EXCEEDED',
        message:
          `今日预算 ¥${bot.budget.dailyCny}：已花 ¥${baseline.day.toFixed(4)} + ` +
          `本轮 ¥${runCostCny.toFixed(4)} 越线，已熔断。`,
      };
    }
    if (baseline.month + runCostCny > bot.budget.monthlyCny) {
      return {
        code: 'BUDGET_EXCEEDED',
        message:
          `本月预算 ¥${bot.budget.monthlyCny}：已花 ¥${baseline.month.toFixed(4)} + ` +
          `本轮 ¥${runCostCny.toFixed(4)} 越线，已熔断。`,
      };
    }
    return null;
  }

  /**
   * 组装系统提示的动态上下文。
   *
   * 这是「记得住」真正生效的地方：目标、事实、最近运行都从这里
   * 进入系统提示。任何一个读失败都不该让运行失败——降级为省略。
   */
  private async buildPromptContext(botId: string): Promise<PromptContext> {
    const ctx: PromptContext = {};

    try {
      ctx.goal = await this.deps.service.getGoal(botId);
    } catch {
      /* 无目标 */
    }

    try {
      const semantic = await this.deps.service.getSemantic(botId);
      // ⭐ v0.3.13 修复（issue #7 问题 2）：这里原本是
      //      [...preferences, ...facts].slice(0, 8)
      //    而 addFact 是**追加**到末尾（新事实在最后）。两者一叠加，
      //    事实超过 8 条后，注入进系统提示的永远是**最早的 8 条**，
      //    最新的发现反而看不到 —— 常驻 Bot 每 30 分钟一轮，一天就超。
      //    现在：偏好（长期稳定，通常很少）优先且全取，事实取**最新**的，
      //    总数仍受 8 条上限约束，且顺序按「新 -> 旧」，越近越靠前。
      const MAX_FACTS = 8;
      const prefs = semantic.preferences ?? [];
      const recentFacts = [...(semantic.facts ?? [])].reverse();
      ctx.facts = [...prefs, ...recentFacts].slice(0, MAX_FACTS);
    } catch {
      /* 无记忆 */
    }

    try {
      const runs = await this.deps.service.listRuns(botId, 3);
      // 当前这轮还没存，所以这里的"最近"就是上一轮及更早
      ctx.recentRuns = runs.map((r) => ({
        startedAt: r.startedAt,
        status: r.status,
        dryRun: r.dryRun,
        steps: r.steps,
      }));
    } catch {
      /* 无历史 */
    }

    return ctx;
  }

  /**
   * 把本轮的评估作用到目标上，并把效果写进记录。
   *
   * 所有「Bot 能不能改目标」的判定都收口在 `applyAssessment` 里，
   * 这里只负责读取、调用、落盘。
   */
  private async settleGoal(
    botId: string,
    record: RunRecord,
    output: string,
  ): Promise<string> {
    const goal = await this.deps.service.getGoal(botId);

    const parsed = parseAssessment(output);
    if (!parsed.assessment) {
      record.goalEffect = 'none';
      return parsed.text;
    }

    record.goalAssessment = parsed.assessment;
    record.goalId = goal?.id;

    const applied = applyAssessment(goal, parsed.assessment, {
      dryRun: record.dryRun,
      nowIso: this.deps.nowIso(),
    });

    if (!applied) {
      record.goalEffect = 'none';
      return parsed.text;
    }

    await this.deps.service.saveGoal(botId, applied.goal);
    record.goalEffect = applied.effect;

    // 把重要状态变化记进长期记忆，让人事后能追溯
    if (applied.effect === 'pending' || applied.effect === 'blocked') {
      try {
        await this.deps.service.appendMemory(botId, {
          kind: 'observation',
          summary:
            applied.effect === 'pending'
              ? `目标「${applied.goal.description}」自评已完成，等待确认`
              : `目标「${applied.goal.description}」卡住了：${parsed.assessment.note ?? ''}`,
          tags: ['goal', applied.effect],
          importance: 5,
          runId: record.id,
        });
      } catch {
        /* 记忆失败不影响主线 */
      }
    }

    return parsed.text;
  }

  // ---------- per-bot 运行互斥 ----------
  // 同一 Bot 同时只能有一个运行：调度器 tick 与面板「执行」并发时，
  // 两个 run 会并发 createSnapshot（捕获到对方写了一半的状态）、
  // 并发写 workspace、并发写 run 记录（P1-3）。
  private readonly runningBots = new Set<string>();

  private async withBotLock<T>(botId: string, fn: () => Promise<T>): Promise<T> {
    if (this.runningBots.has(botId)) {
      throw new BotError(
        'RUN_IN_PROGRESS',
        '这个 Bot 已有运行在进行中，等它结束再触发（并发运行会互相踩工作区）。',
      );
    }
    this.runningBots.add(botId);
    try {
      return await fn();
    } finally {
      this.runningBots.delete(botId);
    }
  }

  /** 执行一个 Routine */
  async runRoutine(
    botId: string,
    routine: Routine,
    flags: RunFlags,
    signal?: AbortSignal,
  ): Promise<RunRecord> {
    return this.withBotLock(botId, () =>
      this.runRoutineLocked(botId, routine, flags, signal),
    );
  }

  private async runRoutineLocked(
    botId: string,
    routine: Routine,
    flags: RunFlags,
    signal?: AbortSignal,
  ): Promise<RunRecord> {
    const bot = await this.deps.service.get(botId);
    const promptCtx = await this.buildPromptContext(botId);

    // 每轮重置 dry-run 拦截计数（issue #5 的升级提示依赖它）
    this.dryRunBlocked.clear();

    const record: RunRecord = {
      id: this.deps.newId('run'),
      botId,
      routineId: routine.metadata.id,
      trigger: flags.trigger,
      startedAt: this.deps.nowIso(),
      endedAt: '',
      dryRun: flags.dryRun,
      status: 'success',
      steps: [],
      usage: emptyUsage(),
      dryRunPreviews: [],
    };

    // 预算门（运行开始）：存量已越线就直接拒绝，一步都不跑
    const baseline = await this.budgetBaseline(botId);
    const pre = this.overBudget(bot, baseline, 0);
    if (pre) {
      record.status = 'budget_exceeded';
      record.error = pre;
      record.endedAt = this.deps.nowIso();
      await this.deps.service.saveRun(record);
      return record;
    }

    const vars: Record<string, any> = {
      param: routine.spec.params ?? {},
      steps: {},
      // ⭐ 环境变量白名单：只暴露 DSH_BOT_* 前缀。
      //    之前整包 process.env 进插值上下文——API key 可以经
      //    {{.env.XXX}} 拼进发给模型服务商的 prompt（P2-3）。
      env: safeEnv(),
    };

    const maxAttempts = routine.spec.onError?.retry?.maxAttempts ?? 1;
    const backoffMs = routine.spec.onError?.retry?.backoffMs ?? 0;

    // ⭐ 「收得回」：真实执行前打快照，dry-run 不需要
    if (!flags.dryRun && this.deps.snapshotEnabled !== false) {
      try {
        const meta = await this.deps.service.createSnapshot(bot.workspace, record.id);
        record.snapshotId = meta.id;
      } catch {
        // 快照失败不应阻断执行，但要在记录中体现缺失
      }
    }

    for (let i = 0; i < routine.spec.steps.length; i++) {
      const step = routine.spec.steps[i];
      const t0 = Date.now();
      const stepRecord: StepRecord = {
        index: i,
        kind: step.type,
        name: step.name ?? step.id,
        durationMs: 0,
      };
      record.steps.push(stepRecord);

      let attempt = 0;
      let lastError: unknown;

      // ⭐ B6（v0.3.1）retry 分级：不可恢复错误重试必然还是失败，纯烧钱。
      while (attempt < maxAttempts) {
        attempt++;
        try {
          await this.execStep(step, botId, bot, flags, vars, record, stepRecord, promptCtx, signal);
          lastError = undefined;
          break;
        } catch (e) {
          lastError = e;
          // 不可恢复错误集合：凭据缺失/工具不存在/配置错误——重试无意义
          const NON_RETRYABLE = new Set([
            'UNKNOWN_TOOL',
            'TOOL_NOT_ALLOWED',
            'INVALID_ARGS',
            'UNSUPPORTED_STEP',
            'BOT_NOT_FOUND',
            'INVALID_ROUTINE',
            'ASSERT_FAILED',
          ]);
          if (NON_RETRYABLE.has((e as any)?.code) || attempt >= maxAttempts) break;
          if (backoffMs > 0) await sleep(backoffMs);
          continue;
        }
      }

      stepRecord.durationMs = Date.now() - t0;

      // 预算门（运行中）：本运行累计越过余额 → 立即熔断，余下步骤不执行
      const over = this.overBudget(bot, baseline, record.usage.costCny);
      if (over) {
        record.status = 'budget_exceeded';
        record.error = over;
        break;
      }

      if (lastError) {
        stepRecord.error = {
          code: (lastError as any)?.code ?? 'INTERNAL',
          message: String((lastError as any)?.message ?? lastError),
        };

        if (step.optional) {
          // optional 步骤失败不中断
          continue;
        }

        record.status =
          (lastError as any)?.code === 'BUDGET_EXCEEDED' ? 'budget_exceeded' : 'failed';
        record.error = stepRecord.error;
        break;
      }
    }

    // 若中途 break 且未标记，检查是否所有步骤都成功
    if (!record.error && record.status === 'success') {
      const anyBlocked = record.steps.some((s) => s.blocked);
      if (anyBlocked) record.status = 'partial';
    }

    // ⭐ 「守得住」：把最后一个 LLM 步骤的输出当作本轮的自我评估
    //    注意顺序：先结算目标，再存 run（这样 run 里带着 goalEffect）
    const lastLlm = [...record.steps].reverse().find((s) => s.kind === 'llm' && s.result);
    const lastOutput = (lastLlm?.result as any)?.output;
    if (typeof lastOutput === 'string' && lastOutput) {
      try {
        const cleaned = await this.settleGoal(botId, record, lastOutput);
        // 剥掉评估块后再展示
        if (cleaned !== lastOutput && lastLlm) {
          (lastLlm.result as any).output = cleaned;
        }
      } catch {
        // 目标结算失败不该让整轮运行失败
        record.goalEffect = 'none';
      }
    }

    // ⭐ 执行成功后补拍一个"结果快照"，让用户可以回到这个成功状态
    //    （执行前的快照用于"撤销本次执行"，执行后的快照用于"回到本次结果"）
    if (!flags.dryRun && this.deps.snapshotEnabled !== false && record.status === 'success') {
      try {
        const meta = await this.deps.service.createSnapshot(bot.workspace, record.id);
        record.snapshotIdAfter = meta.id;
      } catch {
        // 补拍失败不影响运行结果
      }
    }

    record.endedAt = this.deps.nowIso();
    await this.deps.service.saveRun(record);

    // ⭐ 记忆写入下沉到 runner，保证任何入口（工具调用或程序化调用）都生效
    await this.recordMemory(
      botId,
      record,
      `执行流程「${routine.metadata.name}」`,
      routine.metadata.id,
    );

    return record;
  }

  /** 执行单步 */
  private async execStep(
    step: RoutineStep,
    botId: string,
    bot: any,
    flags: RunFlags,
    vars: Record<string, any>,
    record: RunRecord,
    stepRecord: StepRecord,
    promptCtx: PromptContext,
    signal?: AbortSignal,
  ): Promise<void> {
    switch (step.type) {
      case 'tool': {
        const args = interpolate(step.args ?? {}, vars);
        stepRecord.args = args;

        // ⭐ D1：显式 Routine 工具步骤与模型工具循环必须走同一个策略门。
        //   先策略、再 dry-run、最后宿主调用；拒绝时绝不调用 tools.has/call。
        // 先确认工具真的存在于宿主注册表；不存在时报「工具不存在」比报策略拒绝更准确。
        if (!this.deps.tools.has(step.tool)) {
          throw new BotError('UNKNOWN_TOOL' as any, `工具不存在：${step.tool}`);
        }

        // ⭐ D1：显式 Routine 工具步骤与模型工具循环必须走同一个策略门。
        //   先策略、再 dry-run、最后宿主调用；拒绝时绝不调用 tools.call。
        const policyDeny = toolPolicyDenyReason(bot, step.tool) || cuaTriggerDeny(step.tool, flags.trigger);
        if (policyDeny) {
          const reason = '[policy] 工具 ' + step.tool + ' 未获授权：' + policyDeny;
          if (flags.dryRun) {
            stepRecord.blocked = { reason };
            vars.steps[step.id] = { result: { policyBlocked: true, reason } };
            return;
          }
          throw new BotError('TOOL_NOT_ALLOWED', reason);
        }

        // ⭐ dry-run 拦截（文案与 dispatchToolUse 共用同一份生成器，issue #5）
        if (flags.dryRun && shouldBlockInDryRun(step.tool)) {
          stepRecord.blocked = {
            reason: this.dryRunReason(step.tool, args),
          };
          const pv = buildDryRunPreview(step.tool, args);
          if (pv) { if (!record.dryRunPreviews) record.dryRunPreviews = []; record.dryRunPreviews.push(pv); }
          vars.steps[step.id] = { result: { dryRunBlocked: true } };
          return;
        }

        const result = await this.deps.tools.call(step.tool, args, signal);
        stepRecord.result = result;
        vars.steps[step.id] = { result };

        this.runAsserts(step.assert, { result }, step.id);
        return;
      }

      case 'llm': {
        const prompt = String(interpolate(step.prompt, vars));

        const provider = step.model?.provider ?? bot.model.provider;
        const model = step.model?.model ?? bot.model.model;
        const reasoningEffort =
          step.model?.reasoningEffort ?? bot.model.reasoningEffort;

        const out = await this.deps.llm({
          provider,
          model,
          reasoningEffort,
          system: buildSystemPrompt(bot, promptCtx),
          prompt,
          maxTokens: step.maxTokens,
          signal,
        });

        record.usage = addUsage(record.usage, out.usage);
        vars.steps[step.id] = { output: out.text };
        stepRecord.result = { output: out.text };
        stepRecord.args = { prompt };

        this.runAsserts(step.assert, { output: out.text, result: { output: out.text } }, step.id);
        return;
      }

      case 'script': {
        const code = String(interpolate(step.code, vars));
        stepRecord.args = { code };

        if (flags.dryRun) {
          stepRecord.blocked = {
            reason: `[dry-run] 将执行脚本：${code.slice(0, 200)}`,
          };
          vars.steps[step.id] = { output: undefined };
          return;
        }

        const value = await runScript(code, vars);
        vars.steps[step.id] = { output: value };
        stepRecord.result = { output: value };

        this.runAsserts(step.assert, { output: value }, step.id);
        return;
      }

      default:
        throw new BotError(
          'UNSUPPORTED_STEP',
          `未知步骤类型：${(step as any).type}`,
        );
    }
  }

  private runAsserts(
    asserts: { expr: string; message: string }[] | undefined,
    scope: Record<string, any>,
    stepId: string,
  ): void {
    if (!asserts?.length) return;
    for (const a of asserts) {
      let ok = false;
      try {
        ok = evalAssert(a.expr, scope);
      } catch {
        ok = false;
      }
      if (!ok) {
        throw new BotError(
          'ASSERT_FAILED',
          `步骤 ${stepId} 断言失败：${a.message}（表达式 ${a.expr}）`,
        );
      }
    }
  }

  /** 自由任务：不套 Routine，直接一轮 LLM 执行 */
  async runTask(
    botId: string,
    task: string,
    flags: RunFlags,
    signal?: AbortSignal,
  ): Promise<RunRecord> {
    return this.withBotLock(botId, () =>
      this.runTaskLocked(botId, task, flags, signal),
    );
  }

  private async runTaskLocked(
    botId: string,
    task: string,
    flags: RunFlags,
    signal?: AbortSignal,
  ): Promise<RunRecord> {
    const bot = await this.deps.service.get(botId);

    const record: RunRecord = {
      id: this.deps.newId('run'),
      botId,
      trigger: flags.trigger,
      startedAt: this.deps.nowIso(),
      endedAt: '',
      dryRun: flags.dryRun,
      status: 'success',
      steps: [],
      usage: emptyUsage(),
      dryRunPreviews: [],
    };

    // 预算门（运行开始）：与 runRoutine 同一道门——
    // 面板「执行」、目标节奏触发走的都是这里
    const baseline = await this.budgetBaseline(botId);
    const pre = this.overBudget(bot, baseline, 0);
    if (pre) {
      record.status = 'budget_exceeded';
      record.error = pre;
      record.endedAt = this.deps.nowIso();
      await this.deps.service.saveRun(record);
      return record;
    }

    const t0 = Date.now();
    const stepRecord: StepRecord = {
      index: 0,
      kind: 'llm',
      name: 'task',
      durationMs: 0,
    };
    record.steps.push(stepRecord);

    // ⭐ 真实任务执行前打快照
    if (!flags.dryRun && this.deps.snapshotEnabled !== false) {
      try {
        const meta = await this.deps.service.createSnapshot(bot.workspace, record.id);
        record.snapshotId = meta.id;
      } catch {
        // 快照失败不阻断
      }
    }

    // ⭐ 工具循环（v0.2 核心升级）：Bot 不再「只能说不能做」。
    //    之前 runTask 是单次文本调用，模型只能产出虚构的工作汇报，
    //    而系统提示还要求它「真的去做」——目标状态机建立在幻觉上。
    //    现在：模型发起工具调用 → 策略门 → dry-run 分级拦截 →
    //    真实分发（复用 Routine 工具步骤的同一套语义）→ 结果回喂 →
    //    直至模型给出总结（或轮数耗尽）。
    //
    //    协议选择（0.2.0 真机教训 + issue #8）：**原生与文本双轨**——
    //    默认把工具 schema 传给模型（native 优先），同时保留系统提示里的
    //    工具目录与 ```tool 文本协议作为回退：早期适配器会静默丢弃 tools，
    //    那条路仍要能跑。两条路都产出调用时，按原生优先执行。
    const toolSchemas = this.selectToolSchemas(bot).filter((t) => !isCuaToolName(t.name) || flags.trigger === 'manual');
    // issue #8：工具 schema 必须真的传给模型；同时保留文本目录作为回退
    let wireTools = toolSchemas.map(toWireToolSchema);
    const system = buildSystemPrompt(bot, await this.buildPromptContext(botId), {
      toolDirectory: toolSchemas.length ? renderToolDirectory(toolSchemas) : undefined,
    });

    let convo: any[] | undefined;
    let finalText = '';
    let rounds = 0;
    let endedByLimit = false;
    // 同模型重试一次（INTERNAL/EMPTY_OUTPUT）；若配置了备用模型，同模型重试耗尽后再由备用模型重试一次。
    let retriedSameModel = false;
    let fallbackAttempted = false;
    let retrySignal = false;
    let activeFallback: { provider: string; model: string; reasoningEffort?: ReasoningEffort } | null = null;
    let fallbackUsedRecord: any = null;
    let preRunModelFallbackNote: string | undefined;
    const adapterNotes: string[] = [];

    try {
      // attempt 循环：正常只跑一轮；EMPTY_OUTPUT 时重试信号置位后重跑一次。
      // for(;;) + break 的写法避免 while(retried) 的布尔纠缠。
      for (let attempt = 0; ; attempt++) {
      // 运行时模型兜底：绑定的 provider 在当前环境不可用时切换到可运行项
      let effectiveModel = activeFallback
        ? {
            provider: activeFallback.provider,
            model: activeFallback.model,
            reasoningEffort: activeFallback.reasoningEffort ?? bot.model.reasoningEffort,
          }
        : {
            provider: bot.model.provider,
            model: bot.model.model,
            reasoningEffort: bot.model.reasoningEffort,
          };
      if (!activeFallback && this.deps.resolveRunnableModel) {
        try {
          const resolved = await this.deps.resolveRunnableModel(bot);
          // null = 一个可用 provider 都没有：保持原绑定，让原有失败路径报错
          if (!resolved) throw new Error('no runnable model');
          effectiveModel = { provider: resolved.provider, model: resolved.model, reasoningEffort: resolved.reasoningEffort };
          if (resolved.fallbackUsed) {
            // 运行前渠道兜底（旧行为）；与运行中 modelFallbackUsed 区分，最终写入 args 时不要被覆盖。
            preRunModelFallbackNote = `Bot 绑定的 ${bot.model.provider}/${bot.model.model} 当前不可运行，已兜底为 ${resolved.provider}/${resolved.model}。${resolved.note ?? ''}`;
          }
        } catch {
          /* 探测失败不阻断，按原绑定执行 */
        }
      }
      for (rounds = 0; rounds <= MAX_TOOL_ROUNDS; rounds++) {
        let out: LlmCallOutput;
        try {
          out = await this.deps.llm({
            provider: effectiveModel.provider,
            model: effectiveModel.model,
            reasoningEffort: effectiveModel.reasoningEffort,
            system,
            prompt: task,
            messages: convo,
            tools: wireTools.length ? wireTools : undefined,
            signal,
          });
        } catch (e: any) {
          const code = e?.code;
          // issue #9：运行中模型抽风（INTERNAL/EMPTY_OUTPUT）可进入同模型重试→备用模型一次；
          // 其他错误（权限/预算/取消/适配器未知）保持原样由外层失败。
          if (code === 'INTERNAL' || code === 'EMPTY_OUTPUT') {
            record.status = 'failed';
            record.error = { code, message: String(e?.message ?? e) };
            finalText = '';
            break;
          }
          throw e;
        }
        record.usage = addUsage(record.usage, out.usage);

        // issue #1：模型不支持 reasoningEffort 时会自动降级重试，把这件事显式记下来，
        // 否则用户只看到"能跑了"，不知道 Bot 的推理设置实际没生效。
        if (out.notes?.length) adapterNotes.push(...out.notes);
        if (out.notes?.some((n) => n.includes('回退文本工具协议'))) {
          // 适配器不认原生 tools：本 run 后续轮次不再下发，避免每轮重复降级
          wireTools = [];
        }

        // 运行中预算熔断（多轮累计，越过立即停）
        const over = this.overBudget(bot, baseline, record.usage.costCny);
        if (over) {
          record.status = 'budget_exceeded';
          record.error = over;
          break;
        }

        const rawText = out.text ?? '';
        const native = out.toolUses ?? [];
        let uses: Array<{ id?: string; name: string; input: unknown }>;
        let cleanedText: string;
        /** 本轮「看起来有工具调用、但解析器没认出任何调用」的块数 */
        let unparsedBlocks = 0;

        if (native.length > 0) {
          // 原生工具协议（适配器真支持时）
          uses = native.map((u) => ({ id: u.id, name: u.name, input: u.input }));
          cleanedText = rawText;
        } else {
          // 文本协议
          const parsed = parseToolCallMarkers(rawText);
          uses = parsed.calls.map((c) => ({ name: c.name, input: c.args }));
          cleanedText = parsed.cleaned;
          unparsedBlocks = parsed.unparsed;
        }

        if (uses.length === 0) {
          // ⭐ 有工具意图却没执行 = 失败，不能记 success（0.3.4 真实事故：
          //    模型把多个调用写进一个 ```tool 块，整块 JSON.parse 失败后被无声丢弃）
          if (unparsedBlocks > 0 || looksLikeToolXml(cleanedText)) {
            record.status = 'failed';
            record.error = {
              code: 'UNPARSED_TOOL_CALL',
              message:
                '模型产出了工具调用的语法，但解析器没有认出任何调用，本轮实际什么都没执行。' +
                '常见原因：一个代码块里写了多个 JSON 对象、JSON 非法，或用了未支持的工具标记格式。',
            };
          }
          finalText = cleanedText;
          break;
        }

        if (rounds === MAX_TOOL_ROUNDS) {
          endedByLimit = true;
          break;
        }

        // 执行每个工具调用：审计一条 StepRecord，并把结果回喂给模型
        const assistantBlocks: any[] = [];
        const toolMessages: any[] = [];
        const textResultBlocks: any[] = [];

        for (const u of uses) {
          const id = u.id ?? this.deps.newId('tu');
          if (native.length > 0) {
            // 宿主契约（issue #8）：tool-call 块的 arguments 必须是 JSON 字符串
            assistantBlocks.push({
              type: 'tool-call',
              id,
              name: u.name,
              arguments: toToolArguments(u.input),
            });
          }

          const sr: StepRecord = {
            index: record.steps.length,
            kind: 'tool',
            name: u.name,
            args: u.input,
            durationMs: 0,
          };
          const tTool = Date.now();
          const verdict = await this.dispatchToolUse(bot, u.name, u.input, flags, signal, record.dryRunPreviews);
          sr.durationMs = Date.now() - tTool;
          if (verdict.blocked) sr.blocked = { reason: verdict.blocked };
          else if (verdict.error) sr.error = verdict.error;
          else sr.result = verdict.result;
          record.steps.push(sr);

          const modelText =
            verdict.contentForModel == null ? '' : String(verdict.contentForModel);

          if (native.length > 0) {
            // 宿主契约（issue #8）：工具结果必须是 role='tool' 的独立消息，
            // 带 toolCallId + source.callId；不能塞进 user 的 tool_result 块。
            toolMessages.push({
              role: 'tool',
              source: { kind: 'tool', callId: id },
              toolCallId: id,
              content: [{ type: 'text', text: modelText }],
              isError: Boolean(verdict.error || verdict.blocked),
            });
          } else {
            textResultBlocks.push({ type: 'text', text: '[' + u.name + '] ' + modelText });
          }
        }

        if (native.length > 0) {
          const content: any[] = [];
          if (rawText.trim()) content.push({ type: 'text', text: rawText });
          content.push(...assistantBlocks);
          convo = [
            ...(convo ?? [
              {
                role: 'user',
                content: [{ type: 'text', text: task }],
                source: { kind: 'user' },
              },
            ]),
            {
              role: 'assistant',
              content,
              // 宿主契约（issue #8）：assistant 必须带 source（kind=model + provider/model）。
              // 缺了它，适配器在第二轮读 source.replayState 会直接抛错。
              source: {
                kind: 'model',
                provider: effectiveModel.provider,
                model: effectiveModel.model,
              },
            },
            ...toolMessages,
          ];
        } else {
          // 文本协议：结果以普通文本回喂。
          //
          // ⚠️ 真机教训（0.2.x）：曾按 [user task][assistant 原文][user 结果]
          // 三段式回喂，deepseek-account 适配器在第二轮稳定返回空完成
          // （无 usage，疑似 thinking 模型对无 reasoning_content 的 assistant
          // 历史处理异常）。改为把首轮任务与工具结果合并成单条 user 消息——
          // 文本协议下 assistant 的 tool 块本来就是可再生的提示文本，
          // 丢弃它不损失信息，模型在单消息里看到任务+结果即可写总结。
          const priorUserText =
            convo === undefined
              ? task
              : (() => {
                  // 多轮文本协议：把已有 user/assistant 文本摊平
                  const parts: string[] = [];
                  for (const m of convo ?? []) {
                    const blocks = Array.isArray(m.content) ? m.content : [];
                    for (const b of blocks) {
                      if (b?.type === 'text' && typeof b.text === 'string') parts.push(b.text);
                    }
                  }
                  return parts.join('\n\n');
                })();
          convo = [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text:
                    priorUserText +
                    '\n\n' +
                    '（系统）以下是上一轮你发起的工具调用的执行结果，请据此继续；' +
                    '如已拿到足够信息，直接输出面向用户的总结：\n\n' +
                    textResultBlocks.map((b: any) => b.text).join('\n\n'),
                },
              ],
            },
          ];
        }

      }

      // ⚠️ 空结果/轮数耗尽都不能算成功——成功必须意味着真的做了事
      if (endedByLimit) {
        record.status = 'failed';
        record.error = {
          code: 'TOOL_LOOP_LIMIT',
          message:
            `连续 ${MAX_TOOL_ROUNDS} 轮工具调用仍未给出总结，已中止。` +
            '可能是工具结果无法满足目标，或模型陷入循环调用。',
        };
      } else if (record.status === 'success' && !finalText.trim()) {
        record.status = 'failed';
        record.error = {
          code: 'EMPTY_OUTPUT',
          message:
            '模型返回了空内容。常见原因：模型服务未就绪' +
            '（看 ~/.dsh/bot/.plugin-loaded.json 的 llmReady 字段）、' +
            'provider/model 配置不匹配，或本次调用被静默中断。',
        };
      } else if (record.status === 'success' && isPlaceholderOutput(finalText)) {
        record.status = 'failed';
        record.error = {
          code: 'PLACEHOLDER_OUTPUT',
          message:
            '模型只回复了确认语/占位语（如「收到，继续处理」），没有给出可交付的结果或目标评估。' +
            '这不算完成：常驻任务需要一份可引用的事实或结论。',
        };
      } else if (record.status === 'success' && toolSchemas.length === 0) {
        // v0.4.6 P0-A：没有工具可用时，模型只能输出说明文字，绝不能把这种「零工具空转」
        // 记成 success（真实事故 run_4f40ec03：CUA-only Bot 走通用 runner，13 个宿主查询工具
        // 被 allowedTools 全拦掉 → toolSchemas=0，模型说没工具，面板却显示「一切都好／成功」）。
        record.status = 'failed';
        record.error = {
          code: 'NO_USABLE_TOOLS',
          message:
            '本轮模型没有拿到任何可用工具（toolSchemas=0），未执行真实操作，不算完成。' +
            '请检查 Bot 的能力白名单（allowedTools）是否与宿主实际暴露的工具匹配；' +
            '只授权 cua / cua_run_code 的 Bot 请用「电脑操作」卡片手动发起。',
        };
      }

      // 可重试故障：INTERNAL（模型桥异常，例如渠道活着但返回 {}）或 EMPTY_OUTPUT。
      // 顺序（issue #9）：先同一模型重试一次；仍失败且配置了可用备用模型，再由备用模型重试一次。
      const retryableFailure = record.status === 'failed' &&
        (record.error?.code === 'INTERNAL' || record.error?.code === 'EMPTY_OUTPUT') &&
        !flags.dryRun && !signal?.aborted;
      if (retryableFailure) {
        if (!retriedSameModel) {
          retriedSameModel = true;
          record.steps.push({
            index: record.steps.length, kind: 'llm', name: 'retry', durationMs: 0, result: { output: '' },
            args: { note: `检测到 ${record.error?.code}，同一模型重试一次（R1 / issue #9）` },
          } as StepRecord);
          record.error = undefined;
          record.status = 'success';
          retrySignal = true;
        } else if (!fallbackAttempted && bot.modelFallback) {
          fallbackAttempted = true;
          let resolvedFallback: { provider: string; model: string; reasoningEffort?: ReasoningEffort } | null = null;
          try {
            resolvedFallback = this.deps.resolveModelFallback ? await this.deps.resolveModelFallback(bot, bot.modelFallback) : null;
          } catch { resolvedFallback = null; }
          if (resolvedFallback && resolvedFallback.provider === effectiveModel.provider && resolvedFallback.model === effectiveModel.model) {
            resolvedFallback = null;
            adapterNotes.push(`备用模型 ${bot.modelFallback.provider}/${bot.modelFallback.model} 与当前实际主模型相同，已跳过运行中兜底`);
          }
          if (resolvedFallback) {
            activeFallback = {
              provider: resolvedFallback.provider,
              model: resolvedFallback.model,
              reasoningEffort: resolvedFallback.reasoningEffort ?? bot.model.reasoningEffort,
            };
            fallbackUsedRecord = {
              modelFallbackUsed: true,
              modelFallbackFrom: `${effectiveModel.provider}/${effectiveModel.model}`,
              modelFallbackTo: `${resolvedFallback.provider}/${resolvedFallback.model}`,
              modelFallbackReason: record.error?.code ?? 'INTERNAL',
              modelFallbackNote: `主模型运行中 ${record.error?.code ?? 'INTERNAL'}，同模型重试后已由备用模型重试一次（issue #9）`,
            };
            record.steps.push({
              index: record.steps.length, kind: 'llm', name: 'fallback', durationMs: 0, result: { output: '' },
              args: { note: `主模型 ${fallbackUsedRecord.modelFallbackFrom} ${fallbackUsedRecord.modelFallbackReason}，切换备用模型 ${fallbackUsedRecord.modelFallbackTo} 重试一次（issue #9）` },
            } as StepRecord);
            record.error = undefined;
            record.status = 'success';
            retrySignal = true;
          } else {
            adapterNotes.push(`备用模型 ${bot.modelFallback.provider}/${bot.modelFallback.model} 不可用或与主模型相同，已跳过运行中兜底`);
          }
        }
      }

      stepRecord.result = { output: finalText };
      stepRecord.args = {
        prompt: task,
        toolRounds: rounds,
        toolSchemas: toolSchemas.length,
        ...(preRunModelFallbackNote ? { modelFallback: preRunModelFallbackNote } : {}),
        ...(adapterNotes.length ? { notes: adapterNotes } : {}),
        ...(fallbackUsedRecord ?? {}),
      };
      if (record.error) stepRecord.error = record.error; else delete stepRecord.error;

      if (retrySignal) {
        retrySignal = false;
        record.status = 'success';
        record.error = undefined;
        finalText = '';
        rounds = 0;
        endedByLimit = false;
        convo = undefined; // 重试从干净上下文开始（单消息回喂对齐）
        stepRecord.result = { output: '' };
        continue;
      }
      break; // 正常结束（成功或非可重试失败）
      }
    } catch (e: any) {
      record.status =
        e?.code === 'BUDGET_EXCEEDED' ? 'budget_exceeded' : 'failed';
      record.error = { code: e?.code ?? 'INTERNAL', message: String(e?.message ?? e) };
      stepRecord.error = record.error;
    }

    stepRecord.durationMs = Date.now() - t0;

    // 与 runRoutine 同一语义：有步骤被拦截的运行标 partial，不是 success
    if (!record.error && record.status === 'success') {
      const anyBlocked = record.steps.some((s) => s.blocked);
      if (anyBlocked) record.status = 'partial';
    }

    // ⭐ 「守得住」：评估本轮并作用到目标
    const taskOutput = (stepRecord.result as any)?.output;
    if (typeof taskOutput === 'string' && taskOutput && record.error?.code !== 'NO_USABLE_TOOLS') {
      try {
        const cleaned = await this.settleGoal(botId, record, taskOutput);
        if (cleaned !== taskOutput) (stepRecord.result as any).output = cleaned;
      } catch {
        record.goalEffect = 'none';
      }
    }

    // ⭐ 成功后补拍结果快照
    if (!flags.dryRun && this.deps.snapshotEnabled !== false && record.status === 'success') {
      try {
        const meta = await this.deps.service.createSnapshot(bot.workspace, record.id);
        record.snapshotIdAfter = meta.id;
      } catch {
        // 忽略
      }
    }

    record.endedAt = this.deps.nowIso();
    await this.deps.service.saveRun(record);

    await this.recordMemory(botId, record, `执行任务「${task.slice(0, 60)}」`, 'task');

    // ⭐ 结果蒸馏：真实成功运行的产出进 semantic.facts，
    //    供「他知道什么」面板与后续轮次的系统提示使用。
    //    ⚠️ v0.3.13 修复（issue #7 问题 1）：这里原本取「第一个非标题、
    //    非表格、非代码块的行」，理由是「产出首行是结论」。
    //    真机上是反的——模型报告几乎都以开场白起头（「…当前状态如下：」），
    //    重点在后面的列表里。于是每条事实都是一句没有信息量的引导句，
    //    用户在记忆卡片里看不出 Bot 发现了什么，下一轮读到的也是这些开场白。
    //    现在优先用本轮自评的 note（它本来就是受控的「一句话进展」），
    //    取不到才退回正文，并跳过以冒号结尾的引导句。
    //    为什么要去重+上限：同任务每轮产出高度相似，不去重 facts 会膨胀。
    //    仅 goal/schedule 触发的常驻轮次蒸馏——手动点「执行」是人在场
    //    的试探，不值得污染长期记忆。
    if (
      record.status === 'success' &&
      !record.dryRun &&
      (record.trigger === 'goal' || record.trigger === 'schedule')
    ) {
      try {
        const llmStep = record.steps.find((s) => s.kind === 'llm') as
          | { result?: { output?: unknown } }
          | undefined;
        const fact = pickFact(record.goalAssessment?.note, llmStep?.result?.output);
        if (fact) {
          await this.deps.service.addFact(
            botId,
            `[${record.startedAt.slice(5, 16).replace('T', ' ')}] ${fact}`,
          );
        }
      } catch {
        // 蒸馏失败不影响运行本身
      }
    }

    return record;
  }

  /**
   * 按策略挑选 Bot 可用的工具 schema（宿主已注册 ∩ 白名单 − 危险项）。
   *
   * 白名单语义（渐进放权）：
   *   - allowedTools 未配置：只读/本地写工具可用；外部副作用与
   *     bot_ 与 routine_ 前缀的自管理工具默认不放开
   *   - allowedTools 配置后：只允许列出的（支持 prefix* 通配），
   *     显式列出的外部/自管理工具视为用户知情授权
   */
  private selectToolSchemas(bot: {
    capabilities?: { allowedTools?: string[] } ;
  }): NormalizedTool[] {
    try {
      const all = this.deps.tools.list?.() ?? [];
      // 归一化在消费端再做一遍：list() 的实现可能是宿主给的，
      // 形状不归我们管（真机教训：字符串数组 vs 对象数组）
      const normalized = all
        .map(normalizeToolEntry)
        .filter((t): t is NormalizedTool => t !== null);
      return normalized
        .filter((t) => !toolPolicyDenyReason(bot, t.name))
        .slice(0, 40);
    } catch {
      return [];
    }
  }

  /**
   * 单次工具调用的完整判决：策略门 → dry-run 分级拦截 → 真实分发。
   * 与 Routine 工具步骤（execStep）同一套拦截语义。
   * 无论结果如何都返回 contentForModel——让模型看到 [policy]/[dry-run]/[error]
   * 前缀并据此调整行为，而不是把拦截伪装成成功。
   */
  private async dispatchToolUse(
    bot: { capabilities?: { allowedTools?: string[]; allowComputerUse?: boolean } },
    name: string,
    args: unknown,
    flags: RunFlags,
    signal?: AbortSignal,
    previews?: DryRunPreview[],
  ): Promise<{
    blocked?: string;
    error?: { code: string; message: string };
    result?: unknown;
    contentForModel: string;
  }> {
    // 模型路径保持「策略先于存在性」：模型可能瞎猜工具名，先用策略挡住，
    // 避免通过错误差异探知宿主装了哪些自管理工具。Routine 显式步骤则先报「工具不存在」。
    const deny = toolPolicyDenyReason(bot, name) || cuaTriggerDeny(name, flags.trigger);
    if (deny) {
      const reason = `[policy] 工具 ${name} 未获授权：${deny}`;
      return { blocked: reason, contentForModel: reason };
    }

    if (flags.dryRun && shouldBlockInDryRun(name)) {
      const pv = buildDryRunPreview(name, args);
      if (pv && previews) previews.push(pv);
      return { blocked: this.dryRunReason(name, args), contentForModel: this.dryRunReason(name, args) };
    }

    if (!this.deps.tools.has(name)) {
      const msg = `工具不存在：${name}`;
      return { error: { code: 'UNKNOWN_TOOL', message: msg }, contentForModel: `[error] ${msg}` };
    }

    try {
      const result = await this.deps.tools.call(name, args, signal);
      let forModel: string;
      try {
        forModel = JSON.stringify(result) ?? 'null';
      } catch {
        forModel = String(result);
      }
      if (forModel.length > 8000) forModel = `${forModel.slice(0, 8000)}…(截断)`;
      return { result, contentForModel: forModel };
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      return {
        error: { code: e?.code ?? 'INTERNAL', message: msg },
        contentForModel: `[error] ${name}: ${msg}`,
      };
    }
  }

  /** 把本轮运行写入长期记忆 */
  private async recordMemory(
    botId: string,
    record: RunRecord,
    label: string,
    tag: string,
  ): Promise<void> {
    try {
      const blocked = record.steps.filter((s) => s.blocked).length;
      const summary =
        `${label}：${record.status}` +
        (record.dryRun ? '（dry-run）' : '') +
        (blocked ? `，${blocked} 步被拦截` : '');

      await this.deps.service.appendMemory(botId, {
        kind: 'outcome',
        summary,
        tags: ['run', tag],
        importance: record.status === 'success' ? 3 : 4,
        runId: record.id,
      });
    } catch {
      // 记忆写入失败不应让整个运行失败
    }
  }
}

// ============================================================
// 辅助
// ============================================================

/**
 * 从一轮运行里挑出「值得记住的一句话」（issue #7 问题 1）。
 *
 * 旧实现取产出的第一个非标题/非表格/非代码块行，假定首行是结论 ——
 * 但真机产出几乎都以开场白起头（「…当前状态如下：」），于是记忆里全是
 * 没有信息量的引导句。
 *
 * 现在的优先级：
 *   1. 本轮自评的 note（本来就是受控的一句话进展，最可靠）
 *   2. 正文里第一个「像结论」的行：跳过表格/代码/标题/短横线列表标记，
 *      并跳过以冒号结尾的引导句
 */
export function pickFact(note: unknown, output: unknown): string {
  const clean = (s: string) =>
    s
      .replace(/^[-*•]\s*/, '')
      .replace(/\*\*/g, '')
      .trim();

  if (typeof note === 'string') {
    const n = clean(note);
    // 自评 note 常写「ok」「无」之类占位，不值得记忆
    if (n && n.length >= 6 && !/^(ok|done|无|没有|none|n\/a)[。.!！]?$/i.test(n)) {
      return n.slice(0, 120);
    }
  }

  if (typeof output !== 'string') return '';

  const lines = output
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('|') && !l.startsWith('```'));

  for (const raw of lines) {
    const l = clean(raw);
    if (!l) continue;
    if (l.length < 6) continue;
    // 引导句：以中/英文冒号结尾，或明显是「如下/以下」的过渡句
    if (/[:：]$/.test(l)) continue;
    if (/(如下|以下|罗列|summary below)[。.]?$/i.test(l)) continue;
    return l.slice(0, 120);
  }

  // 全是引导句时，退回第一条，总比什么都不记好
  const first = clean(lines[0] ?? '');
  return first.slice(0, 120);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function shortJson(v: unknown, max = 300): string {
  let s: string;
  try {
    s = JSON.stringify(v);
  } catch {
    s = String(v);
  }
  return s.length > max ? s.slice(0, max) + '…' : s;
}

/**
 * 构造系统提示。
 *
 * ⚠️ 两条硬约束：
 *
 * 1. **KV Cache 友好**：稳定内容（身份/职责/准则）放最前面，
 *    易变内容（目标进展/最近运行）放最后。这样前缀才能命中缓存
 *    ——命中价是未命中的 1/50。
 *
 * 2. **记忆必须被读到**：早期版本这里的入参只有 name/role，
 *    结果记忆每轮都写、却从来没人读，Bot 定时跑的时候
 *    「不记得上一次做过什么」。现在把目标、事实、最近运行都注入。
 */
export function buildSystemPrompt(
  bot: {
    name: string;
    role: string;
    systemPromptExtra?: string;
  },
  ctx?: PromptContext,
  opts?: { toolDirectory?: string },
): string {
  // ========== 稳定段（KV Cache 前缀） ==========
  const stable = [
    `你是「${bot.name}」，一个常驻的 AI 队友。`,
    ``,
    `# 你的职责`,
    bot.role,
    ``,
    `# 工作准则`,
    `1. 先确认目标，再动手。不确定就问，不要猜。`,
    `2. 需要执行有副作用的操作时，说明你将要做什么。`,
    `3. 输出用中文，简洁直接。`,
    `4. 完成后简要总结：做了什么、结果如何、下一步建议。`,
  ];

  // ⭐ 有工具可用时的行为协议。
  //    文本协议（0.2.0 真机教训）：不依赖适配器的原生 function calling
  //    ——它可能被静默丢弃。工具目录直接写进提示，模型用 ```tool 块发起调用。
  if (opts?.toolDirectory) {
    stable.push(
      ``,
      `# 可用工具`,
      opts.toolDirectory,
      ``,
      `# 工具调用协议（必须遵守）`,
      `需要调用工具时，在回复中输出一个 tool 代码块：`,
      `\`\`\`tool`,
      `{"tool": "工具名", "args": { ... 参数 ... }}`,
      `\`\`\``,
      `规则：`,
      `- 若当前模型支持原生工具调用（tools），优先直接调用；不支持时用上面的 tool 代码块。`,
      `- 每轮可以输出多个 tool 块；系统会执行并把结果回喂给你。`,
      `- 需要事实（文件内容、网页、运行状态）时必须先调用工具核实，不要凭记忆编造。`,
      `- 拿到足够信息后，直接输出面向用户的总结，不要再包含 tool 块。`,
      `- 工具结果以 [policy]（未授权）、[dry-run]（演习拦截）、[error]（失败）开头时，如实向用户说明，不要假装成功。`,
    );
  }

  if (bot.systemPromptExtra) {
    stable.push(``, `# 附加说明`, bot.systemPromptExtra);
  }

  // ========== 易变段 ==========
  const volatile: string[] = [];

  if (ctx?.goal) {
    const g = ctx.goal;
    volatile.push(``, `# 你正在守的目标`);
    volatile.push(
      `${g.description}（${goalTypeLabel(g.type)} · ${goalStatusLabel(g.status)}）`,
    );
    volatile.push(`当前进展：${g.progress}`);
    if (g.nextStep) volatile.push(`下一步：${g.nextStep}`);
    if (g.type === 'standing') {
      volatile.push(`已守护 ${g.cycleCount ?? 0} 轮（这是常驻目标，没有终点）`);
    }
    if (g.status === 'blocked') {
      volatile.push(`⚠️ 这个目标目前卡住了，需要人来处理。先别重复尝试同样的做法。`);
    }
    if (g.status === 'pending_confirmation') {
      volatile.push(`⚠️ 你已判定完成，正在等待人确认。不要重复执行。`);
    }
  }

  if (ctx?.facts?.length) {
    volatile.push(``, `# 你记得的事`);
    // 上限仍是 8（防止提示膨胀），但**顺序**由上游决定：
    // buildPromptContext 已按「偏好在前、事实新的在前」排好，所以切前 8 条
    // 得到的是最相关的那批，而不是像旧版那样按写入顺序切出最旧的 8 条。
    // ⚠️ issue #7 问题 2 的 bug 在顺序（上游 slice(0,8) 取到最旧），不在这里；
    //    这里保留截断只是防御其他调用方传入超长数组。
    for (const f of ctx.facts.slice(0, 8)) volatile.push(`- ${f}`);
  }

  if (ctx?.recentRuns?.length) {
    volatile.push(``, `# 最近几次运行`);
    for (const r of ctx.recentRuns.slice(0, 3)) {
      const when = r.startedAt.slice(0, 16).replace('T', ' ');
      const blocked = r.steps?.filter((s) => s.blocked).length ?? 0;
      volatile.push(
        `- ${when} ${r.status}${r.dryRun ? '（演习）' : ''}` +
          `${blocked ? `，${blocked} 步被拦截` : ''}`,
      );
    }
    volatile.push(``, `以上是你自己记得的历史。不要重复已经做过的事，除非情况有变。`);
  }

  // 目标评估的协议——只在有活目标时才要求，避免无谓消耗
  if (ctx?.goal && (ctx.goal.status === 'active' || ctx.goal.status === 'blocked')) {
    volatile.push(
      ``,
      `# 本轮结束时的自评（必须输出）`,
      ASSESSMENT_OPEN,
      `{"achieved": false, "hasNewSituation": false, "needsHuman": false, "note": "一句话进展", "nextStep": "下一步"}`,
      ASSESSMENT_CLOSE,
      `说明：`,
      `- achieved：只有目标**真的完全达成**才填 true。${''}`,
      `  常驻守护型目标永远填 false（它没有终点）。`,
      `- needsHuman：卡住了、需要人做决定、或发现异常时才填 true。`,
      `- note：这轮实际做了什么，一句话，会写进目标的进展记录。`,
      `- 你**不能**自己宣布目标达成，只能标记为待确认，由人来拍板。`,
    );
  }

  return [...stable, ...volatile].join('\n');
}

/** 系统提示的动态上下文 */
export interface PromptContext {
  goal?: GoalState;
  facts?: string[];
  recentRuns?: Array<{
    startedAt: string;
    status: string;
    dryRun: boolean;
    steps?: Array<{ blocked?: unknown }>;
  }>;
}

/**
 * 在受限沙箱中执行用户脚本。
 *
 * 用 new Function 但只暴露白名单变量，且不提供 require/import/process。
 * 这不是安全边界——真正的隔离依赖 DSH 的 sandbox；
 * 这里只是防止误用，不防御恶意代码。
 */
async function runScript(
  code: string,
  vars: Record<string, any>,
): Promise<unknown> {
  const sandbox: Record<string, any> = {
    param: vars.param,
    steps: vars.steps,
    env: vars.env,
    // 常用内置对象
    JSON,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Promise,
    console,
    // 常用纯函数，便于数据变换
    parseInt,
    parseFloat,
    isNaN,
    encodeURIComponent,
    decodeURIComponent,
  };

  const names = Object.keys(sandbox);
  const values = names.map((n) => sandbox[n]);

  // 支持 "return xxx" 的表达式风格
  const body = /\breturn\b/.test(code) ? code : `return (${code});`;

  try {
    // ⭐ 用 AsyncFunction 包裹，允许脚本内使用 await
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
    const fn = new AsyncFunction(...names, `"use strict";\n${body}`);
    const result = await fn(...values);
    return result;
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    // 针对常见误用给出可操作提示
    if (/await is only valid/.test(msg)) {
      throw new BotError(
        'INTERNAL',
        `script 步骤执行失败：顶层 await 不受支持。请改用 tool 步骤执行 shell 命令。`,
      );
    }
    if (/import|require is not defined|Cannot find module/i.test(msg)) {
      throw new BotError(
        'INTERNAL',
        `script 步骤不提供 import/require，只能做纯数据变换。` +
          `需要读写文件请改用 tool 步骤（如 bash / read / write）。原始错误：${msg}`,
      );
    }
    throw new BotError('INTERNAL', `script 步骤执行失败：${msg}`);
  }
}
