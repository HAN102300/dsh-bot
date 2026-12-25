import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs'; import { resolve } from 'node:path';
// CI 的 Windows runner 以 core.autocrlf=true 检出（LF → CRLF），这里统一成 LF，避免多行选择器断言依赖工作区行尾。
const read = (p: string) => readFileSync(resolve(p), 'utf8').replace(/\r\n?/g, '\n');
const css = read('src/client/parts/30-style.js');
const modal = read('src/client/parts/70-runmodal.js');
const MARK = 'v0.4.2 · 浮层主题色岛';
function rule(start: string, end: string) { const a = css.indexOf(start); const b = css.indexOf(end, a + start.length); if (a < 0 || b < 0) throw new Error('rule missing ' + start.slice(0, 40)); return css.slice(a, b); }
function palette(block: string) { const out: Record<string,string> = {}; for (const m of block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/gi)) out[m[1].replace(/^dsw-alias-/, '')] = m[2].trim(); return out; }
function rgb(hex: string) { const h = hex.replace('#',''); const n = h.length === 3 ? h.split('').map(c => c + c).join('') : h; return [0,2,4].map(i => parseInt(n.slice(i,i+2), 16)); }
function lum(hex: string) { const c = rgb(hex).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126*c[0] + 0.7152*c[1] + 0.0722*c[2]; }
function contrast(a: string, b: string) { const x = lum(a), y = lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); }
describe('v0.4.2 Glass / Wallpaper Engine 运行记录可读性', () => {
 it('运行详情根节点声明主题色岛，覆盖 portal 到 body 的玻璃令牌污染', () => {
  expect(css).toContain(MARK); expect(modal).toContain("className: NS + '-c-run-detail'");
  expect(css).toContain('.${NS}-c-scope,\n.${NS}-c-modal,\n.${NS}-c-run-detail,\n.${NS}-c-toast {');
  expect(css).toContain('body[data-ds-dark-theme] .${NS}-c-run-detail');
  expect(modal).toContain('...overlayThemeVars(),'); expect((modal.match(/\.\.\.overlayThemeVars\(\),/g) || []).length).toBeGreaterThanOrEqual(2); expect(modal).toContain('RUN_DETAIL_THEME_LIGHT'); expect(modal).toContain('RUN_DETAIL_THEME_DARK');
  expect(modal).toContain("'--dsw-alias-label-primary': '#172033'"); expect(modal).toContain("'--dsw-alias-label-primary': '#f2f5fb'");
 });
 it('深/浅色板都是不透明成对表面，正文与状态色对比度达标', () => {
  const scoped = css.slice(css.indexOf(MARK)); const lightRule = scoped.slice(scoped.indexOf('.${NS}-c-scope,'), scoped.indexOf('body[data-ds-dark-theme] .${NS}-c-scope')); const darkRule = scoped.slice(scoped.indexOf('body[data-ds-dark-theme] .${NS}-c-scope,'), scoped.indexOf('.${NS}-c-run-detail {'));
  for (const [name, block] of [['light', lightRule], ['dark', darkRule]] as const) {
    const p = palette(block); for (const k of ['label-primary','label-secondary','label-tertiary','bg-layer-1','bg-layer-2','bg-layer-3','border-l1','border-l2','state-success-primary','state-warn-primary','state-error-primary']) expect(p[k], name + ' ' + k).toBeTruthy();
    for (const k of ['bg-layer-1','bg-layer-2','bg-layer-3']) expect(p[k], name + ' opaque ' + k).toMatch(/^#[0-9a-f]{6}$/i);
    for (const fg of ['label-primary','label-secondary','label-tertiary']) for (const bg of ['bg-layer-2','bg-layer-3']) expect(contrast(p[fg], p[bg]), name + ' ' + fg + ' on ' + bg).toBeGreaterThanOrEqual(4.5);
    for (const fg of ['state-success-primary','state-warn-primary','state-error-primary']) for (const bg of ['bg-layer-2','bg-layer-3']) expect(contrast(p[fg], p[bg]), name + ' ' + fg + ' on ' + bg).toBeGreaterThanOrEqual(4.5);
    // v0.4.2 审查补强：主按钮、品牌链接、焦点环与危险按钮也必须在色岛里成对定义，不能只保证正文可读。
    expect(p['label-primary-foreground'], name + ' primary fg').toBeTruthy();
    expect(p['button-primary-fill'], name + ' primary fill').toBeTruthy();
    expect(p['brand-primary'], name + ' brand').toBeTruthy();
    expect(p['dsw-focus-ring-color'], name + ' focus ring').toBeTruthy();
    expect(contrast(p['label-primary-foreground'], p['button-primary-fill']), name + ' primary button contrast').toBeGreaterThanOrEqual(4.5);
    expect(contrast(p['brand-primary'], p['bg-layer-3']), name + ' brand link on layer3').toBeGreaterThanOrEqual(4.5);
    expect(contrast(p['dsw-focus-ring-color'], p['bg-layer-2']), name + ' focus ring on layer2').toBeGreaterThanOrEqual(3);
    expect(p['dsh-bot-danger-bg']).toMatch(/^#[0-9a-f]{6}$/i); expect(p['dsh-bot-danger-fg']).toMatch(/^#[0-9a-f]{6}$/i);
    expect(contrast(p['dsh-bot-danger-fg'], p['dsh-bot-danger-bg']), name + ' danger confirm button contrast').toBeGreaterThanOrEqual(4.5);
  }
 });
 it('内联色板（70-runmodal）与 CSS 色岛（30-style）保持同一套值，深浅两套一一对应', () => {
  function jsPalette(name: string) {
    const start = modal.indexOf('const ' + name + ' = {');
    const end = modal.indexOf('};', start);
    const block = modal.slice(start, end);
    const out: Record<string,string> = {};
    for (const m of block.matchAll(/'--((?:dsw|dsh)-[a-z0-9-]+)':\s*'([^']+)'/g)) out[m[1]] = m[2].trim();
    return out;
  }
  function cssPalette(selectorStart: string, selectorEnd: string) {
    const scoped = css.slice(css.indexOf(MARK));
    const a = scoped.indexOf(selectorStart); const b = scoped.indexOf(selectorEnd, a + 1);
    const block = scoped.slice(a, b);
    const out: Record<string,string> = {};
    for (const m of block.matchAll(/--((?:dsw|dsh)-[a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
    return out;
  }
  const pairs: Array<[string, Record<string,string>, Record<string,string>]> = [
    ['light', jsPalette('RUN_DETAIL_THEME_LIGHT'), cssPalette('.\${NS}-c-scope,', 'body[data-ds-dark-theme] .\${NS}-c-scope')],
    ['dark', jsPalette('RUN_DETAIL_THEME_DARK'), cssPalette('body[data-ds-dark-theme] .\${NS}-c-scope,', '.\${NS}-c-run-detail {')],
  ];
  for (const [name, js, cs] of pairs) {
    expect(Object.keys(js).length, name + ' inline keys').toBeGreaterThanOrEqual(24);
    for (const k of ['dsw-alias-label-primary','dsw-alias-bg-layer-3','dsw-alias-button-primary-fill','dsw-alias-label-primary-foreground','dsw-focus-ring-color','dsh-bot-danger-bg','dsh-bot-danger-fg']) {
      expect(js[k], name + ' inline ' + k).toBeTruthy(); expect(cs[k], name + ' css ' + k).toBeTruthy();
      expect(js[k].replace(/\s+/g, ''), name + ' ' + k + ' inline === css').toBe(cs[k].replace(/\s+/g, ''));
    }
  }
 });
 it('行尾删除入口：基类 .c-row-btn 存在，危险确认按钮实色高对比，hover 才强调', () => {
  expect(css).toContain('.\${NS}-c-row-btn {');
  expect(css).toContain('.\${NS}-c-rowdel .\${NS}-c-row-ok {');
  expect(css).toContain('color: #ffffff; background: #b4232c');
  // 行内确认按钮必须同时带基类与危险类（只写 c-del 会退化成浏览器默认灰方块）
  const consoleSrc = read('src/client/parts/90-console.js');
  expect(consoleSrc).toContain("NS + '-c-row-btn ' + NS + '-c-row-ok'");
  expect(consoleSrc).toContain("NS + '-c-row-btn ' + NS + '-c-del'");
  // 每行只渲染一个 chevron（两个会把第二行撑出孤立箭头）
  expect(consoleSrc).not.toContain("h('span', { className: 'cv' }, h(IconChevron, { size: 12 })),                        h('span'");
 });
});
