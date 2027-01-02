import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fsp from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path';
import { BotService } from '../../src/service.js'; import { DEFAULT_CONFIG } from '../../src/index.js'; import { CuaCoordinator } from '../../src/cua/coordinator.js';
let root: string; let service: BotService;
async function waitRun(botId: string, runId: string) { for (let i = 0; i < 60; i++) { try { const r = await service.getRun(botId, runId); if (r) return r; } catch { /* not yet saved */ } await new Promise((r) => setTimeout(r, 20)); } return await service.getRun(botId, runId); }
beforeEach(async () => { root = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-bot-cua-')); service = new BotService({}, { ...DEFAULT_CONFIG, homeDir: root }); });
afterEach(async () => { await fsp.rm(root, { recursive: true, force: true }); });
async function mkBot() { return service.create({ name: 'CUA测试', role: '测试电脑操作', model: { provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: 'high' } }); }
function fakeCtx(waitImpl: any, over: any = {}) {
 const info: any = { registrations: 0, prompts: [] as any[], cancelled: [] as any[], selectCalls: [] as any[] };
 const live = { model: { select: (sel: any) => { info.selectCalls.push(sel); } }, cancel: (reason: any, opts: any) => { info.cancelled.push({ reason, opts }); return Promise.resolve(); }, whenIdle: () => Promise.resolve(), session: { id: 's1', ...(over.snapshotEvents ? { snapshotEvents: over.snapshotEvents } : {}) } };
 const svcs: any = {
  agentPresets: { register: async (d: any) => { info.registrations++; info.definition = d; return async () => {}; }, resolve: async (id: string) => ({ id, broken: null }) },
  sessionController: { create: async (o: any) => { info.createArg = o; return { sessionId: 's1', agentPreset: 'dsh-bot-cua-v1' }; }, prompt: async (p: any, signal: any) => { info.prompts.push(p); return { accepted: true }; }, wait: waitImpl, cancel: async (x: any) => { info.cancelled.push({ session: x.sessionId }); return { accepted: true }; } },
  agents: { get: (id: string) => id === 's1' ? live : undefined }, sessionProjections: { getProjections: () => ({ values: { tokenUsage: over.usage ?? { uncachedInputTokens: 100, cacheReadTokens: 10, cacheWriteTokens: 5, outputTokens: 40 } } }) },
 }; return { ctx: { get: (n: string) => svcs[n] }, info };
}
describe('v0.4.1 实验性手动 CUA 协调器（fake host）', () => {
 it('专用受限 preset 注册 → start 等可见会话 → ready 选模型/prompt → wait idle 保存脱敏 RunRecord 并释放锁', async () => {
  const bot = await service.update((await mkBot()).id, { capabilities: { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] } });
  const { ctx, info } = fakeCtx(async () => ({ reason: 'idle', output: { records: [{ type: 'assistant/message', text: 'CUA_RESULT: DONE not saved raw' }] } }));
  const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_test' });
  const st = await c.status(bot.id); expect(st.code).toBe('READY'); expect(st.available).toBe(true);
  const started = await c.start(bot.id, '打开记事本'); expect(started.ok).toBe(true); expect(started.sessionId).toBe('s1');
  expect(info.definition.id).toBe('dsh-bot-cua-v1'); expect(JSON.stringify(info.definition.plugins)).toContain('cua_run_code'); expect(JSON.stringify(info.definition.plugins)).not.toContain('tool-pwsh'); expect(info.definition.plugins.find((p: any) => p.id === 'tool-registry-native').config.allow).toEqual(['cua_run_code']);
  expect(info.createArg.agentPreset).toBe('dsh-bot-cua-v1'); expect(info.createArg.cwd).toBe(bot.workspace); expect(info.prompts).toHaveLength(0);
  const busy = await c.status(bot.id); expect(busy.code).toBe('BUSY'); expect(busy.active.sessionId).toBe('s1');
  expect((await c.start(bot.id)).ok).toBe(false);
  const ready = await c.focusReady(started.runId!, 's1'); expect(ready.ok).toBe(true); expect(info.prompts).toHaveLength(1); expect(info.selectCalls[0]).toEqual({ provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: 'high' });
  const rec = await waitRun(bot.id, started.runId!);
  expect(rec.status).toBe('success'); expect(rec.trigger).toBe('manual'); expect(rec.dryRun).toBe(false); expect(rec.cua?.status).toBe('completed'); expect(rec.cua?.redacted).toBe(true); expect(rec.cua?.pendingInput).toBeUndefined(); expect(rec.cua?.sessionId).toBe('s1'); expect(JSON.stringify(rec)).not.toContain('not saved raw');
  expect(rec.usage.costKind).toBe('exact'); expect(rec.usage.inputTokens).toBe(115); expect(rec.usage.outputTokens).toBe(40);
  await expect(fsp.stat(path.join(root, 'cua-desktop.lock'))).rejects.toThrow(); const after = await c.status(bot.id); expect(after.code).toBe('READY'); expect(after.active.stage).toBe('completed');
 });
 it('input-required 授权等待期间退避，不忙循环饿死宿主事件循环', async () => {
  const bot = await service.update((await mkBot()).id, { capabilities: { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] } });
  let waitCalls = 0; const { ctx } = fakeCtx(async () => { waitCalls++; return { reason: 'input-required', state: { pendingInput: ['question'] } }; });
  const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_busy' }); const s = await c.start(bot.id); expect(s.ok).toBe(true); expect((await c.focusReady(s.runId!, 's1')).ok).toBe(true);
  await new Promise((r) => setTimeout(r, 220)); expect(waitCalls).toBeLessThanOrEqual(2); const st = await c.status(bot.id); expect(st.active.stage).toBe('waiting_approval'); expect(st.active.pendingInput).toEqual(['question']);
  expect((await c.stop(s.runId!)).ok).toBe(true); const rec = await waitRun(bot.id, s.runId!); expect(rec.status).toBe('aborted'); expect(waitCalls).toBeLessThanOrEqual(3);
 });
 it('任务未完成或缺少明确完成标记时不能记为 success', async () => {
  const bot0 = await mkBot(); const caps = { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] };
  for (const [suffix, text] of [['notdone', '应用未运行，没有操作。CUA_RESULT: NOT_DONE: 应用未运行'], ['nomarker', '我做完了']] as const) {
    const bot = await service.update(bot0.id, { capabilities: caps }); let n = 0; const { ctx } = fakeCtx(async () => ({ reason: 'idle', output: { records: [{ type: 'assistant/message', text }] } }));
    const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_' + suffix + '_' + (++n) });
    // 每次重新取 bot 和 runId，避免同名覆盖；不同 id 由计数器保证。
    const s = await c.start(bot.id); expect(s.ok).toBe(true); expect((await c.focusReady(s.runId!, 's1')).ok).toBe(true); const rec = await waitRun(bot.id, s.runId!);
    expect(rec.status).toBe('failed'); expect(rec.cua?.status).toBe('failed'); expect(rec.error?.code).toBe('CUA_FAILED'); expect(JSON.stringify(rec)).not.toContain('应用未运行，没有操作');
  }
 });
 it('进程崩溃后把上次未完成的 CUA 运行补记为 failed(CUA_INTERRUPTED)，不自动重试', async () => {
  const bot = await service.update((await mkBot()).id, { capabilities: { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] } });
  const deadPid = 999999;
  await fsp.writeFile(path.join(root, 'cua-active.json'), JSON.stringify({ pid: deadPid, runId: 'run_crashed', botId: bot.id, sessionId: 'session_crashed', startedAt: '2026-12-21T01:00:00.000Z', stage: 'running', heartbeatAt: Date.now() - 10 * 60_000 }), 'utf8');
  const { ctx } = fakeCtx(async () => ({ reason: 'idle', output: { records: [] } }));
  const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_rec' });
  const st = await c.status(bot.id); expect(st.code).toBe('READY');
  const rec = await waitRun(bot.id, 'run_crashed');
  expect(rec.status).toBe('failed'); expect(rec.error?.code).toBe('CUA_INTERRUPTED'); expect(rec.cua?.status).toBe('failed'); expect(rec.cua?.redacted).toBe(true);
  expect(JSON.stringify(rec)).toContain('不会自动重试');
  await expect(fsp.stat(path.join(root, 'cua-active.json'))).rejects.toThrow();
 });
 it('start 前先补记上一进程遗留的中断 run，再写新的活跃标记（不覆盖丢失）', async () => {
  const bot = await service.update((await mkBot()).id, { capabilities: { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] } });
  await fsp.writeFile(path.join(root, 'cua-active.json'), JSON.stringify({ pid: 999998, runId: 'run_prev_crashed', botId: bot.id, sessionId: 'session_prev', startedAt: '2026-12-21T01:00:00.000Z', stage: 'running', heartbeatAt: Date.now() - 10 * 60_000 }), 'utf8');
  const { ctx } = fakeCtx(async () => ({ reason: 'idle', output: { records: [{ type: 'assistant/message', text: 'CUA_RESULT: DONE' }] } }));
  const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_next' });
  // 不先调用 status()：直接 start() 也要补记旧 run
  const s = await c.start(bot.id, '新任务'); expect(s.ok).toBe(true);
  const old = await waitRun(bot.id, 'run_prev_crashed');
  expect(old.status).toBe('failed'); expect(old.error?.code).toBe('CUA_INTERRUPTED');
  const act = JSON.parse(await fsp.readFile(path.join(root, 'cua-active.json'), 'utf8'));
  expect(act.runId).toBe(s.runId); expect(act.runId).not.toBe('run_prev_crashed');
  await c.focusReady(s.runId!, 's1'); await waitRun(bot.id, s.runId!);
 });
 it('已有终态记录时恢复只清理活跃标记，不把成功记录覆盖成中断失败', async () => {
  const bot = await service.update((await mkBot()).id, { capabilities: { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] } });
  await service.saveRun({ id: 'run_done_ok', botId: bot.id, trigger: 'manual', startedAt: '2026-12-21T01:00:00.000Z', endedAt: '2026-12-21T01:00:09.000Z', dryRun: false, status: 'success', steps: [], usage: { inputTokens: 1, outputTokens: 1, cacheHitTokens: 0, cacheMissTokens: 0, reasoningTokens: 0 } } as any);
  await fsp.writeFile(path.join(root, 'cua-active.json'), JSON.stringify({ pid: 999997, runId: 'run_done_ok', botId: bot.id, sessionId: 's_done', startedAt: '2026-12-21T01:00:00.000Z', stage: 'completed', heartbeatAt: Date.now() - 10 * 60_000 }), 'utf8');
  const { ctx } = fakeCtx(async () => ({ reason: 'idle', output: { records: [] } }));
  const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_x' });
  const st = await c.status(bot.id); expect(st.code).toBe('READY');
  const rec = await service.getRun(bot.id, 'run_done_ok');
  expect(rec.status).toBe('success'); expect(rec.error).toBeUndefined();
  await expect(fsp.stat(path.join(root, 'cua-active.json'))).rejects.toThrow();
 });
 it('正常完成后删除活跃标记，重启不会把它误记为中断', async () => {
  const bot = await service.update((await mkBot()).id, { capabilities: { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] } });
  const { ctx } = fakeCtx(async () => ({ reason: 'idle', output: { records: [{ type: 'assistant/message', text: 'CUA_RESULT: DONE' }] } }));
  const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_ok' });
  const s = await c.start(bot.id); await c.focusReady(s.runId!, 's1'); await waitRun(bot.id, s.runId!);
  await new Promise((r) => setTimeout(r, 30));
  await expect(fsp.stat(path.join(root, 'cua-active.json'))).rejects.toThrow();
  const c2 = new CuaCoordinator({ ctx, service, newId: (p) => p + '_ok2' }); await c2.status(bot.id);
  const rec = await service.getRun(bot.id, s.runId!); expect(rec.status).toBe('success'); expect(rec.error).toBeUndefined();
 });
 it('stop 取消宿主会话、清队列、等待释放并记为 aborted/stopped', async () => {
  const bot = await service.update((await mkBot()).id, { capabilities: { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] } });
  const waitImpl = (o: any, signal: AbortSignal) => new Promise((_, reject) => { signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
  const { ctx, info } = fakeCtx(waitImpl); const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_stop' });
  const s = await c.start(bot.id); expect(s.ok).toBe(true); await c.focusReady(s.runId!, 's1'); await new Promise((r) => setTimeout(r, 10));
  expect((await c.stop(s.runId!)).ok).toBe(true);
  const rec = await waitRun(bot.id, s.runId!); expect(rec.status).toBe('aborted'); expect(rec.cua?.status).toBe('stopped'); expect(info.cancelled.some((x: any) => x.opts && x.opts.keepInbox === false)).toBe(true);
  await expect(fsp.stat(path.join(root, 'cua-desktop.lock'))).rejects.toThrow();
 });
 it('未开启 CUA 的 Bot、缺宿主服务、等待 openSession 超时都不执行；不退回 agentless', async () => {
  const bot = await mkBot(); const { ctx } = fakeCtx(async () => ({ reason: 'idle', output: { records: [] } })); const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_no' });
  expect((await c.status(bot.id)).code).toBe('BOT_NOT_ENABLED'); expect((await c.start(bot.id)).code).toBe('BOT_NOT_ENABLED');
  const empty = new CuaCoordinator({ ctx: { get: () => undefined }, service, newId: (p) => p + '_u' }); const st = await empty.status(); expect(st.code).toBe('HOST_UNAVAILABLE'); expect(st.available).toBe(false);
  const b2 = await service.update(bot.id, { capabilities: { ...bot.capabilities, allowComputerUse: true, allowedTools: ['cua'] } }); const c2 = new CuaCoordinator({ ctx, service, newId: (p) => p + '_timeout' }); const s = await c2.start(b2.id);
  expect(s.ok).toBe(true); const stop = await c2.stop(s.runId!); expect(stop.ok).toBe(true); await new Promise((r) => setTimeout(r, 20)); const rec = await service.getRun(b2.id, s.runId!); expect(rec.status).toBe('aborted');
 });
});

// ============================================================
// v0.4.3：CUA 状态判定回归（DSH 0.4.0-rc.1 真机日志形态）
// ============================================================
describe('v0.4.3 CUA 状态判定只采信结构化错误码与最终文本', () => {
 const rc1Records = (finalText: string, toolTexts: string[] = [], reasoning = '') => [
  ...toolTexts.map((t, i) => ({ type: 'tool/result', seq: i + 1, data: { message: { role: 'tool', toolCallId: 'call_' + i, content: [{ type: 'text', text: t }] } } })),
  { type: 'assistant/message', seq: 90, data: { message: { role: 'assistant', content: [...(reasoning ? [{ type: 'reasoning', text: reasoning }] : []), { type: 'text', text: finalText }] } } },
 ];
 it('reasoning 里引用提示词的「拒绝/超时/cancelled」不应把成功误判为 denied/timed_out/stopped', async () => {
  const { statusFromOutput } = await import('../../src/cua/coordinator.js');
  const reasoning = '用户提示词说：不要绕过用户拒绝或超时，不要自动重试；取消后也不重试。Could be denied or cancelled.';
  const recs = rc1Records('已通过可访问性定位到 Chrome 地址栏并回车。\nCUA_RESULT: DONE', ['{ dispatched: true, foregroundChanged: true }'], reasoning);
  const v = statusFromOutput(recs as any);
  expect(v.stage).toBe('completed');
 });
 it('工具结果里的真实拒绝/超时/停止码仍分别判为 denied / timed_out / stopped', async () => {
  const { statusFromOutput } = await import('../../src/cua/coordinator.js');
  expect(statusFromOutput(rc1Records('CUA_RESULT: DONE', ['Error: APP_ACCESS_DENIED: 用户拒绝']) as any).stage).toBe('denied');
  expect(statusFromOutput(rc1Records('CUA_RESULT: DONE', ['Error: SYSTEM_INPUT_APPROVAL_TIMED_OUT']) as any).stage).toBe('timed_out');
  expect(statusFromOutput(rc1Records('CUA_RESULT: DONE', ['Error: ABORTCancelled']) as any).stage).toBe('stopped');
 });
 it('最终文本 CUA_RESULT: NOT_DONE 或缺标记都不算成功；旧扁平形态仍兼容', async () => {
  const { statusFromOutput } = await import('../../src/cua/coordinator.js');
  expect(statusFromOutput(rc1Records('未完成。CUA_RESULT: NOT_DONE: 应用未运行') as any).stage).toBe('failed');
  expect(statusFromOutput(rc1Records('我做完了但没有标记') as any).stage).toBe('failed');
  expect(statusFromOutput([{ type: 'assistant/message', text: 'CUA_RESULT: DONE' }] as any).stage).toBe('completed');
  expect(statusFromOutput([] as any).stage).toBe('failed');
 });
});

// ============================================================
// v0.4.6 P0-A0：CUA 完成判定回归（宿主真实 wire 信封形状）
// ============================================================
describe('v0.4.6 P0-A0 CUA 完成判定：解包 wait 信封，只认最终 text 块', () => {
  const wireAssistant = (seq: number, content: any[]) => ({
    type: 'event',
    event: { type: 'assistant/message', seq, time: 1790000000000 + seq, data: { turn: 1, step: 1, message: { role: 'assistant', content } } },
  });
  const wireTool = (seq: number, text: string, extra: any = {}) => ({
    type: 'event',
    event: { type: 'tool/result', seq, data: { turn: 1, step: 1, message: { role: 'tool', content: [{ type: 'text', text }], ...(extra.isError ? { isError: true } : {}) }, ...(extra.error ? { error: extra.error } : {}) } },
  });

  it('真实信封：最终 text 含 CUA_RESULT: DONE 时判 completed（2027-01-01 run_124fd27b 形状）', async () => {
    const { statusFromOutput, normalizeWaitRecords } = await import('../../src/cua/coordinator.js');
    const records = [
      // 宿主 wait() 最新在前：seq150 是最终消息
      wireAssistant(150, [
        { type: 'reasoning', text: '需要写 CUA_RESULT: DONE 而不是 CUA_RESULT: NOT_DONE，最后一行为标记。' },
        { type: 'text', text: '我已在已运行的 Google Chrome 浏览器地址栏中输入 `http://www.guozhivip.com/` 并按回车，确认“果汁导航”页面已打开。随后我已停手。\n\nCUA_RESULT: DONE' },
      ]),
      wireAssistant(139, [{ type: 'reasoning', text: 'press Enter' }, { type: 'tool-call', id: 'c1', name: 'cua_run_code', arguments: '{}' }]),
    ];
    expect(normalizeWaitRecords(records)[0].seq).toBe(150);
    expect(statusFromOutput(records).stage).toBe('completed');
    // 面向模型输出不得包含原文，只保存脱敏摘要
    expect(statusFromOutput(records).note).not.toContain('果汁导航');
  });

  it('只认最终一条 assistant 文本：更早消息的 DONE 不能作证，最终无标记判 failed', async () => {
    const { statusFromOutput } = await import('../../src/cua/coordinator.js');
    const records = [
      wireAssistant(120, [{ type: 'text', text: '中间汇报 CUA_RESULT: DONE' }]),
      wireAssistant(150, [{ type: 'text', text: '任务做完了，但没有按要求写标记。' }]),
    ];
    expect(statusFromOutput(records).stage).toBe('failed');
  });

  it('最终 text 含 NOT_DONE 时失败，即使 reasoning 里出现过 DONE；只有 reasoning 提标记不算完成', async () => {
    const { statusFromOutput } = await import('../../src/cua/coordinator.js');
    expect(statusFromOutput([
      wireAssistant(90, [{ type: 'reasoning', text: '应该写 CUA_RESULT: DONE' }, { type: 'text', text: '应用未运行。\nCUA_RESULT: NOT_DONE: 应用未运行' }]),
    ]).stage).toBe('failed');
    expect(statusFromOutput([
      wireAssistant(90, [{ type: 'reasoning', text: '最后要写 CUA_RESULT: DONE' }]),
    ]).stage).toBe('failed');
  });

  it('乱序记录按最高 seq 取最终 text；旧扁平形态继续兼容', async () => {
    const { statusFromOutput } = await import('../../src/cua/coordinator.js');
    const records = [
      wireAssistant(90, [{ type: 'text', text: 'CUA_RESULT: NOT_DONE: 旧步骤' }]),
      wireAssistant(150, [{ type: 'text', text: '完成\nCUA_RESULT: DONE' }]),
    ];
    expect(statusFromOutput(records).stage).toBe('completed');
    expect(statusFromOutput([{ type: 'assistant/message', text: 'CUA_RESULT: DONE' }] as any).stage).toBe('completed');
  });

  it('结构化工具错误码仍可判 denied / timed_out / stopped；普通 isError（CODE_RUN_FAILED）不会误判为授权拒绝', async () => {
    const { statusFromOutput } = await import('../../src/cua/coordinator.js');
    const notDone = wireAssistant(150, [{ type: 'text', text: '没有权限操作。\nCUA_RESULT: NOT_DONE: 被拒绝' }]);
    const deniedTool = wireTool(91, 'Error: APP_ACCESS_DENIED: 用户拒绝', { isError: true, error: { name: 'CuaError', code: 'APP_ACCESS_DENIED' } });
    expect(statusFromOutput([notDone, deniedTool]).stage).toBe('denied');
    expect(statusFromOutput([notDone, wireTool(92, '', { error: { code: 'SYSTEM_INPUT_APPROVAL_TIMED_OUT' } })]).stage).toBe('timed_out');
    expect(statusFromOutput([notDone, wireTool(93, 'Error: ABORTCancelled', { isError: true })]).stage).toBe('stopped');
    // CUA 执行中模型摸索 API 的普通报错不改变最终文本判定
    const done = wireAssistant(150, [{ type: 'text', text: '完成\nCUA_RESULT: DONE' }]);
    expect(statusFromOutput([done, wireTool(46, 'TypeError: x is not a function', { isError: true, error: { name: 'CodeRunFailedError', code: 'CODE_RUN_FAILED' } })]).stage).toBe('completed');
  });

  it('走真实宿主返回形状（fakeCtx.wait → SessionWaitOutput 信封）：成功记 success，不从正文抄录原文', async () => {
    const bot = await service.update((await mkBot()).id, { capabilities: { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] } });
    const waitImpl = async () => ({
      reason: 'idle',
      state: { cursor: 151, active: true, running: false, queue: null, pendingInput: [] },
      output: {
        truncated: false,
        records: [wireAssistant(150, [
          { type: 'reasoning', text: '最终最后一行 CUA_RESULT: DONE' },
          { type: 'text', text: '已按目标在 Chrome 地址栏输入并确认页面打开，随后停手。\n\nCUA_RESULT: DONE' },
        ])],
      },
    });
    const { ctx } = fakeCtx(waitImpl);
    const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_wire' });
    const s = await c.start(bot.id);
    expect(s.ok).toBe(true);
    expect((await c.focusReady(s.runId!, 's1')).ok).toBe(true);
    const rec = await waitRun(bot.id, s.runId!);
    expect(rec.status).toBe('success');
    expect(rec.cua?.status).toBe('completed');
    expect(rec.error).toBeUndefined();
    expect(JSON.stringify(rec)).not.toContain('果汁');
  });

  it('会话快照里的 tool/result 结构化错误可判 denied（output.records 本身只有 assistant/message）', async () => {
    const bot = await service.update((await mkBot()).id, { capabilities: { allowShell: false, allowNetwork: true, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua'] } });
    const waitImpl = async () => ({
      reason: 'idle',
      state: { cursor: 151, active: true, running: false, queue: null, pendingInput: [] },
      output: { truncated: false, records: [wireAssistant(150, [{ type: 'text', text: '用户拒绝了授权，无法继续。\nCUA_RESULT: NOT_DONE: 被拒绝' }])] },
    });
    const snapshotEvents = () => [
      { type: 'tool/result', seq: 91, data: { error: { name: 'CuaError', code: 'APP_ACCESS_DENIED' }, message: { role: 'tool', isError: true, content: [{ type: 'text', text: 'APP_ACCESS_DENIED' }] } } },
    ];
    const { ctx } = fakeCtx(waitImpl, { snapshotEvents });
    const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_deny' });
    const s = await c.start(bot.id);
    expect((await c.focusReady(s.runId!, 's1')).ok).toBe(true);
    const rec = await waitRun(bot.id, s.runId!);
    expect(rec.status).toBe('failed');
    expect(rec.error?.code).toBe('CUA_DENIED');
    expect(rec.cua?.status).toBe('denied');
  });
});
