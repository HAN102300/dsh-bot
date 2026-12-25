import { describe, it, expect, beforeEach, afterEach } from 'vitest';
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

function rec(botId: string, id: string) {
  return {
    id, botId, trigger: 'manual', startedAt: '2026-12-20T01:00:00.000Z', endedAt: '2026-12-20T01:00:05.000Z',
    dryRun: false, status: 'success', steps: [], usage: { inputTokens: 1, outputTokens: 1, cacheHitTokens: 0, cacheMissTokens: 0, reasoningTokens: 0 },
  } as any;
}

beforeEach(async () => {
  tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-bot-rundel-'));
  service = new BotService({}, { ...DEFAULT_CONFIG, homeDir: tmpRoot });
  routes = makeBotApiRoutes(service as any, {} as any) as any;
});
afterEach(async () => { await fsp.rm(tmpRoot, { recursive: true, force: true }); });

describe('v0.4.2 单条运行记录删除', () => {
  it('service：只删目标，其它 Bot 与其它记录仍在；错归属/重复删除返回 false', async () => {
    const a = await service.create({ name: 'A', role: 'a' });
    const b = await service.create({ name: 'B', role: 'b' });
    await service.saveRun(rec(a.id, 'run_a1'));
    await service.saveRun(rec(a.id, 'run_a2'));
    await service.saveRun(rec(b.id, 'run_b1'));
    expect(await service.deleteRun(a.id, 'run_a1')).toBe(true);
    expect((await service.listRuns(a.id, 50)).map((r) => r.id)).toEqual(['run_a2']);
    expect((await service.listRuns(b.id, 50)).map((r) => r.id)).toEqual(['run_b1']);
    expect(await service.deleteRun(a.id, 'run_a1')).toBe(false);
    expect(await service.deleteRun(b.id, 'run_a2')).toBe(false);
    expect((await service.listRuns(a.id, 50)).map((r) => r.id)).toEqual(['run_a2']);
  });

  it('API：缺 confirm 拒绝；runId 非法拒绝；有效只删一条并返回 runId', async () => {
    const a = await service.create({ name: 'A', role: 'a' });
    const b = await service.create({ name: 'B', role: 'b' });
    await service.saveRun(rec(a.id, 'run_x1'));
    await service.saveRun(rec(a.id, 'run_x2'));
    await service.saveRun(rec(b.id, 'run_y1'));

    const noConfirm = await call('POST', '/_dsh-bot/runs/delete', { botId: a.id, runId: 'run_x1' });
    expect(noConfirm.status).toBe(400); expect(noConfirm.body.code).toBe('CONFIRM_REQUIRED');
    expect((await service.listRuns(a.id, 50)).length).toBe(2);

    const badId = await call('POST', '/_dsh-bot/runs/delete', { botId: a.id, runId: '../etc', confirm: true });
    expect(badId.status).toBe(400); expect(badId.body.code).toBe('INVALID_ARGS');

    const wrongMethod = await call('GET', '/_dsh-bot/runs/delete');
    expect(wrongMethod.status).toBe(405);

    const ok = await call('POST', '/_dsh-bot/runs/delete', { botId: a.id, runId: 'run_x1', confirm: true });
    expect(ok.status).toBe(200); expect(ok.body.value).toEqual({ deleted: true, runId: 'run_x1' });
    expect((await service.listRuns(a.id, 50)).map((r) => r.id)).toEqual(['run_x2']);
    expect((await service.listRuns(b.id, 50)).map((r) => r.id)).toEqual(['run_y1']);

    const again = await call('POST', '/_dsh-bot/runs/delete', { botId: a.id, runId: 'run_x1', confirm: true });
    expect(again.status).toBe(200); expect(again.body.value.deleted).toBe(false);

    const cross = await call('POST', '/_dsh-bot/runs/delete', { botId: b.id, runId: 'run_x2', confirm: true });
    expect(cross.status).toBe(200); expect(cross.body.value.deleted).toBe(false);
    expect((await service.listRuns(a.id, 50)).map((r) => r.id)).toEqual(['run_x2']);
  });

  it('删除后 aggregate 总数与花费自然重算；清空仍只影响该 Bot', async () => {
    const a = await service.create({ name: 'A', role: 'a' });
    const b = await service.create({ name: 'B', role: 'b' });
    const r1 = rec(a.id, 'run_p1'); r1.usage.costCny = 0.5; r1.usage.costKind = 'exact';
    const r2 = rec(a.id, 'run_p2'); r2.usage.costCny = 0.25; r2.usage.costKind = 'exact';
    await service.saveRun(r1); await service.saveRun(r2); await service.saveRun(rec(b.id, 'run_q1'));

    const before = await call('GET', '/_dsh-bot/runs/aggregate?botId=' + a.id);
    expect(before.body.value.total).toBe(2);

    expect((await service.deleteRun(a.id, 'run_p1'))).toBe(true);
    const after = await call('GET', '/_dsh-bot/runs/aggregate?botId=' + a.id);
    expect(after.body.value.total).toBe(1);
    expect(after.body.value.runs.map((r: any) => r.id)).toEqual(['run_p2']);

    await service.clearRuns(a.id);
    expect((await service.listRuns(a.id, 50)).length).toBe(0);
    expect((await service.listRuns(b.id, 50)).map((r) => r.id)).toEqual(['run_q1']);
  });
});
