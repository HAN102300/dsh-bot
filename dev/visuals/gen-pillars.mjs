#!/usr/bin/env node
// Generates assets/pillars.svg — the three pillars of dsh-bot (记得住 / 守得住 / 收得回).
// Run: node dev/visuals/gen-pillars.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '../../assets/pillars.svg');
const FONT = "'Noto Sans SC','Microsoft YaHei','Segoe UI',sans-serif";
const MONO = "'Cascadia Mono','Consolas',monospace";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const W = 1440, H = 520;
let uid = 0;
const nid = (p) => `${p}-${++uid}`;
const text = (x, y, s, o = {}) => {
  const { size = 14, weight = 500, fill = '#334155', anchor = 'start', family = FONT, spacing = 0 } = o;
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}">${esc(s)}</text>`;
};

const parts = [];
parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="pil-title pil-desc">
<title id="pil-title">dsh-bot 的三根支柱：记得住、守得住、收得回</title>
<desc id="pil-desc">记得住：具名身份、独立工作区、跨会话记忆。守得住：目标驱动与节奏调度，做完了由人确认。收得回：默认 dry-run 演习、真实执行前后双快照、一键整单回滚工作区。</desc>
<defs>
  <linearGradient id="p-bg" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#FBFCFE"/><stop offset="1" stop-color="#F1F5FD"/></linearGradient>
  <linearGradient id="p-blue" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5B7BFF"/><stop offset="1" stop-color="#3B55E6"/></linearGradient>
  <linearGradient id="p-green" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2DD4A7"/><stop offset="1" stop-color="#0E9F7E"/></linearGradient>
  <linearGradient id="p-violet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8B6CFF"/><stop offset="1" stop-color="#5B3FE0"/></linearGradient>
  <pattern id="p-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r="1.1" fill="#94A3B8" opacity="0.22"/></pattern>
  <filter id="p-sh" x="-12%" y="-12%" width="124%" height="136%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#1E3A8A" flood-opacity="0.09"/></filter>
</defs>
<rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="url(#p-bg)"/>
<rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="url(#p-dots)"/>
<rect x="0.6" y="0.6" width="${W - 1.2}" height="${H - 1.2}" rx="26" fill="none" stroke="#E2E8F5" stroke-width="1.2"/>
`);

// header
parts.push(text(52, 58, '三根支柱', { size: 15, weight: 800, fill: '#4D6BFE', spacing: 2 }));
parts.push(text(52, 96, '不是多一个聊天窗口，而是一个能长期托付的队友', { size: 30, weight: 900, fill: '#0B1533', spacing: -0.6 }));
parts.push(text(52, 126, '它替你值守，但每一步都留痕、可停、可撤回。', { size: 15, weight: 500, fill: '#64748B' }));

const cards = [
  {
    x: 52, grad: 'p-blue', accent: '#3B5BFF', soft: '#EEF3FF', iconBg: '#4D6BFE',
    no: '01', title: '记得住', en: 'REMEMBERS',
    desc: ['具名身份、独立工作区、跨会话记忆。', '它知道自己上次做到哪、你喜欢什么格式、', '目标推进到了第几轮。'],
    chips: [
      { k: '语义偏好', v: '简报用 Markdown，控制在 200 字内' },
      { k: '情景记忆', v: '第 12 轮 · 上次发现 2 个新增 star' },
      { k: '下一步', v: '对比昨日数据并附上来源链接' }
    ]
  },
  {
    x: 52 + 420 + 36, grad: 'p-green', accent: '#0E8A63', soft: '#E8F8F1', iconBg: '#0E9F7E',
    no: '02', title: '守得住', en: 'KEEPS WATCH',
    desc: ['目标驱动，到点自动跑；一次性交付或常驻守护。', 'Bot 只能报告进展或标记卡住，', '「做完了」永远由你拍板。'],
    chips: [
      { k: '节奏', v: '每 4 小时 · 每天 09:00 · 每周一' },
      { k: '状态', v: '常驻守护中 · 下一轮 04:00' },
      { k: '拍板', v: '待你确认 · 不会自己宣告完成' }
    ]
  },
  {
    x: 52 + 2 * (420 + 36), grad: 'p-violet', accent: '#6D4DFF', soft: '#F0EDFF', iconBg: '#6D4DFF',
    no: '03', title: '收得回', en: 'ROLLS BACK',
    desc: ['默认先演习 dry-run，写操作先出 diff 预览；', '真实执行前后自动打快照，', '出了问题一键整单回到执行前。'],
    chips: [
      { k: '演习', v: '工具拦截 · 只读可跑 · 外部副作用拦截' },
      { k: '快照', v: '执行前 ✓ 执行后 ✓ 保留策略可控' },
      { k: '回滚', v: '整单恢复工作区到执行前' }
    ]
  }
];

const iconSvg = (name, color) => {
  const t = 'stroke="' + color + '" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"';
  switch (name) {
    case 'brain': return `<g ${t}><path d="M12 5a4 4 0 00-4 4 4 4 0 00-2.6 6.8A4 4 0 009 22a4 4 0 007-2.6V5h-4zM12 5a4 4 0 014 4 4 4 0 012.6 6.8A4 4 0 0115 22a4 4 0 01-3-1.4"/><path d="M9 12h1M14 12h1M9 16h1M14 16h1"/></g>`;
    case 'target': return `<g ${t}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="${color}" stroke="none"/></g>`;
    case 'rotate': return `<g ${t}><path d="M4 12a8 8 0 0113.7-5.6L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 01-13.7 5.6L4 15"/><path d="M4 20v-5h5"/></g>`;
    default: return '';
  }
};

cards.forEach((c, idx) => {
  const w = 420, y = 156, h = 324;
  parts.push(`<g filter="url(#p-sh)"><rect x="${c.x}" y="${y}" width="${w}" height="${h}" rx="22" fill="#FFFFFF" stroke="#E2E8F5" stroke-width="1.2"/></g>`);
  // top accent strip
  parts.push(`<rect x="${c.x + 26}" y="${y}" width="64" height="4" rx="2" fill="url(#${c.grad})"/>`);
  // icon tile
  parts.push(`<rect x="${c.x + 26}" y="${y + 26}" width="54" height="54" rx="15" fill="${c.soft}"/><g transform="translate(${c.x + 39} ${y + 39})">${iconSvg(['brain','target','rotate'][idx], c.iconBg)}</g>`);
  parts.push(text(c.x + 96, y + 52, c.title, { size: 25, weight: 900, fill: '#0B1533', spacing: -0.3 }));
  parts.push(text(c.x + 96, y + 72, c.en, { size: 10.5, weight: 800, fill: c.accent, spacing: 2 }));
  parts.push(text(c.x + w - 28, y + 48, c.no, { size: 30, weight: 900, fill: '#E2E8F5', anchor: 'end' }));
  // description
  c.desc.forEach((d, i) => parts.push(text(c.x + 26, y + 112 + i * 23, d, { size: 13.5, weight: i === 0 ? 600 : 500, fill: i === 0 ? '#334155' : '#64748B' })));
  // chips
  c.chips.forEach((ch, i) => {
    const cy = y + 186 + i * 40;
    parts.push(`<rect x="${c.x + 26}" y="${cy}" width="${w - 52}" height="32" rx="10" fill="#F8FAFF" stroke="#EDF1FA" stroke-width="1"/>`);
    parts.push(`<rect x="${c.x + 26}" y="${cy}" width="4" height="32" rx="2" fill="${c.accent}" opacity="0.75"/>`);
    parts.push(text(c.x + 42, cy + 21, ch.k, { size: 11.5, weight: 800, fill: c.accent }));
    parts.push(text(c.x + 42 + 62, cy + 21, ch.v, { size: 11.5, weight: 600, fill: '#475569' }));
  });
});

// footer note
parts.push(text(W / 2, H - 20, '工作区快照只覆盖文件，不覆盖真实桌面操作 · 演习同样计费（模型调用真实发生）', { size: 11.5, weight: 600, fill: '#94A3B8', anchor: 'middle' }));

parts.push('</svg>');
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, parts.join('\n'), 'utf8');
console.log('wrote', OUT, parts.join('\n').length, 'bytes');
