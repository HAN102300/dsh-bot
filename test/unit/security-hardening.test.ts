import { describe, it, expect } from 'vitest';
import { normalizeConfig } from '../../src/index.js';
import { parseCadence } from '../../src/goal/state.js';
import { interpolate, evalAssert } from '../../src/routine/schema.js';

const vars = { param: { repo: 'myproject', count: 3 }, steps: { s1: { result: { stdout: 'hello' }, output: 'world' } }, env: { HOME: '/home/me' } };

describe('v0.4.5 安全扫描回归：ReDoS / 输入校验', () => {
  it('trustedHosts 线性校验：合法 host/port 放行，协议/路径/非法端口/超长对抗输入拒绝', () => {
    const clean = normalizeConfig({ trustedHosts: ['bot.example.com', 'LOCALHOST:3210', 'sub-domain.example.co.uk:443', '127.0.0.1:8080', 'https://bot.example.com/x', 'bot.example.com/path', 'host:0', 'host:65536', 'host:abc', 'host:1:2', '.example.com', 'example..com', '-'.repeat(300) + '00'.repeat(20000)] as any }).trustedHosts;
    expect(clean).toEqual(['bot.example.com', 'localhost:3210', 'sub-domain.example.co.uk:443', '127.0.0.1:8080']);
    const started = Date.now();
    for (let i = 0; i < 100; i++) normalizeConfig({ trustedHosts: ['-' + '00'.repeat(20000)] as any });
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it('parseCadence 折叠空白后保持原口语识别，并线性处理超长空白对抗串', () => {
    expect(parseCadence('每隔 6 小时')).toBe('0 */6 * * *');
    expect(parseCadence('每天 9 点 30 分')).toBe('30 9 * * *');
    expect(parseCadence('每天\t下午 3 点')).toBe('0 15 * * *');
    expect(parseCadence('每周一 9 点')).toBe('0 9 * * 1');
    const started = Date.now();
    expect(parseCadence('每天' + ' '.repeat(50000) + '9 点')).toBe('0 9 * * *');
    expect(parseCadence(' '.repeat(50000) + '整理文件')).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(800);
  });

  it('interpolate 保持整串原始类型/多占位符/嵌套内部合法性，线性处理超长对抗串', () => {
    expect(interpolate('  {{ .param.count }}  ', vars)).toBe(3);
    expect(interpolate('a {{.param.repo}} b {{.param.count}} c', vars)).toBe('a myproject b 3 c');
    expect(interpolate('{{bad {{.param.repo}}', vars)).toBe('{{bad myproject');
    expect(interpolate('{not a var}', vars)).toBe('{not a var}');
    expect(interpolate('{{.param.nope}}', vars)).toBeUndefined();
    const started = Date.now();
    expect(interpolate('{{'.repeat(50000), vars)).toBe('{{'.repeat(50000));
    expect(interpolate('x{{ y '.repeat(20000), vars).length).toBeGreaterThan(0);
    expect(Date.now() - started).toBeLessThan(800);
  });

  it('evalAssert 线性解析比较：支持有无空格、数组下标与含运算符字符串，超长输入不回溯', () => {
    expect(evalAssert('result.exitCode===0', { result: { exitCode: 0 } })).toBe(true);
    expect(evalAssert('result.exitCode === 0', { result: { exitCode: 0 } })).toBe(true);
    expect(evalAssert('result.items[0] === 1', { result: { items: [1] } })).toBe(true);
    expect(evalAssert('result.status === "a>b"', { result: { status: 'a>b' } })).toBe(true);
    expect(evalAssert('result.count >= 10', { result: { count: 10 } })).toBe(true);
    expect(evalAssert('!result.error', { result: { error: undefined } })).toBe(true);
    expect(evalAssert('result.ok', { result: { ok: true } })).toBe(true);
    const started = Date.now();
    expect(evalAssert('-'.repeat(50000) + '00'.repeat(20000), {})).toBe(false); // 超长非法表达式安全返回 false
    expect(Date.now() - started).toBeLessThan(500);
  });
});
