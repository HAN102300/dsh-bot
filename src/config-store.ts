/**
 * v0.4.0 运行期高级配置（B1 / B2 / B3 / D2）
 *
 * 为什么需要它：trustedHosts、toolSideEffects、pricing 这些属于「插件配置」，
 * 但 cordis.patch.yml 是宿主的组合文件，插件不应在运行时改写它。
 * 这里提供一份本地可写、可校验、可审计的覆盖层：
 *   插件配置（cordis.patch.yml）→ 本地覆盖（~/.dsh/bot/plugin-config.json）
 * 覆盖层由面板 API 写入，必须带 confirm；CUA 工具副作用不可被降级。
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { expandHome } from './service.js';
import { isProtectedToolSideEffect, type SideEffect } from './types.js';

export interface RuntimeOverrides {
  trustedHosts?: string[];
  toolSideEffects?: Record<string, SideEffect>;
  pricing?: Record<string, { inHit: number; inMiss: number; out: number }>;
  freeModels?: string[];
  unknownPricePolicy?: 'warn' | 'estimate';
}

export function overridesPath(homeDir: string): string {
  return path.join(expandHome(homeDir), 'plugin-config.json');
}

function sanitizeHosts(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim().toLowerCase())
    .filter((x) => /^[a-z0-9.-]+(:\d+)?$/.test(x))
    .filter((x) => !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(x))
    .slice(0, 50);
}

export function sanitizeOverrides(raw: unknown): RuntimeOverrides {
  const out: RuntimeOverrides = {};
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as any;
  out.trustedHosts = sanitizeHosts(r.trustedHosts);
  const effects: Record<string, SideEffect> = {};
  if (r.toolSideEffects && typeof r.toolSideEffects === 'object') {
    for (const [name, eff] of Object.entries(r.toolSideEffects)) {
      if (!name || isProtectedToolSideEffect(name)) continue;
      if (eff === 'none' || eff === 'local' || eff === 'external') effects[name] = eff;
    }
  }
  out.toolSideEffects = effects;
  const pricing: Record<string, { inHit: number; inMiss: number; out: number }> = {};
  if (r.pricing && typeof r.pricing === 'object') {
    for (const [key, val] of Object.entries(r.pricing as Record<string, any>)) {
      if (!val || typeof val !== 'object') continue;
      const nums = [val.inHit, val.inMiss, val.out].map(Number);
      if (nums.every((n) => Number.isFinite(n) && n >= 0)) {
        pricing[String(key).trim()] = { inHit: nums[0], inMiss: nums[1], out: nums[2] };
      }
    }
  }
  out.pricing = pricing;
  out.freeModels = Array.isArray(r.freeModels)
    ? r.freeModels.filter((x: any) => typeof x === 'string' && x.trim()).map((x: string) => x.trim()).slice(0, 100)
    : [];
  out.unknownPricePolicy = r.unknownPricePolicy === 'estimate' ? 'estimate' : 'warn';
  return out;
}

export function readOverrides(homeDir: string): RuntimeOverrides {
  try { return sanitizeOverrides(JSON.parse(fs.readFileSync(overridesPath(homeDir), 'utf8'))); } catch { return sanitizeOverrides({}); }
}

export async function writeOverrides(homeDir: string, next: RuntimeOverrides): Promise<RuntimeOverrides> {
  const clean = sanitizeOverrides(next);
  const file = overridesPath(homeDir);
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.' + process.pid + '.' + Date.now() + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(clean, null, 2), 'utf8');
  await fsp.rename(tmp, file);
  return clean;
}

/** 合并：插件配置 → 本地覆盖（后者优先）；CUA 保护规则始终生效 */
export function mergeOverrides(base: RuntimeOverrides, over: RuntimeOverrides): RuntimeOverrides {
  const effects: Record<string, SideEffect> = { ...(base.toolSideEffects ?? {}), ...(over.toolSideEffects ?? {}) };
  for (const name of Object.keys(effects)) if (isProtectedToolSideEffect(name)) delete effects[name];
  return {
    trustedHosts: [...new Set([...(base.trustedHosts ?? []), ...(over.trustedHosts ?? [])])],
    toolSideEffects: effects,
    pricing: { ...(base.pricing ?? {}), ...(over.pricing ?? {}) },
    freeModels: [...new Set([...(base.freeModels ?? []), ...(over.freeModels ?? [])])],
    unknownPricePolicy: over.unknownPricePolicy ?? base.unknownPricePolicy ?? 'warn',
  };
}
