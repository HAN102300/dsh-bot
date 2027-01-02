/**
 * v0.4.0 新增能力回归
 *
 * A2 演习预览 / A3 每日简报 / A4 配方包 / A5 漏斗 / B1 来源守卫 / B2 副作用 / B3 自定义价格。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { BotService } from '../../src/service.js';
import { makeBotApiRoutes, isAllowedRequest } from '../../src/api/routes.js';
import { DEFAULT_CONFIG } from '../../src/index.js';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../../src/settings.js';
import { computeCost } from '../../src/llm/bridge.js';
import { createGoal } from '../../src/goal/state.js';
import {
  configureToolSideEffects,
  sideEffectOf,
  shouldBlockInDryRun,
} from '../../src/types.js';
import { sanitizeOverrides } from '../../src/config-store.js';

let tmpRoot: string;
let service: BotService;
let routes: any[];
let runtime: any;

function makeRes() {
  const res: any = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    body: null as any,
    setHeader(k: string, v: string) { this.headers[k] = v; },
    end(raw: string) { this.body = raw ? JSON.parse(raw) : null; },
  };
  return res;
}

function makeReq(method: string, url: string, body?: unknown, headers?: Record<string, string>) {
  const req: any = body === undefined
    ? { method, url, headers: { host: 'localhost:3210', ...(headers ?? {}) } }
    : Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = method;
  req.url = url;
  req.headers = { host: 'localhost:3210', 'content-type': 'application/json', 'x-dsh-bot': '1', ...(headers ?? {}) };
  return req;
}

async function call(method: string, url: string, body?: unknown, headers?: Record<string, string>) {
  const route = routes.find((r) => r.path === url.split('?')[0]);
  if (!route) throw new Error('route not found: ' + url);
  const res = makeRes();
  await route.handler(makeReq(method, url, body, headers), res);
  return { status: res.statusCode, body: res.body };
}

const usage = { inputTokens: 10, outputTokens: 5, cacheHitTokens: 0, cacheMissTokens: 0, reasoningTokens: 0, costCny: 0.01, costKind: 'exact' as const };

beforeEach(async () => {
  tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-bot-v04-'));
  service = new BotService({}, { ...DEFAULT_CONFIG, homeDir: tmpRoot });
  runtime = {
    trustedHosts: [],
    toolSideEffects: {},
    pricing: {},
    freeModels: [],
    unknownPricePolicy: 'warn',
  };
  routes = makeBotApiRoutes(service as any, {
    run: async () => ({}),
    getSettings: async () => null,
    getGlobalSettings: async () => null,
    saveSettings: async () => ({}),
    trustedHosts: () => runtime.trustedHosts,
    runtimeConfig: runtime,
    homeDir: tmpRoot,
    getHostTools: () => [{ name: 'read' }, { name: 'cua' }, { name: 'http_get' }],
    getAvailableModels: async () => [{ provider: 'acme', models: ['m1', 'm2'] }],
  } as any) as any;
});

afterEach(async () => {
  configureToolSideEffects(null);
  await fsp.rm(tmpRoot, { recursive: true, force: true });
});

describe('A2 · 演习预览', () => {
  it('write 的 diff 可读、edit 同时保留删/增行、bash 不假装预览', async () => {
    const { buildDryRunPreview } = await import('../../src/routine/runner.js');
    const w = buildDryRunPreview('write', { path: '/tmp/a.txt', content: 'hello\nworld' });
    expect(w?.target).toBe('/tmp/a.txt');
    expect(w?.diff).toContain('+ hello');
    expect(w?.diff).toContain('+ world');
    const e = buildDryRunPreview('edit', { path: '/tmp/b.txt', old_string: 'old', new_string: 'new' });
    expect(e?.diff).toContain('- old');
    expect(e?.diff).toContain('+ new');
    const b = buildDryRunPreview('bash', { command: 'rm -rf /tmp/x' });
    expect(b?.note).toContain('无法预览');
  });
});

describe('A3 · 每日简报', () => {
  it('按上海日界聚合，明确 unknown 未计入，并落盘归档', async () => {
    const bot = await service.create({ name: '简报机', role: '汇总' });
    await service.saveRun({
      id: 'run_b1', botId: bot.id, trigger: 'goal',
      startedAt: '2026-12-16T16:00:00.000Z', endedAt: '2026-12-16T16:00:10.000Z',
      dryRun: false, status: 'success', usage,
      steps: [{ index: 0, kind: 'llm', name: 'task', durationMs: 1, result: { output: '今天一条简报' } }],
    } as any);
    await service.saveRun({
      id: 'run_b2', botId: bot.id, trigger: 'manual',
      startedAt: '2026-12-16T17:00:00.000Z', endedAt: '2026-12-16T17:00:10.000Z',
      dryRun: false, status: 'failed', error: { code: 'TOOL_FAILED', message: '网络失败' },
      usage: { ...usage, costCny: undefined, costKind: 'unknown' },
      steps: [],
    } as any);
    const { body } = await call('GET', '/_dsh-bot/brief?day=2026-12-17');
    expect(body.ok).toBe(true);
    expect(body.value.totals.runs).toBe(2);
    expect(body.value.totals.ok).toBe(1);
    expect(body.value.totals.failed).toBe(1);
    expect(body.value.totals.unknownRuns).toBe(1);
    expect(body.value.totals.needHuman).toBe(1);
    expect(body.value.markdown).toContain('未计入');
    const saved = await fsp.readFile(path.join(tmpRoot, 'reports', '2026-12', '2026-12-17.md'), 'utf8');
    expect(saved).toContain('每日简报');
  });
});

describe('A4 · 配方包', () => {
  it('导出不含 CUA 授权；导入忽略 CUA / 未知字段，预算有上限', async () => {
    const bot = await service.create({ name: '配方源', role: '被导出' });
    await service.update(bot.id, {
      capabilities: { ...bot.capabilities, allowComputerUse: true, allowedTools: ['read', 'cua'] } as any,
    });
    const { body } = await call('GET', '/_dsh-bot/pack/export?botId=' + bot.id);
    expect(body.ok).toBe(true);
    expect(body.value.yaml).not.toContain('cua');

    const yaml = [
      'kind: dsh-bot-pack',
      'version: 1',
      'bot:',
      '  name: 导入机',
      '  role: 导入职责',
      '  budget:',
      '    dailyCny: 3',
      '    monthlyCny: 30',
      '  allowedTools: [read, cua, cua_run_code]',
      '  allowComputerUse: true',
      '  botId: run_danger',
    ].join('\n');
    const preview = await call('POST', '/_dsh-bot/pack/import', { yaml });
    expect(preview.body.ok).toBe(true);
    expect(preview.body.value.preview.allowedTools).toEqual(['read']);
    expect(preview.body.value.preview.allowComputerUse).toBe(false);
    expect(preview.body.value.preview.ignoredKeys.join(',')).toContain('botId');
    const created = await call('POST', '/_dsh-bot/pack/import', { yaml, confirm: true });
    expect(created.body.ok).toBe(true);
    const imported = await service.get(created.body.value.bot.id);
    expect(imported.capabilities.allowComputerUse).toBe(false);
    expect(imported.capabilities.allowedTools).toEqual(['read']);

    const over = yaml.replace('dailyCny: 3', 'dailyCny: 99999');
    const bad = await call('POST', '/_dsh-bot/pack/import', { yaml: over });
    expect(bad.body.ok).toBe(false);
    expect(bad.body.message).toContain('上限');
  });
});

describe('A5 · 首跑漏斗', () => {
  it('记录与读取本地 JSONL；未知事件被拒', async () => {
    const r1 = await call('POST', '/_dsh-bot/funnel', { event: 'panel_opened' });
    expect(r1.body.ok).toBe(true);
    const r2 = await call('GET', '/_dsh-bot/funnel');
    expect(r2.body.value.events[0].ev).toBe('panel_opened');
    const bad = await call('POST', '/_dsh-bot/funnel', { event: 'hack' });
    expect(bad.body.ok).toBe(false);
  });
});

describe('B1 · 面板来源守卫', () => {
  it('默认仅本机；trustedHosts 放行域名；跨站与缺 CSRF 头被拒', async () => {
    expect(isAllowedRequest({ headers: { host: 'localhost:3210' } })).toBe(true);
    expect(isAllowedRequest({ headers: { host: 'bot.example.com' } })).toBe(false);
    expect(isAllowedRequest({ headers: { host: 'bot.example.com' } }, ['bot.example.com'])).toBe(true);
    expect(isAllowedRequest({ headers: { host: 'bot.example.com', origin: 'https://evil.com' } }, ['bot.example.com'])).toBe(false);
    runtime.trustedHosts = ['bot.example.com'];
    const ok = await call('GET', '/_dsh-bot/overview', undefined, { host: 'bot.example.com' });
    expect(ok.status).toBe(200);
    const csrf = await call('POST', '/_dsh-bot/funnel', { event: 'panel_opened' }, { host: 'bot.example.com', origin: 'https://bot.example.com', 'x-dsh-bot': '' });
    expect(csrf.status).toBe(403);
    expect(csrf.body.code).toBe('CSRF_HEADER_REQUIRED');
  });
});

describe('B2 · 工具副作用配置', () => {
  it('用户配置优先、CUA 固定 external 不可降级', () => {
    configureToolSideEffects({ mail_inbox: 'none', cua: 'none', cua_run_code: 'local' });
    expect(sideEffectOf('mail_inbox')).toBe('none');
    expect(shouldBlockInDryRun('mail_inbox')).toBe(false);
    expect(sideEffectOf('cua')).toBe('external');
    expect(sideEffectOf('cua_run_code')).toBe('external');
    expect(shouldBlockInDryRun('cua')).toBe(true);
    configureToolSideEffects(null);
    expect(sideEffectOf('cua')).toBe('external');
  });

  it('未登记工具仍按 external 兜底', () => {
    expect(sideEffectOf('some_unknown_tool')).toBe('external');
  });
});

describe('B3 · 自定义价格与免费名单', () => {
  it('自定义价格优先于内置表；免费通配符可识别；未知价不为 0', () => {
    const u = { cacheHitTokens: 0, cacheMissTokens: 1_000_000, outputTokens: 0 };
    const custom = computeCost('acme', 'flash', u, new Date('2026-12-17T02:00:00Z'), {
      pricing: { 'acme/flash': { inHit: 0, inMiss: 2, out: 4 } },
    });
    expect(custom.kind).toBe('exact');
    expect(custom.cny).toBeCloseTo(2, 6);
    const free = computeCost('acme', 'free-flash', u, new Date(), { freeModels: ['acme/*'] });
    expect(free.kind).toBe('free');
    expect(free.cny).toBe(0);
    const unknown = computeCost('nobody', 'mystery', u, new Date(), {});
    expect(unknown.kind).toBe('unknown');
    expect(unknown.cny).toBeUndefined();
  });
});

describe('v0.4 · 覆盖层清洗', () => {
  it('trustedHosts 去掉协议与路径；CUA 副作用与无效价格被丢弃', () => {
    const clean = sanitizeOverrides({
      trustedHosts: ['https://bot.example.com/x', 'bot.example.com', 'localhost'],
      toolSideEffects: { mail_inbox: 'none', cua: 'none' },
      pricing: { 'acme/x': { inHit: 1, inMiss: 2, out: 3 }, bad: { inHit: 'x' } },
    });
    expect(clean.trustedHosts).toEqual(['bot.example.com']);
    expect(clean.toolSideEffects).toEqual({ mail_inbox: 'none' });
    expect(Object.keys(clean.pricing ?? {})).toEqual(['acme/x']);
  });
});

// P0 回归（逐屏视觉审查 F1/F2/F3）：概览必须拿到真实的节奏/快照数，运行详情两入口必须读同一份事实。
describe('P0 · 概览 BotSummary 的 cadence 与 snapshotCount', () => {
  it('真实目标节奏不被误报成「不自动执行」；全空快照也计数', async () => {
    const bot = await service.create({ name: 'P0节奏哨兵', role: '验证概览字段' });
    const created = await service.get(bot.id);
    const goal = createGoal('goal_p0_cadence', {
      description: '每周二、四、六 00:00 巡查一次',
      type: 'standing',
      cadence: '0 0 * * 2,4,6',
    }, new Date().toISOString());
    await service.saveGoal(bot.id, goal);
    const empty = await service.createSnapshot(created.workspace);
    expect(empty.fileCount).toBe(0);
    await service.createSnapshot(created.workspace);

    const { status, body } = await call('GET', '/_dsh-bot/overview');
    expect(status).toBe(200);
    const row = body.value.bots.find((b: any) => b.id === bot.id);
    expect(row.goalCadence).toBe('0 0 * * 2,4,6');
    expect(row.snapshotCount).toBe(2);
    // 防止回退成旧的嵌套假数据（BotSummary 从来没有 goal 对象）
    expect(row.goal?.cadence).toBeUndefined();
  });

  it('没有目标/快照时给缺省与 0，不伪造节奏或负数', async () => {
    const bot = await service.create({ name: 'P0空概览', role: '无目标' });
    const { body } = await call('GET', '/_dsh-bot/overview');
    const row = body.value.bots.find((b: any) => b.id === bot.id);
    expect(row.goalCadence).toBeUndefined();
    expect(row.snapshotCount).toBe(0);
  });
});

describe('P0 · /runs/aggregate 与 /bot 的运行详情事实一致', () => {
  it('聚合列表回传 goalAssessment/goalEffect/snapshotId（含 after）供历史入口详情使用', async () => {
    const bot = await service.create({ name: 'P0运行事实', role: '验证聚合字段' });
    const assessment = {
      achieved: false,
      hasNewSituation: true,
      needsHuman: false,
      note: '最新一轮抓取完成，数值仍在预期区间',
      nextStep: '明日复抓，确认趋势',
    };
    const run = {
      id: 'run_p0_facts',
      botId: bot.id,
      trigger: 'goal',
      startedAt: '2026-12-17T16:00:00.000Z',
      endedAt: '2026-12-17T16:00:11.000Z',
      dryRun: false,
      status: 'success',
      usage,
      goalId: 'goal_p0_facts',
      goalEffect: 'progress',
      goalAssessment: assessment,
      snapshotId: 'snap_before_facts',
      snapshotIdAfter: 'snap_after_facts',
      steps: [
        { index: 0, kind: 'llm', name: 'task', args: { modelFallback: '已自动切换备用模型' }, durationMs: 12, result: { output: '本轮产出：正常' } },
        { index: 1, kind: 'tool', name: 'http_get', durationMs: 100, args: { url: 'https://example.test/data' }, result: 'HTTP 200 OK\n{"ok":true}' },
      ],
    };
    await service.saveRun(run as any);

    const agg = await call('GET', '/_dsh-bot/runs/aggregate?limit=20');
    const raw = await call('GET', '/_dsh-bot/bot?botId=' + bot.id);
    const fromHistory = agg.body.value.runs.find((r: any) => r.id === run.id);
    const fromDetail = raw.body.value.runs.find((r: any) => r.id === run.id);
    expect(fromHistory).toBeTruthy();
    expect(fromDetail).toBeTruthy();
    // 两入口的同一 run：目标评估和快照字段逐项一致（旧实拍是 aggregate 丢失→显示「没有留下评估说明」）
    expect(fromHistory.goalAssessment).toEqual(fromDetail.goalAssessment);
    expect(fromHistory.goalAssessment.note).toBe(assessment.note);
    expect(fromHistory.goalAssessment.nextStep).toBe(assessment.nextStep);
    expect(fromHistory.goalEffect).toBe(fromDetail.goalEffect);
    expect(fromHistory.goalId).toBe(fromDetail.goalId);
    expect(fromHistory.snapshotId).toBe('snap_before_facts');
    expect(fromHistory.snapshotIdAfter).toBe('snap_after_facts');
    expect(fromHistory.modelFallback).toBe('已自动切换备用模型');
    // P1：工具步骤展开所需的 args 与结果预览（actual result 是字符串，服务端只传前 4000 字）
    expect(fromHistory.steps[1].args).toEqual({ url: 'https://example.test/data' });
    expect(fromHistory.steps[1].resultPreview).toBe('HTTP 200 OK\n{"ok":true}');
    expect(fromHistory.steps[1].resultLength).toBe('HTTP 200 OK\n{"ok":true}'.length);
  });
});

// P1 回归：与逐屏审查报告 §10 第 4、6、7、8 项对应的服务端数据。
describe('P1 · 记忆两层 / 简报摘要 / 配置清单 / 每日简报设置', () => {
  it('/bot 同时返回 39 语义的来源 semantic 与情景记忆 memories', async () => {
    const bot = await service.create({ name: 'P1记忆两层', role: '验证两层记忆' });
    await service.appendMemory(bot.id, { kind: 'observation', summary: '情景层：第一轮观察', tags: ['p1'], importance: 3 });
    const res = await call('GET', '/_dsh-bot/bot?botId=' + bot.id);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.value.memories)).toBe(true);
    expect(res.body.value.memories.some((m: any) => m.summary === '情景层：第一轮观察')).toBe(true);
    expect(res.body.value.semantic).toBeTruthy();
  });

  it('/config.unknownPrices 从真实 runs 聚合未知价模型，freeModels 可读写字段存在', async () => {
    const bot = await service.create({ name: 'P1未知价', role: '验证 B3 数据' });
    await service.saveRun({
      id: 'run_p1_unknown', botId: bot.id, trigger: 'goal', startedAt: '2026-12-17T16:00:00.000Z', endedAt: '2026-12-17T16:00:02.000Z',
      dryRun: false, status: 'success', steps: [],
      usage: { ...usage, costKind: 'unknown', costCny: undefined, costNote: '没有 acme/mystery 的价格数据，无法计算费用' },
    } as any);
    const cfg = await call('GET', '/_dsh-bot/config');
    expect(cfg.status).toBe(200);
    expect(cfg.body.value.unknownPrices).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'acme/mystery', seen: 1 }),
    ]));
    expect(Array.isArray(cfg.body.value.freeModels)).toBe(true);
  });

  it('每日简报开关默认关闭、可保存 boolean', () => {
    expect(DEFAULT_SETTINGS.dailyBrief).toBe(false);
    expect(sanitizeSettings({ dailyBrief: true }).dailyBrief).toBe(true);
    expect(sanitizeSettings({ dailyBrief: 'yes' }).dailyBrief).toBeUndefined();
  });

  it('简报一句话优先目标评估的短摘要，清理 ** 并只在超过 180 字时加省略号', async () => {
    const bot = await service.create({ name: 'P1简报可读性', role: '验证摘要' });
    const longNote = '**重点** ' + '抓取进度稳定'.repeat(40);
    await service.saveRun({
      id: 'run_p1_brief', botId: bot.id, trigger: 'goal', startedAt: '2026-12-17T16:00:00.000Z', endedAt: '2026-12-17T16:00:01.000Z',
      dryRun: false, status: 'success', usage, steps: [{ index: 0, kind: 'llm', name: 'task', durationMs: 1, result: { output: '原始输出不应优先' } }],
      goalAssessment: { achieved: false, hasNewSituation: false, needsHuman: false, note: longNote, nextStep: '继续' },
    } as any);
    const res = await call('GET', '/_dsh-bot/brief?day=2026-12-18&archive=0');
    expect(res.status).toBe(200);
    const line = res.body.value.bots.find((b: any) => b.botId === bot.id);
    expect(line.summary.startsWith('重点 抓取进度稳定')).toBe(true);
    expect(line.summary.includes('**')).toBe(false);
    expect(line.summary.length).toBeLessThanOrEqual(180);
    expect(line.summary.endsWith('…')).toBe(true);
    expect(line.summary.includes('原始输出')).toBe(false);
  });
});

// 12-19 用户截图指出：新建 Bot 还是旧稀疏 FormPanel；导入配方直接弹 file picker。
// 新窗口必须真实写入模型/预算/目标，导入窗必须是独立步骤窗。
describe('新窗口回归 · 新建 Bot 真实字段与导入步骤', () => {
  it('/bot/create 接受融合弹窗的模型、预算、职责、目标类型与节奏并真实落盘', async () => {
    const res = await call('POST', '/_dsh-bot/bot/create', {
      name: '融合窗创建哨兵', role: '每天早上汇总目标变化', goal: '每天 08:00 汇总一次', goalType: 'standing', cadence: '0 8 * * *',
      model: { provider: 'acme', model: 'm2', reasoningEffort: 'high' },
      budget: { dailyCny: 2, monthlyCny: 100 },
    });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    const id = res.body.value.id;
    const bot = await service.get(id);
    expect(bot.model.provider).toBe('acme');
    expect(bot.model.model).toBe('m2');
    expect(bot.budget.dailyCny).toBe(2);
    expect(bot.budget.monthlyCny).toBe(100);
    expect(bot.capabilities.allowComputerUse).toBe(false);
    const goal = await service.getGoal(id);
    expect(goal?.description).toBe('每天 08:00 汇总一次');
    expect(goal?.type).toBe('standing');
    expect(goal?.cadence).toBe('0 8 * * *');
  });

  it('/bot/create 拒绝不在可用列表里的模型与越界预算，不会留下半个 Bot', async () => {
    const before = (await service.list()).length;
    const badModel = await call('POST', '/_dsh-bot/bot/create', {
      name: '无效模型', role: 'r', goal: 'g', model: { provider: 'acme', model: 'nope' },
    });
    expect(badModel.status).toBe(400);
    expect(String(badModel.body.message)).toContain('m1');
    const badBudget = await call('POST', '/_dsh-bot/bot/create', {
      name: '越界预算', role: 'r', goal: 'g', budget: { dailyCny: 1001 },
    });
    expect(badBudget.status).toBe(400);
    expect((await service.list()).length).toBe(before);
  });
});


// 2026-12-19 用户指出：目标类型与执行周期必须绑定。周期只属于 standing；one-shot 只手动。
describe('目标类型 × 执行周期绑定', () => {
  it('一次性目标在 create / goal set / pack import / update 均不能带周期，且不残留下半个 Bot', async () => {
    const before = (await service.list()).length;
    const createBad = await call('POST', '/_dsh-bot/bot/create', {
      name: '一次性带周期', role: '做一次', goal: '写一份文档', goalType: 'one-shot', cadence: '0 9 * * *',
    });
    expect(createBad.status).toBe(400);
    expect(String(createBad.body.message)).toContain('一次性目标不支持周期');
    expect((await service.list()).length).toBe(before);

    const bot = await service.create({ name: '一次性手动', role: '做一次' });
    const setBad = await call('POST', '/_dsh-bot/goal/set', {
      botId: bot.id, description: '写一份文档', goalType: 'one-shot', cadence: '0 9 * * *',
    });
    expect(setBad.status).toBe(400);
    expect(String(setBad.body.message)).toContain('一次性目标不支持周期');

    // 显式 one-shot 时，描述里的「每天」不能被偷偷解析成周期；目标仍可正常创建
    const setOk = await call('POST', '/_dsh-bot/goal/set', {
      botId: bot.id, description: '每天记录当天完成的一份总结，只做这一次', goalType: 'one-shot',
    });
    expect(setOk.status).toBe(200);
    const goal = await service.getGoal(bot.id);
    expect(goal?.type).toBe('one-shot');
    expect(goal?.cadence).toBeUndefined();
    const summary = (await service.list()).find((b) => b.id === bot.id);
    expect(summary?.goalType).toBe('one-shot');
    expect(summary?.goalNextRunAt).toBeUndefined();

    const updBad = await call('POST', '/_dsh-bot/bot/update', { botId: bot.id, cadence: '0 8 * * *' });
    expect(updBad.status).toBe(400);
    expect(String(updBad.body.message)).toContain('一次性目标');
    expect((await service.getGoal(bot.id))?.cadence).toBeUndefined();

    const packYaml = [
      'kind: dsh-bot-pack', 'version: 1', 'bot:', '  name: 一次性配方', '  role: 做一次', '  goal: 写一份文档',
      '  goalType: one-shot', '  cadence: "0 8 * * *"',
    ].join('\n');
    const packBad = await call('POST', '/_dsh-bot/pack/import', { yaml: packYaml });
    expect(packBad.status).toBe(400);
    expect(String(packBad.body.message)).toContain('一次性');
  });

  it('常驻守护仍可带周期并算出下次执行；历史遗留的 one-shot+cadence 不参与调度、不算 nextRunAt', async () => {
    const standingBot = await service.create({ name: '常驻带周期', role: '巡检' });
    const standing = createGoal('goal_stand_sched', { description: '巡检', type: 'standing', cadence: '0 9 * * 1' }, '2026-12-19T02:00:00.000Z');
    await service.saveGoal(standingBot.id, standing);
    const sumOk = (await service.list()).find((b) => b.id === standingBot.id);
    expect(sumOk?.goalCadence).toBe('0 9 * * 1');
    expect(sumOk?.goalNextRunAt).toBeTruthy();

    // 模拟历史遗留脏数据：绕过 createGoal 直接写盘 one-shot + cadence
    const legacyBot = await service.create({ name: '历史一次性带节奏', role: '旧数据' });
    const legacy = { ...createGoal('goal_legacy_one', { description: '旧一次性', type: 'one-shot' }, '2026-12-19T02:00:00.000Z'), cadence: '0 9 * * 1' };
    await service.saveGoal(legacyBot.id, legacy);
    const sumLegacy = (await service.list()).find((b) => b.id === legacyBot.id);
    expect(sumLegacy?.goalNextRunAt).toBeUndefined();
    expect(sumLegacy?.goalCadence).toBeUndefined();

    const sched = service.scheduler();
    const first = await sched.tick(new Date('2026-12-21T01:00:00.000Z')); // 周一 09:00 Asia/Shanghai（高峰可错峰入队）
    expect(first.filter((f) => f.source === 'goal' && f.botId === legacyBot.id)).toHaveLength(0);
    const queued = await sched.loadState();
    expect(queued.pending.some((p) => p.botId === standingBot.id)).toBe(true);
    expect(queued.pending.some((p) => p.botId === legacyBot.id)).toBe(false);
    const second = await sched.tick(new Date('2026-12-21T04:00:00.000Z')); // 12:00 错峰后执行或空闲直接触发
    expect(second.filter((f) => f.source === 'goal' && f.botId === legacyBot.id)).toHaveLength(0);
    expect(second.filter((f) => f.source === 'goal' && f.botId === standingBot.id)).toHaveLength(1);
  });
});


// issue #9 v0.4.1：modelFallback API 校验、清除、配方导入导出。
describe('issue #9 · modelFallback 配置与配方', () => {
  it('/bot/update 保存/校验/清除备用模型；相同主模型拒绝', async () => {
    const bot = await service.create({ name: '备用模型配置', role: '测试', model: { provider: 'acme', model: 'm1', reasoningEffort: 'high' } });
    const ok = await call('POST', '/_dsh-bot/bot/update', { botId: bot.id, modelFallback: { provider: 'acme', model: 'm2', reasoningEffort: 'low' } });
    expect(ok.status).toBe(200);
    expect((await service.get(bot.id)).modelFallback).toEqual({ provider: 'acme', model: 'm2', reasoningEffort: 'low' });
    const same = await call('POST', '/_dsh-bot/bot/update', { botId: bot.id, model: { provider: 'acme', model: 'm1' }, modelFallback: { provider: 'acme', model: 'm1' } });
    expect(same.status).toBe(400); expect(String(same.body.message)).toContain('不能与主模型相同');
    const bad = await call('POST', '/_dsh-bot/bot/update', { botId: bot.id, modelFallback: { provider: 'acme', model: 'nope' } });
    expect(bad.status).toBe(400); expect(String(bad.body.message)).toContain('没有');
    const cleared = await call('POST', '/_dsh-bot/bot/update', { botId: bot.id, modelFallback: null });
    expect(cleared.status).toBe(200); expect((await service.get(bot.id)).modelFallback).toBeUndefined();
  });

  it('.botpack 导出可选 modelFallback；导入预览校验并在创建时落盘/拒绝无效', async () => {
    const bot = await service.create({ name: '配方备用模型', role: '测试', model: { provider: 'acme', model: 'm1', reasoningEffort: 'high' }, modelFallback: { provider: 'acme', model: 'm2' } });
    const exp = await call('GET', '/_dsh-bot/pack/export?botId=' + bot.id);
    expect(exp.body.value.yaml).toContain('modelFallback');
    const pack = ['kind: dsh-bot-pack','version: 1','bot:','  name: 配方兜底导入','  role: 测试角色','  budget:','    dailyCny: 1','    monthlyCny: 10','  model:','    provider: acme','    model: m1','  modelFallback:','    provider: acme','    model: m2'].join('\n');
    const preview = await call('POST', '/_dsh-bot/pack/import', { yaml: pack });
    expect(preview.status).toBe(200); expect(preview.body.value.preview.modelFallback).toEqual({ provider: 'acme', model: 'm2' });
    const created = await call('POST', '/_dsh-bot/pack/import', { yaml: pack, confirm: true });
    expect(created.status).toBe(200); expect((await service.get(created.body.value.bot.id)).modelFallback).toEqual({ provider: 'acme', model: 'm2' });
    const badYaml = pack.replace('provider: acme\n    model: m2', 'provider: acme\n    model: m1');
    const bad = await call('POST', '/_dsh-bot/pack/import', { yaml: badYaml });
    expect(bad.status).toBe(400); expect(String(bad.body.message)).toContain('不能与主模型相同');
  });
});

// 2026-12-31 实测：「调整」保存时后端报「已经在守…先处理掉它再设新目标」，而 active 目标没有可点的放弃入口 → 死胡同。
describe('目标调整：替换当前目标并归档旧目标', () => {
  it('不带 replace 仍拒绝并指路；带 replace 时旧目标归档为 abandoned，新目标成为当前目标', async () => {
    const bot = await service.create({ name: '目标调整', role: '测试' });
    const first = await call('POST', '/_dsh-bot/goal/set', {
      botId: bot.id, description: '旧目标：整理下载文件夹', goalType: 'one-shot',
    });
    expect(first.status).toBe(200);
    const oldGoal = await service.getGoal(bot.id);
    expect(oldGoal?.description).toContain('旧目标');

    // 旧 UI 直接保存：没有 replace → 拒绝，但消息要告诉用户「调整」就是替换
    const rejected = await call('POST', '/_dsh-bot/goal/set', {
      botId: bot.id, description: '新目标：打开网站', goalType: 'one-shot',
    });
    expect(rejected.status).toBe(409);
    expect(rejected.body.code).toBe('GOAL_ALREADY_EXISTS');
    expect(String(rejected.body.message)).toContain('调整');
    expect((await service.getGoal(bot.id))?.id).toBe(oldGoal?.id);

    // 非法参数的替换不得动旧目标
    const invalid = await call('POST', '/_dsh-bot/goal/set', {
      botId: bot.id, description: '新目标', goalType: 'one-shot', cadence: '0 9 * * *', replace: true,
    });
    expect(invalid.status).toBe(400);
    expect((await service.getGoal(bot.id))?.id).toBe(oldGoal?.id);
    expect(await service.listGoalArchives(bot.id)).toHaveLength(0);

    // 正规替换：旧目标按「被替换」归档，新目标成为唯一当前目标
    const replaced = await call('POST', '/_dsh-bot/goal/set', {
      botId: bot.id, description: '新目标：打开网站', goalType: 'one-shot', replace: true,
    });
    expect(replaced.status).toBe(200);
    const now = await service.getGoal(bot.id);
    expect(now?.description).toBe('新目标：打开网站');
    expect(now?.status).toBe('active');
    expect(now?.id).not.toBe(oldGoal?.id);
    const archives = await service.listGoalArchives(bot.id);
    expect(archives).toHaveLength(1);
    expect(archives[0].id).toBe(oldGoal?.id);
    expect(archives[0].status).toBe('abandoned');
    expect(archives[0].outcome).toContain('被新目标替换');
  });

  it('终态目标（已达成/已放弃）仍可直接设新目标，无需 replace；放弃入口对进行中的目标可用', async () => {
    const bot = await service.create({ name: '终态目标', role: '测试' });
    await call('POST', '/_dsh-bot/goal/set', { botId: bot.id, description: '第一版', goalType: 'one-shot' });
    // 走 /goal/giveup：active 目标也必须能处理掉（不再只有 blocked 才有放弃入口）
    const gaveUp = await call('POST', '/_dsh-bot/goal/giveup', { botId: bot.id, note: '方向改了' });
    expect(gaveUp.status).toBe(200);
    expect(await service.getGoal(bot.id)).toBeUndefined();
    expect((await service.listGoalArchives(bot.id)).length).toBe(1);

    const next = await call('POST', '/_dsh-bot/goal/set', { botId: bot.id, description: '第二版', goalType: 'one-shot' });
    expect(next.status).toBe(200);
    expect((await service.getGoal(bot.id))?.description).toBe('第二版');
  });
});
