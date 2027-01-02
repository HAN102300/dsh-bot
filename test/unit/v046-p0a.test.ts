/**
 * v0.4.6 P0-A 回归
 *
 * 1. 零工具空转绝不再记 success（NO_USABLE_TOOLS）
 * 2. CUA-only Bot 的通用「执行 / 重跑 / 先看看」明确阻断并指路「电脑操作」卡片
 * 3. 手动触发 prompt 标明来源与演习；模型自动切换写进 RunRecord 可审计
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { BotService } from '../../src/service.js';
import { makeBotApiRoutes } from '../../src/api/routes.js';
import { DEFAULT_CONFIG } from '../../src/index.js';
import { buildPanelTask } from '../../src/index.js';
import { RoutineRunner } from '../../src/routine/runner.js';
import { isCuaOnlyBot } from '../../src/types.js';
import { createGoal } from '../../src/goal/state.js';

let tmpRoot: string;
let service: BotService;

const zeroUsage = () => ({ inputTokens: 1, outputTokens: 1, cacheHitTokens: 0, cacheMissTokens: 0, reasoningTokens: 0 });

function makeRes() {
  const res: any = {
    statusCode: 0, headers: {} as Record<string, string>, body: null as any,
    setHeader(k: string, v: string) { this.headers[k] = v; },
    end(raw: string) { this.body = raw ? JSON.parse(raw) : null; },
  };
  return res;
}
function makeReq(method: string, url: string, body?: unknown) {
  const req: any = body === undefined
    ? { method, url, headers: { host: 'localhost:3210' } }
    : Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = method; req.url = url;
  req.headers = { host: 'localhost:3210', 'content-type': 'application/json', 'x-dsh-bot': '1' };
  return req;
}
async function call(routes: any[], method: string, url: string, body?: unknown) {
  const route = routes.find((r) => r.path === url.split('?')[0]);
  if (!route) throw new Error('route not found: ' + url);
  const res = makeRes();
  await route.handler(makeReq(method, url, body), res);
  return { status: res.statusCode, body: res.body };
}

beforeEach(async () => {
  tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-bot-p0a-'));
  service = new BotService({}, { ...DEFAULT_CONFIG, homeDir: tmpRoot });
});
afterEach(async () => {
  await fsp.rm(tmpRoot, { recursive: true, force: true });
});

describe('v0.4.6 P0-A1 零工具空转不得记成功', () => {
  function makeRunner(listTools: any[], text = '我做完了。') {
    return new RoutineRunner({
      service,
      llm: async () => ({ text, usage: zeroUsage() }),
      tools: {
        has: (n: string) => listTools.some((t) => t.name === n),
        call: async () => ({ ok: true }),
        list: () => listTools,
      },
      newId: (p) => `${p}_p0a`,
      nowIso: () => new Date().toISOString(),
      snapshotEnabled: false,
    });
  }

  it('toolSchemas=0 时即使模型返回正常文本也必须 failed / NO_USABLE_TOOLS，且不据此改目标', async () => {
    const bot = await service.create({ name: '仅CUA', role: '操作电脑' });
    const goal = createGoal('goal_p0a_keep', { description: '打开网站', type: 'one-shot' }, new Date().toISOString());
    await service.saveGoal(bot.id, goal);
    // 空宿主工具清单等价于真实事故：CUA-only Bot 在通用 root 下 13 个查询工具全被白名单拦光
    const r = makeRunner([], '我已完成（但没有可用工具，实际未执行）。');
    const rec = await r.runTask(bot.id, '打开网站', { dryRun: false, trigger: 'manual' });
    expect(rec.status).toBe('failed');
    expect(rec.error?.code).toBe('NO_USABLE_TOOLS');
    expect(rec.error?.message).toContain('没有拿到任何可用工具');
    expect((rec.steps[0].args as any).toolSchemas).toBe(0);
    expect((rec.steps[0].args as any).toolRounds).toBe(0);
    const after = await service.getGoal(bot.id);
    expect(after?.status).toBe('active');
    expect(after?.progress).toBe('尚未开始');
  });

  it('有工具可用时模型选择直接文本作答仍是合法 success（不误伤普通问答）', async () => {
    const bot = await service.create({ name: '普通Bot', role: '回答' });
    const r = makeRunner([{ name: 'read', description: 'read', parameters: { type: 'object', properties: {} } }], '这是直接回答。');
    const rec = await r.runTask(bot.id, '回答问题', { dryRun: false, trigger: 'manual' });
    expect(rec.status).toBe('success');
    expect(rec.error).toBeUndefined();
    expect((rec.steps[0].args as any).toolSchemas).toBe(1);
  });

  it('工具全被 allowedTools 白名单拦掉时同样判 NO_USABLE_TOOLS', async () => {
    const created = await service.create({ name: '只许读', role: '读文件' });
    const bot = await service.update(created.id, {
      capabilities: { allowShell: false, allowNetwork: false, allowWriteOutsideWorkspace: false, allowedTools: ['read'] } as any,
    });
    const r = makeRunner([{ name: 'write', description: 'write', parameters: { type: 'object', properties: {} } }], '做完了');
    const rec = await r.runTask(bot.id, '写文件', { dryRun: false, trigger: 'manual' });
    expect(rec.status).toBe('failed');
    expect(rec.error?.code).toBe('NO_USABLE_TOOLS');
  });
});

describe('v0.4.6 P0-A2 CUA-only Bot 执行入口阻断', () => {
  it('isCuaOnlyBot 判定：需要 allowComputerUse=true 且白名单只含 cua/cua_run_code', () => {
    const base = { allowComputerUse: true, allowedTools: ['cua', 'cua_run_code'] };
    expect(isCuaOnlyBot({ capabilities: base })).toBe(true);
    expect(isCuaOnlyBot({ capabilities: { ...base, allowComputerUse: false } })).toBe(false);
    expect(isCuaOnlyBot({ capabilities: { ...base, allowedTools: ['cua', 'read'] } })).toBe(false);
    expect(isCuaOnlyBot({ capabilities: { ...base, allowedTools: [] } })).toBe(false);
    expect(isCuaOnlyBot({ capabilities: { ...base, allowedTools: undefined } })).toBe(false);
  });

  function makeRoutes(opts: { ran: string[]; resolved?: any }) {
    return makeBotApiRoutes(service as any, {
      run: async (botId: string) => {
        opts.ran.push(botId);
        return { id: 'run_ok', botId, status: 'success', steps: [] } as any;
      },
      getSettings: async () => null,
      getGlobalSettings: async () => null,
      saveSettings: async () => ({}),
      getAvailableModels: async () => [{ provider: 'workbuddy', models: ['deepseek-v4.1-flash'] }],
      resolveRunnableModel: async () => opts.resolved ?? null,
    } as any) as any;
  }

  it('/run 与 /dry-run 都明确拒绝 CUA-only Bot（409 CUA_REQUIRES_MANUAL），不跑 runner、不改模型绑定', async () => {
    const created = await service.create({
      name: 'CUA Bot', role: '操作 Chrome',
      model: { provider: 'deepseek-account', model: 'deepseek-flash' },
    });
    const bot = await service.update(created.id, {
      capabilities: { allowShell: false, allowNetwork: false, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua', 'cua_run_code'] },
    });
    const ran: string[] = [];
    const routes = makeRoutes({ ran, resolved: { provider: 'workbuddy', model: 'deepseek-v4.1-flash', fallbackUsed: true } });
    const r1 = await call(routes, 'POST', '/_dsh-bot/run', { botId: bot.id, confirm: true });
    expect(r1.status).toBe(409);
    expect(r1.body.code).toBe('CUA_REQUIRES_MANUAL');
    expect(r1.body.message).toContain('电脑操作');
    expect(r1.body.message).toContain('确认并打开会话');
    const r2 = await call(routes, 'POST', '/_dsh-bot/dry-run', { botId: bot.id });
    expect(r2.status).toBe(409);
    expect(r2.body.code).toBe('CUA_REQUIRES_MANUAL');
    expect(r2.body.message).toContain('不会调用桌面操作');
    expect(ran).toHaveLength(0);
    expect((await service.get(bot.id)).model.provider).toBe('deepseek-account');
  });

  it('非 CUA-only（允许 read+cua 或未开 CUA）仍可走原有 /run 通道', async () => {
    const createdWithRead = await service.create({
      name: '混合', role: '读+电脑',
      model: { provider: 'workbuddy', model: 'deepseek-v4.1-flash' },
    });
    const withRead = await service.update(createdWithRead.id, {
      capabilities: { allowShell: false, allowNetwork: false, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua', 'read'] },
    });
    const noCua = await service.create({
      name: '未开CUA', role: '普通',
      model: { provider: 'workbuddy', model: 'deepseek-v4.1-flash' },
    });
    const ran: string[] = [];
    const routes = makeRoutes({ ran });
    for (const bot of [withRead, noCua]) {
      const r = await call(routes, 'POST', '/_dsh-bot/run', { botId: bot.id, confirm: true });
      expect(r.status).toBe(200);
      expect(r.body.ok).toBe(true);
    }
    expect(ran).toEqual([withRead.id, noCua.id]);
  });
});

describe('v0.4.6 P0-A3 触发来源与自动切换审计', () => {
  it('buildPanelTask 标明手动/定时来源与 dry-run；显式任务仍保留正文', () => {
    const bot = { name: '测试', role: '巡检' };
    const goal = { description: '检查站点', status: 'active', progress: '尚未开始', type: 'one-shot' };
    const manual = buildPanelTask(bot, goal, [], undefined, { trigger: 'manual', dryRun: false });
    expect(manual).toContain('trigger=manual');
    expect(manual).toContain('不是定时巡检');
    expect(manual).toContain('请推进你正在守的目标：检查站点');
    const goalTask = buildPanelTask(bot, goal, [], undefined, { trigger: 'goal' });
    expect(goalTask).toContain('trigger=goal');
    expect(goalTask).not.toContain('不是定时巡检');
    const dry = buildPanelTask(bot, undefined, [], undefined, { trigger: 'manual', dryRun: true });
    expect(dry).toContain('dry-run');
    expect(dry).toContain('不会调用电脑操作');
    const explicit = buildPanelTask(bot, goal, [], '只看 Chrome 是否在运行', { trigger: 'manual' });
    expect(explicit).toContain('手动发起');
    expect(explicit).toContain('只看 Chrome 是否在运行');
  });

  it('/run 自动切换模型写进 RunRecord.modelSwitch 并回传 notice（可审计）', async () => {
    const bot = await service.create({
      name: '旧模型', role: '测试', model: { provider: 'deepseek-account', model: 'deepseek-flash' },
    });
    const record: any = {
      id: 'run_switch_audit', botId: bot.id, trigger: 'manual', startedAt: new Date().toISOString(), endedAt: '',
      dryRun: false, status: 'success', steps: [{ index: 0, kind: 'llm', name: 'task', args: { prompt: 'x' }, durationMs: 1, result: { output: 'ok' } }],
      usage: zeroUsage(),
    };
    const routes = makeBotApiRoutes(service as any, {
      run: async () => record,
      getSettings: async () => null,
      getGlobalSettings: async () => null,
      saveSettings: async () => ({}),
      getAvailableModels: async () => [{ provider: 'workbuddy', models: ['deepseek-v4.1-flash'] }],
      resolveRunnableModel: async () => ({ provider: 'workbuddy', model: 'deepseek-v4.1-flash', fallbackUsed: true }),
    } as any) as any;
    const r = await call(routes, 'POST', '/_dsh-bot/run', { botId: bot.id, confirm: true });
    expect(r.status).toBe(200);
    expect(r.body.notice).toContain('已自动切换');
    const saved = await service.getRun(bot.id, 'run_switch_audit');
    expect(saved.modelSwitch).toMatchObject({
      from: 'deepseek-account/deepseek-flash',
      to: 'workbuddy/deepseek-v4.1-flash',
      reason: 'bound_model_unavailable',
    });
    expect(saved.modelSwitch?.note).toContain('已自动切换');
    expect((saved.steps[0].args as any).modelSwitch).toContain('已自动切换');
    expect((await service.get(bot.id)).model.provider).toBe('workbuddy');
  });
});
