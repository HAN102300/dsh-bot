#!/usr/bin/env node
// Generates assets/architecture.svg — dsh-bot runtime architecture diagram.
// Run: node dev/visuals/gen-architecture.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '../../assets/architecture.svg');

const FONT = "'Noto Sans SC','Microsoft YaHei','Segoe UI',sans-serif";
const MONO = "'Cascadia Mono','Consolas',monospace";

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

let uid = 0;
const nid = (p) => `${p}-${++uid}`;

function card(x, y, w, h, opts = {}) {
  const { fill = '#FFFFFF', stroke = '#E2E8F5', rx = 14, dash = '', sw = 1.2, shadow = true } = opts;
  const id = nid('sh');
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}${shadow ? ` filter="url(#${id}-f)"` : ''}/>
    <defs><filter id="${id}-f" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#1E3A8A" flood-opacity="0.08"/></filter></defs>
  </g>`;
}

function text(x, y, s, opts = {}) {
  const { size = 14, weight = 500, fill = '#334155', anchor = 'start', family = FONT, spacing = 0, opacity = 1 } = opts;
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}" opacity="${opacity}">${esc(s)}</text>`;
}

function textWidth(label, size) {
  let w = 0;
  for (const ch of label) w += /[\u2E80-\u9FFF\uFF00-\uFFEF\u3000-\u303F]/.test(ch) ? size : size * 0.62;
  return w;
}
function badgeWidth(label, size = 11) { return textWidth(label, size) + 24; }
function badge(x, y, label, color, bg, size = 11) {
  const w = badgeWidth(label, size);
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${size + 11}" rx="${(size + 11) / 2}" fill="${bg}"/>${text(x + w / 2, y + size + 4, label, { size, weight: 700, fill: color, anchor: 'middle' })}</g>`;
}

// ---------- canvas ----------
const W = 1440, H = 1004;
const parts = [];
parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="arch-title arch-desc">
<title id="arch-title">dsh-bot 运行架构</title>
<desc id="arch-desc">DSH 用户通过对话或面板与运行在 DSH Host 进程内的 dsh-bot 插件交互；插件由调度器、目标状态机、Routine Runner、策略门、记忆与工具组成；数据与快照落在本地 ~/.dsh/bot 与各 Bot 独立工作区；模型调用经宿主 LLM 服务；实验性电脑操作仅手动并经宿主审批，工作区快照不能回滚真实桌面操作。</desc>
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#FBFCFE"/><stop offset="1" stop-color="#F1F5FD"/></linearGradient>
  <linearGradient id="ink" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3B63FF"/><stop offset="1" stop-color="#16A9E8"/></linearGradient>
  <linearGradient id="core" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#F7F9FF"/></linearGradient>
  <linearGradient id="amberBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFBEB"/><stop offset="1" stop-color="#FEF3C7"/></linearGradient>
  <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r="1.1" fill="#94A3B8" opacity="0.22"/></pattern>
  <marker id="arr" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#4D6BFE"/></marker>
  <marker id="arrMuted" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#94A3B8"/></marker>
  <marker id="arrAmber" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#D97706"/></marker>
</defs>
<rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="url(#bg)"/>
<rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="url(#dots)"/>
<rect x="0.6" y="0.6" width="${W - 1.2}" height="${H - 1.2}" rx="26" fill="none" stroke="#E2E8F5" stroke-width="1.2"/>
`);

// ---------- header ----------
parts.push(`<g>
  <rect x="46" y="34" width="46" height="46" rx="13" fill="#4D6BFE"/>
  <g transform="translate(54 53) scale(0.54)"><path d="M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398Z" fill="#fff"/></g>
  ${text(106, 58, 'dsh-bot 运行架构', { size: 26, weight: 900, fill: '#0B1533', spacing: -0.5 })}
  ${text(106, 80, '本地优先 · 宿主托管 · 默认演习 · 可回滚', { size: 13.5, weight: 600, fill: '#64748B' })}
  ${badge(W - 46 - badgeWidth('v0.4.2 · DSH ≥ 0.2.0', 12), 42, 'v0.4.1 · DSH ≥ 0.2.0', '#3B5BFF', '#EEF3FF', 12)}
</g>`);

// ---------- columns ----------
const C1X = 46, C1W = 268;
const C2X = 380, C2W = 640;
const C3X = 1086, C3W = 308;

const COL_TOP = 126;

// Column headers
function colHeader(x, w, num, title, sub) {
  return `<g>
    ${text(x + 4, COL_TOP - 2, num, { size: 11, weight: 800, fill: '#4D6BFE', spacing: 1.5 })}
    ${text(x + 26, COL_TOP, title, { size: 15, weight: 800, fill: '#0B1533' })}
    ${text(x + 4, COL_TOP + 20, sub, { size: 11.5, weight: 500, fill: '#64748B' })}
  </g>`;
}
parts.push(colHeader(C1X, C1W, '01', '你 · DSH 用户', '用自然语言或面板下达意图，做最终决定'));
parts.push(colHeader(C2X, C2W, '02', 'dsh-bot 插件内核', '运行在 DSH Host 进程内，调度 / 决策 / 执行全在这里'));
parts.push(colHeader(C3X, C3W, '03', '执行与数据', '全部落在本地磁盘，模型调用经宿主 LLM 服务'));

// ---------- Column 1 ----------
const col1 = [
  { y: 176, h: 96, title: 'DSH 对话', tag: '入口', tagColor: ['#3B5BFF', '#EEF3FF'], lines: ['「每过 4 小时报告一次服务状态」', '「每天早上 9 点汇总 Git 提交」'], mono: true },
  { y: 290, h: 96, title: 'dsh-bot 面板', tag: '侧边栏 / 设置页', tagColor: ['#0E8A63', '#E8F8F1'], lines: ['概览 · Bot 详情 · 运行记录', '记忆 · 快照 · 设置 · 诊断'], mono: false },
  { y: 404, h: 120, title: '你的最终决定权', tag: '人在回路', tagColor: ['#B45309', '#FEF6E7'], lines: ['确认达成 / 继续推进 / 标记卡住', '放行真实执行 · 随时停止', '一键回滚到执行前快照'], mono: false, accent: '#F59E0B' }
];
for (const c of col1) {
  parts.push(card(C1X, c.y, C1W, c.h));
  parts.push(text(C1X + 18, c.y + 30, c.title, { size: 16, weight: 800, fill: '#0B1533' }));
  const bw = badgeWidth(c.tag, 10.5);
  parts.push(badge(C1X + C1W - 14 - bw, c.y + 14, c.tag, c.tagColor[0], c.tagColor[1], 10.5));
  c.lines.forEach((l, i) => {
    parts.push(text(C1X + 18, c.y + 56 + i * 22, l, { size: c.mono ? 11.5 : 12.5, weight: 500, fill: '#475569', family: c.mono ? MONO : FONT }));
  });
}
// small footnote in col1 bottom
parts.push(card(C1X, 548, C1W, 118, { fill: '#F8FAFF', stroke: '#E2E8F5', shadow: false }));
parts.push(text(C1X + 18, 576, '为什么要「先演习再放行」？', { size: 13.5, weight: 800, fill: '#0B1533' }));
parts.push(text(C1X + 18, 602, 'Bot 只能报告进展或卡住；', { size: 12.5, fill: '#475569' }));
parts.push(text(C1X + 18, 622, '「做完了」永远由你拍板，', { size: 12.5, fill: '#475569' }));
parts.push(text(C1X + 18, 642, '目标不会靠模型一句话消失。', { size: 12.5, fill: '#475569' }));

// ---------- Column 2: core container ----------
const coreY = 176, coreH = 490;
parts.push(`<rect x="${C2X}" y="${coreY}" width="${C2W}" height="${coreH}" rx="20" fill="url(#core)" stroke="#C7D4F8" stroke-width="1.4" filter="url(#coreSh)"/>
<defs><filter id="coreSh" x="-5%" y="-5%" width="110%" height="112%"><feDropShadow dx="0" dy="10" stdDeviation="16" flood-color="#3B63FF" flood-opacity="0.10"/></filter></defs>`);
// corner label
parts.push(`<rect x="${C2X + 20}" y="${coreY - 11}" width="190" height="22" rx="11" fill="#4D6BFE"/>${text(C2X + 115, coreY + 4, 'DSH Host · 进程内插件', { size: 11.5, weight: 800, fill: '#FFFFFF', anchor: 'middle' })}`);

const IX = C2X + 20, IW = C2W - 40;
const blocks = [
  { y: 198, h: 58, title: '调度器 Scheduler', sub: 'cron 解析 · 错峰省钱 · 跨重启 pending 队列 · 同分钟去重', tag: '每 30s 心跳', tc: ['#0E8A63', '#E8F8F1'], icon: 'clock' },
  { y: 270, h: 58, title: '目标状态机 Goal', sub: 'one-shot 一次性 / standing 常驻守护；cadence 只属于 standing', tag: '人确认才归档', tc: ['#B45309', '#FEF6E7'], icon: 'flag' },
  { y: 342, h: 76, title: 'Routine Runner', sub: '构建上下文（角色 · 目标 · 记忆 · 工具白名单）→ 模型调用 / 工具循环 → 结果评估', tag: '单次执行', tc: ['#3B5BFF', '#EEF3FF'], icon: 'play' },
  { y: 432, h: 72, title: '策略门 Policy Gate', sub: '工具白名单 · dry-run 分级（只读可跑 / 写操作 diff 预览 / 外部副作用拦截）', tag: '预算熔断', tc: ['#6D4DFF', '#F0EDFF'], icon: 'shield' },
  { y: 518, h: 60, title: '记忆 & 工具', sub: '情景记忆 + 语义事实/偏好 · 25 个内置工具 · Routine 配方（.botpack）', tag: '', tc: ['', ''], icon: 'brain' },
  { y: 592, h: 58, title: '面板 API', sub: '仅本机 + 同源校验 + CSRF 头；面板与工具读写同一份本地数据', tag: '同源 + CSRF', tc: ['#0E8A63', '#E8F8F1'], icon: 'plug' }
];

function icon(name, x, y, color) {
  const t = `transform="translate(${x} ${y})"`;
  switch (name) {
    case 'clock': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round"><circle cx="11" cy="11" r="9"/><path d="M11 6.5V11l3 2"/></g>`;
    case 'flag': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V3M5 4h11l-2.5 4L16 12H5"/></g>`;
    case 'play': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="9"/><path d="M9 7.5l6 3.5-6 3.5z" fill="${color}" stroke="none"/></g>`;
    case 'shield': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2.5l8 3.2v6.3c0 4.6-3.3 8.4-8 10-4.7-1.6-8-5.4-8-10V5.7l8-3.2z"/><path d="M7.5 11l2.5 2.5L14.8 8.6"/></g>`;
    case 'brain': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 0V4H9zM13 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 0"/></g>`;
    case 'plug': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="16" height="11" rx="3"/><path d="M7 6V3M15 6V3M7 10h8M7 13.5h5"/></g>`;
    case 'db': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round"><ellipse cx="11" cy="5.5" rx="8" ry="3"/><path d="M3 5.5v11c0 1.7 3.6 3 8 3s8-1.3 8-3v-11M3 11c0 1.7 3.6 3 8 3s8-1.3 8-3"/></g>`;
    case 'folder': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.5A2 2 0 015 4.5h4l2 2.5h5a2 2 0 012 2V17a2 2 0 01-2 2H5a2 2 0 01-2-2V6.5z"/></g>`;
    case 'cpu': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="10" height="10" rx="2"/><path d="M9 2v3M13 2v3M9 17v3M13 17v3M2 9h3M2 13h3M17 9h3M17 13h3"/></g>`;
    case 'globe': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round"><circle cx="11" cy="11" r="9"/><path d="M2 11h18M11 2c2.5 2.4 3.8 5.4 3.8 9s-1.3 6.6-3.8 9c-2.5-2.4-3.8-5.4-3.8-9S8.5 4.4 11 2z"/></g>`;
    case 'desktop': return `<g ${t} stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3.5" width="17" height="12" rx="2"/><path d="M7.5 19h7M11 15.5V19"/></g>`;
    default: return '';
  }
}

for (let i = 0; i < blocks.length; i++) {
  const b = blocks[i];
  parts.push(card(IX, b.y, IW, b.h, { rx: 13, stroke: '#DCE4F6', shadow: false }));
  parts.push(icon(b.icon, IX + 16, b.y + (b.h - 22) / 2, '#4D6BFE'));
  parts.push(text(IX + 52, b.y + 26, b.title, { size: 15.5, weight: 800, fill: '#0B1533' }));
  if (b.tag) {
    const bw = badgeWidth(b.tag, 10.5);
    parts.push(badge(IX + IW - 14 - bw, b.y + 11, b.tag, b.tc[0], b.tc[1], 10.5));
  }
  // wrap sub if long
  const maxChars = 62;
  let sub = b.sub;
  if (sub.length > maxChars && b.h >= 72) {
    const cut = sub.lastIndexOf('；', maxChars) > 0 ? sub.lastIndexOf('；', maxChars) : sub.lastIndexOf(' · ', maxChars);
    const l1 = sub.slice(0, cut + 1).trim();
    const l2 = sub.slice(cut + 1).trim();
    parts.push(text(IX + 52, b.y + 48, l1, { size: 12.5, fill: '#475569' }));
    parts.push(text(IX + 52, b.y + 66, l2, { size: 12.5, fill: '#475569' }));
  } else {
    parts.push(text(IX + 52, b.y + 47, sub, { size: 12.5, fill: '#475569' }));
  }
}
// vertical flow chevrons between blocks inside core
for (let i = 0; i < blocks.length - 1; i++) {
  const y1 = blocks[i].y + blocks[i].h;
  const y2 = blocks[i + 1].y;
  const mid = IX + IW / 2;
  parts.push(`<path d="M ${mid} ${y1 + 1} L ${mid} ${y2 - 2}" stroke="#A9B8E8" stroke-width="1.6" stroke-dasharray="3 3" marker-end="url(#arrMuted)"/>`);
}

// ---------- Column 3 ----------
const col3 = [
  { y: 176, h: 108, title: '本地存储 ~/.dsh/bot', tag: '全量审计', tc: ['#0E8A63', '#E8F8F1'], lines: ['bots/<id>/ identity · goal · memory', 'runs/ 月度归档 · snapshots · reports/', 'plugin-config.json · diagnostics/'], mono: true, icon: 'db' },
  { y: 300, h: 92, title: '每 Bot 独立工作区', tag: '可回滚', tc: ['#0E8A63', '#E8F8F1'], lines: ['workspace/ 读写文件 · 执行命令', '执行前后双快照 → 可整单回滚'], mono: false, icon: 'folder' },
  { y: 408, h: 92, title: '模型渠道', tag: '经宿主 LLM 服务', tc: ['#3B5BFF', '#EEF3FF'], lines: ['DeepSeek 官方 / 账号（推荐）', '网页渠道 / 其他 · 主备模型分别计费'], mono: false, icon: 'cpu' },
  { y: 516, h: 92, title: '可观察与通知', tag: '本地留痕', tc: ['#6D4DFF', '#F0EDFF'], lines: ['http_get 只读 · 默认拒绝私网', '通知 / 每日简报 / 诊断自检'], mono: false, icon: 'globe' }
];
for (const c of col3) {
  parts.push(card(C3X, c.y, C3W, c.h));
  parts.push(icon(c.icon, C3X + 16, c.y + 16, '#4D6BFE'));
  parts.push(text(C3X + 46, c.y + 30, c.title, { size: 15, weight: 800, fill: '#0B1533' }));
  const bw = badgeWidth(c.tag, 10);
  parts.push(badge(C3X + C3W - 14 - bw, c.y + 14, c.tag, c.tc[0], c.tc[1], 10));
  c.lines.forEach((l, i) => parts.push(text(C3X + 18, c.y + 56 + i * 20, l, { size: c.mono ? 11.5 : 12.5, fill: '#475569', family: c.mono ? MONO : FONT })));
}
// CUA dashed card
parts.push(`<rect x="${C3X}" y="628" width="${C3W}" height="120" rx="14" fill="url(#amberBg)" stroke="#F59E0B" stroke-width="1.4" stroke-dasharray="6 5"/>`);
parts.push(icon('desktop', C3X + 16, 642, '#B45309'));
parts.push(text(C3X + 46, 656, '电脑操作 CUA', { size: 15, weight: 800, fill: '#7C2D12' }));
parts.push(badge(C3X + C3W - 14 - badgeWidth('实验性 · 仅手动', 10), 640, '实验性 · 仅手动', '#B45309', '#FFEDD5', 10));
parts.push(text(C3X + 18, 682, '仅用户在场手动发起 → 宿主弹卡审批', { size: 12.5, fill: '#92400E' }));
parts.push(text(C3X + 18, 701, '不随定时 / Routine / 无人值守触发', { size: 12.5, fill: '#92400E' }));
parts.push(text(C3X + 18, 720, '⚠ 工作区快照不能回滚真实桌面操作', { size: 12.5, weight: 700, fill: '#B45309' }));

// ---------- arrows between columns ----------
// A -> B
parts.push(`<path d="M ${C1X + C1W + 2} 224 L ${C2X - 4} 224" stroke="#4D6BFE" stroke-width="2" marker-end="url(#arr)"/>`);
parts.push(text((C1X + C1W + C2X) / 2, 213, '意图', { size: 10.5, weight: 700, fill: '#3B5BFF', anchor: 'middle' }));
parts.push(`<path d="M ${C2X - 4} 338 L ${C1X + C1W + 2} 338" stroke="#94A3B8" stroke-width="1.8" stroke-dasharray="5 4" marker-end="url(#arrMuted)"/>`);
parts.push(text((C1X + C1W + C2X) / 2, 328, '待确认', { size: 10.5, weight: 700, fill: '#64748B', anchor: 'middle' }));
// B -> C
parts.push(`<path d="M ${C2X + C2W + 2} 230 L ${C3X - 4} 230" stroke="#4D6BFE" stroke-width="2" marker-end="url(#arr)"/>`);
parts.push(text((C2X + C2W + C3X) / 2, 220, '调用', { size: 10.5, weight: 700, fill: '#3B5BFF', anchor: 'middle' }));
parts.push(`<path d="M ${C3X - 4} 346 L ${C2X + C2W + 2} 346" stroke="#94A3B8" stroke-width="1.8" stroke-dasharray="5 4" marker-end="url(#arrMuted)"/>`);
parts.push(text((C2X + C2W + C3X) / 2, 336, '快照', { size: 10.5, weight: 700, fill: '#64748B', anchor: 'middle' }));

// ---------- bottom: the journey of one run ----------
const BY = 764, BH = 196;
parts.push(card(46, BY, W - 92, BH, { rx: 20, fill: '#FFFFFF', stroke: '#DCE4F6' }));
parts.push(text(70, BY + 34, '一次真实运行的旅程', { size: 17, weight: 900, fill: '#0B1533' }));
parts.push(text(W - 70, BY + 34, '默认先演习；只有你显式放行，才会真正落地', { size: 12.5, weight: 600, fill: '#64748B', anchor: 'end' }));

const steps = [
  { n: '1', title: '触发', desc: ['手动 · 定时 · Routine', '构造角色 / 目标 / 记忆上下文'], color: '#4D6BFE', bg: '#EEF3FF' },
  { n: '2', title: '默认演习 dry-run', desc: ['只读工具可跑 · 写操作出 diff 预览', '外部副作用拦截，不假装执行'], color: '#6D4DFF', bg: '#F0EDFF' },
  { n: '3', title: '你放行 → 真实执行', desc: ['执行前后自动快照 · 预算熔断', '主模型失败时备用模型只再试一次'], color: '#0E8A63', bg: '#E8F8F1' },
  { n: '4', title: '出问题 → 一键回滚', desc: ['整单回到执行前快照', '全量运行记录可追溯、可导出'], color: '#B45309', bg: '#FEF6E7' }
];
const sx = 70, sw = 300, gap = 36;
steps.forEach((s, i) => {
  const x = sx + i * (sw + gap);
  const y = BY + 54;
  parts.push(`<rect x="${x}" y="${y}" width="${sw}" height="86" rx="14" fill="${s.bg}" stroke="none"/>`);
  parts.push(`<circle cx="${x + 28}" cy="${y + 28}" r="14" fill="${s.color}"/>${text(x + 28, y + 33, s.n, { size: 14, weight: 900, fill: '#fff', anchor: 'middle' })}`);
  parts.push(text(x + 50, y + 33, s.title, { size: 15, weight: 800, fill: '#0B1533' }));
  s.desc.forEach((d, j) => parts.push(text(x + 18, y + 58 + j * 19, d, { size: 12.5, fill: '#475569' })));
  if (i < steps.length - 1) {
    parts.push(`<path d="M ${x + sw + 5} ${y + 43} L ${x + sw + gap - 6} ${y + 43}" stroke="#4D6BFE" stroke-width="2.2" marker-end="url(#arr)"/>`);
  }
});

parts.push(`<line x1="70" y1="${BY + 154}" x2="${W - 70}" y2="${BY + 154}" stroke="#E5EBF7" stroke-width="1"/>`);
parts.push(text(70, BY + 176, '⚠ 诚实边界', { size: 11.5, weight: 800, fill: '#B45309' }));
parts.push(text(160, BY + 176, '演习拦截的是工具执行，模型调用仍会真实计费 · DSH 关闭或休眠时调度停转 · 工作区快照只覆盖文件，不覆盖真实桌面操作', { size: 12, fill: '#64748B' }));

parts.push(`</svg>`);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, parts.join('\n'), 'utf8');
console.log('wrote', OUT, parts.join('\n').length, 'bytes');
