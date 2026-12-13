/**
 * 工具调用器的跨宿主签名测试
 *
 * 背景（HOST-CONTRACT 契约 2）：
 *   DSH 0.2.1 的 ctx.tools.execute 吃单对象 { name, arguments, signal }；
 *   DSH 0.2.2 起改吃批量 { calls: [{ type:'tool-call', id, name, arguments(JSON 字符串) }], signal }，
 *   返回也从单结果变成 { results: [{ callId, result }] }。
 *
 * 桥接层的策略是「批量优先、单次回退」。这组测试锁住三件事：
 *   1. 批量宿主上，calls 形态正确、arguments 是字符串、结果能解开；
 *   2. 旧宿主上，批量失败后能回退到单对象签名；
 *   3. 真正的业务错误不被回退掩盖（抛的是批量那次的原错误）。
 */

import { describe, it, expect } from 'vitest';

import { createToolInvoker, listToolNames } from '../../src/index.js';
import { lastToolProbeMethod } from '../../src/llm/bridge.js';

const signal = new AbortController().signal;

describe('createToolInvoker 跨宿主签名', () => {
  it('0.2.2 批量宿主：构造 calls 并解开 results', async () => {
    const seen: any[] = [];
    const ctx = {
      tools: {
        execute: async (input: any) => {
          seen.push(input);
          return {
            results: [{ callId: 'c1', result: { content: [], value: { ok: true, echoed: input.calls[0].name } } }],
            additionalContexts: [],
            concluded: false,
          };
        },
      },
    };
    const invoker = createToolInvoker(ctx as any);
    const out = await invoker.call('http_get', { url: 'https://example.com' }, signal);

    expect(out).toEqual({ ok: true, echoed: 'http_get' });
    expect(seen).toHaveLength(1);
    expect(seen[0].calls).toHaveLength(1);
    expect(seen[0].calls[0]).toMatchObject({ type: 'tool-call', name: 'http_get' });
    // arguments 必须是 JSON 字符串，不是对象
    expect(typeof seen[0].calls[0].arguments).toBe('string');
    expect(JSON.parse(seen[0].calls[0].arguments)).toEqual({ url: 'https://example.com' });
    expect(seen[0].signal).toBe(signal);
  });

  it('0.2.1 旧宿主：批量形态被拒后回退单对象签名', async () => {
    const seen: any[] = [];
    const ctx = {
      tools: {
        execute: async (input: any) => {
          seen.push(input);
          if (Array.isArray(input.calls)) throw new TypeError('calls is not supported');
          return { content: [], value: { ok: 'legacy' } };
        },
      },
    };
    const invoker = createToolInvoker(ctx as any);
    const out = await invoker.call('bot_list', {}, signal);

    expect(out).toEqual({ ok: 'legacy' });
    expect(seen).toHaveLength(2);
    expect(seen[1]).toMatchObject({ name: 'bot_list' });
    expect(seen[1].arguments).toEqual({});
  });

  it('业务错误不被回退掩盖（抛批量那次的原错误）', async () => {
    const ctx = {
      tools: {
        execute: async (input: any) => {
          if (Array.isArray(input.calls)) throw new Error('BOOM: upstream 500');
          throw new Error('legacy signature rejected');
        },
      },
    };
    const invoker = createToolInvoker(ctx as any);
    await expect(invoker.call('http_get', {}, signal)).rejects.toThrow('BOOM: upstream 500');
  });

  it('结果外壳已解包时也能取到 value', async () => {
    const ctx = {
      tools: { execute: async () => ({ results: [{ callId: 'c', result: { value: 42 } }] }) },
    };
    const invoker = createToolInvoker(ctx as any);
    await expect(invoker.call('bot_heartbeat', {}, signal)).resolves.toBe(42);
  });
});
/**
 * DSH 0.2.3-alpha.2 起工具执行器改为根注册表，`ctx.tools.schemas()` 被删除；
 * 0.3.x 只剩 `getAll()`。历史上这里只探测 schemas，导致 0.3 上工具清单静默为空，
 * Bot 退化成「只能说不能做」。这组测试锁住两条宿主路径。
 */
describe('createToolInvoker 工具清单探测（跨宿主）', () => {
  it('0.3 宿主只有 getAll 时也能列出工具', () => {
    const ctx = {
      tools: {
        getAll: () => [
          { name: 'bash', description: 'run', parameters: { type: 'object' } },
          { name: 'web_fetch', description: 'fetch', parameters: { type: 'object' } },
        ],
      },
    };
    const invoker = createToolInvoker(ctx as any);
    expect(invoker.list().map((t) => t.name)).toEqual(['bash', 'web_fetch']);
    expect(lastToolProbeMethod()).toBe('getAll');
  });

  it('0.2.x 的 schemas 仍优先生效', () => {
    const ctx = { tools: { schemas: () => ['read', 'write'] } };
    const invoker = createToolInvoker(ctx as any);
    expect(invoker.list().map((t) => t.name)).toEqual(['read', 'write']);
    expect(lastToolProbeMethod()).toBe('schemas');
  });

  it('has() 在只有 getAll 的宿主上可用', () => {
    const ctx = { tools: { getAll: () => [{ name: 'bash' }] } };
    const invoker = createToolInvoker(ctx as any);
    expect(invoker.has('bash')).toBe(true);
    expect(invoker.has('nope')).toBe(false);
  });

  it('listToolNames 支持 0.3 的 getAll', () => {
    const ctx = { tools: { getAll: () => [{ name: 'bash' }, { name: 'read' }] } };
    expect(listToolNames(ctx as any)).toEqual(['bash', 'read']);
  });
});
