/**
 * Bot 面板的 HTTP 桥接层
 *
 * Client UI 跑在浏览器里，读不到本地文件。
 * 这里用 webServer 注册一组 HTTP 端点，把 BotService 的能力暴露出去。
 *
 * 设计原则：
 *   - 只读接口直接返回 JSON
 *   - 变更接口一律 POST，且必须带 confirm
 *   - 路径带前缀 /api/dsh-bot，避免与其它插件冲突
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { BotService } from '../service.js';
import { BotError, configureToolSideEffects, isCuaOnlyBot, sideEffectOf, TOOL_SIDE_EFFECTS, type GoalState } from '../types.js';
import { createGoal, parseCadence, transitionGoal } from '../goal/state.js';
import { formatBytes } from '../routine/snapshot.js';
import { isValidCron } from '../scheduler/cron.js';
import { parseYaml, stringifyYaml } from '../tools/yaml.js';
import { validateRoutine } from '../routine/schema.js';
import { mergeOverrides, readOverrides, sanitizeOverrides, writeOverrides, type RuntimeOverrides } from '../config-store.js';

/**
 * ⚠️ 路径选择说明
 *
 * 不能用 `/api/...` 前缀：DSH 的 api-gateway 在 /api 上注册了带鉴权的桥接路由，
 * 会优先匹配到它并返回 401。
 *
 * 这里用独立的 `/_dsh-bot/...` 前缀，避开所有既有前缀，由 webServer 直接路由。
 */
export const API_PREFIX = '/_dsh-bot';

/** 简易 JSON 响应 */
function writeJson(res: any, status: number, value: unknown): void {
  const body = JSON.stringify(value, null, 2);
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(body);
}

/** 读取请求体 JSON */
async function readJsonBody(req: any): Promise<unknown | undefined> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > 1_000_000) {
        resolve(undefined);
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve(undefined);
      }
    });
    req.on('error', () => resolve(undefined));
  });
}

/** 统一错误转换 */
/** 本机 Host（任意端口） */
export function isLocalHost(host: string): boolean {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(String(host ?? ''));
}

/** B1：Host 允许本机或显式 trustedHosts；有 Origin 时必须同源且不能是 cross-site */
export function isAllowedRequest(req: any, trustedHosts: string[] = []): boolean {
  const host = String(req?.headers?.host ?? '').toLowerCase();
  const origin = String(req?.headers?.origin ?? '');
  const trusted = new Set((trustedHosts ?? []).map((h) => String(h).toLowerCase()));
  const hostOk = isLocalHost(host) || trusted.has(host);
  if (!hostOk) return false;
  if (String(req?.headers?.['sec-fetch-site'] ?? '').toLowerCase() === 'cross-site') return false;
  if (origin) {
    try {
      const u = new URL(origin);
      if (u.host.toLowerCase() !== host) return false;
    } catch { return false; }
  }
  return true;
}

/** 兼容旧 API：默认只接受本机；传 trustedHosts 后按 B1 规则判断 */
export function isLocalRequest(req: any, trustedHosts: string[] = []): boolean {
  return isAllowedRequest(req, trustedHosts);
}

function needsCsrfHeader(req: any, trustedHosts: string[]): boolean {
  const method = String(req?.method ?? 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return false;
  const host = String(req?.headers?.host ?? '').toLowerCase();
  const origin = String(req?.headers?.origin ?? '');
  // 浏览器跨源/同源写请求或反代域名请求都必须带自定义头；无 Origin 的本机测试/CLI 保持兼容。
  return Boolean(origin) || !isLocalHost(host) || !isLocalHost(new URL(origin || 'http://localhost').host);
}

function toErrorPayload(e: unknown): { ok: false; code: string; message: string } {
  if (e instanceof BotError) {
    return { ok: false, code: e.code, message: e.message };
  }
  const msg = e instanceof Error ? e.message : String(e);
  return { ok: false, code: 'INTERNAL', message: msg };
}

/**
 * 错误码 → HTTP status（v0.3.5 刀 4）
 *
 * 响应体结构完全不变（仍是 { ok:false, code, message }），只改 status。
 * 面板侧都是「先解析 body 再判 ok」，因此兼容；好处是监控/重试能按状态码工作。
 */
const STATUS_BY_CODE: Record<string, number> = {
  // 400 请求本身不合法
  INVALID_ARGS: 400,
  INVALID_ROUTINE: 400,
  UNSUPPORTED_STEP: 400,
  ASSERT_FAILED: 400,
  GOAL_INVALID_TRANSITION: 400,
  GOAL_FORBIDDEN_WRITE: 400,
  UNKNOWN_TOOL: 400,
  PRECHECK_FAILED: 400,
  CONFIRM_REQUIRED: 400,
  // 404 找不到
  BOT_NOT_FOUND: 404,
  GOAL_NOT_FOUND: 404,
  ROUTINE_NOT_FOUND: 404,
  // 409 状态冲突
  BOT_EXISTS: 409,
  GOAL_ALREADY_EXISTS: 409,
  RUN_IN_PROGRESS: 409,
  DRY_RUN_BLOCKED: 409,
  BUDGET_EXCEEDED: 409,
  NO_USABLE_TOOLS: 409,
  CUA_REQUIRES_MANUAL: 409,
  TOOL_NOT_ALLOWED: 403,
  // 403 越权
  SANDBOX_VIOLATION: 403,
  // 其余按 500
};

export function statusForCode(code: string): number {
  return STATUS_BY_CODE[code] ?? 500;
}

/** 错误响应：status 按错误码映射，body 与旧版逐字节一致 */
function writeError(res: any, e: unknown): void {
  const payload = toErrorPayload(e);
  writeJson(res, statusForCode(payload.code), payload);
}

/**
 * cron → 人话短语（只覆盖本面板生成的三类；自定义返回 null）
 * 用于在改执行周期时，同步目标描述里的「每 12 小时 / 每天 09:00」等措辞。
 */
function cadencePhrase(cron: string): string | null {
  const raw = String(cron || '').trim();
  if (!raw) return null;
  const parts = raw.split(/\s+/);
  if (parts.length !== 5) return null;
  const [mi, ho, dom, mon, dow] = parts;
  const num = (s: string) => /^\d+$/.test(s);
  const hm = (h: string, m: string) => `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  if (mi === '0' && /^\*\/\d+$/.test(ho) && dom === '*' && mon === '*' && dow === '*') {
    const n = Number(ho.slice(2));
    return n >= 24 ? '每天 00:00' : `每 ${n} 小时`;
  }
  if (num(mi) && num(ho) && dom === '*' && mon === '*' && dow === '*') {
    return `每天 ${hm(ho, mi)}`;
  }
  if (num(mi) && num(ho) && dom === '*' && mon === '*' && /^[0-6](,[0-6])*$/.test(dow)) {
    const days = dow.split(',').map(Number).map((d) => `周${WEEK[d]}`).join('、');
    return `每${days} ${hm(ho, mi)}`;
  }
  return null;
}

/**
 * 把目标描述里的旧节奏措辞替换成新 cron 对应的人话短语。
 * 只替换「节奏片段」，其余用户文案原样保留；匹配不到就不动（不硬塞）。
 */
export function syncCadenceInDescription(desc: string, cron: string): string {
  const text = String(desc || '');
  const phrase = cadencePhrase(cron);
  if (!phrase) return text;
  // 时间短语以数字结尾时补一个空格（"每天 00:00 查询"），否则直接接（"每 12 小时查询"）
  const withSpace = () => (/\d$/.test(phrase) ? phrase + ' ' : phrase);
  const rules: Array<[RegExp, string]> = [
    [/每过?\s*\d+\s*小时\s*/, withSpace()],
    [/每天\s*\d{1,2}:\d{2}\s*/, withSpace()],
    [/每周[^，。；\s]{0,12}\s*/, withSpace()],
  ];
  for (const [re, repl] of rules) {
    if (re.test(text)) return text.replace(re, repl);
  }
  return text;
}

function localDayKey(iso: string): string {
  try { return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' }); } catch { return String(iso).slice(0, 10); }
}
function runOutputForBrief(r: any): string {
  const steps = Array.isArray(r?.steps) ? r.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const out = steps[i]?.result?.output;
    if (steps[i]?.kind === 'llm' && typeof out === 'string' && out.trim()) return out.trim();
  }
  return String(r?.goalAssessment?.note || r?.error?.message || r?.summary || '').trim();
}
/** 简报一句话：优先目标评估的短摘要；否则用最后输出，去 Markdown 符号并只在真正过长时加省略号。 */
function briefSummaryFor(r: any): string {
  const note = String(r?.goalAssessment?.note ?? '').trim();
  const raw = note || runOutputForBrief(r);
  const flat = raw
    .replace(/\r?\n+/g, ' ')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*#+\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  const MAX = 180;
  if (flat.length <= MAX) return flat;
  return flat.slice(0, MAX - 1).replace(/[，,、；;：:\s]+$/, '') + '…';
}
async function buildDailyBrief(service: BotService, day: string) {
  const bots = await service.list();
  const lines: any[] = [];
  const items: any[] = [];
  // v0.4.0：归档列表用最近 14 天（同一批 runs 顺带聚合，不额外读盘）
  const dayAgg = new Map<string, { day: string; runs: number; ok: number; failed: number; costCny: number; needHuman: number }>();
  let runs = 0, ok = 0, failed = 0, costCny = 0, unknownRuns = 0, needHuman = 0;
  for (const b of bots) {
    let all: any[] = [];
    try { all = await service.listRuns(b.id, 500); } catch { all = []; }
    for (const r of all) {
      const k = localDayKey(r.startedAt);
      const bucket = dayAgg.get(k) ?? { day: k, runs: 0, ok: 0, failed: 0, costCny: 0, needHuman: 0 };
      bucket.runs++;
      if (r.status === 'success') bucket.ok++;
      if (r.status === 'failed' || r.status === 'budget_exceeded') bucket.failed++;
      if (typeof r.usage?.costCny === 'number') bucket.costCny += r.usage.costCny;
      if (r.status === 'failed' || r.status === 'budget_exceeded' || r.goalAssessment?.needsHuman) bucket.needHuman++;
      dayAgg.set(k, bucket);
    }
    const list = all.filter((r) => localDayKey(r.startedAt) === day);
    if (!list.length) continue;
    let bcost = 0, bunknown = 0;
    for (const r of list) {
      runs++; if (r.status === 'success') ok++; if (r.status === 'failed' || r.status === 'budget_exceeded') failed++;
      if (typeof r.usage?.costCny === 'number') bcost += r.usage.costCny; else bunknown++;
      if (r.status === 'failed' || r.status === 'budget_exceeded' || r.goalAssessment?.needsHuman) {
        needHuman++;
        items.push({ botId: b.id, botName: b.name, runId: r.id, status: r.status, message: String(r.error?.message || r.goalAssessment?.note || '需要你看一下').slice(0, 180) });
      }
    }
    costCny += bcost; unknownRuns += bunknown;
    const last = list[0];
    lines.push({ botId: b.id, bot: b.name, runs: list.length, costCny: bcost, summary: briefSummaryFor(last), runIds: list.map((r) => r.id) });
  }
  const md = ['## ' + day + ' 每日简报', '', '- 运行 ' + runs + ' 次，成功 ' + ok + ' 次，失败 ' + failed + ' 次', '- 已计价花费 ¥' + costCny.toFixed(4) + (unknownRuns ? '（另 ' + unknownRuns + ' 次费用未知，未计入）' : ''), '- 需要你处理：' + needHuman + ' 条', '', ...lines.map((l) => '- ' + l.bot + '：' + l.summary)].join('\n');
  const recent = [...dayAgg.values()].sort((a, b) => b.day.localeCompare(a.day)).slice(0, 14);
  return { day, totals: { runs, ok, failed, costCny, unknownRuns, needHuman }, bots: lines, items, markdown: md, recent };
}

export interface BotApiRoute {
  kind: 'exact';
  path: string;
  handler: (req: any, res: any) => Promise<void>;
}

/**
 * 构造全部路由。
 *
 * @param service BotService 实例
 * @param runAction 执行动作的注入点（由插件入口提供，避免 API 层依赖 Runner）
 */
/** issue #9：备用模型只接受可用 provider/model；空值/null 表示清除。 */
function normalizeModelFallback(raw: any, known: any[], primary?: { provider?: string; model?: string }): { provider: string; model: string; reasoningEffort?: 'low' | 'high' | 'max' } | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new BotError('INVALID_ARGS', 'modelFallback 需要对象或 null');
  const provider = String(raw.provider ?? '').trim();
  const model = String(raw.model ?? '').trim();
  if (!provider && !model) return undefined;
  if (!provider || !model) throw new BotError('INVALID_ARGS', '备用模型需要同时提供 provider 与 model');
  if (primary && primary.provider === provider && primary.model === model) throw new BotError('INVALID_ARGS', '备用模型不能与主模型相同');
  if (known.length > 0) {
    const hit = known.find((x) => x.provider === provider);
    if (!hit) throw new BotError('INVALID_ARGS', `备用模型 provider「${provider}」不在当前可用列表。可用：${known.map((x) => x.provider).join(', ')}`);
    if (hit.models && hit.models.length > 0 && !hit.models.includes(model)) throw new BotError('INVALID_ARGS', `备用模型 provider「${provider}」下没有「${model}」。可用：${hit.models.join(', ')}`);
  }
  const effort = raw.reasoningEffort === undefined || raw.reasoningEffort === null || raw.reasoningEffort === '' ? undefined : String(raw.reasoningEffort);
  if (effort && !['low', 'high', 'max'].includes(effort)) throw new BotError('INVALID_ARGS', '备用模型 reasoningEffort 只能是 low / high / max');
  return { provider, model, ...(effort ? { reasoningEffort: effort as 'low' | 'high' | 'max' } : {}) };
}

export function makeBotApiRoutes(
  service: BotService,
  runAction: {
    run: (
      botId: string,
      opts: { routineId?: string; dryRun: boolean; task?: string },
    ) => Promise<any>;
    rollback: (botId: string, snapshotId?: string) => Promise<any>;
    snapshot: (botId: string) => Promise<any>;
    /** 当前会话正在用的模型（新建 Bot 的默认值） */
    getSessionModel?: () => { provider: string; model: string } | undefined;
    /** 环境里可用的 provider 列表（可能异步——dsh-llm 的 listModels 返回 Promise） */
    getAvailableModels?: () =>
      | Array<{ provider: string; models?: string[] }>
      | Promise<Array<{ provider: string; models?: string[] }>>;
    /** 读设置（botId 省略时为全局） */
    getSettings?: (botId?: string) => Promise<any>;
    /** 读全局设置 */
    getGlobalSettings?: () => Promise<any>;
    /** 保存设置（clear：要恢复跟随全局的键；v0.3.9 刀 2） */
    saveSettings?: (botId: string | undefined, patch: any, clear?: string[]) => Promise<any>;
    /** 单 Bot 覆盖键清单（v0.3.9 刀 2） */
    getSettingsOverrides?: (botId?: string) => Promise<string[]>;
    /** 诊断聚合（v0.3.5 刀 2）：四层状态，只读，端点自身永远 200 */
    doctor?: () => Promise<any>;
    /** v0.4.1 实验性手动 CUA 协调器（可选宿主服务） */
    cua?: any;
    /**
     * 运行时模型兜底（issue #3）：Bot 绑定的 provider 在当前环境不存在时，
     * 解析出一个真实可用的 provider/model。返回 fallbackUsed 表示发生了切换。
     */
    resolveRunnableModel?: (bot: any) => Promise<{
      provider: string;
      model: string;
      reasoningEffort?: string;
      fallbackUsed?: boolean;
      note?: string;
    } | null>;
    /** ⭐ B1：允许的面板 Host（默认 [] = 仅本机；支持 getter 以即时生效） */
    trustedHosts?: string[] | (() => string[]);
    /** ⭐ v0.4：运行期覆盖对象（B1/B2/B3）；存在时可读可写 */
    runtimeConfig?: RuntimeOverrides;
    homeDir?: string;
    /** ⭐ v0.4：当前宿主暴露给 Bot 的工具名（用于副作用登记与 CUA 能力探测） */
    getHostTools?: () => Array<{ name: string }>;
  },
): BotApiRoute[] {
  const routes: BotApiRoute[] = [
    // ----------------------------------------------------------
    // 总览：Bot 列表 + 全局统计
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/overview`,
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          const bots = await service.list();

          // 汇总今日花费与运行数
          let todayTotal = 0;
          let runTotal = 0;
          for (const b of bots) {
            todayTotal += b.todayCostCny;
            runTotal += b.runCount;
          }

          // 心跳
          let heartbeat: any = null;
          try {
            heartbeat = await service.scheduler().heartbeatStatus();
          } catch {
            /* 调度器未就绪 */
          }

          // 最近 48h 新接手的 Bot（对话介入后让面板角标提醒用户回来看）
          const adoptCutoff = Date.now() - 48 * 3600_000;
          const recentAdoptions = bots
            .filter((b: any) => Date.parse(b.createdAt ?? '') > adoptCutoff)
            .map((b: any) => ({ id: b.id, name: b.name, createdAt: b.createdAt }));

          writeJson(res, 200, {
            ok: true,
            value: {
              bots,
              stats: {
                botCount: bots.length,
                todayCostCny: todayTotal,
                runTotal,
              },
              recentAdoptions,
              heartbeat,
            },
          });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 编辑 Bot 资料（名称 / 职责 / 附加说明）
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/bot/update`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          const body = (await readJsonBody(req)) as any;
          const botId = String(body?.botId ?? '').trim();
          if (!botId) throw new BotError('INVALID_ARGS', '缺少 botId');

          const patch: any = {};
          if (typeof body?.name === 'string') {
            const name = body.name.trim();
            if (!name) throw new BotError('INVALID_ARGS', '名称不能为空');
            patch.name = name.slice(0, 40);
          }
          if (typeof body?.role === 'string') {
            const role = body.role.trim();
            if (!role) throw new BotError('INVALID_ARGS', '职责不能为空');
            patch.role = role.slice(0, 400);
          }
          if (typeof body?.systemPromptExtra === 'string') {
            patch.systemPromptExtra = body.systemPromptExtra.slice(0, 4000);
          }
          // 执行周期（cron）属于目标，不属于 BotIdentity；一并在这里改
          let cadencePatch: string | undefined;
          if (typeof body?.cadence === 'string') {
            cadencePatch = body.cadence.trim();
            if (cadencePatch && !isValidCron(cadencePatch)) {
              throw new BotError(
                'INVALID_ARGS',
                '执行周期必须是合法的 5 段 cron，例如 0 0,12 * * *（留空表示不自动跑）',
              );
            }
            if (cadencePatch) {
              const goalForCadence = await service.getGoal(botId).catch(() => undefined);
              if (!goalForCadence) throw new BotError('INVALID_ARGS', '还没有目标，不能单独设置周期执行');
              if (goalForCadence.type !== 'standing') throw new BotError('INVALID_ARGS', '一次性目标只手动执行，不支持周期 cadence；如需周期，请先设一个「常驻守护」目标');
            }
          }
          // v0.3.8：预算从「只读展示」变成可编辑
          if (body?.budget && typeof body.budget === 'object') {
            const daily = Number(body.budget.dailyCny);
            const monthly = Number(body.budget.monthlyCny);
            if (!Number.isFinite(daily) || daily <= 0 || daily > 1000) {
              throw new BotError('INVALID_ARGS', '每日预算需在 0–1000 元之间');
            }
            if (!Number.isFinite(monthly) || monthly < daily) {
              throw new BotError('INVALID_ARGS', '每月预算不能小于每日预算');
            }
            patch.budget = {
              dailyCny: daily,
              monthlyCny: monthly,
              onExceed: body.budget.onExceed === 'downgrade' ? 'downgrade' : 'stop',
            };
          }
          // ⭐ D2 v1：CUA 授权只接受显式开关 + allowedTools 精确含 cua；默认关。
          const wantsCaps = body?.capabilities && typeof body.capabilities === 'object';
          if (typeof body?.allowComputerUse === 'boolean' || typeof body?.allowedTools !== 'undefined' || wantsCaps) {
            const cur = await service.get(botId);
            const cap: any = { ...cur.capabilities };
            if (wantsCaps) {
              if (typeof body.capabilities.allowComputerUse === 'boolean') cap.allowComputerUse = body.capabilities.allowComputerUse;
              if (Array.isArray(body.capabilities.allowedTools)) {
                cap.allowedTools = body.capabilities.allowedTools.filter((x: any) => typeof x === 'string').map((x: string) => x.trim()).filter(Boolean);
              }
            }
            if (typeof body?.allowComputerUse === 'boolean') cap.allowComputerUse = body.allowComputerUse;
            if (Array.isArray(body?.allowedTools)) {
              cap.allowedTools = body.allowedTools.filter((x: any) => typeof x === 'string').map((x: string) => x.trim()).filter(Boolean);
            }
            if (cap.allowComputerUse === true) {
              if (!Array.isArray(cap.allowedTools) || !cap.allowedTools.includes('cua')) {
                throw new BotError('INVALID_ARGS', '开启电脑操作（CUA）需 allowedTools 显式精确包含 cua');
              }
            }
            patch.capabilities = cap;
          }
          // v0.3.9 刀 3：模型并入同一 POST —— 此前资料/模型/预算要三次请求，
          // 中途失败会留下「名字改了模型没改」的脏状态。
          if (body?.model && typeof body.model === 'object') {
            const provider = String(body.model.provider ?? '').trim();
            const model = String(body.model.model ?? '').trim();
            if (!provider || !model) throw new BotError('INVALID_ARGS', '需要 model.provider 与 model.model');
            const known = (await runAction.getAvailableModels?.()) ?? [];
            if (known.length > 0) {
              const hit = known.find((x) => x.provider === provider);
              if (!hit) throw new BotError('INVALID_ARGS', `当前环境没有 provider「${provider}」。可用：` + known.map((x) => x.provider).join(', '));
              if (hit.models && hit.models.length > 0 && !hit.models.includes(model)) throw new BotError('INVALID_ARGS', `provider「${provider}」下没有模型「${model}」。可用：` + hit.models.join(', '));
            }
            const cur = await service.get(botId);
            patch.model = { provider, model, reasoningEffort: body.model.reasoningEffort ?? cur.model?.reasoningEffort ?? 'high' };
          }

          // issue #9：可选备用模型；null/空对象清除，不传保持原值。
          if (body && Object.prototype.hasOwnProperty.call(body, 'modelFallback')) {
            const curForFallback = await service.get(botId);
            const knownForFallback = (await runAction.getAvailableModels?.()) ?? [];
            patch.modelFallback = normalizeModelFallback(body.modelFallback, knownForFallback, patch.model ?? curForFallback.model);
          }

          if (Object.keys(patch).length === 0 && cadencePatch === undefined) {
            throw new BotError('INVALID_ARGS', '没有可更新的字段');
          }
          const next = await service.update(botId, patch);
          if (cadencePatch !== undefined) {
            const goal = await service.getGoal(botId);
            if (goal) {
              await service.saveGoal(botId, {
                ...goal,
                // 描述里的节奏措辞也一起改，避免面板上出现「24 小时」+「每过 12 小时」并存
                description: cadencePatch
                  ? syncCadenceInDescription(goal.description, cadencePatch)
                  : goal.description,
                cadence: cadencePatch || undefined,
                updatedAt: new Date().toISOString(),
              });
            }
          }
          writeJson(res, 200, { ok: true, value: next });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 例行流程（v0.3.8）
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/routines`,
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          const url = new URL(req.url ?? '/', 'http://x');
          const botId = url.searchParams.get('botId');
          const routineId = url.searchParams.get('routineId');
          if (!botId) {
            writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
            return;
          }
          if (routineId) {
            const routine = await service.getRoutine(botId, routineId);
            writeJson(res, 200, {
              ok: true,
              value: { routine, yaml: stringifyYaml(routine) },
            });
            return;
          }
          writeJson(res, 200, { ok: true, value: { routines: await service.listRoutines(botId) } });
        } catch (e) {
          writeError(res, e);
        }
      },
    },
    {
      kind: 'exact',
      path: `${API_PREFIX}/routines/save`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          const body = (await readJsonBody(req)) as any;
          const botId = String(body?.botId ?? '').trim();
          const yaml = String(body?.yaml ?? '').trim();
          if (!botId) throw new BotError('INVALID_ARGS', '缺少 botId');
          if (!yaml) throw new BotError('INVALID_ARGS', '流程内容不能为空');
          if (yaml.length > 200_000) throw new BotError('INVALID_ARGS', '流程内容过大（上限 200KB）');
          const routine = validateRoutine(parseYaml(yaml));
          await service.saveRoutine(botId, routine);
          writeJson(res, 200, { ok: true, value: { id: routine.metadata.id } });
        } catch (e) {
          writeError(res, e);
        }
      },
    },
    {
      kind: 'exact',
      path: `${API_PREFIX}/routines/remove`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          const body = (await readJsonBody(req)) as any;
          const botId = String(body?.botId ?? '').trim();
          const routineId = String(body?.routineId ?? '').trim();
          if (!botId || !routineId) throw new BotError('INVALID_ARGS', '需要 botId / routineId');
          await service.removeRoutine(botId, routineId);
          writeJson(res, 200, { ok: true, value: { removed: routineId } });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 单个 Bot 详情
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/bot`,
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          const url = new URL(req.url ?? '/', 'http://x');
          const botId = url.searchParams.get('botId');
          if (!botId) {
            writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
            return;
          }

          const bot = await service.get(botId);
          const semantic = await service.getSemantic(botId);
          const memories = await service.listMemories(botId);
          const runs = await service.listRuns(botId, 10);
          const routines = await service.listRoutines(botId);
          const snaps = await service.listSnapshots(botId);
          const usage = await service.snapshotUsage(botId);
          const today = await service.spentToday(botId);
          const month = await service.spentThisMonth(botId);
          const goal = await service.getGoal(botId);
          const proposals = await service.listProposals(botId);
          const archives = await service.listGoalArchives(botId);
          const spend = await service.spendBreakdown(botId, 'day');

          writeJson(res, 200, {
            ok: true,
            value: {
              bot,
              semantic,
              memories,
              runs,
              routines,
              goal,
              proposals,
              archives,
              spend,
              snapshots: snaps.slice(0, 20),
              snapshotUsage: usage,
              budget: {
                today,
                month,
                dailyLimit: bot.budget.dailyCny,
                monthlyLimit: bot.budget.monthlyCny,
              },
            },
          });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 演习
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/dry-run`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        try {
          // v0.4.6 P0-A：CUA-only Bot 的通用通道是零工具空转；演习也不会调用桌面操作，
          // 直接明确拒绝并指路，而不是跑一轮假成功。
          const bot = await service.get(String(body.botId));
          if (isCuaOnlyBot(bot)) {
            writeJson(res, 409, {
              ok: false,
              code: 'CUA_REQUIRES_MANUAL',
              message:
                '这个 Bot 只授权了电脑操作（CUA），不能用通用的「先看看」演习：' +
                '演习不会调用桌面操作，通用 runner 也没有可用工具。' +
                '请改用「电脑操作」卡片的「用电脑操作执行…」→「确认并打开会话」手动发起真实运行。',
            });
            return;
          }
          const record = await runAction.run(body.botId, {
            routineId: body.routineId,
            dryRun: true,
          });
          writeJson(res, 200, { ok: true, value: record });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 真实执行（必须 confirm）
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/run`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        if (body.confirm !== true) {
          writeJson(res, 400, {
            ok: false,
            code: 'CONFIRM_REQUIRED',
            message: '真实执行必须显式传 confirm: true',
          });
          return;
        }

        // ⭐ 执行前自检
        //
        //    问题：模型不可用 / 预算不够 / 没有目标时，
        //    用户点「执行」会跑一轮然后拿到 EMPTY_OUTPUT，
        //    既浪费时间又看不出原因。
        //    这里把三类前置条件都查一遍，一次性说清。
        // 自动化模型切换的说明文案（issue #3）；executedRun 用于在响应里回传。
        let autoSwitched = '';
        let autoSwitchInfo: { from: string; to: string; note: string } | null = null;
        // v0.4.6 P0-A：只授权 CUA 的 Bot 不能走通用「执行 / 重跑」——通用 runner 取不到
        // cua_run_code，会零工具空转并被误记成功。明确阻断并指路「电脑操作」卡片。
        // 放在模型自检之前，避免为了一个必然不走的通道去改绑定。
        try {
          const cuaOnlyBot = await service.get(String(body.botId));
          if (isCuaOnlyBot(cuaOnlyBot)) {
            writeJson(res, 409, {
              ok: false,
              code: 'CUA_REQUIRES_MANUAL',
              message:
                '这个 Bot 只授权了电脑操作（CUA），不能用通用的「执行 / 重跑」：' +
                '通用 runner 看不到 CUA 工具，会零工具空转。' +
                '请到「电脑操作」卡片点「用电脑操作执行…」→「确认并打开会话」手动发起真实运行。',
            });
            return;
          }
        } catch {
          /* Bot 不存在等错误交给后续 runAction 报 */
        }
        try {
          const problems: string[] = [];

          const bot = await service.get(String(body.botId));
          const known = (await runAction.getAvailableModels?.()) ?? [];
          // ⭐ 模型不存在时不再直接 400（issue #3）：
          //    新建 Bot 默认 provider「deepseek」在多数环境并不存在，
          //    用户点「执行」只看到一条「执行前检查未通过」，必须手动改模型才能跑。
          //    这里改为「自动切换到真实可用的模型并告知用户」，与运行时兜底
          //    resolveRunnableModel 同一套逻辑；只有确实切不出来时才报错。
          if (known.length > 0) {
            const hit = known.find((p) => p.provider === bot.model.provider);
            const modelMissing =
              !!hit &&
              !!hit.models &&
              hit.models.length > 0 &&
              !hit.models.includes(bot.model.model);
            if (!hit || modelMissing) {
              const want =
                `模型「${bot.model.provider}/${bot.model.model}」在当前环境不存在`;
              let moved: any = null;
              try {
                moved = (await runAction.resolveRunnableModel?.(bot)) ?? null;
              } catch {
                moved = null;
              }
              if (moved?.provider) {
                const before = bot.model;
                bot.model = {
                  ...bot.model,
                  provider: moved.provider,
                  model: moved.model,
                  reasoningEffort: moved.reasoningEffort ?? bot.model.reasoningEffort,
                };
                // 落盘，避免下次执行又要再切一次（也让人在面板上看到真实绑定）
                try {
                  await service.update(bot.id, { model: bot.model } as any);
                } catch {
                  /* 写失败不阻断本次执行 */
                }
                autoSwitched =
                  `${want}，已自动切换到「${moved.provider}/${moved.model}」` +
                  `（原「${before.provider}/${before.model}」）。` +
                  '如需固定模型，请在面板里重新绑定。';
                autoSwitchInfo = {
                  from: `${before.provider}/${before.model}`,
                  to: `${moved.provider}/${moved.model}`,
                  note: autoSwitched,
                };
              } else {
                problems.push(
                  `${want}（可用：${known.map((p) => p.provider).join(', ')}）`,
                );
              }
            }
          }

          if (problems.length > 0) {
            writeJson(res, 400, {
              ok: false,
              code: 'PRECHECK_FAILED',
              message: '执行前检查未通过：\n· ' + problems.join('\n· '),
            });
            return;
          }
        } catch (e) {
          // 自检本身失败不阻断执行（例如拿不到 provider 列表）
        }

        try {
          const record = await runAction.run(body.botId, {
            routineId: body.routineId,
            dryRun: false,
            task: body.task,
          });
          // v0.4.6 P0-A：自动换模型不仅是响应里的瞬态 notice，还要写进运行记录供事后审计。
          if (autoSwitchInfo && record && typeof record === 'object' && (record as any).id) {
            try {
              (record as any).modelSwitch = {
                from: autoSwitchInfo.from,
                to: autoSwitchInfo.to,
                reason: 'bound_model_unavailable',
                note: autoSwitchInfo.note,
                at: new Date().toISOString(),
              };
              const firstStep = Array.isArray((record as any).steps) ? (record as any).steps[0] : undefined;
              if (firstStep && firstStep.args && typeof firstStep.args === 'object') {
                firstStep.args.modelSwitch = autoSwitchInfo.note;
              }
              await service.saveRun(record as any);
            } catch {
              /* 审计落盘失败不影响本次结果返回 */
            }
          }
          // autoSwitched 非空表示执行前自动换过模型，让 UI 能把这件事告诉用户，
          // 而不是默默改了绑定（issue #3）。
          writeJson(res, 200, {
            ok: true,
            value: record,
            ...(autoSwitched ? { notice: autoSwitched } : {}),
          });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 回滚
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/rollback`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        if (body.confirm !== true) {
          writeJson(res, 400, {
            ok: false,
            code: 'CONFIRM_REQUIRED',
            message: '回滚会覆盖工作区文件，必须显式传 confirm: true',
          });
          return;
        }
        try {
          const result = await runAction.rollback(body.botId, body.snapshotId);
          writeJson(res, 200, { ok: true, value: result });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 手动快照
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/snapshot`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        try {
          const result = await runAction.snapshot(body.botId);
          writeJson(res, 200, { ok: true, value: result });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 目标：接受 / 忽略接续候选
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/goal/accept`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        try {
          const result = await actOnGoal(service, body.botId, 'accept', body);
          writeJson(res, 200, { ok: true, value: result });
        } catch (e) {
          writeError(res, e);
        }
      },
    },
    {
      kind: 'exact',
      path: `${API_PREFIX}/goal/dismiss`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        try {
          const result = await actOnGoal(service, body.botId, 'dismiss', body);
          writeJson(res, 200, { ok: true, value: result });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 目标：确认达成 / 驳回（必须 confirm）
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/goal/confirm`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        if (body.confirm !== true) {
          writeJson(res, 400, {
            ok: false,
            code: 'CONFIRM_REQUIRED',
            message: '确认达成会归档目标，必须显式传 confirm: true',
          });
          return;
        }
        try {
          const result = await actOnGoal(service, body.botId, 'confirm', body);
          writeJson(res, 200, { ok: true, value: result });
        } catch (e) {
          writeError(res, e);
        }
      },
    },
    {
      kind: 'exact',
      path: `${API_PREFIX}/goal/reject`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        try {
          const result = await actOnGoal(service, body.botId, 'reject', body);
          writeJson(res, 200, { ok: true, value: result });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 目标：设定 / 放弃
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/goal/set`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        try {
          const result = await actOnGoal(service, body.botId, 'set', body);
          writeJson(res, 200, { ok: true, value: result });
        } catch (e) {
          writeError(res, e);
        }
      },
    },
    {
      kind: 'exact',
      path: `${API_PREFIX}/goal/abandon`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        if (body.confirm !== true) {
          writeJson(res, 400, {
            ok: false,
            code: 'CONFIRM_REQUIRED',
            message: '放弃目标会归档，必须显式传 confirm: true',
          });
          return;
        }
        try {
          const result = await actOnGoal(service, body.botId, 'abandon', body);
          writeJson(res, 200, { ok: true, value: result });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 目标史（全量，不设上限）
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/goals`,
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          const url = new URL(req.url ?? '/', 'http://x');
          const botId = url.searchParams.get('botId');
          if (!botId) {
            writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
            return;
          }
          writeJson(res, 200, {
            ok: true,
            value: { archives: await service.listGoalArchives(botId) },
          });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // Bot：创建 / 删除
    //
    // 面板不能只做"展示"——用户不可能每次都切到对话框里建 Bot。
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/bot/create`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.name || !body?.role) {
          writeJson(res, 400, {
            ok: false,
            code: 'INVALID_ARGS',
            message: '需要 name 与 role',
          });
          return;
        }
        try {
          // v0.4.0 融合新建窗（真实创建）：名称/职责之外可一次选模型、预算、目标类型与节奏。
          const name = String(body.name).trim();
          const role = String(body.role).trim();
          const cadence = body.cadence ? String(body.cadence).trim() : '';
          const goalType = body.goalType === 'standing' ? 'standing' : 'one-shot';
          if (cadence && !isValidCron(cadence)) throw new BotError('INVALID_ARGS', '执行周期不是合法 5 段 cron');
          if (cadence && goalType !== 'standing') throw new BotError('INVALID_ARGS', '一次性目标不支持周期执行；需要每天/每周等周期，请把目标类型设为「常驻守护」');
          if (cadence && !body.goal) throw new BotError('INVALID_ARGS', '没有目标时不能单独设置周期执行');

          let budget: any;
          if (body.budget && typeof body.budget === 'object') {
            const daily = Number(body.budget.dailyCny);
            const monthly = body.budget.monthlyCny === undefined ? Math.max(100, daily) : Number(body.budget.monthlyCny);
            if (!Number.isFinite(daily) || daily <= 0 || daily > 1000) throw new BotError('INVALID_ARGS', '每日预算需大于 0 且不超过 1000 元');
            if (!Number.isFinite(monthly) || monthly < daily || monthly > 10000) throw new BotError('INVALID_ARGS', '每月预算需不小于每日预算且不超过 10000 元');
            budget = { dailyCny: daily, monthlyCny: monthly, onExceed: body.budget.onExceed === 'downgrade' ? 'downgrade' : 'stop' };
          }

          let model: any;
          if (body.model && typeof body.model === 'object' && (body.model.provider || body.model.model)) {
            const provider = String(body.model.provider ?? '');
            const modelName = String(body.model.model ?? '');
            if (!provider || !modelName) throw new BotError('INVALID_ARGS', '选择模型需要同时提供 provider 与 model');
            const known = (await runAction.getAvailableModels?.()) ?? [];
            if (known.length > 0) {
              const hit = known.find((x) => x.provider === provider);
              if (!hit) throw new BotError('INVALID_ARGS', `当前环境没有 provider「${provider}」`);
              if (hit.models && hit.models.length > 0 && !hit.models.includes(modelName)) throw new BotError('INVALID_ARGS', `provider「${provider}」下没有模型「${modelName}」。可用：${hit.models.join(', ')}`);
            }
            model = { provider, model: modelName, ...(body.model.reasoningEffort ? { reasoningEffort: String(body.model.reasoningEffort) } : {}) };
          }

          let bot = await service.create({ name, role, ...(budget ? { budget } : {}), ...(model ? { model } : {}) });

          // 兼容只读技能配方：可带 allowedTools（CUA 永不随普通创建启用）
          const allowedTools = Array.isArray(body.allowedTools)
            ? body.allowedTools.filter((x: any) => typeof x === 'string' && x !== 'cua' && x !== 'cua_run_code' && !x.startsWith('cua_')).map((x: string) => x.trim()).filter(Boolean)
            : [];
          if (allowedTools.length) bot = await service.update(bot.id, { capabilities: { ...bot.capabilities, allowedTools, allowComputerUse: false } });

          // 允许建 Bot 时顺手设目标——这才是"一步到位"的体验
          if (body.goal) {
            const goal = createGoal(
              `goal_${Math.random().toString(16).slice(2, 10)}`,
              {
                description: String(body.goal),
                type: goalType,
                cadence: goalType === 'standing' ? (cadence || undefined) : undefined,
              },
              new Date().toISOString(),
            );
            await service.saveGoal(bot.id, goal);
          }

          writeJson(res, 200, { ok: true, value: bot });
        } catch (e) {
          writeError(res, e);
        }
      },
    },
    {
      kind: 'exact',
      path: `${API_PREFIX}/bot/delete`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        if (body.confirm !== true) {
          writeJson(res, 400, {
            ok: false,
            code: 'CONFIRM_REQUIRED',
            message: '删除 Bot 会连同工作区、记忆、目标、快照一起删除，必须显式传 confirm: true',
          });
          return;
        }
        try {
          await service.remove(String(body.botId));
          writeJson(res, 200, { ok: true, value: { deleted: true } });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 可用模型 / 修改 Bot 的模型绑定
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/models`,
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          writeJson(res, 200, {
            ok: true,
            value: {
              // 建 Bot 时会用的默认值（跟随当前会话）
              current: runAction.getSessionModel?.() ?? null,
              // 可用列表（拿不到就为空，前端退化成手填）
              available: (await runAction.getAvailableModels?.()) ?? [],
            },
          });
        } catch (e) {
          writeError(res, e);
        }
      },
    },
    {
      kind: 'exact',
      path: `${API_PREFIX}/bot/model`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId || !body?.provider || !body?.model) {
          writeJson(res, 400, {
            ok: false,
            code: 'INVALID_ARGS',
            message: '需要 botId / provider / model',
          });
          return;
        }
        try {
          const bot = await service.get(String(body.botId));
          const provider = String(body.provider);
          const model = String(body.model);

          // ⭐ 前置校验：这个 provider 真的存在吗？
          //
          //    如果不校验，用户填错一个名字，要到「执行」时才失败，
          //    而且是 EMPTY_OUTPUT 这种看不出原因的错误。
          //    失败必须在用户改配置的那一刻就暴露。
          const known = (await runAction.getAvailableModels?.()) ?? [];
          if (known.length > 0) {
            const hit = known.find((p) => p.provider === provider);
            if (!hit) {
              throw new BotError(
                'INVALID_ARGS',
                `当前环境没有 provider「${provider}」。可用的是：` +
                  known.map((p) => p.provider).join(', ') +
                  `。填错会导致执行时拿不到模型。`,
              );
            }
            if (hit.models && hit.models.length > 0 && !hit.models.includes(model)) {
              throw new BotError(
                'INVALID_ARGS',
                `provider「${provider}」下没有模型「${model}」。` +
                  `可用：${hit.models.join(', ')}`,
              );
            }
          }

          const next = await service.update(String(body.botId), {
            model: {
              ...bot.model,
              provider,
              model,
              reasoningEffort: body.reasoningEffort ?? bot.model.reasoningEffort,
            },
          });
          writeJson(res, 200, { ok: true, value: next });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 设置（全局 / 单 Bot）
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/settings`,
      handler: async (req, res) => {
        try {
          if (req.method === 'GET') {
            const url = new URL(req.url ?? '/', 'http://x');
            const botId = url.searchParams.get('botId') ?? undefined;
            const [effective, global, overrides] = await Promise.all([
              runAction.getSettings?.(botId),
              runAction.getGlobalSettings?.(),
              runAction.getSettingsOverrides?.(botId),
            ]);
            writeJson(res, 200, {
              ok: true,
              value: {
                effective: effective ?? null,
                global: global ?? null,
                /** 该 Bot 覆盖过的键；其余跟随全局（v0.3.9 刀 2） */
                overrides: overrides ?? [],
              },
            });
            return;
          }
          if (req.method !== 'POST') {
            writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
            return;
          }
          const body = (await readJsonBody(req)) as any;
          const target = body?.botId ? String(body.botId) : undefined;
          // clear：显式「恢复跟随全局」——按键删除单 Bot 覆盖
          const clear = Array.isArray(body?.clear)
            ? body.clear.map((k: unknown) => String(k))
            : [];
          const result = await runAction.saveSettings?.(
            target,
            body?.settings ?? {},
            clear,
          );
          writeJson(res, 200, { ok: true, value: result ?? null });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // 最近运行列表（设置页「最近运行」用）
    //
    // 为什么不直接用 GET /bot：那个接口带 semantic/routines/snapshots 等
    // 重负载，设置页只想要一份轻量的最近运行清单 + 每轮的模型与花费。
    // 免费与否由 usage.costKind 区分（exact=付费 / free=免费 / unknown=无价目）。
    {
      kind: 'exact',
      path: `${API_PREFIX}/runs/list`,
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          const url = new URL(req.url ?? '/', 'http://x');
          const botId = url.searchParams.get('botId');
          const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 30, 1), 100);
          if (!botId) {
            writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
            return;
          }
          const bot = await service.get(botId);
          const runs = await service.listRuns(botId, limit);
          // ⭐ R4（v0.3.1）：运行健康分——近 N 轮的成功率/费用/失败分布，
          //    用户一眼判断「这个 Bot 现在靠谱吗」。
          const recent = runs.slice(0, 10);
          const ok = recent.filter((r: any) => r.status === 'success').length;
          const failedRuns = recent.filter((r: any) => r.status === 'failed');
          const costSum = recent.reduce((s: number, r: any) => s + (Number(r.usage?.costCny) || 0), 0);
          const retryCount = recent.filter((r: any) =>
            (r.steps ?? []).some((s: any) => s.name === 'retry'),
          ).length;
          const health = {
            sample: recent.length,
            successRate: recent.length ? ok / recent.length : null,
            failuresByCode: failedRuns.reduce((m: Record<string, number>, r: any) => {
              const code = r.error?.code ?? 'UNKNOWN';
              m[code] = (m[code] ?? 0) + 1;
              return m;
            }, {}),
            avgCostCny: recent.length ? costSum / recent.length : null,
            retryUsed: retryCount,
          };
          // 每轮补上当轮使用的模型（runs 记录本身不存，取 identity 当前值 +
          // 运行记录的 modelFallback 提示，足以回答"这次是谁在跑"）
          writeJson(res, 200, {
            ok: true,
            value: {
              bot: { id: bot.id, name: bot.name, model: bot.model },
              health,
              runs: runs.map((r: any) => ({
                id: r.id,
                trigger: r.trigger,
                startedAt: r.startedAt,
                endedAt: r.endedAt,
                dryRun: r.dryRun,
                status: r.status,
                error: r.error,
                usage: r.usage,
                modelFallback: r.steps?.[0]?.args?.modelFallback,
                modelSwitch: r.modelSwitch?.note,
                goalAssessment: r.goalAssessment,
                outputPreview:
                  typeof r.steps?.[0]?.result?.output === 'string'
                    ? r.steps[0].result.output.slice(0, 50_000)
                    : undefined,
                stepCount: r.steps?.length ?? 0,
                dryRunPreviews: r.dryRunPreviews ?? [],
                steps: (r.steps ?? []).map((s: any) => ({ kind: s.kind, name: s.name })),
                toolSteps: (r.steps ?? [])
                  .filter((s: any) => s.kind === 'tool')
                  .map((s: any) => ({ name: s.name, durationMs: s.durationMs, blocked: !!s.blocked, error: s.error })),
              })),
            },
          });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 运行记录管理（设置页用：删除 / 清空）
    // ----------------------------------------------------------
    // ----------------------------------------------------------
    // 聚合运行列表（v0.3.9 刀 3）
    //
    // 为什么需要它：运行记录页此前是「每个 Bot 一个 /runs/list」的 N+1 请求，
    // 10 个 Bot 就是 10 次往返；这里一次返回全部 Bot 的近 N 轮 + 每 Bot 健康分。
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/runs/aggregate`,
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        try {
          const url = new URL(req.url ?? '/', 'http://x');
          // ⭐ v0.3.13：`limit` 的语义曾被混用 —— 既当「每个 Bot 取几条」，
          //    又当「整个列表的总条数」。前端写死 limit=20，于是磁盘上有 50 条
          //    历史记录时，面板永远只能看到最近 20 条，更早的再也翻不到
          //    （分页页数也是按这 20 条算的，所以「第 2 页」其实也不完整）。
          //    现在：limit 只限「每 Bot 取几条」，真实总数另用 total 返回。
          const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 500, 1), 2000);
          const botsAll = await service.list();
          const onlyBot = String(url.searchParams.get('botId') || '');
          const bots = onlyBot ? botsAll.filter((b) => b.id === onlyBot) : botsAll;
          const runs: any[] = [];
          const byBot: Record<
            string,
            { botName: string; sample: number; successRate: number; total: number }
          > = {};
          let grandTotal = 0;
          for (const b of bots) {
            // 先取「上限条」算健康分，再单独取一次总数——listRuns 的 limit 只截断
            // 不计数，所以用 Number.MAX_SAFE_INTEGER 是最省事的真实计数方式。
            const list = await service.listRuns(b.id, limit);
            const allOfBot = await service.listRuns(b.id, Number.MAX_SAFE_INTEGER);
            const totalOfBot = allOfBot.length;
            grandTotal += totalOfBot;
            const sample = allOfBot.length;
            const ok = list.filter((r) => r.status === 'success').length;
            byBot[b.id] = {
              botName: b.name,
              sample,
              successRate: sample ? ok / sample : 0,
              total: totalOfBot,
            };
            for (const r of list) {
              // ⭐ v0.3.12 修复：这里原本只回传 { kind, name }，把 result 整个丢掉了。
              //   运行详情弹窗的「运行输出」正是从 steps[].result.output 推导的
              //   （runs/list 有 outputPreview，aggregate 没有），于是从设置页打开
              //   每条记录，「运行输出」都是空的 —— 数据在磁盘上，只是没被送出来。
              const outOf = (s: any): string | undefined => {
                const v = (s?.result as any)?.output;
                return typeof v === 'string' ? v : undefined;
              };
              const steps = (r.steps ?? []) as any[];
              // 优先 steps[0]（单步任务把输出写在这里），否则取最后一个有输出的 llm 步骤
              let rawOut = outOf(steps[0]);
              if (rawOut === undefined) {
                for (let i = steps.length - 1; i >= 0; i--) {
                  if (steps[i]?.kind !== 'llm') continue;
                  const v = outOf(steps[i]);
                  if (v !== undefined) {
                    rawOut = v;
                    break;
                  }
                }
              }
              const outputPreview = rawOut === undefined ? undefined : rawOut.slice(0, 50_000);
              runs.push({
                id: r.id,
                botId: b.id,
                botName: b.name,
                goalId: r.goalId,
                goalEffect: r.goalEffect,
                goalAssessment: r.goalAssessment,
                snapshotId: r.snapshotId,
                snapshotIdAfter: r.snapshotIdAfter,
                modelFallback: (r as any).steps?.[0]?.args?.modelFallback,
                modelSwitch: r.modelSwitch?.note,
                status: r.status,
                trigger: r.trigger,
                startedAt: r.startedAt,
                endedAt: r.endedAt,
                dryRun: r.dryRun,
                error: r.error,
                usage: r.usage,
                outputPreview,
                dryRunPreviews: r.dryRunPreviews ?? [],
                steps: steps.map((s: any) => {
                  const out = outOf(s);
                  const toolText = s.kind === 'tool'
                    ? (typeof s.result === 'string' ? s.result : (typeof s.result?.output === 'string' ? s.result.output : undefined))
                    : undefined;
                  return {
                    kind: s.kind,
                    name: s.name,
                    durationMs: s.durationMs,
                    blocked: s.blocked,
                    error: s.error,
                    // P1：展开工具步骤要能看到调用参数与结果预览（原始 result 可能是大段输出，服务端截到 4000 字）。
                    ...(s.kind === 'tool' && s.args !== undefined ? { args: s.args } : {}),
                    ...(s.kind === 'tool' && toolText !== undefined
                      ? { resultPreview: toolText.slice(0, 4000), resultLength: toolText.length }
                      : {}),
                    // 只带 llm 步骤的 output：工具步骤的 result 可能有几 MB 的 diff
                    ...(s.kind === 'llm' && out !== undefined
                      ? { result: { output: out.slice(0, 50_000) } }
                      : {}),
                  };
                }),
              });
            }
          }
          runs.sort((a, b) => String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? '')));
          // ⭐ v0.4.0：每日简报的「查看这一天的运行」用 day 过滤（Asia/Shanghai 日界）
          const dayFilter = String(url.searchParams.get('day') || '');
          const dayValid = /^\d{4}-\d{2}-\d{2}$/.test(dayFilter);
          const runsInScope = dayValid ? runs.filter((r) => localDayKey(String(r.startedAt ?? '')) === dayFilter) : runs;
          // ⭐ v0.4.0：真正的服务端分页（page / pageSize）。
          //   旧接口把「每 Bot 取多少」当分页，导致 UI 只能拉长列表；
          //   现在显式传 pageSize 时只回传当页，total 仍是磁盘真实总数。
          const pageSizeRaw = Number(url.searchParams.get('pageSize'));
          const pageSize = Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? Math.min(Math.floor(pageSizeRaw), 100) : 0;
          const totalPages = pageSize ? Math.max(1, Math.ceil(runsInScope.length / pageSize)) : 1;
          const pageRaw = Number(url.searchParams.get('page'));
          const page = pageSize ? Math.min(Math.max(Number.isFinite(pageRaw) && pageRaw > 0 ? Math.floor(pageRaw) : 1, 1), totalPages) : 1;
          const allRuns = runsInScope.slice();
          const pageRuns = pageSize ? allRuns.slice((page - 1) * pageSize, page * pageSize) : allRuns;
          const returned = allRuns.length;
          const success = allRuns.filter((r) => r.status === 'success').length;
          writeJson(res, 200, {
            ok: true,
            value: {
              runs: pageRuns,
              page: pageSize ? page : undefined,
              pageSize: pageSize || undefined,
              pages: pageSize ? totalPages : undefined,
              pageTotal: pageSize ? allRuns.length : undefined,
              byBot,
              // ⭐ total = 磁盘上的真实总条数；returned = 本次实际回传的条数。
              //    前端据此显示「共 N 条」，并在 N > returned 时提供「加载更多」，
              //    而不是像旧版那样把 20 当成总数、让更早的记录永远翻不到。
              total: dayValid ? allRuns.length : grandTotal,
              day: dayValid ? dayFilter : undefined,
              returned: pageSize ? Math.min(pageSize, Math.max(0, allRuns.length - (page - 1) * pageSize)) : returned,
              loaded: returned,
              limit,
              truncated: grandTotal > returned,
              health: {
                sample: returned,
                successRate: returned ? success / returned : 0,
              },
              botCount: bots.length,
            },
          });
        } catch (e) {
          writeError(res, e);
        }
      },
    },



    // ---------- 记忆维护（issue #7 问题 3） ----------
    // 背景：面板只展示 semantic.json 里的 facts/preferences，且这两项会被注入
    // 系统提示；但此前**没有任何写入入口** —— bot_memory_add 工具写的是
    // memory.jsonl（情节记忆），两者是不同的文件。于是用户想说「这事处理过了，
    // 别再提醒」时，记忆功能派不上用场，只能塞进「附加说明」。
    {
      kind: 'exact',
      path: `${API_PREFIX}/memory/update`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        const botId = String(body?.botId ?? '');
        if (!botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        // op: add | update | remove
        const op = String(body?.op ?? 'add');
        // kind: fact | preference
        const kind = String(body?.kind ?? 'fact');
        if (kind !== 'fact' && kind !== 'preference') {
          writeJson(res, 400, {
            ok: false,
            code: 'INVALID_ARGS',
            message: 'kind 必须是 fact 或 preference',
          });
          return;
        }
        if (!['add', 'update', 'remove'].includes(op)) {
          writeJson(res, 400, {
            ok: false,
            code: 'INVALID_ARGS',
            message: 'op 必须是 add / update / remove',
          });
          return;
        }
        const text = typeof body?.text === 'string' ? body.text.trim() : '';
        if (op !== 'remove' && !text) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 text' });
          return;
        }
        try {
          const semantic = await service.getSemantic(botId);
          const key = kind === 'preference' ? 'preferences' : 'facts';
          const arr = [...((semantic as any)[key] ?? [])] as string[];
          const index = Number(body?.index);

          if (op === 'add') {
            if (arr.some((x) => x === text)) {
              writeJson(res, 200, { ok: true, value: { semantic, unchanged: true } });
              return;
            }
            arr.push(text);
          } else {
            if (!Number.isInteger(index) || index < 0 || index >= arr.length) {
              writeJson(res, 400, {
                ok: false,
                code: 'INVALID_ARGS',
                message: `index 越界（当前 ${arr.length} 条）`,
              });
              return;
            }
            if (op === 'update') arr[index] = text;
            else arr.splice(index, 1);
          }

          // facts 保留最近 50 条，与 addFact 的上限保持一致，避免人工添加把提示撑爆
          const next = {
            ...semantic,
            [key]: key === 'facts' ? arr.slice(-50) : arr,
          };
          await service.setSemantic(botId, next as any);
          writeJson(res, 200, { ok: true, value: { semantic: next } });
        } catch (e) {
          writeError(res, e);
        }
      },
    },
    {
      kind: 'exact',
      path: `${API_PREFIX}/runs/clear`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        if (body.confirm !== true) {
          writeJson(res, 400, {
            ok: false,
            code: 'CONFIRM_REQUIRED',
            message: '清空运行记录不可恢复，必须显式传 confirm: true',
          });
          return;
        }
        try {
          const removed = await service.clearRuns(String(body.botId));
          writeJson(res, 200, { ok: true, value: { removed } });
        } catch (e) {
          writeError(res, e);
        }
      },
    },
    {
      kind: 'exact',
      path: `${API_PREFIX}/runs/delete`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId || !body?.runId) {
          writeJson(res, 400, {
            ok: false,
            code: 'INVALID_ARGS',
            message: '需要 botId 与 runId',
          });
          return;
        }
        // v0.4.2：单条删除同样要求显式确认；runId 只做精确文件匹配，不拼路径。
        if (body.confirm !== true) {
          writeJson(res, 400, {
            ok: false,
            code: 'CONFIRM_REQUIRED',
            message: '删除运行记录不可恢复，必须显式传 confirm: true',
          });
          return;
        }
        const runId = String(body.runId);
        if (!/^[A-Za-z0-9_-]{1,120}$/.test(runId)) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: 'runId 格式不合法' });
          return;
        }
        try {
          const okDel = await service.deleteRun(String(body.botId), runId);
          writeJson(res, 200, { ok: true, value: { deleted: okDel, runId } });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 目标：解除阻塞
    //
    // 「卡住了」必须能处理，否则用户只能看着一个红框。
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/goal/unblock`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        try {
          const goal = await service.getGoal(String(body.botId));
          if (!goal) throw new BotError('GOAL_NOT_FOUND', '没有目标');
          if (goal.status !== 'blocked' && goal.status !== 'awaiting_review') {
            throw new BotError(
              'GOAL_INVALID_TRANSITION',
              `当前状态是 ${goal.status}，不是卡住 / 待你查看，无需解除`,
            );
          }
          const note = String(body.note ?? '').trim();
          const wasReview = goal.status === 'awaiting_review';
          const next = transitionGoal(goal, 'active', 'human', new Date().toISOString(), {
            progress: note ? (wasReview ? `已查看：${note}` : `已解除阻塞：${note}`) : (wasReview ? '已查看，继续巡检' : '已解除阻塞，继续执行'),
            needsHuman: false,
          });
          await service.saveGoal(String(body.botId), next);
          writeJson(res, 200, { ok: true, value: next });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 目标：放弃（卡住时也可以直接放弃并归档）
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/goal/giveup`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        if (!body?.botId) {
          writeJson(res, 400, { ok: false, code: 'INVALID_ARGS', message: '缺少 botId' });
          return;
        }
        try {
          const goal = await service.getGoal(String(body.botId));
          if (!goal) throw new BotError('GOAL_NOT_FOUND', '没有目标');

          const note = String(body.note ?? '').trim() || '人判断无法继续，放弃';
          const done = transitionGoal(goal, 'abandoned', 'human', new Date().toISOString(), {
            progress: note,
          });
          const archive = await archiveGoalFor(service, String(body.botId), done, note);
          writeJson(res, 200, { ok: true, value: { goal: done, archive } });
        } catch (e) {
          writeError(res, e);
        }
      },
    },

    // ----------------------------------------------------------
    // 健康检查（client 用来判断 host 端是否就绪）
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/health`,
      handler: async (_req, res) => {
        let botCount = 0;
        try {
          botCount = (await service.list()).length;
        } catch {
          /* ignore */
        }
        writeJson(res, 200, {
          ok: true,
          value: {
            ready: true,
            homeDir: service.homeDir,
            botCount,
            at: new Date().toISOString(),
          },
        });
      },
    },

    // ----------------------------------------------------------
    // 客户端状态上报
    //
    // 浏览器端激活成功/失败都会 POST 到这里，host 写入文件。
    // 这样诊断不需要依赖用户手动看控制台。
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/client-status`,
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
          return;
        }
        const body = (await readJsonBody(req)) as any;
        try {
          writeJson(res, 200, { ok: true, value: { received: true } });
        } catch {
          /* ignore */
        }
        // 落盘（失败也不影响响应）
        try {
          const fs = await import('node:fs');
          const path = await import('node:path');
          const file = path.join(service.homeDir, '.client-status.json');
          fs.mkdirSync(service.homeDir, { recursive: true });
          const prev = (() => {
            try {
              return JSON.parse(fs.readFileSync(file, 'utf8'));
            } catch {
              return { history: [] };
            }
          })();
          const history = Array.isArray(prev.history) ? prev.history : [];
          history.push({
            version: body?.version ?? null,
            status: body?.status ?? 'unknown',
            detail: body?.detail ?? null,
            at: body?.at ?? new Date().toISOString(),
            receivedAt: new Date().toISOString(),
          });
          fs.writeFileSync(
            file,
            JSON.stringify(
              {
                last: history[history.length - 1],
                history: history.slice(-20),
              },
              null,
              2,
            ),
            'utf8',
          );
        } catch {
          /* ignore */
        }
      },
    },
    // ----------------------------------------------------------
    // 诊断（v0.3.5 刀 2）
    //
    // 聚合「宿主注册 / 客户端面板 / 启动崩溃 / 模型」四层状态。
    // ⚠️ 这个端点自身永远 200：诊断失败若返回 4xx/5xx，
    //    就和「诊断出故障」区分不开了。
    // ----------------------------------------------------------
    {
      kind: 'exact',
      path: `${API_PREFIX}/doctor`,
      handler: async (_req, res) => {
        try {
          if (!runAction.doctor) {
            writeJson(res, 200, {
              ok: true,
              value: { ok: true, checks: [], text: '诊断未启用（插件入口未注入）' },
            });
            return;
          }
          const report = await runAction.doctor();
          writeJson(res, 200, { ok: true, value: report });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          writeJson(res, 200, {
            ok: true,
            value: { ok: true, checks: [], text: `诊断自身失败：${msg}` },
          });
        }
      },
    },
    // ----------------------------------------------------------
    // A3 · 每日简报 + 归档（按 Asia/Shanghai 日界聚合）
    // ----------------------------------------------------------
    { kind: 'exact', path: `${API_PREFIX}/brief`, handler: async (req, res) => {
      if (req.method !== 'GET') { writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' }); return; }
      try {
        const url = new URL(String(req.url || '/'), 'http://localhost');
        const day = String(url.searchParams.get('day') || localDayKey(new Date().toISOString())).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new BotError('INVALID_ARGS', 'day 必须是 YYYY-MM-DD');
        const brief = await buildDailyBrief(service, day);
        const archivePath = path.join(service.homeDir, 'reports', day.slice(0, 7), day + '.md');
        if (url.searchParams.get('archive') !== '0') { await fsp.mkdir(path.dirname(archivePath), { recursive: true }); await fsp.writeFile(archivePath, brief.markdown, 'utf8'); }
        writeJson(res, 200, { ok: true, value: { ...brief, archivePath } });
      } catch (e) { writeError(res, e); }
    } },
    // A5 · 首跑漏斗 JSONL（本地、不上传）
    { kind: 'exact', path: `${API_PREFIX}/funnel`, handler: async (req, res) => {
      const file = path.join(service.homeDir, 'diagnostics', 'funnel.jsonl');
      try {
        if (req.method === 'GET') {
          let events: any[] = [];
          try { events = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)); } catch { events = []; }
          writeJson(res, 200, { ok: true, value: { events } }); return;
        }
        if (req.method !== 'POST') { writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' }); return; }
        const body: any = await readJsonBody(req);
        const allowed = ['panel_opened', 'template_selected', 'bot_created', 'first_dryrun', 'first_realrun'];
        const ev = String(body?.event ?? body?.ev ?? '');
        if (!allowed.includes(ev)) throw new BotError('INVALID_ARGS', '未知的漏斗事件');
        await fsp.mkdir(path.dirname(file), { recursive: true });
        await fsp.appendFile(file, JSON.stringify({ ev, at: new Date().toISOString(), ...(body?.meta && typeof body.meta === 'object' ? { meta: body.meta } : {}) }) + '\n', 'utf8');
        writeJson(res, 200, { ok: true, value: { recorded: ev } });
      } catch (e) { writeError(res, e); }
    } },
    // ----------------------------------------------------------
    // A4 · 配方导出 / 导入（未知字段忽略；CUA 授权永不随配方导入）
    // ----------------------------------------------------------
    { kind: 'exact', path: `${API_PREFIX}/pack/export`, handler: async (req, res) => {
      if (req.method !== 'GET') { writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' }); return; }
      try {
        const url = new URL(String(req.url || '/'), 'http://localhost');
        const botId = String(url.searchParams.get('botId') || '');
        const bot = await service.get(botId);
        const goal = await service.getGoal(botId).catch(() => undefined);
        const pack: any = { kind: 'dsh-bot-pack', version: 1, bot: { name: bot.name, role: bot.role, goal: goal?.description || '', cadence: goal?.type === 'standing' ? (goal?.cadence || '') : '', goalType: goal?.type || 'standing', budget: { dailyCny: bot.budget.dailyCny, monthlyCny: bot.budget.monthlyCny, onExceed: bot.budget.onExceed }, model: { provider: bot.model.provider, model: bot.model.model, reasoningEffort: bot.model.reasoningEffort }, ...(bot.modelFallback ? { modelFallback: bot.modelFallback } : {}), allowedTools: Array.isArray(bot.capabilities.allowedTools) ? bot.capabilities.allowedTools.filter((x) => x !== 'cua' && x !== 'cua_run_code') : undefined, systemPromptExtra: bot.systemPromptExtra || '' } };
        writeJson(res, 200, { ok: true, value: { yaml: stringifyYaml(pack), fileName: (bot.name || 'bot').replace(/[^a-z0-9\u4e00-\u9fff_-]+/gi, '-') + '.botpack.yaml' } });
      } catch (e) { writeError(res, e); }
    } },
    { kind: 'exact', path: `${API_PREFIX}/pack/import`, handler: async (req, res) => {
      if (req.method !== 'POST') { writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' }); return; }
      try {
        const body: any = await readJsonBody(req);
        const raw: any = parseYaml(String(body?.yaml ?? ''));
        if (!raw || raw.kind !== 'dsh-bot-pack' || !raw.bot || typeof raw.bot !== 'object') throw new BotError('INVALID_ARGS', '不是有效的 dsh-bot-pack 配方');
        const b: any = raw.bot;
        const name = String(b.name ?? '').trim().slice(0, 40), role = String(b.role ?? '').trim().slice(0, 400);
        if (!name || !role) throw new BotError('INVALID_ARGS', '配方缺少 bot.name 或 bot.role');
        const daily = Number(b.budget?.dailyCny ?? 5), monthly = Number(b.budget?.monthlyCny ?? 100);
        if (!Number.isFinite(daily) || daily <= 0 || daily > 1000) throw new BotError('INVALID_ARGS', '配方每日预算超过上限（0–1000）');
        if (!Number.isFinite(monthly) || monthly < daily || monthly > 10000) throw new BotError('INVALID_ARGS', '配方每月预算超过上限（需 >= 每日且 <= 10000）');
        const cadence = String(b.cadence ?? '').trim();
        if (cadence && !isValidCron(cadence)) throw new BotError('INVALID_ARGS', '配方执行周期不是合法 5 段 cron');
        const allowed = Array.isArray(b.allowedTools) ? b.allowedTools.filter((x: any) => typeof x === 'string' && x !== 'cua' && x !== 'cua_run_code' && !x.startsWith('cua_')).map((x: string) => x.trim()).filter(Boolean) : [];
        const ignoredKeys = Object.keys(raw).filter((k) => !['kind', 'version', 'bot'].includes(k)).concat(Object.keys(b).filter((k) => !['name', 'role', 'goal', 'cadence', 'goalType', 'budget', 'model', 'modelFallback', 'allowedTools', 'systemPromptExtra'].includes(k)));
        const knownForPack = (await runAction.getAvailableModels?.()) ?? [];
        const packFallback = normalizeModelFallback(b.modelFallback, knownForPack, b.model && typeof b.model === 'object' ? { provider: b.model.provider, model: b.model.model } : undefined);
        const packGoalType = (b.goalType === 'standing' ? 'standing' : 'one-shot') as 'standing' | 'one-shot';
        if (cadence && packGoalType !== 'standing') throw new BotError('INVALID_ARGS', '配方里的目标类型是一次性，不能带周期 cadence；改为 goalType: standing 或移除 cadence');
        const preview = { name, role, goal: String(b.goal ?? ''), cadence: packGoalType === 'standing' ? cadence : '', goalType: packGoalType, budget: { dailyCny: daily, monthlyCny: monthly, onExceed: (b.budget?.onExceed === 'downgrade' ? 'downgrade' : 'stop') as 'stop' | 'downgrade' }, allowedTools: allowed, ...(packFallback ? { modelFallback: packFallback } : {}), ignoredKeys: [...new Set(ignoredKeys)], allowComputerUse: false };
        if (body?.confirm !== true) { writeJson(res, 200, { ok: true, value: { preview, created: false } }); return; }
        const created = await service.create({ name, role, budget: { dailyCny: daily, monthlyCny: monthly, onExceed: preview.budget.onExceed }, systemPromptExtra: String(b.systemPromptExtra ?? ''), ...(preview.modelFallback ? { modelFallback: preview.modelFallback } : {}) });
        if (allowed.length) await service.update(created.id, { capabilities: { ...created.capabilities, allowedTools: allowed, allowComputerUse: false } });
        let goal: any;
        if (preview.goal) { goal = createGoal('goal_' + Date.now().toString(36), { description: preview.goal, type: preview.goalType, cadence: preview.goalType === 'standing' ? (cadence || undefined) : undefined }, new Date().toISOString()); await service.saveGoal(created.id, goal); }
        writeJson(res, 200, { ok: true, value: { preview, created: true, bot: created, goal } });
      } catch (e) { writeError(res, e); }
    } },
    // ----------------------------------------------------------
    // v0.4.1 · 实验性手动 CUA（受管可见会话；仅用户确认的手动真实运行）
    // ----------------------------------------------------------
    { kind: 'exact', path: `${API_PREFIX}/cua/status`, handler: async (req, res) => {
      if (req.method !== 'GET') { writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' }); return; }
      try {
        const c = (runAction as any).cua; if (!c) { writeJson(res, 503, { ok: false, code: 'CUA_UNAVAILABLE', message: 'CUA 协调器未加载' }); return; }
        const url = new URL(String(req.url || '/'), 'http://localhost');
        writeJson(res, 200, { ok: true, value: await c.status(String(url.searchParams.get('botId') || '') || undefined) });
      } catch (e) { writeError(res, e); }
    } },
    { kind: 'exact', path: `${API_PREFIX}/cua/run`, handler: async (req, res) => {
      if (req.method !== 'POST') { writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' }); return; }
      try {
        const body: any = await readJsonBody(req);
        if (body?.confirm !== true) throw new BotError('CONFIRM_REQUIRED', '启动电脑操作必须先显式确认（confirm:true）');
        if (body?.dryRun === true) throw new BotError('INVALID_ARGS', '演习不会调用电脑操作；电脑操作只支持手动真实运行');
        const c = (runAction as any).cua; if (!c) throw new BotError('INTERNAL', 'CUA 协调器未加载');
        const r = await c.start(String(body?.botId || ''), typeof body?.task === 'string' ? body.task.slice(0, 4000) : undefined);
        if (!r.ok) { writeJson(res, 200, { ok: false, code: r.code, message: r.message }); return; }
        writeJson(res, 200, { ok: true, value: { runId: r.runId, sessionId: r.sessionId } });
      } catch (e) { writeError(res, e); }
    } },
    { kind: 'exact', path: `${API_PREFIX}/cua/ready`, handler: async (req, res) => {
      if (req.method !== 'POST') { writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' }); return; }
      try {
        const body: any = await readJsonBody(req);
        if (body?.confirm !== true) throw new BotError('CONFIRM_REQUIRED', '会话启动确认需要 confirm:true');
        const c = (runAction as any).cua; if (!c) throw new BotError('INTERNAL', 'CUA 协调器未加载');
        const r = await c.focusReady(String(body?.runId || ''), String(body?.sessionId || ''));
        writeJson(res, 200, r.ok ? { ok: true, value: true } : { ok: false, code: 'CUA_READY_FAILED', message: r.message });
      } catch (e) { writeError(res, e); }
    } },
    { kind: 'exact', path: `${API_PREFIX}/cua/stop`, handler: async (req, res) => {
      if (req.method !== 'POST') { writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' }); return; }
      try {
        const body: any = await readJsonBody(req);
        if (body?.confirm !== true) throw new BotError('CONFIRM_REQUIRED', '停止电脑操作需要 confirm:true');
        const c = (runAction as any).cua; if (!c) throw new BotError('INTERNAL', 'CUA 协调器未加载');
        const r = await c.stop(body?.runId ? String(body.runId) : undefined);
        writeJson(res, 200, r.ok ? { ok: true, value: true } : { ok: false, code: 'CUA_STOP_FAILED', message: r.message });
      } catch (e) { writeError(res, e); }
    } },
    // ----------------------------------------------------------
    // v0.4.0 · 高级配置（B1 / B2 / B3）读取与覆盖层写入
    // ----------------------------------------------------------
    { kind: 'exact', path: `${API_PREFIX}/config`, handler: async (req, res) => {
      try {
        const rt = runAction.runtimeConfig ?? {};
        if (req.method === 'GET') {
          const hostTools = (() => { try { return runAction.getHostTools?.() ?? []; } catch { return []; } })();
          const names = new Set(hostTools.map((t) => t.name));
          const registered = [...names].filter((n) => !!TOOL_SIDE_EFFECTS[n] || !!rt.toolSideEffects?.[n]);
          const cuaVisible = names.has('cua') || names.has('cua_run_code');
          // P1 / B3：从真实运行记录聚合「没匹配到价格」的模型，设置页才能给出可填写的清单。
          // RunRecord 不单存模型字段；costNote 是计费层的原文（例：没有 codearts/glm-5.3-flash 的价格数据…）。
          const unknownMap = new Map<string, { key: string; seen: number; lastSeen?: string; sampleNote?: string }>();
          try {
            for (const b of await service.list()) {
              for (const r of await service.listRuns(b.id, 500)) {
                if (r.usage?.costKind !== 'unknown') continue;
                const note = String(r.usage?.costNote ?? '');
                const hit = note.match(/没有\s+(.+?)\s+的价格数据/);
                const key = hit ? hit[1] : (note || '未知模型');
                const cur = unknownMap.get(key) ?? { key, seen: 0, sampleNote: note };
                cur.seen += 1;
                if (!cur.lastSeen || String(r.startedAt) > cur.lastSeen) cur.lastSeen = r.startedAt;
                unknownMap.set(key, cur);
              }
            }
          } catch { /* 聚合失败不影响配置读取 */ }
          const unknownPrices = [...unknownMap.values()].sort((a, b) => b.seen - a.seen);
          writeJson(res, 200, { ok: true, value: {
            trustedHosts: rt.trustedHosts ?? [],
            toolSideEffects: rt.toolSideEffects ?? {},
            pricing: rt.pricing ?? {},
            freeModels: rt.freeModels ?? [],
            unknownPricePolicy: rt.unknownPricePolicy ?? 'warn',
            hostTools: hostTools.map((t) => ({ name: t.name, effect: sideEffectOf(t.name), registered: !!TOOL_SIDE_EFFECTS[t.name] || !!rt.toolSideEffects?.[t.name] })),
            registeredCount: registered.length,
            unregisteredCount: Math.max(0, names.size - registered.length),
            unknownPrices,
            cua: { visibleToBot: cuaVisible, tools: hostTools.map((t) => t.name).filter((n) => n === 'cua' || n === 'cua_run_code' || n.startsWith('cua_')) },
          } });
          return;
        }
        if (req.method !== 'POST') { writeJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' }); return; }
        const body: any = await readJsonBody(req);
        if (body?.confirm !== true) throw new BotError('CONFIRM_REQUIRED', '修改高级配置必须显式传 confirm: true');
        const home = runAction.homeDir || process.env.DSH_HOME || '';
        const current = runAction.runtimeConfig ?? {};
        const fromFile = home ? readOverrides(home) : {};
        const patchIn = sanitizeOverrides({
          ...fromFile,
          ...(Array.isArray(body?.trustedHosts) ? { trustedHosts: body.trustedHosts } : {}),
          ...(body?.toolSideEffects && typeof body.toolSideEffects === 'object' ? { toolSideEffects: { ...(fromFile.toolSideEffects ?? {}), ...body.toolSideEffects } } : {}),
          ...(body?.pricing && typeof body.pricing === 'object' ? { pricing: { ...(fromFile.pricing ?? {}), ...body.pricing } } : {}),
          ...(Array.isArray(body?.freeModels) ? { freeModels: body.freeModels } : {}),
          ...(body?.unknownPricePolicy ? { unknownPricePolicy: body.unknownPricePolicy } : {}),
        });
        if (home) await writeOverrides(home, patchIn);
        // 插件配置（cordis.patch.yml）作为底座，覆盖层在其上生效
        const merged = mergeOverrides({ ...(current as any), pricing: current.pricing, freeModels: current.freeModels, toolSideEffects: current.toolSideEffects, trustedHosts: current.trustedHosts }, patchIn);
        Object.assign(current, merged);
        configureToolSideEffects(merged.toolSideEffects);
        writeJson(res, 200, { ok: true, value: { applied: true, ...merged } });
      } catch (e) { writeError(res, e); }
    } },
  ];

  // ⭐ 本地来源守卫：面板 API 无鉴权（刻意绕开了带鉴权的 /api 网关），
  //    必须挡住跨站请求（CSRF）与 DNS rebinding——本机恶意网页可以
  //    对 localhost 发起 POST 触发真实执行/删 Bot/回滚。
  const resolveHosts = (): string[] => {
    const v = runAction.trustedHosts;
    return typeof v === 'function' ? v() : (v ?? []);
  };
  return routes.map((r) => ({
    ...r,
    handler: async (req: any, res: any) => {
      if (!isAllowedRequest(req, resolveHosts())) {
        writeJson(res, 403, {
          ok: false,
          code: 'FORBIDDEN_ORIGIN',
          message: '面板 API 只接受本机（localhost）或显式 trustedHosts 的同源请求',
        });
        return;
      }
      if (needsCsrfHeader(req, resolveHosts()) && String(req?.headers?.['x-dsh-bot'] ?? '') !== '1') {
        writeJson(res, 403, {
          ok: false,
          code: 'CSRF_HEADER_REQUIRED',
          message: '写操作必须带自定义头 X-DSH-Bot: 1',
        });
        return;
      }
      await r.handler(req, res);
    },
  }));
}

/** 供 http 处理器复用的格式化辅助 */
export { formatBytes };

// ============================================================
// 目标动作桥接
// ============================================================

/**
 * 面板按钮 → 目标状态机。
 *
 * 为什么不直接复用 `bot_goal` 工具的 execute：
 * 工具的 execute 拿不到 service 之外的东西（如 newId），
 * 而这里需要写归档、生成候选。所以把动作收敛到一个小函数，
 * 让「状态机 + 归档」这套逻辑在两处都走同一份 `goal/state.ts`，
 * 而不是各写一遍。
 */
async function actOnGoal(
  service: BotService,
  botId: string,
  action: 'set' | 'accept' | 'dismiss' | 'confirm' | 'reject' | 'abandon',
  body: any,
): Promise<unknown> {
  const nowIso = () => new Date().toISOString();
  const newId = (p: string) => `${p}_${Math.random().toString(16).slice(2, 10)}`;

  switch (action) {
    case 'set': {
      const existing = await service.getGoal(botId);
      const live = !!existing && existing.status !== 'achieved' && existing.status !== 'abandoned';
      const replace = body.replace === true;
      if (live && !replace) {
        throw new BotError(
          'GOAL_ALREADY_EXISTS',
          `已经在守「${existing.description}」，先处理掉它再设新目标（面板「调整」保存时会归档旧目标并替换为新目标）。`,
        );
      }
      const desc = String(body.description ?? '');
      // 目标类型决定时间形态：standing 可带周期；one-shot 只手动，不自动重复调度。
      // 未明确指定类型时：能识别/显式给出周期才推断为 standing，否则 one-shot。
      const detected = body.cadence !== undefined ? String(body.cadence ?? '').trim() : (parseCadence(desc) ?? '');
      const explicitType = body.goalType === 'standing' || body.goalType === 'one-shot' ? body.goalType : '';
      const goalType: 'standing' | 'one-shot' = explicitType || (detected ? 'standing' : 'one-shot');
      if (detected && !isValidCron(detected)) throw new BotError('INVALID_ARGS', '执行周期必须是合法的 5 段 cron');
      if (goalType === 'one-shot' && body.cadence) throw new BotError('INVALID_ARGS', '一次性目标不支持周期执行；需要周期请把目标类型设为「常驻守护」');
      const cadence = goalType === 'standing' ? (detected || undefined) : undefined;

      const goal = createGoal(
        newId('goal'),
        { description: desc, type: goalType, cadence },
        nowIso(),
      );
      // 替换当前目标：新目标参数已通过校验（非法输入不会动旧目标）。
      // 旧目标按「被替换」归档而不是静默删除；归档失败会抛错，不会留下两个目标或空档。
      if (live && replace) {
        const replacedBy = desc.trim().slice(0, 80);
        const done = transitionGoal(existing!, 'abandoned', 'human', nowIso());
        await archiveGoalFor(service, botId, done, `被新目标替换：${replacedBy}`);
      }
      await service.saveGoal(botId, goal);
      return goal;
    }

    case 'accept': {
      const proposals = await service.listProposals(botId);
      const picked = body.goalId
        ? proposals.find((p) => p.id === body.goalId)
        : proposals[0];
      if (!picked) {
        throw new BotError('GOAL_NOT_FOUND', '没有可接受的候选');
      }
      const next = transitionGoal(picked, 'active', 'human', nowIso(), {
        progress: '刚接受，尚未开始',
      });
      await service.saveGoal(botId, next);
      await service.clearProposals(botId);
      return next;
    }

    case 'dismiss': {
      if (body.goalId) {
        await service.removeProposal(botId, String(body.goalId));
      } else {
        await service.clearProposals(botId);
      }
      return { dismissed: true };
    }

    case 'confirm': {
      const goal = await service.getGoal(botId);
      if (!goal) throw new BotError('GOAL_NOT_FOUND', '没有目标');
      const done = transitionGoal(goal, 'achieved', 'human', nowIso(), {
        progress: body.note ? String(body.note) : goal.progress,
      });
      const archive = await archiveGoalFor(service, botId, done, String(body.note ?? done.progress));
      return { goal: done, archive };
    }

    case 'reject': {
      const goal = await service.getGoal(botId);
      if (!goal) throw new BotError('GOAL_NOT_FOUND', '没有目标');
      const note = String(body.note ?? '').trim();
      const next = transitionGoal(goal, 'active', 'human', nowIso(), {
        progress: note ? `被驳回：${note}` : '被驳回，继续做',
      });
      await service.saveGoal(botId, next);
      return next;
    }

    case 'abandon': {
      const goal = await service.getGoal(botId);
      if (!goal) throw new BotError('GOAL_NOT_FOUND', '没有目标');
      const done = transitionGoal(goal, 'abandoned', 'human', nowIso(), {
        progress: body.note ? String(body.note) : '已放弃',
      });
      const archive = await archiveGoalFor(
        service,
        botId,
        done,
        String(body.note ?? '放弃'),
      );
      return { goal: done, archive };
    }
  }
}

/** 归档：统计该目标期间的花费与运行数 */
async function archiveGoalFor(
  service: BotService,
  botId: string,
  goal: GoalState,
  outcome: string,
): Promise<unknown> {
  const runs = await service.listRuns(botId, Number.MAX_SAFE_INTEGER);
  const related = runs.filter((r) => !goal.createdAt || r.startedAt >= goal.createdAt);

  const archive = await service.archiveGoal(botId, goal, {
    totalRuns: related.length,
    totalCostCny: related.reduce((s, r) => s + (r.usage?.costCny ?? 0), 0),
    outcome,
    snapshotIds: related
      .flatMap((r) => [r.snapshotId, r.snapshotIdAfter])
      .filter((x): x is string => Boolean(x)),
  });

  await service.clearGoal(botId);
  return archive;
}
