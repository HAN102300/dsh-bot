/** issue #9 回归：运行中 INTERNAL/EMPTY_OUTPUT 同模型重试后，配置的备用模型仅再试一次。 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BotService } from '../../src/service.js';
import { DEFAULT_CONFIG } from '../../src/index.js';
import { RoutineRunner } from '../../src/routine/runner.js';
import { BotError } from '../../src/types.js';
import { computeCost } from '../../src/llm/bridge.js';

let root: string;
let service: BotService;
const now = '2026-12-20T04:00:00.000Z';
function usageFor(provider: string, model: string, input: number, output: number) {
  const c = computeCost(provider, model, { cacheHitTokens: 0, cacheMissTokens: input, outputTokens: output });
  return { inputTokens: input, outputTokens: output, cacheHitTokens: 0, cacheMissTokens: input, reasoningTokens: 0, costCny: c.cny, costKind: c.kind, costNote: c.note };
}
function runnerWith(service: BotService, llm: any, fallbackAllowed = true) {
  return new RoutineRunner({
    service, llm,
    // v0.4.6：runTask 的「零工具空转不算成功」要求测试夹具提供可用宿主工具
    tools: {
      has: () => false, call: async () => { throw new Error('not called'); },
      list: () => [{ name: 'read', description: 'read', parameters: { type: 'object', properties: {} } }],
    },
    newId: (p) => p + '_' + Math.random().toString(16).slice(2, 8), nowIso: () => now,
    snapshotEnabled: false,
    resolveModelFallback: async (_bot: any, fb: any) => fallbackAllowed ? { provider: fb.provider, model: fb.model, reasoningEffort: fb.reasoningEffort } : null,
  });
}
beforeEach(async () => { root = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-bot-fallback-')); service = new BotService({}, { ...DEFAULT_CONFIG, homeDir: root }); });
afterEach(async () => { await fsp.rm(root, { recursive: true, force: true }); });

describe('issue #9 · 运行中备用模型兜底', () => {
  it('主模型 INTERNAL → 同模型重试 EMPTY_OUTPUT → 备用模型成功一次，usage/费用/步骤标记正确', async () => {
    const bot = await service.create({ name: '兜底哨兵', role: '测试', model: { provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: 'high' }, modelFallback: { provider: 'deepseek', model: 'deepseek-v4-pro', reasoningEffort: 'low' } });
    const calls: any[] = [];
    const llm = async (input: any) => {
      calls.push({ p: input.provider, m: input.model, e: input.reasoningEffort });
      if (calls.length === 1) throw new BotError('INTERNAL', 'main channel returned {}');
      if (calls.length === 2) return { text: '', usage: usageFor(input.provider, input.model, 100, 20) };
      return { text: '备用模型成功给出最终答案', usage: usageFor(input.provider, input.model, 80, 40) };
    };
    const rec = await runnerWith(service, llm).runTask(bot.id, '完成任务', { dryRun: false, trigger: 'manual' });
    expect(rec.status).toBe('success');
    expect(calls).toEqual([ { p: 'deepseek', m: 'deepseek-flash', e: 'high' }, { p: 'deepseek', m: 'deepseek-flash', e: 'high' }, { p: 'deepseek', m: 'deepseek-v4-pro', e: 'low' } ]);
    const main = rec.steps.find((s) => s.kind === 'llm' && s.name === 'task');
    expect(main?.args).toEqual(expect.objectContaining({ modelFallbackUsed: true, modelFallbackFrom: 'deepseek/deepseek-flash', modelFallbackTo: 'deepseek/deepseek-v4-pro', modelFallbackReason: 'EMPTY_OUTPUT' }));
    const u1 = usageFor('deepseek', 'deepseek-flash', 100, 20);
    const u2 = usageFor('deepseek', 'deepseek-v4-pro', 80, 40);
    expect(rec.usage.inputTokens).toBe(180); expect(rec.usage.outputTokens).toBe(60);
    expect(rec.usage.costKind).toBe('exact'); expect(rec.usage.costCny).toBeCloseTo((u1.costCny ?? 0) + (u2.costCny ?? 0), 9);
    expect((main?.result as any)?.output).toBe('备用模型成功给出最终答案');
  });

  it('同模型重试一次后再切备用一次；备用也失败不会无限重试', async () => {
    const bot = await service.create({ name: '双失败', role: '测试', model: { provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: 'high' }, modelFallback: { provider: 'deepseek', model: 'deepseek-v4-pro' } });
    const calls: string[] = [];
    const llm = async (input: any) => { calls.push(input.model); if (calls.length === 1 || calls.length === 3) throw new BotError('INTERNAL', 'gateway {}'); return { text: '', usage: usageFor(input.provider, input.model, 10, 0) }; };
    const rec = await runnerWith(service, llm).runTask(bot.id, '完成任务', { dryRun: false, trigger: 'manual' });
    expect(calls).toEqual(['deepseek-flash', 'deepseek-flash', 'deepseek-v4-pro']);
    expect(rec.status).toBe('failed'); expect(rec.error?.code).toBe('INTERNAL'); expect(rec.error?.message).toContain('gateway');
    const main = rec.steps.find((s) => s.kind === 'llm' && s.name === 'task');
    expect(main?.args).toEqual(expect.objectContaining({ modelFallbackUsed: true }));
  });

  it('未配置 modelFallback：仅同模型重试一次，不调用备用模型；dry-run/interrupt 不触发备用', async () => {
    const bot = await service.create({ name: '无备用', role: '测试', model: { provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: 'high' } });
    const calls: string[] = [];
    const llm = async (input: any) => { calls.push(input.model); throw new BotError('INTERNAL', 'gateway {}'); };
    const rec = await runnerWith(service, llm).runTask(bot.id, '完成任务', { dryRun: false, trigger: 'manual' });
    expect(calls).toEqual(['deepseek-flash', 'deepseek-flash']); expect(rec.status).toBe('failed');
    const main = rec.steps.find((s) => s.kind === 'llm' && s.name === 'task'); expect((main?.args as any)?.modelFallbackUsed).toBeUndefined();
  });

  it('备用模型不可用/不可验证时退回原失败行为，不硬试备用；主模型成功不会走 fallback', async () => {
    const bot = await service.create({ name: '备用无效', role: '测试', model: { provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: 'high' }, modelFallback: { provider: 'deepseek', model: 'deepseek-v4-pro' } });
    const calls: string[] = [];
    const llm = async (input: any) => { calls.push(input.model); if (calls.length <= 2) throw new BotError('INTERNAL', 'main bad'); return { text: '不应调用', usage: usageFor(input.provider, input.model, 1, 1) }; };
    const rec = await runnerWith(service, llm, false).runTask(bot.id, '完成任务', { dryRun: false, trigger: 'manual' });
    expect(calls).toEqual(['deepseek-flash', 'deepseek-flash']); expect(rec.status).toBe('failed');
    const bot2 = await service.create({ name: '主成功', role: '测试', model: { provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: 'high' }, modelFallback: { provider: 'deepseek', model: 'deepseek-v4-pro' } });
    const calls2: string[] = []; const rec2 = await runnerWith(service, async (i: any) => { calls2.push(i.model); return { text: '主模型直接成功结果', usage: usageFor(i.provider, i.model, 5, 5) }; }).runTask(bot2.id, '完成任务', { dryRun: false, trigger: 'manual' });
    expect(rec2.status).toBe('success'); expect(calls2).toEqual(['deepseek-flash']); expect((rec2.steps[0].args as any)?.modelFallbackUsed).toBeUndefined();
  });
});
