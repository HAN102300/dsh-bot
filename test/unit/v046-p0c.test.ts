/**
 * v0.4.6 P0-C 回归：DSH 0.4.1+ tool-cua 预设适配与旧宿主门控
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BotService } from '../../src/service.js';
import { DEFAULT_CONFIG } from '../../src/index.js';
import {
  CuaCoordinator,
  compareSemver,
  hostVersionAtLeast,
  planHostCuaPreset,
  buildCuaPresetPlugins,
  TOOL_CUA_MIN_HOST_VERSION,
} from '../../src/cua/coordinator.js';

let root: string;
let service: BotService;
beforeEach(async () => {
  root = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-bot-p0c-'));
  service = new BotService({}, { ...DEFAULT_CONFIG, homeDir: root });
});
afterEach(async () => { await fsp.rm(root, { recursive: true, force: true }); });

function makeCtx(opts: { broken?: any } = {}) {
  const info: any = { registrations: [] as any[], resolveCalls: 0 };
  const svcs: any = {
    agentPresets: {
      register: async (d: any) => { info.registrations.push(d); return async () => {}; },
      resolve: async (id: string) => { info.resolveCalls++; return { id, broken: opts.broken ?? null }; },
    },
    sessionController: {
      create: async () => ({ sessionId: 's1', agentPreset: 'dsh-bot-cua-v1' }),
      prompt: async () => ({ accepted: true }),
      wait: async () => ({ reason: 'idle', output: { records: [] } }),
      cancel: async () => ({ accepted: true }),
    },
    agents: { get: () => undefined },
    sessionProjections: { getProjections: () => ({ values: {} }) },
  };
  return { ctx: { get: (n: string) => svcs[n] }, info };
}

async function cuaBot() {
  const b = await service.create({ name: 'CUA预设', role: '测试电脑操作', model: { provider: 'workbuddy', model: 'deepseek-v4.1-flash' } });
  return service.update(b.id, {
    capabilities: { allowShell: false, allowNetwork: false, allowWriteOutsideWorkspace: false, allowComputerUse: true, allowedTools: ['cua', 'cua_run_code'] },
  });
}

describe('v0.4.6 P0-C 宿主能力判定与预设插件列表纯函数', () => {
  it('语义化版本比较：0.4.0-rc.2 < 0.4.1-alpha.1 <= 0.4.1 < 0.4.2', () => {
    expect(compareSemver('0.4.0-rc.2', '0.4.1-alpha.1')).toBe(-1);
    expect(compareSemver('0.4.1-alpha.1', '0.4.1-alpha.1')).toBe(0);
    expect(compareSemver('0.4.1', '0.4.1-alpha.1')).toBe(1);
    expect(compareSemver('0.4.2', '0.4.1-alpha.1')).toBe(1);
    expect(compareSemver('0.4.1-alpha.2', '0.4.1-alpha.1')).toBe(1);
    expect(compareSemver('0.4.1-beta.1', '0.4.1-alpha.9')).toBe(1);
    expect(compareSemver(undefined as any, '0.4.1-alpha.1')).toBe(-1);
    expect(hostVersionAtLeast('0.4.0-rc.2', TOOL_CUA_MIN_HOST_VERSION)).toBe(false);
    expect(hostVersionAtLeast('0.4.1-alpha.1', TOOL_CUA_MIN_HOST_VERSION)).toBe(true);
    expect(hostVersionAtLeast('0.4.1', TOOL_CUA_MIN_HOST_VERSION)).toBe(true);
    expect(hostVersionAtLeast(undefined, TOOL_CUA_MIN_HOST_VERSION)).toBe(false);
  });

  it('旧宿主保持 legacy-auto 且不追加 tool-cua；新宿主追加 tool-cua(exposedTool: cua_run_code)', () => {
    for (const v of ['0.4.0-rc.1', '0.4.0-rc.2', undefined]) {
      const plan = planHostCuaPreset({ hostVersion: v });
      expect(plan.mode).toBe('legacy-auto');
      expect(plan.addToolCua).toBe(false);
      expect(plan.available).toBe(true);
      const plugins = buildCuaPresetPlugins(plan);
      expect(JSON.stringify(plugins)).not.toContain('dsh-tool-cua');
      expect(plugins.find((p: any) => p.id === 'tool-registry-native').config.allow).toEqual(['cua_run_code']);
    }
    for (const v of ['0.4.1-alpha.1', '0.4.1', '0.4.2']) {
      const plan = planHostCuaPreset({ hostVersion: v, hasCuaToolsService: true, toolCuaResolvable: true });
      expect(plan.mode).toBe('tool-cua');
      expect(plan.addToolCua).toBe(true);
      expect(plan.available).toBe(true);
      expect(plan.toolCuaDetected).toBe(true);
      const plugins = buildCuaPresetPlugins(plan);
      const tc = plugins.find((p: any) => p.id === 'tool-cua');
      expect(tc).toEqual({ id: 'tool-cua', name: '@deepseek-ai/dsh-tool-cua', config: { exposedTool: 'cua_run_code' } });
      // 不改成 exposedTool:'cua'（PTC 模式），native allow 继续过滤，只暴露 cua_run_code
      expect(JSON.stringify(plugins)).not.toContain('"exposedTool":"cua"');
      expect(plugins.find((p: any) => p.id === 'tool-registry-native').config.allow).toEqual(['cua_run_code']);
      expect(JSON.stringify(plugins)).not.toContain('tool-pwsh');
    }
  });

  it('新宿主但明确缺 tool-cua / cuaTools：不追加未知行、不注册，状态明确不可用', () => {
    for (const probe of [
      { hostVersion: '0.4.1-alpha.1', toolCuaResolvable: false },
      { hostVersion: '0.4.1-alpha.1', hasCuaToolsService: false },
    ]) {
      const plan = planHostCuaPreset(probe);
      expect(plan.mode).toBe('tool-cua');
      expect(plan.addToolCua).toBe(false);
      expect(plan.available).toBe(false);
      expect(plan.hostError).toContain('宿主 CUA 预设组件不可用（缺 dsh-tool-cua）');
      expect(buildCuaPresetPlugins(plan).some((p: any) => p.id === 'tool-cua')).toBe(false);
    }
    // 探测不到任何能力（两项都未知）：不盲目追加未知插件行
    const unknown = planHostCuaPreset({ hostVersion: '0.4.1-alpha.1' });
    expect(unknown.addToolCua).toBe(false);
    expect(unknown.available).toBe(false);
    expect(unknown.hostError).toContain('宿主 CUA 预设组件不可用');
    expect(unknown.hostError).toContain('无法确认');
  });
});

describe('v0.4.6 P0-C coordinator 接入门控', () => {
  it('旧宿主 0.4.0-rc.2：preset 插件列表保持现状，无 tool-cua 行', async () => {
    const bot = await cuaBot();
    const { ctx, info } = makeCtx();
    const c = new CuaCoordinator({ ctx, service, newId: (p) => p + '_legacy', hostVersion: '0.4.0-rc.2' });
    const st = await c.status(bot.id);
    expect(st.code).toBe('READY');
    expect(info.registrations).toHaveLength(1);
    const plugins = info.registrations[0].plugins;
    expect(plugins.some((p: any) => p.id === 'tool-cua')).toBe(false);
    expect(JSON.stringify(plugins)).not.toContain('dsh-tool-cua');
    const d = c.cuaDiagnostics();
    expect(d.cuaPresetMode).toBe('legacy-auto');
    expect(d.toolCuaDetected).toBe(false);
  });

  it('新宿主 0.4.1-alpha.1：preset 注册带 tool-cua 行，仍只 allow cua_run_code', async () => {
    const bot = await cuaBot();
    const { ctx, info } = makeCtx();
    const c = new CuaCoordinator({
      ctx, service, newId: (p) => p + '_new', hostVersion: '0.4.1-alpha.1',
      hostCuaProbe: { hasCuaToolsService: true },
    });
    const st = await c.status(bot.id);
    expect(st.code).toBe('READY');
    expect(info.registrations).toHaveLength(1);
    const plugins = info.registrations[0].plugins;
    expect(plugins.find((p: any) => p.id === 'tool-cua')).toEqual({
      id: 'tool-cua', name: '@deepseek-ai/dsh-tool-cua', config: { exposedTool: 'cua_run_code' },
    });
    expect(plugins.find((p: any) => p.id === 'tool-registry-native').config.allow).toEqual(['cua_run_code']);
    const d = c.cuaDiagnostics();
    expect(d.cuaPresetMode).toBe('tool-cua');
    expect(d.cuaPresetVersion).toBe('v1');
  });

  it('新宿主缺 tool-cua：不注册 broken preset，状态 HOST_UNAVAILABLE 且原因明确', async () => {
    const bot = await cuaBot();
    const { ctx, info } = makeCtx();
    const c = new CuaCoordinator({
      ctx, service, newId: (p) => p + '_missing', hostVersion: '0.4.1-alpha.1',
      hostCuaProbe: { hasCuaToolsService: false },
    });
    const st = await c.status(bot.id);
    expect(st.available).toBe(false);
    expect(st.code).toBe('HOST_UNAVAILABLE');
    expect(st.detail).toContain('宿主 CUA 预设组件不可用（缺 dsh-tool-cua）');
    expect(info.registrations).toHaveLength(0);
    expect(c.cuaDiagnostics().cuaPresetMode).toBe('tool-cua');
    expect(c.cuaDiagnostics().hostReady).toBe(false);
    // 即使 Bot 授权齐全也不能启动
    const started = await c.start(bot.id);
    expect(started.ok).toBe(false);
  });

  it('新宿主 preset resolve 报 broken：hostError 明确指向缺 dsh-tool-cua，不声称 READY', async () => {
    const bot = await cuaBot();
    const { ctx } = makeCtx({ broken: 'Cannot find module @deepseek-ai/dsh-tool-cua' });
    const c = new CuaCoordinator({
      ctx, service, newId: (p) => p + '_broken', hostVersion: '0.4.1-alpha.1',
      hostCuaProbe: { hasCuaToolsService: true },
    });
    const st = await c.status(bot.id);
    expect(st.available).toBe(false);
    expect(st.code).toBe('HOST_UNAVAILABLE');
    expect(st.detail).toContain('宿主 CUA 预设组件不可用（缺 dsh-tool-cua）');
  });
});
