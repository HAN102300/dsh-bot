#!/usr/bin/env node
// Generates assets/features.svg — six capability cards with custom line icons.
// Run: node dev/visuals/gen-features.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '../../assets/features.svg');
const FONT = "'Noto Sans SC','Microsoft YaHei','Segoe UI',sans-serif";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const W = 1440, H = 660;
const text = (x, y, s, o = {}) => {
  const { size = 14, weight = 500, fill = '#334155', anchor = 'start', family = FONT, spacing = 0 } = o;
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}">${esc(s)}</text>`;
};

const parts = [];
parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="feat-title feat-desc">
<title id="feat-title">dsh-bot 核心能力</title>
<desc id="feat-desc">六项能力：定时值守、持续守护、可逆执行、成本可控、长期记忆、可分享配方。</desc>
<defs>
  <linearGradient id="f-bg" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#FBFCFE"/><stop offset="1" stop-color="#F1F5FD"/></linearGradient>
  <pattern id="f-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r="1.1" fill="#94A3B8" opacity="0.22"/></pattern>
  <filter id="f-sh" x="-12%" y="-12%" width="124%" height="130%"><feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#1E3A8A" flood-opacity="0.07"/></filter>
</defs>
<rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="url(#f-bg)"/>
<rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="url(#f-dots)"/>
<rect x="0.6" y="0.6" width="${W - 1.2}" height="${H - 1.2}" rx="26" fill="none" stroke="#E2E8F5" stroke-width="1.2"/>
`);

parts.push(text(52, 56, '核心能力', { size: 15, weight: 800, fill: '#4D6BFE', spacing: 2 }));
parts.push(text(52, 96, '从「定时跑一下」到「长期托付」，它把一套闭环做完了', { size: 30, weight: 900, fill: '#0B1533', spacing: -0.6 }));
parts.push(text(52, 126, '每个 Bot 独立工作区、独立预算、独立记忆；全部运行记录留在本地。', { size: 15, weight: 500, fill: '#64748B' }));

const icon = (name, c) => {
  const t = 'stroke="' + c + '" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"';
  switch (name) {
    case 'clock': return `<g ${t}><circle cx="11" cy="11" r="8.5"/><path d="M11 6.5V11l3 2"/></g>`;
    case 'flag': return `<g ${t}><path d="M5 20V3.5M5 4.5h11.5l-2.6 4 2.6 4H5"/></g>`;
    case 'rotate': return `<g ${t}><path d="M3.5 11a7.5 7.5 0 0112.8-5.3L19 8.3"/><path d="M19 3.8v4.5h-4.5"/><path d="M18.5 11a7.5 7.5 0 01-12.8 5.3L3 13.7"/><path d="M3 18.2v-4.5h4.5"/></g>`;
    case 'yen': return `<g ${t}><circle cx="11" cy="11" r="8.5"/><path d="M7.8 7l3.2 4.2L14.2 7M11 11.2V16M8 12.6h6M8 14.8h6"/></g>`;
    case 'brain': return `<g ${t}><path d="M9.5 4.5a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 0V4.5h-3zM12.5 4.5a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 0"/></g>`;
    case 'box': return `<g ${t}><path d="M11 2.5l8 4v9l-8 4-8-4v-9l8-4z"/><path d="M3 6.5l8 4 8-4M11 10.5v9"/></g>`;
    default: return '';
  }
};

const cards = [
  { icon: 'clock', color: '#4D6BFE', soft: '#EEF3FF', title: '定时值守', en: 'SCHEDULED', desc: ['每 N 小时 / 每天 / 每周 / cron 自动跑，', '到点报告结果并留下完整运行记录。'] },
  { icon: 'flag', color: '#0E9F7E', soft: '#E8F8F1', title: '持续守护', en: 'ALWAYS-ON', desc: ['常驻目标不会因为一轮结束就消失，', '它记住进展、下一步，继续盯着。'] },
  { icon: 'rotate', color: '#6D4DFF', soft: '#F0EDFF', title: '可逆执行', en: 'REVERSIBLE', desc: ['默认先演习；真实执行前后自动打快照，', '出了问题一键整单回滚到执行前。'] },
  { icon: 'yen', color: '#B45309', soft: '#FEF6E7', title: '成本可控', en: 'BUDGETED', desc: ['人民币日 / 月预算熔断，逐轮显示 token 与', '估算费用；未知价目标明「无价目」而非 ¥0。'] },
  { icon: 'brain', color: '#0E9F7E', soft: '#E8F8F1', title: '长期记忆', en: 'MEMORY', desc: ['情景记忆 + 语义事实 / 偏好，跨会话记得', '上次做到哪、你喜欢什么格式。'] },
  { icon: 'box', color: '#4D6BFE', soft: '#EEF3FF', title: '可分享配方', en: 'RECIPES', desc: ['Bot 配置导出 / 导入为单文件 .botpack.yaml，', '可分享、可备份；CUA 授权永不随配方导入。'] }
];

const cw = 420, ch = 204, gapX = 38, gapY = 28, x0 = 52, y0 = 160;
cards.forEach((c, i) => {
  const col = i % 3, row = Math.floor(i / 3);
  const x = x0 + col * (cw + gapX), y = y0 + row * (ch + gapY);
  parts.push(`<g filter="url(#f-sh)"><rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="20" fill="#FFFFFF" stroke="#E2E8F5" stroke-width="1.2"/></g>`);
  parts.push(`<rect x="${x + 24}" y="${y + 24}" width="50" height="50" rx="14" fill="${c.soft}"/><g transform="translate(${x + 36} ${y + 36})">${icon(c.icon, c.color)}</g>`);
  parts.push(text(x + 90, y + 48, c.title, { size: 21, weight: 900, fill: '#0B1533' }));
  parts.push(text(x + 90, y + 68, c.en, { size: 10, weight: 800, fill: c.color, spacing: 2 }));
  parts.push(text(x + cw - 24, y + 42, '0' + (i + 1), { size: 26, weight: 900, fill: '#E8EDF7', anchor: 'end' }));
  parts.push(text(x + 24, y + 116, c.desc[0], { size: 13.5, weight: 600, fill: '#334155' }));
  parts.push(text(x + 24, y + 140, c.desc[1], { size: 13.5, weight: 500, fill: '#64748B' }));
  // bottom accent line + small tag
  parts.push(`<line x1="${x + 24}" y1="${y + ch - 34}" x2="${x + cw - 24}" y2="${y + ch - 34}" stroke="#EDF1FA" stroke-width="1"/>`);
  parts.push(`<circle cx="${x + 30}" cy="${y + ch - 18}" r="3.5" fill="${c.color}"/>`);
  parts.push(text(x + 40, y + ch - 14, ['按节奏自动运行', '目标驱动 · 人拍板', 'dry-run + 快照 + 回滚', '预算熔断 · 费用透明', '跨会话 · 可人工维护', '导入导出 · 备份分享'][i], { size: 11.5, weight: 700, fill: '#64748B' }));
});

parts.push(text(W / 2, H - 18, '25 个内置工具 · 支持每日简报 / 通知 / 诊断自检 · 完整清单见 docs/TOOLS.md', { size: 11.5, weight: 600, fill: '#94A3B8', anchor: 'middle' }));
parts.push('</svg>');

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, parts.join('\n'), 'utf8');
console.log('wrote', OUT, parts.join('\n').length, 'bytes');
