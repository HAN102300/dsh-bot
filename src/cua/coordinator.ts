/**
 * v0.4.1 实验性手动 CUA 协调器（用户 2026-12-21 授权）。
 *
 * 边界：只走宿主公开服务 agentPresets/sessionController/agents/sessionProjections；
 * 注册一个只暴露 cua_run_code 的专用 preset；仅用户在场手动发起；不做定时/自动/多桌面。
 * 审批卡只在活动会话显示，因此 Client 必须调用 openSession 并回执 ready 后，Host 才 prompt。
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { BotService } from '../service.js';
import type { BotIdentity, RunRecord, RunUsage } from '../types.js';
import { computeCost } from '../llm/bridge.js';

export type CuaStage = 'waiting_session' | 'starting' | 'waiting_approval' | 'running' | 'stopping' | 'completed' | 'denied' | 'timed_out' | 'stopped' | 'failed';
export interface CuaActive {
  runId: string; botId: string; sessionId: string; startedAt: string; stage: CuaStage;
  pendingInput?: string[]; note?: string; controller: AbortController; timer?: any; heartbeat?: any;
  done: boolean; finalizing?: Promise<void>;
}
export interface CuaStatus {
  available: boolean; code: string; title: string; detail: string; action?: string;
  enabled: boolean; hostReady: boolean; busy: boolean; active?: any;
}

const PRESET_ID = 'dsh-bot-cua-v1';
const LOCK_NAME = 'cua-desktop.lock';
/** v0.4.2：活跃运行标记；进程异常退出后用于生成“被中断”记录，不盲重试。 */
const ACTIVE_NAME = 'cua-active.json';

/** 运行中模型异常用户文案（内部 code 不直接丢给用户）。 */
/**
 * v0.4.3 修复：不再对整段 records 做 JSON.stringify 后宽泛正则匹配。
 *
 * 真机（DSH 0.4.0-rc.1）回归：模型在 reasoning 里引用系统提示词「不要绕过用户拒绝」，
 * 旧实现扫描了 reasoning 文本里的「拒绝」二字，把一次真实成功（Chrome 地址栏输入并导航到
 * 果汁导航、最终输出 CUA_RESULT: DONE）误判为 denied。
 *
 * 现在只采信两类证据：
 *   1. 工具结果（tool/result）里的宿主结构化错误码（APP_ACCESS_DENIED 等）——不读 reasoning；
 *   2. 最终 assistant 文本（text 片段，不含 reasoning）里的 CUA_RESULT 完成标记。
 * 兼容旧形态：{ type:'assistant/message', text } 与 rc.1 的 { data:{ message:{ content:[...] } } }。
 */
export function statusFromOutput(records: any[]): { stage: CuaStage; note: string } {
  const list = Array.isArray(records) ? records : [];
  const toolTexts: string[] = [];
  const assistantTexts: string[] = [];
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const content = r?.data?.message?.content;
    if (Array.isArray(content)) {
      const joined = content.map((p: any) => (typeof p === 'string' ? p : p?.text ?? '')).join('\n');
      if (r.type === 'tool/result') toolTexts.push(joined);
      else if (r.type === 'assistant/message') assistantTexts.push(joined);
    } else if (typeof r.text === 'string') {
      if (r.type === 'assistant/message') assistantTexts.push(r.text);
      else if (r.type === 'tool/result') toolTexts.push(r.text);
    }
  }
  const toolBlob = toolTexts.join('\n');
  const assistantBlob = assistantTexts.join('\n');
  const allText = toolBlob + '\n' + assistantBlob;
  // 宿主结构化错误码只可能来自工具结果（或旧形态的扁平记录），不在模型推理文本里找关键词。
  if (/APP_ACCESS_DENIED|APP_APPROVAL_UNAVAILABLE|ASK_CANCELLED|user denied/i.test(toolBlob)) return { stage: 'denied', note: '你在授权卡中拒绝了应用/输入访问，本轮未执行且不会重试。' };
  if (/APP_ACCESS_TIMED_OUT|SYSTEM_INPUT_APPROVAL_TIMED_OUT|\btimed out\b/i.test(toolBlob)) return { stage: 'timed_out', note: '等待你授权超时，本轮未执行且不会重试。' };
  if (/MODEL_DOES_NOT_SUPPORT_IMAGES/i.test(allText)) return { stage: 'failed', note: '当前模型不能接收截图，请改用支持图片输入的模型后再试。' };
  if (/ABORTED|ABORTCancelled|CANCELLED/i.test(toolBlob)) return { stage: 'stopped', note: '本轮已停止。' };
  if (/CUA_RESULT\s*:\s*NOT_DONE/i.test(assistantBlob)) return { stage: 'failed', note: '执行器报告任务未完成（例如应用未运行或无法操作），本轮不计为成功；详情见宿主会话，不自动重试。' };
  if (!/CUA_RESULT\s*:\s*DONE/i.test(assistantBlob)) return { stage: 'failed', note: '电脑操作会话已结束，但没有收到明确的任务完成确认；dsh-bot 不把它计为成功，请打开宿主会话核对。' };
  if (list.length > 0) return { stage: 'completed', note: '电脑操作会话已完成并获得执行器确认；原始过程请在宿主会话中查看，dsh-bot 只保存脱敏摘要。' };
  return { stage: 'failed', note: '电脑操作会话没有返回结果。请打开对应会话查看宿主详情；本轮不会自动重试。' };
}

export class CuaCoordinator {
  private active: CuaActive | null = null;
  private hostInit: Promise<void> | null = null;
  private hostReady = false;
  private hostError = '';
  private presets: any; private sc: any; private agents: any; private projections: any; private ctx: any;
  constructor(private opts: { ctx: any; service: BotService; newId: (prefix: string) => string; nowIso?: () => string; getCostCtx?: () => { pricing?: any; freeModels?: string[] } }) { this.ctx = opts.ctx; }

  private svc(name: string): any { try { return typeof this.ctx?.get === 'function' ? this.ctx.get(name) : (this.ctx as any)?.[name]; } catch { return undefined; } }
  private now() { return (this.opts.nowIso ?? (() => new Date().toISOString()))(); }
  private get lockPath() { return path.join(this.opts.service.homeDir, LOCK_NAME); }
  private get activePath() { return path.join(this.opts.service.homeDir, ACTIVE_NAME); }
  private recoveryDone = false;

  private async initHost(): Promise<void> {
    if (this.hostInit) return this.hostInit;
    this.hostInit = (async () => {
      this.presets = this.svc('agentPresets'); this.sc = this.svc('sessionController'); this.agents = this.svc('agents'); this.projections = this.svc('sessionProjections');
      if (!this.presets?.register || !this.sc?.create || !this.agents?.get) { this.hostError = '当前 DSH 版本没有提供受管会话接口（需要 DSH 0.3.0-rc.4 或更新版本）。'; return; }
      try {
        try {
          await this.presets.register({
            id: PRESET_ID,
            name: 'dsh-bot 电脑操作（实验性，仅手动）',
            description: 'dsh-bot 的受限电脑操作执行器：仅宿主电脑操作，不提供 shell/文件/网络等其他工具。',
            plugins: [
              { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: '你是 dsh-bot 的电脑操作执行器。只使用本轮允许的电脑操作工具完成用户的桌面任务。**只对 cua.listApps() 中 isRunning:true 的应用调用 cua.getApp；严禁对 isRunning:false 的应用调用 getApp 或尝试启动它（rc.4 的 Windows 启动路径可能卡死 DSH）。若需要未运行的应用，立即停下并报告“应用未运行”，不要尝试启动。**不要尝试访问命令行、文件系统或网络，不要发送消息、付款或修改安全设置。需要应用访问或系统输入授权时由宿主向用户弹卡；用户拒绝、超时或停止后立即终止，不重试不绕过。完成后用简洁中文报告结果；不要声称回滚了桌面操作。最终回答最后一行必须单独写 CUA_RESULT: DONE（只有确实完成全部任务才可写）或 CUA_RESULT: NOT_DONE: 简短原因（未完成、应用未运行或无法操作）；不要伪造完成。', complete: true, includeRuntimeContext: false } },
              { id: 'latest-reminder', name: '@deepseek-ai/dsh-latest-reminder' },
              { id: 'tool-registry-native', name: '@deepseek-ai/dsh-tool-registry-native', config: { allow: ['cua_run_code'] } },
              { id: 'compaction', name: 'cordis:group', group: true, isolate: { compaction: true }, config: [{ id: 'compaction-basic', name: '@deepseek-ai/dsh-compaction-basic' }, { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' }] },
            ],
          });
        } catch (e: any) {
          // 插件热重载可能遗留同名进程内定义；若可解析且未损坏则复用。
          const info = await this.presets.resolve?.(PRESET_ID).catch?.(() => null);
          if (!info || info.broken) throw e;
        }
        const info = await this.presets.resolve?.(PRESET_ID);
        if (info && info.broken) throw new Error('专用电脑操作 preset 加载失败：' + String(info.broken));
        this.hostReady = true; this.hostError = '';
      } catch (e: any) { this.hostReady = false; this.hostError = String(e?.message ?? e); }
    })();
    return this.hostInit;
  }

  private readLock(): any { try { return JSON.parse(requireFsRead(this.lockPath)); } catch { return null; } }
  private alive(pid: any): boolean { try { process.kill(Number(pid), 0); return true; } catch { return false; } }
  private async acquireLock(botId: string, runId: string): Promise<{ ok: boolean; holder?: any }> {
    const data = { pid: process.pid, botId, runId, startedAt: this.now(), heartbeatAt: Date.now() };
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const fh = await fsp.open(this.lockPath, 'wx');
        await fh.writeFile(JSON.stringify(data), 'utf8'); await fh.close();
        return { ok: true };
      } catch (e: any) {
        if (e?.code !== 'EEXIST') throw e;
        const cur = this.readLock();
        const stale = !cur || !this.alive(cur.pid) || (Date.now() - Number(cur.heartbeatAt || 0) > 120000);
        if (stale) { try { await fsp.unlink(this.lockPath); } catch { /* 竞争 */ } continue; }
        return { ok: false, holder: cur };
      }
    }
    return { ok: false, holder: this.readLock() };
  }
  private async releaseLock(runId: string) { try { const cur = this.readLock(); if (cur?.runId === runId) await fsp.unlink(this.lockPath); } catch { /* ignore */ } }

  private readActive(): any { try { return JSON.parse(requireFsRead(this.activePath)); } catch { return null; } }
  private writeActive(data: any) { try { requireFsWrite(this.activePath, JSON.stringify(data)); } catch { /* best effort */ } }
  private touchActiveStage(a: CuaActive) { try { const act = this.readActive(); if (act?.runId === a.runId) { act.stage = a.stage; act.heartbeatAt = Date.now(); this.writeActive(act); } } catch { /* ignore */ } }

  /**
   * v0.4.2：进程崩溃/被杀后，把上次未完成的 CUA 运行补记为 failed(CUA_INTERRUPTED)。
   * 只做一次；不重试、不恢复会话、不改动锁以外状态。
   *
   * 审查补强（v0.4.2 修复）：
   *   - status() 与 start() 都会调用；start() 必须先把上一个进程留下的活跃标记补记完，
   *     否则 writeActive() 会直接覆盖它，那条被中断的 run 就永远丢了。
   *   - 若该 runId 已有终态记录（例如同一毫秒内崩溃前已写盘、或上次恢复只写了一半），
   *     绝不覆盖成中断记录；只清理活跃标记。
   */
  private async recoverInterrupted(): Promise<void> {
    if (this.recoveryDone) return;
    this.recoveryDone = true;
    const act = this.readActive();
    if (!act?.runId || !act?.botId) return;
    const stale = act.pid !== process.pid || !this.alive(act.pid) || Date.now() - Number(act.heartbeatAt || 0) > 120000;
    if (!stale) return;
    // 本进程正在运行它时不能误判
    if (this.active && this.active.runId === act.runId && !this.active.done) return;
    const note = '上次电脑操作被中断（DSH 进程退出或异常），本轮未确认完成，已按失败记录；不会自动重试。';
    let alreadyFinal = false;
    try { await this.opts.service.getRun(act.botId, act.runId); alreadyFinal = true; } catch { /* 没有记录才补记 */ }
    if (!alreadyFinal) {
      try {
        await this.opts.service.saveRun({
          id: act.runId, botId: act.botId, trigger: 'manual', startedAt: act.startedAt || this.now(), endedAt: this.now(),
          dryRun: false, status: 'failed',
          steps: [{ index: 0, kind: 'llm', name: 'cua-session', durationMs: 0, args: { cuaMode: 'host-managed-manual', sessionId: act.sessionId, preset: PRESET_ID, interrupted: true }, result: { output: note }, error: { code: 'CUA_INTERRUPTED', message: note } }],
          usage: { inputTokens: 0, outputTokens: 0, cacheHitTokens: 0, cacheMissTokens: 0, reasoningTokens: 0, costCny: undefined, costKind: 'unknown', costNote: '电脑操作被中断，未取回 token 计量；费用未知。' },
          error: { code: 'CUA_INTERRUPTED', message: note },
          cua: { sessionId: act.sessionId || '', status: 'failed', redacted: true, note },
        } as any);
      } catch { /* 记录失败不能阻塞状态查询 */ }
    }
    try { await fsp.unlink(this.activePath); } catch { /* ignore */ }
  }

  async status(botId?: string): Promise<CuaStatus> {
    await this.initHost();
    await this.recoverInterrupted();
    let enabled = false; let bot: BotIdentity | undefined;
    if (botId) { try { bot = await this.opts.service.get(botId); const allowed = bot.capabilities.allowedTools ?? []; enabled = bot.capabilities.allowComputerUse === true && (allowed.includes('cua') || allowed.includes('cua_run_code')); } catch { /* ignore */ } }
    if (this.active && !this.active.done) return { available: false, code: 'BUSY', title: '电脑操作正在运行', detail: '另一个手动电脑操作任务正在使用桌面，请先停止它。', action: 'stop', enabled, hostReady: this.hostReady, busy: true, active: this.publicActive(this.active) };
    const finished = this.active && this.active.done ? this.active : null;
    const lock = this.readLock();
    if (lock?.runId && lock.pid !== process.pid && this.alive(lock.pid)) return { available: false, code: 'BUSY_OTHER', title: '电脑操作正在运行', detail: '另一个 DSH 实例正在操作电脑，请先在原窗口停止它。', enabled, hostReady: this.hostReady, busy: true, active: { runId: lock.runId, botId: lock.botId, stage: 'running', externalProcess: true } };
    if (!this.hostReady) return { available: false, code: 'HOST_UNAVAILABLE', title: '电脑操作暂时不可用', detail: this.hostError || '宿主尚未提供受管会话。', action: 'update_host', enabled, hostReady: false, busy: false, ...(finished ? { active: this.publicActive(finished) } : {}) };
    if (!enabled) return { available: false, code: bot ? 'BOT_NOT_ENABLED' : 'BOT_REQUIRED', title: bot ? '电脑操作未开启' : '选择 Bot 后开启电脑操作', detail: bot ? '先在下方确认开启「电脑操作（仅手动）」。' : '电脑操作按 Bot 授权。', action: 'enable', enabled: false, hostReady: true, busy: false, ...(finished ? { active: this.publicActive(finished) } : {}) };
    return { available: true, code: 'READY', title: '电脑操作可用（仅手动）', detail: '本轮只在你确认后运行，授权卡由宿主的可见会话弹出；可随时停止，不能快照回滚。', enabled: true, hostReady: true, busy: false, ...(finished ? { active: this.publicActive(finished) } : {}) };
  }
  private publicActive(a: CuaActive) { return { runId: a.runId, botId: a.botId, sessionId: a.sessionId, stage: a.stage, startedAt: a.startedAt, pendingInput: a.pendingInput, note: a.note }; }

  private buildTask(bot: BotIdentity, goal: any, userTask?: string): string {
    const parts: string[] = [];
    if (userTask && userTask.trim()) parts.push('本次手动电脑操作任务：' + userTask.trim());
    parts.push('机器人名称：' + bot.name + '；职责：' + bot.role);
    if (goal) { parts.push('当前目标：' + goal.description); if (goal.progress) parts.push('已有进展（仅供参考）：' + String(goal.progress).slice(0, 1200)); if (goal.nextStep) parts.push('建议下一步：' + String(goal.nextStep).slice(0, 800)); }
    parts.push('请只使用本轮允许的电脑操作工具在已运行的桌面应用中完成上述任务。先 cua.getCapabilities()/listApps()，只对 isRunning:true 的应用 cua.getApp；不要启动未运行的应用。需要应用授权或系统输入授权时停下来等宿主向用户弹卡。不要访问命令行/文件/网络，不要绕过用户拒绝或超时，不要自动重试。最终回答最后一行必须单独写 CUA_RESULT: DONE（只有确实完成全部任务才可写）或 CUA_RESULT: NOT_DONE: 简短原因；不要伪造完成。');
    return parts.join('\n');
  }

  async start(botId: string, userTask?: string): Promise<{ ok: boolean; code?: string; message?: string; runId?: string; sessionId?: string }> {
    await this.initHost();
    // v0.4.2：先收尾上一进程遗留的活跃标记，避免随后的 writeActive 覆盖掉被中断的 run。
    await this.recoverInterrupted();
    const bot = await this.opts.service.get(botId).catch(() => undefined);
    if (!bot) return { ok: false, code: 'BOT_NOT_FOUND', message: '找不到 Bot' };
    const allowed = bot.capabilities.allowedTools ?? [];
    if (bot.capabilities.allowComputerUse !== true || !(allowed.includes('cua') || allowed.includes('cua_run_code'))) return { ok: false, code: 'BOT_NOT_ENABLED', message: '请先开启电脑操作（仅手动）并保留 cua 授权。' };
    if (!this.hostReady) return { ok: false, code: 'HOST_UNAVAILABLE', message: this.hostError || '宿主受管会话不可用，请更新 DSH 并重载。' };
    if (this.active && !this.active.done) return { ok: false, code: 'BUSY', message: '已有电脑操作正在运行，请先停止。' };
    const runId = this.opts.newId('run');
    const lock = await this.acquireLock(botId, runId);
    if (!lock.ok) return { ok: false, code: 'BUSY', message: '电脑操作被「' + String(lock.holder?.botId ?? '其他 Bot') + '」占用，请先停止它。' };
    try {
      const created = await this.sc.create({ cwd: bot.workspace, agentPreset: PRESET_ID });
      const sessionId = String(created?.sessionId ?? '');
      if (!sessionId) throw new Error('宿主没有返回 sessionId');
      const goal = await this.opts.service.getGoal(botId).catch(() => undefined);
      const a: CuaActive = { runId, botId, sessionId, startedAt: this.now(), stage: 'waiting_session', controller: new AbortController(), done: false };
      this.writeActive({ pid: process.pid, runId, botId, sessionId, startedAt: a.startedAt, stage: a.stage, heartbeatAt: Date.now() });
      (a as any).task = this.buildTask(bot, goal, userTask);
      a.heartbeat = setInterval(() => { try { const cur = this.readLock(); if (cur?.runId === runId) { cur.heartbeatAt = Date.now(); requireFsWrite(this.lockPath, JSON.stringify(cur)); } const act = this.readActive(); if (act?.runId === runId) { act.stage = a.stage; act.heartbeatAt = Date.now(); this.writeActive(act); } } catch { /* ignore */ } }, 5000);
      if (typeof (a.heartbeat as any)?.unref === 'function') (a.heartbeat as any).unref();
      this.active = a;
      // 等待客户端 openSession 回执；60 秒未回执则停止并释放锁。
      a.timer = setTimeout(() => { if (!a.done && a.stage === 'waiting_session') { a.note = '等待打开可见会话超时，未执行电脑操作。'; void this.stopRun(runId, true); } }, 60000);
      if (typeof (a.timer as any)?.unref === 'function') (a.timer as any).unref();
      return { ok: true, runId, sessionId };
    } catch (e: any) { await this.releaseLock(runId); return { ok: false, code: 'CREATE_FAILED', message: '创建电脑操作会话失败：' + String(e?.message ?? e) }; }
  }

  async focusReady(runId: string, sessionId: string): Promise<{ ok: boolean; message?: string }> {
    const a = this.active;
    if (!a || a.runId !== runId || a.sessionId !== sessionId) return { ok: false, message: '没有匹配的待启动电脑操作。' };
    if (a.stage !== 'waiting_session') return { ok: true };
    try { if (a.timer) clearTimeout(a.timer); a.stage = 'starting'; a.note = '正在启动可见会话…';
      const bot = await this.opts.service.get(a.botId);
      const live = this.agents.get?.(sessionId);
      if (live?.model?.select) { try { await Promise.resolve(live.model.select({ provider: bot.model.provider, model: bot.model.model, reasoningEffort: bot.model.reasoningEffort })); } catch { /* 使用会话默认模型；真机验收记录 */ } }
      const task = (a as any).task as string;
      const accepted = await this.sc.prompt({ sessionId, requestId: crypto.randomUUID(), mode: 'queue', content: [{ type: 'text', text: task }] }, a.controller.signal);
      if (accepted && accepted.accepted === false) throw new Error('prompt 未被接受');
      a.stage = 'running'; a.note = '正在操作电脑。若出现授权卡，请在已打开的会话中允许或拒绝。';
      this.touchActiveStage(a);
      (a as any).monitoring = true;
      void this.monitor(a);
      return { ok: true };
    } catch (e: any) { if (a.controller.signal.aborted) return { ok: true }; a.stage = 'failed'; a.note = '启动电脑操作失败：' + String(e?.message ?? e); await this.finalize(a, 'failed'); return { ok: false, message: a.note }; }
  }

  private async usageFor(bot: BotIdentity, a: CuaActive): Promise<RunUsage> {
    try {
      const live = this.agents.get?.(a.sessionId); const session = live?.session;
      const values = session && this.projections?.getProjections ? this.projections.getProjections(session, ['tokenUsage'])?.values : undefined;
      const u = values?.tokenUsage;
      if (!u) throw new Error('no usage');
      const uncached = Number(u.uncachedInputTokens ?? 0) || 0, cacheRead = Number(u.cacheReadTokens ?? 0) || 0, cacheWrite = Number(u.cacheWriteTokens ?? 0) || 0, output = Number(u.outputTokens ?? 0) || 0;
      const extra = this.opts.getCostCtx?.() ?? {};
      const c = computeCost(bot.model.provider, bot.model.model, { cacheHitTokens: cacheRead, cacheMissTokens: uncached + cacheWrite, outputTokens: output }, new Date(), { pricing: extra.pricing, freeModels: extra.freeModels });
      return { inputTokens: uncached + cacheRead + cacheWrite, outputTokens: output, cacheHitTokens: cacheRead, cacheMissTokens: uncached + cacheWrite, reasoningTokens: 0, costCny: c.kind === 'unknown' ? undefined : c.cny, costKind: c.kind, costNote: '估算（宿主 tokenUsage）：' + c.note };
    } catch { return { inputTokens: 0, outputTokens: 0, cacheHitTokens: 0, cacheMissTokens: 0, reasoningTokens: 0, costCny: undefined, costKind: 'unknown', costNote: '电脑操作由宿主受管会话执行，未取回 token 计量；费用未知。' }; }
  }

  private async monitor(a: CuaActive): Promise<void> {
    let lastUsage: RunUsage | undefined; let reason = 'idle'; let output: any = null;
    try {
      for (;;) {
        if (a.controller.signal.aborted) break;
        let w: any;
        try { w = await this.sc.wait({ sessionId: a.sessionId, timeoutMs: 20000, maxMessages: 20 }, a.controller.signal); }
        catch (e: any) { if (a.controller.signal.aborted) break; throw e; }
        if (a.controller.signal.aborted) break;
        reason = String(w?.reason ?? 'idle');
        if (reason !== 'input-required' && a.stage !== 'stopping') { a.stage = 'running'; a.pendingInput = undefined; this.touchActiveStage(a); }
        if (reason === 'timeout') {
          const bot = await this.opts.service.get(a.botId).catch(() => undefined);
          if (bot) { lastUsage = await this.usageFor(bot, a); if (lastUsage.costKind !== 'unknown' && typeof lastUsage.costCny === 'number' && lastUsage.costCny >= bot.budget.dailyCny) { a.note = '电脑操作估算费用达到每日预算上限，已停止并释放。'; await this.stopRun(a.runId, true); break; } }
          continue;
        }
        if (reason === 'input-required') { a.stage = 'waiting_approval'; this.touchActiveStage(a); a.pendingInput = Array.isArray(w?.state?.pendingInput) ? w.state.pendingInput.map(String).slice(0, 5) : ['approval']; a.note = '正在等你在已打开的会话里处理授权卡。';
          // 关键：sessionController.wait 在有待处理问题时立即返回 input-required。
          // 绝不能无间隔 continue（会形成微任务忙循环，饿死宿主事件循环并让授权点击/落盘卡死）。
          await new Promise<void>((resolve) => { let settled = false; const done = () => { if (settled) return; settled = true; clearTimeout(timer); a.controller.signal.removeEventListener('abort', done); resolve(); }; const timer = setTimeout(done, 750); a.controller.signal.addEventListener('abort', done, { once: true }); });
          continue; }
        output = w?.output ?? null; reason = String(w?.reason ?? 'idle'); break;
      }
    } catch (e: any) { a.note = '电脑操作会话等待失败：' + String(e?.message ?? e); if (!a.done) await this.finalize(a, a.controller.signal.aborted ? 'stopped' : 'failed'); return; }
    if (a.done) return;
    if (a.controller.signal.aborted) { await this.finalize(a, 'stopped'); return; }
    const records = Array.isArray(output?.records) ? output.records : [];
    const verdict = statusFromOutput(records);
    await this.finalize(a, verdict.stage, verdict.note, lastUsage);
  }

  async stop(runId?: string): Promise<{ ok: boolean; message?: string }> {
    const a = this.active; if (!a) return { ok: true, message: '当前没有运行中的电脑操作。' }; if (runId && a.runId !== runId) return { ok: false, message: '运行 ID 不匹配。' };
    await this.stopRun(a.runId, false); return { ok: true };
  }
  private async stopRun(runId: string, silent: boolean) {
    const a = this.active; if (!a || a.runId !== runId || a.done) return;
    a.stage = 'stopping'; a.note = '正在停止并请求宿主释放桌面…'; if (!a.controller.signal.aborted) a.controller.abort();
    try { await Promise.resolve(this.sc.cancel?.({ sessionId: a.sessionId })); } catch { /* ignore */ }
    try { const live = this.agents.get?.(a.sessionId); await Promise.resolve(live?.cancel?.({ kind: 'user' }, { keepInbox: false })); } catch { /* ignore */ }
    if (silent) { try { const live = this.agents.get?.(a.sessionId); await Promise.resolve(live?.whenIdle?.()); } catch { /* ignore */ } }
    if (!(a as any).monitoring && !a.done) await this.finalize(a, 'stopped', a.note || '已停止，未执行电脑操作。');
  }

  private async finalize(a: CuaActive, stage: CuaStage, note?: string, usageOverride?: RunUsage): Promise<void> {
    if (a.done) return; if (a.finalizing) return a.finalizing;
    a.finalizing = (async () => {
      a.done = true; if (a.timer) clearTimeout(a.timer); if (a.heartbeat) clearInterval(a.heartbeat);
      a.stage = stage; if (note) a.note = note;
      let bot: BotIdentity | undefined; try { bot = await this.opts.service.get(a.botId); } catch { /* ignore */ }
      const usage = usageOverride ?? (bot ? await this.usageFor(bot, a) : { inputTokens: 0, outputTokens: 0, cacheHitTokens: 0, cacheMissTokens: 0, reasoningTokens: 0, costCny: undefined, costKind: 'unknown' as const });
      const aborted = stage === 'stopped';
      const ok = stage === 'completed';
      const safeNote = String(a.note || (ok ? '电脑操作完成。' : '电脑操作未完成。')).replace(/[\r\n]+/g, ' ').slice(0, 400);
      const rec: RunRecord = {
        id: a.runId, botId: a.botId, trigger: 'manual', startedAt: a.startedAt, endedAt: this.now(), dryRun: false,
        status: aborted ? 'aborted' : ok ? 'success' : 'failed', steps: [{ index: 0, kind: 'llm', name: 'cua-session', durationMs: Math.max(0, Date.now() - Date.parse(a.startedAt)), args: { cuaMode: 'host-managed-manual', sessionId: a.sessionId, preset: PRESET_ID }, result: { output: safeNote }, ...(ok ? {} : { error: { code: 'CUA_' + stage.toUpperCase(), message: safeNote } }) }],
        usage, ...(ok ? {} : { error: { code: 'CUA_' + stage.toUpperCase(), message: safeNote } }),
        cua: { sessionId: a.sessionId, status: stage === 'completed' || stage === 'stopped' ? stage : stage === 'denied' || stage === 'timed_out' ? stage : 'failed', ...(a.pendingInput?.length ? { pendingInput: a.pendingInput } : {}), redacted: true, note: safeNote },
      };
      try { await this.opts.service.saveRun(rec); } catch { /* best effort */ }
      await this.releaseLock(a.runId);
      try { const act = this.readActive(); if (act?.runId === a.runId) await fsp.unlink(this.activePath); } catch { /* ignore */ }
      // 保留终态供客户端读取一次；下一次 start 时被新 active 覆盖。把 active 的 done 保留，status 仍能显示终态。
    })();
    return a.finalizing;
  }
}

// 小工具：避免同步读锁时引入额外类型体操。
function requireFsRead(file: string): string { let out = ''; const fs = requireNodeFs(); out = fs.readFileSync(file, 'utf8'); return out; }
function requireFsWrite(file: string, text: string) { requireNodeFs().writeFileSync(file, text, 'utf8'); }
function requireNodeFs(): any { return nodeFs; }
import * as nodeFs from 'node:fs';
