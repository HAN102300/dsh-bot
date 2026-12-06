/**
 * v0.3.8 管理中心 API 测试
 *
 * 覆盖：预算编辑（/bot/update）与例行流程三端点。
 * 这些能力在 0.3.8 之前只有工具入口，没有 UI 路由。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { BotService } from '../../src/service.js';
import { makeBotApiRoutes } from '../../src/api/routes.js';
import { DEFAULT_CONFIG } from '../../src/index.js';

let tmpRoot: string;
let service: BotService;
let routes: any[];

function makeConfig(homeDir: string) {
  return { ...DEFAULT_CONFIG, homeDir };
}

function makeRes() {
  const res: any = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    body: null as any,
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    end(raw: string) {
      this.body = raw ? JSON.parse(raw) : null;
    },
  };
  return res;
}

function makeReq(method: string, url: string, body?: unknown) {
  const req: any = body === undefined
    ? { method, url, headers: { host: 'localhost:3210' } }
    : Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = method;
  req.url = url;
  req.headers = { host: 'localhost:3210', 'content-type': 'application/json' };
  return req;
}

async function call(method: string, url: string, body?: unknown) {
  const route = routes.find((r) => r.path === url.split('?')[0]);
  if (!route) throw new Error('route not found: ' + url);
  const res = makeRes();
  await route.handler(makeReq(method, url, body), res);
  return { status: res.statusCode, body: res.body };
}

const ROUTINE_YAML = [
  'apiVersion: dsh-bot/v1',
  'kind: Routine',
  'metadata:',
  '  id: weekly-clean',
  '  name: 每周整理',
  '  version: 1',
  'spec:',
  '  triggers:',
  '    - type: manual',
  '  params: {}',
  '  steps:',
  '    - type: llm',
  '      id: step1',
  '      prompt: 说一句你好',
].join('\n');

beforeEach(async () => {
  tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-bot-console-'));
  service = new BotService({}, makeConfig(tmpRoot));
  routes = makeBotApiRoutes(service as any, {
    run: async () => ({}) as any,
    getSettings: async () => null,
    getGlobalSettings: async () => null,
    saveSettings: async () => ({}),
  } as any) as any;
});

afterEach(async () => {
  await fsp.rm(tmpRoot, { recursive: true, force: true });
});

describe('预算编辑（/bot/update）', () => {
  it('应保存每日 / 每月上限与超限策略', async () => {
    const bot = await service.create({ name: '预算测试', role: '测试预算' });
    const { status, body } = await call('POST', '/_dsh-bot/bot/update', {
      botId: bot.id,
      budget: { dailyCny: 2, monthlyCny: 20, onExceed: 'downgrade' },
    });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    const next = await service.get(bot.id);
    expect(next.budget.dailyCny).toBe(2);
    expect(next.budget.monthlyCny).toBe(20);
    expect(next.budget.onExceed).toBe('downgrade');
  });

  it('每日预算非法时应 400', async () => {
    const bot = await service.create({ name: '预算测试', role: '测试预算' });
    for (const dailyCny of [0, -1, 1001]) {
      const { status, body } = await call('POST', '/_dsh-bot/bot/update', {
        botId: bot.id,
        budget: { dailyCny, monthlyCny: 100 },
      });
      expect(status).toBe(400);
      expect(body.code).toBe('INVALID_ARGS');
    }
  });

  it('每月上限小于每日上限时应 400', async () => {
    const bot = await service.create({ name: '预算测试', role: '测试预算' });
    const { status } = await call('POST', '/_dsh-bot/bot/update', {
      botId: bot.id,
      budget: { dailyCny: 10, monthlyCny: 5 },
    });
    expect(status).toBe(400);
  });
});

describe('例行流程（/routines）', () => {
  it('保存 → 列表 → 读取 YAML → 删除', async () => {
    const bot = await service.create({ name: '流程测试', role: '测试流程' });

    const saved = await call('POST', '/_dsh-bot/routines/save', {
      botId: bot.id,
      yaml: ROUTINE_YAML,
    });
    expect(saved.status).toBe(200);

    const list = await call('GET', '/_dsh-bot/routines?botId=' + bot.id);
    expect(list.status).toBe(200);
    expect(list.body.value.routines).toHaveLength(1);
    expect(list.body.value.routines[0].name).toBe('每周整理');

    const one = await call(
      'GET',
      '/_dsh-bot/routines?botId=' + bot.id + '&routineId=weekly-clean',
    );
    expect(one.status).toBe(200);
    expect(one.body.value.yaml).toContain('weekly-clean');

    const removed = await call('POST', '/_dsh-bot/routines/remove', {
      botId: bot.id,
      routineId: 'weekly-clean',
    });
    expect(removed.status).toBe(200);
    const after = await call('GET', '/_dsh-bot/routines?botId=' + bot.id);
    expect(after.body.value.routines).toHaveLength(0);
  });

  it('非法 YAML 应 400，且不落盘', async () => {
    const bot = await service.create({ name: '流程测试', role: '测试流程' });
    const { status } = await call('POST', '/_dsh-bot/routines/save', {
      botId: bot.id,
      yaml: 'not: [valid',
    });
    expect(status).toBe(400);
    expect(fs.existsSync(service.routinesDir(bot.id))).toBe(true);
    const list = await call('GET', '/_dsh-bot/routines?botId=' + bot.id);
    expect(list.body.value.routines).toHaveLength(0);
  });

  it('未知 botId 应 404', async () => {
    const { status } = await call('GET', '/_dsh-bot/routines?botId=bot_nope');
    expect(status).toBe(404);
  });
});

/**
 * v0.3.12 回归：/runs/aggregate 必须回传运行输出
 *
 * 缺陷形态：aggregate 曾把 steps 映射成 { kind, name }，把 result 整个丢掉；
 * 运行详情弹窗的「运行输出」正是从 steps[].result.output 推导的
 * （runs/list 有 outputPreview，aggregate 没有），于是从设置页打开每条记录，
 * 运行输出恒为空——数据在磁盘上，只是没被送出来。
 */
describe('运行记录聚合（/runs/aggregate）', () => {
  const usage = {
    inputTokens: 10,
    outputTokens: 5,
    cacheHitTokens: 0,
    cacheMissTokens: 0,
    reasoningTokens: 0,
  };

  function makeRun(botId: string, id: string, output: string) {
    return {
      id,
      botId,
      trigger: 'manual',
      startedAt: '2026-11-29T00:00:00.000Z',
      endedAt: '2026-11-29T00:00:10.000Z',
      dryRun: false,
      status: 'success',
      usage,
      steps: [
        { index: 0, kind: 'llm', name: 'task', durationMs: 120, result: { output } },
      ],
    };
  }

  it('应回传 outputPreview（弹窗第一优先数据源）', async () => {
    const bot = await service.create({ name: '聚合测试', role: '测试输出' });
    await service.saveRun(makeRun(bot.id, 'run_out_1', '本轮抓取完成：npm 近 7 天 1029') as any);

    const { status, body } = await call('GET', '/_dsh-bot/runs/aggregate?limit=20');
    expect(status).toBe(200);
    const run = body.value.runs.find((r: any) => r.id === 'run_out_1');
    expect(run).toBeTruthy();
    expect(run.outputPreview).toBe('本轮抓取完成：npm 近 7 天 1029');
  });

  it('应回传 llm 步骤的 result.output（弹窗第二数据源）', async () => {
    const bot = await service.create({ name: '聚合测试2', role: '测试输出' });
    await service.saveRun(makeRun(bot.id, 'run_out_2', '输出内容 ABC') as any);

    const { body } = await call('GET', '/_dsh-bot/runs/aggregate?limit=20');
    const run = body.value.runs.find((r: any) => r.id === 'run_out_2');
    const llm = run.steps.find((s: any) => s.kind === 'llm');
    expect(llm.result).toBeTruthy();
    expect(llm.result.output).toBe('输出内容 ABC');
  });

  it('空输出要保留成空串，不能被当成「没有字段」', async () => {
    const bot = await service.create({ name: '聚合测试3', role: '测试空输出' });
    await service.saveRun(makeRun(bot.id, 'run_out_3', '') as any);

    const { body } = await call('GET', '/_dsh-bot/runs/aggregate?limit=20');
    const run = body.value.runs.find((r: any) => r.id === 'run_out_3');
    expect(run.steps[0]).toHaveProperty('result');
    expect(run.steps[0].result.output).toBe('');
  });
});
// ============================================================
// issue #3：执行前检查遇到不可用模型应自动切换，而不是直接 400
// ============================================================

describe('执行前检查自动切换模型（issue #3）', () => {
  const AVAILABLE = [
    { provider: 'deepseek-official', models: ['deepseek-v4-pro'] },
    { provider: 'deepseek-account', models: ['deepseek-flash'] },
  ];

  function makeRoutes(opts: { resolved: any; ran?: string[] }) {
    const ran = opts.ran ?? [];
    return makeBotApiRoutes(service as any, {
      run: async (botId: string) => {
        ran.push(botId);
        return { id: 'run_ok', status: 'success' } as any;
      },
      getSettings: async () => null,
      getGlobalSettings: async () => null,
      saveSettings: async () => ({}),
      getAvailableModels: async () => AVAILABLE,
      resolveRunnableModel: async () => opts.resolved,
    } as any) as any;
  }

  async function callRoute(rt: any[], method: string, url: string, body?: unknown) {
    const route = rt.find((r: any) => r.path === url.split('?')[0]);
    if (!route) throw new Error('route not found: ' + url);
    const res: any = {
      statusCode: 0,
      headers: {} as Record<string, string>,
      body: null,
      setHeader(k: string, v: string) { this.headers[k] = v; },
      end(raw: string) { this.body = raw ? JSON.parse(raw) : null; },
    };
    await route.handler(makeReq(method, url, body), res);
    return { status: res.statusCode, body: res.body };
  }

  it('provider 不存在时应自动切换并继续执行，且回传 notice', async () => {
    const ran: string[] = [];
    const rt = makeRoutes({
      resolved: { provider: 'deepseek-official', model: 'deepseek-v4-pro', fallbackUsed: true },
      ran,
    });
    const bot = await service.create({ name: '默认模型', role: '测试自动切换' });
    // 模拟真实场景：Bot 里写的是环境不存在的 deepseek
    expect(bot.model.provider).toBe('deepseek');

    const { status, body } = await callRoute(rt, 'POST', '/_dsh-bot/run', {
      botId: bot.id,
      dryRun: false,
      confirm: true,
    });

    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(ran).toContain(bot.id);
    expect(body.notice).toContain('已自动切换');
    // 切换结果应落盘，避免下次执行又要再切一次
    const after = await service.get(bot.id);
    expect(after.model.provider).toBe('deepseek-official');
    expect(after.model.model).toBe('deepseek-v4-pro');
  });

  it('解析不出可用模型时仍应按原逻辑报 400', async () => {
    const rt = makeRoutes({ resolved: null });
    const bot = await service.create({ name: '无解', role: '测试报错' });

    const { status, body } = await callRoute(rt, 'POST', '/_dsh-bot/run', {
      botId: bot.id,
      dryRun: false,
      confirm: true,
    });

    expect(status).toBe(400);
    expect(body.code).toBe('PRECHECK_FAILED');
  });

  it('模型已可用时不应改写绑定', async () => {
    const rt = makeRoutes({
      resolved: { provider: 'deepseek-account', model: 'deepseek-flash', fallbackUsed: false },
    });
    const bot = await service.create({
      name: '已可用',
      role: '测试不改写',
      model: { provider: 'deepseek-account', model: 'deepseek-flash' } as any,
    });

    const { status, body } = await callRoute(rt, 'POST', '/_dsh-bot/run', {
      botId: bot.id,
      dryRun: false,
      confirm: true,
    });

    expect(status).toBe(200);
    expect(body.notice).toBeUndefined();
    const after = await service.get(bot.id);
    expect(after.model.provider).toBe('deepseek-account');
  });
});
// ============================================================
// 运行记录不能把「取回窗口」当成总数（历史记录翻不到）
// ============================================================

describe('运行记录总数（/runs/aggregate total）', () => {
  const usage = {
    inputTokens: 10, outputTokens: 5, cacheHitTokens: 0,
    cacheMissTokens: 0, reasoningTokens: 0,
  };

  function mkRun(botId: string, id: string, at: string) {
    return {
      id, botId, trigger: 'manual',
      startedAt: at, endedAt: at,
      dryRun: false, status: 'success', usage,
      steps: [{ index: 0, kind: 'llm', name: 'task', durationMs: 1, result: { output: 'x' } }],
    };
  }

  it('total 应是磁盘真实条数，而不是本次回传的条数', async () => {
    const bot = await service.create({ name: '历史记录', role: '测试总数' });
    // 造 30 条：旧实现 limit=20 时 total 会错报成 20
    for (let i = 0; i < 30; i++) {
      const d = String(10 + i).padStart(2, '0');
      await service.saveRun(mkRun(bot.id, 'run_h' + i, '2026-11-' + d + 'T00:00:00.000Z') as any);
    }

    const { body } = await call('GET', '/_dsh-bot/runs/aggregate?limit=20');
    const v = body.value;
    expect(v.runs.length).toBe(20);      // 本次只回传窗口内的
    expect(v.total).toBe(30);            // 但总数必须是真实的
    expect(v.truncated).toBe(true);
    expect(v.byBot[bot.id].total).toBe(30);
  });

  it('limit 足够大时应能取回全部历史', async () => {
    const bot = await service.create({ name: '全量', role: '测试全量' });
    for (let i = 0; i < 30; i++) {
      const d = String(10 + i).padStart(2, '0');
      await service.saveRun(mkRun(bot.id, 'run_a' + i, '2026-11-' + d + 'T00:00:00.000Z') as any);
    }

    const { body } = await call('GET', '/_dsh-bot/runs/aggregate?limit=100');
    expect(body.value.runs.length).toBe(30);
    expect(body.value.total).toBe(30);
    expect(body.value.truncated).toBe(false);
  });
});
// ============================================================
// issue #7 问题 3：记忆可人工维护
// ============================================================

describe('记忆维护接口（issue #7 问题 3）', () => {
  it('可以新增、编辑、删除事实与偏好', async () => {
    const bot = await service.create({ name: '记忆维护', role: '测试记忆' });

    // 新增事实
    let res = await call('POST', '/_dsh-bot/memory/update', {
      botId: bot.id, op: 'add', kind: 'fact', text: '10-12 的账单已处理',
    });
    expect(res.status).toBe(200);
    expect(res.body.value.semantic.facts).toContain('10-12 的账单已处理');

    // 新增偏好
    res = await call('POST', '/_dsh-bot/memory/update', {
      botId: bot.id, op: 'add', kind: 'preference', text: '只提醒未读邮件',
    });
    expect(res.status).toBe(200);
    expect(res.body.value.semantic.preferences).toContain('只提醒未读邮件');

    // 编辑事实
    res = await call('POST', '/_dsh-bot/memory/update', {
      botId: bot.id, op: 'update', kind: 'fact', index: 0, text: '10-12 的账单已处理（已确认）',
    });
    expect(res.status).toBe(200);
    expect(res.body.value.semantic.facts[0]).toBe('10-12 的账单已处理（已确认）');

    // 删除偏好
    res = await call('POST', '/_dsh-bot/memory/update', {
      botId: bot.id, op: 'remove', kind: 'preference', index: 0,
    });
    expect(res.status).toBe(200);
    expect(res.body.value.semantic.preferences).not.toContain('只提醒未读邮件');
  });

  it('重复新增同一条应幂等，不产生重复项', async () => {
    const bot = await service.create({ name: '幂等', role: '测试幂等' });
    const arg = { botId: bot.id, op: 'add', kind: 'fact', text: '同一条' };
    await call('POST', '/_dsh-bot/memory/update', arg);
    const res = await call('POST', '/_dsh-bot/memory/update', arg);
    expect(res.body.value.semantic.facts.filter((x: string) => x === '同一条').length).toBe(1);
  });

  it('index 越界应报错而不是静默写坏', async () => {
    const bot = await service.create({ name: '越界', role: '测试越界' });
    const res = await call('POST', '/_dsh-bot/memory/update', {
      botId: bot.id, op: 'remove', kind: 'fact', index: 99,
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_ARGS');
  });
});