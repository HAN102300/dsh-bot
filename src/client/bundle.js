/*
 * ⚠️ 本文件由 dev/concat-parts.mjs 自动拼接生成 —— 不要直接编辑！
 * 分片清单（按文件名字典序拼接，改完分片运行: node dev/concat-parts.mjs）:
 * - src/client/parts/00-head.js
 * - src/client/parts/10-tokens.js
 * - src/client/parts/20-icons.js
 * - src/client/parts/30-style.js
 * - src/client/parts/40-report.js
 * - src/client/parts/50-entry.js
 * - src/client/parts/60-forms.js
 * - src/client/parts/70-runmodal.js
 * - src/client/parts/80-sidebar-icon.js
 * - src/client/parts/85-dockbar.js
 * - src/client/parts/90-console.js
 * - src/client/parts/92-console-v04.js
 * - src/client/parts/93-feedback.js
 * - src/client/parts/95-register.js
 */

/**
 * dsh-bot 面板 — 浏览器端
 *
 * ⚠️ 反复崩溃换来的约束（每条都有实际报错佐证）：
 *   1. 整个文件必须包在 IIFE 里 —— client.js 是经典脚本，顶层 const 会进入全局词法作用域；
 *      宿主重复加载时（同一 rev 重试、新旧 rev 并存、热挂载）第二次会抛
 *      "Identifier 'BG_BASE' has already been declared"，整个 web boot 降级失败。
 *   2. id 必须是 package.json 的包名（@zifeng1023/dsh-bot）—— 否则宿主动态解析不到模块。
 *   3. 产物必须是 lib/client.js —— 否则 import failed
 *   4. 用到 ctx.slots 必须在 inject 声明 'slots' —— 否则 entry did not activate
 *   5. apply 与组件都要 try/catch —— 否则拖垮整个 web boot
 *
 * 🎨 样式规范全部来自 DSH 自己的 CSS（不是猜的）：
 *    · 按钮: height 28px / padding 0 10px / radius-sm
 *    · 主按钮文字色必须用 --dsw-alias-label-primary-foreground
 *      （之前写死 #fff，在浅色主题下会白底白字，看不出按钮）
 *    · 卡片: bg-layer-2 + border-l1 + radius-lg
 *    · 过渡: .15s ease
 */
(function () {
  'use strict';

  // 构建时由 tsdown 替换为 package.json.version（见 tsdown.config.ts）
  const BOT_BUILD = '__BOT_BUILD__';

// ============================================================
// 设计令牌
// ============================================================

const BG_BASE = 'var(--dsw-alias-bg-base)';
const BG_L1 = 'var(--dsw-alias-bg-layer-1)';
const BG_L2 = 'var(--dsw-alias-bg-layer-2)';
const BG_L3 = 'var(--dsw-alias-bg-layer-3)';

const BORDER_L1 = 'var(--dsw-alias-border-l1)';
const BORDER_L2 = 'var(--dsw-alias-border-l2)';

const LABEL_1 = 'var(--dsw-alias-label-primary)';
const LABEL_2 = 'var(--dsw-alias-label-secondary)';
const LABEL_3 = 'var(--dsw-alias-label-tertiary)';
const LABEL_FG = 'var(--dsw-alias-label-primary-foreground)';

const BRAND = 'var(--dsw-alias-brand-primary)';
const BTN_PRIMARY = 'var(--dsw-alias-button-primary-fill)';
const BTN_PRIMARY_HOVER = 'var(--dsw-alias-button-primary-hover)';
const BTN_TOOLBAR_HOVER = 'var(--dsw-alias-button-tool-bar-hover)';
const HOVER_BG = 'var(--dsw-alias-interactive-bg-hover)';
const ACTIVE_BG = 'var(--dsw-alias-interactive-bg-active)';
const HOVER_DANGER = 'var(--dsw-alias-interactive-bg-hover-danger)';

const OK = 'var(--dsw-alias-state-success-primary)';
const WARN = 'var(--dsw-alias-state-warn-primary)';
const ERR = 'var(--dsw-alias-state-error-primary)';
const OK_TER = 'var(--dsw-alias-state-success-tertiary)';
const WARN_TER = 'var(--dsw-alias-state-warn-tertiary)';

const R_XS = 'var(--dsw-radius-xs)';
const R_SM = 'var(--dsw-radius-sm)';
const R_MD = 'var(--dsw-radius-md)';
const R_LG = 'var(--dsw-radius-lg)';

const FONT = 'var(--dsw-font-family)';
const SHADOW = 'var(--dsw-shadow-lv3)';
const FOCUS = 'var(--dsw-focus-ring-color)';

// ============================================================
// 执行节奏预设
//
// 用选择器而不是自由文本：自然语言识别总有猜不中的时候，
// 而"猜不中"的表现是静默失效——用户以为设好了，
// 其实 Bot 永远不会自己跑。
// ============================================================

const CADENCE_PRESETS = [
  { label: '每 30 分钟', value: '*/30 * * * *' },
  { label: '每小时', value: '0 * * * *' },
  { label: '每 4 小时', value: '0 */4 * * *' },
  { label: '每 6 小时', value: '0 */6 * * *' },
  { label: '每 12 小时', value: '0 */12 * * *' },
  { label: '每天早上 9 点', value: '0 9 * * *' },
  { label: '每天晚上 20 点', value: '0 20 * * *' },
  { label: '自定义时间', value: 'custom' },
];

/** 把 HH:MM 转成 cron */
function timeToCron(hhmm) {
  const m = String(hhmm).match(/^(\d{1,2})\s*[:：]\s*(\d{1,2})$/);
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return undefined;
  return `${min} ${h} * * *`;
}

// ============================================================
// React 句柄
//
// 图标组件在模块顶层就定义，需要 h();
// 但 react 只能在 factory 里 require。
// 所以这里先占位，factory 执行时再赋值。
// ============================================================

let React = null;
let h = null;

// ============================================================
// 图标（内联 SVG，不用 emoji）
// ============================================================

/**
 * 品牌图标：DeepSeek 鲸鱼 + Bot 天线
 *
 * 与 icon.svg 同源：鲸鱼轮廓取自 DeepSeek 官方 favicon，
 * 加上天线 / 眼睛 / 微笑，成为「鲸鱼机器人」。
 * currentColor 让它跟随主题文字色。
 */
const WHALE_PATH =
  'M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398ZM26.3433 24.6001C26.3433 24.248 26.6191 23.9678 26.9658 23.9678C27.0444 23.9678 27.1152 23.9839 27.1782 24.0078C27.2651 24.04 27.3438 24.0879 27.4067 24.1602C27.5171 24.272 27.5801 24.4321 27.5801 24.6001C27.5801 24.9521 27.3042 25.2319 26.9575 25.2319C26.6108 25.2319 26.3433 24.9521 26.3433 24.6001ZM32.6064 27.8799C32.2046 28.0479 31.8027 28.1919 31.4165 28.208C30.8179 28.2397 30.1641 27.9922 29.8096 27.688C29.2583 27.2158 28.8643 26.9521 28.6987 26.1279C28.6279 25.7759 28.6675 25.2319 28.7305 24.9199C28.8721 24.248 28.7144 23.8159 28.2495 23.4238C27.8716 23.104 27.3911 23.0161 26.8633 23.0161C26.666 23.0161 26.4849 22.9277 26.3511 22.856C26.1304 22.7441 25.9492 22.4639 26.1226 22.1201C26.1777 22.0078 26.4458 21.7358 26.5088 21.688C27.2256 21.272 28.0527 21.4077 28.8169 21.7197C29.5259 22.0161 30.0615 22.5601 30.834 23.3281C31.6216 24.2559 31.7632 24.5117 32.2124 25.208C32.5669 25.752 32.8901 26.312 33.1104 26.9521C33.2446 27.3521 33.0713 27.6802 32.6064 27.8799Z';

function IconBot({ size = 16, color }) {
  const c = color || 'currentColor';
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 50 56',
      fill: 'none',
      style: { display: 'block', flexShrink: 0 },
      'aria-hidden': 'true',
    },
    // 天线（从鲸鱼背部伸出）
    h('path', {
      d: 'M24 12V4',
      stroke: c,
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      fill: 'none',
    }),
    h('circle', { cx: 24, cy: 3.4, r: 2.6, fill: c }),
    // 鲸鱼主体
    h('path', {
      d: WHALE_PATH,
      fill: c,
      fillRule: 'nonzero',
      transform: 'translate(0 4)',
    }),
  );
}

/** 播放/演习：三角形 + 虚线方框 */
function IconDryRun({ size = 14 }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      style: { display: 'block' },
      'aria-hidden': 'true',
    },
    h('rect', {
      x: 2.2,
      y: 3.2,
      width: 19.6,
      height: 17.6,
      rx: 3,
      stroke: 'currentColor',
      strokeWidth: 1.6,
      strokeDasharray: '3 2.5',
    }),
    h('path', {
      d: 'M10 8.6l5.4 3.4L10 15.4z',
      fill: 'currentColor',
    }),
  );
}

/** 执行：实心闪电 */
function IconRun({ size = 14 }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      style: { display: 'block' },
      'aria-hidden': 'true',
    },
    h('path', {
      d: 'M13.2 2L4.8 13.2h5.4l-1.4 8.8L19.2 10h-5.4z',
      fill: 'currentColor',
    }),
  );
}

/** 详情/展开：chevron */
function IconChevron({ size = 14, open }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      style: {
        display: 'block',
        transition: 'transform .18s ease',
        transform: open ? 'rotate(90deg)' : 'none',
      },
      'aria-hidden': 'true',
    },
    h('path', {
      d: 'M9 5l7 7-7 7',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      fill: 'none',
    }),
  );
}

/** 快照：相机 */
function IconSnapshot({ size = 14 }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      style: { display: 'block' },
      'aria-hidden': 'true',
    },
    h('path', {
      d: 'M4 7.5h3l1.4-2h7.2L17 7.5h3a1.5 1.5 0 011.5 1.5v8a1.5 1.5 0 01-1.5 1.5H4A1.5 1.5 0 012.5 17V9A1.5 1.5 0 014 7.5z',
      stroke: 'currentColor',
      strokeWidth: 1.6,
      strokeLinejoin: 'round',
    }),
    h('circle', {
      cx: 12,
      cy: 12.8,
      r: 3.2,
      stroke: 'currentColor',
      strokeWidth: 1.6,
    }),
  );
}

/** 回滚：逆时针箭头 */
function IconRollback({ size = 14 }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      style: { display: 'block' },
      'aria-hidden': 'true',
    },
    h('path', {
      d: 'M4.5 12a7.5 7.5 0 1 1 2.2 5.3',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinecap: 'round',
      fill: 'none',
    }),
    h('path', {
      d: 'M3.6 7.2l1 5 5-1',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      fill: 'none',
    }),
  );
}

/** 刷新 */
function IconRefresh({ size = 14, spinning }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      style: {
        display: 'block',
        transition: 'transform .2s ease',
        animation: spinning ? 'dshbot-spin 1s linear infinite' : 'none',
      },
      'aria-hidden': 'true',
    },
    h('path', {
      d: 'M20 12a8 8 0 1 1-2.3-5.6',
      stroke: 'currentColor',
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      fill: 'none',
    }),
    h('path', {
      d: 'M20.4 3.6v4.8h-4.8',
      stroke: 'currentColor',
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      fill: 'none',
    }),
  );
}

/** 收起 */
function IconCollapse({ size = 14 }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      style: { display: 'block' },
      'aria-hidden': 'true',
    },
    h('path', {
      d: 'M6 14l6-6 6 6',
      stroke: 'currentColor',
      strokeWidth: 1.9,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      fill: 'none',
    }),
  );
}

// ============================================================
// 样式注入（一次性）
// ============================================================

const NS = 'dsh-bot';
let styleInjected = false;

function injectStyle() {
  if (styleInjected) return;
  styleInjected = true;
  // ⚠️ 先移除本插件此前注入的样式标签。
  //    热重载 / 升级后页面里可能同时存在多份：新版只覆盖它写到的属性，
  //    旧版独有的属性（例如旧 toast 的 bottom:140px）会继续生效并叠加出新形状。
  try {
    for (const old of Array.from(document.querySelectorAll('style[data-plugin="' + NS + '"]'))) {
      old.remove();
    }
  } catch {
    /* 清理失败不影响注入 */
  }
  const el = document.createElement('style');
  el.setAttribute('data-plugin', NS);
  el.textContent = `
@keyframes dshbot-spin { to { transform: rotate(360deg); } }
.${NS}-fade { animation: dshbot-fade .18s ease; }
@keyframes dshbot-fade { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: none; } }

/* ⭐ 外层宽度约束 —— 与官方 input.dock 插件一致。
   没有这段，面板会撑满整行，比输入框宽很多，极其不协调。
   变量由 DSH 运行时注入，默认值兜底。 */
.${NS}-dock {
  box-sizing: border-box;
  width: calc(
    100%
    - var(--dsh-composer-side-clearance, 0px)
    - var(--dsh-composer-side-clearance, 0px)
    - var(--dsh-composer-dock-inset, 0px) * 4
  );
  margin: 0 auto 8px;
}
.${NS}-dock-inner {
  box-sizing: border-box;
  width: 100%;
  max-width: calc(
    var(--dsh-composer-card-max-width, 748px)
    - var(--dsh-composer-dock-inset, 0px) * 4
  );
  margin: 0 auto;
}

/* ⭐ 展开态的高度约束 + 滚动
   没有这段，详情区会把面板一路撑高，超出可视区域后
   下面的内容（模型、花费、按钮）根本够不着。

   结构：头部固定 → 中部滚动 → 底部固定
   这是唯一能同时满足"内容很多"和"不溢出窗口"的布局。 */
.${NS}-dock-inner.${NS}-expanded {
  display: flex;
  flex-direction: column;
  /* 上限：窗口高度的一半多一点，保证下方的对话框仍然可见 */
  max-height: min(520px, calc(100vh - 220px));
  overflow: hidden;
}

/* 可滚动主体 */
.${NS}-scroll {
  flex: 1 1 auto;
  min-height: 0;            /* ⭐ flex 子项能收缩的前提，缺了它就不滚 */
  overflow-y: auto;
  overscroll-behavior: contain;   /* 滚到底不带动外层页面 */
}

/* 细滚动条，跟随主题 */
.${NS}-scroll::-webkit-scrollbar { width: 8px; }
.${NS}-scroll::-webkit-scrollbar-track { background: transparent; }
.${NS}-scroll::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-border-l2);
  border-radius: 999px;
  border: 2px solid transparent;
  background-clip: content-box;
}
.${NS}-scroll::-webkit-scrollbar-thumb:hover {
  background: var(--dsw-alias-label-tertiary);
  background-clip: content-box;
}
.${NS}-btn {
  font-family: ${FONT};
  font-size: 12px;
  line-height: 18px;
  height: 28px;
  padding: 0 10px;
  border-radius: ${R_SM};
  border: 1px solid transparent;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  transition: background .15s ease, border-color .15s ease, color .15s ease, opacity .15s ease;
  box-sizing: border-box;
  white-space: nowrap;
}
.${NS}-btn:disabled { opacity: .45; cursor: not-allowed; }
.${NS}-btn:focus-visible {
  outline: 2px solid ${FOCUS};
  outline-offset: 1px;
}
.${NS}-btn-primary {
  background: ${BTN_PRIMARY};
  color: ${LABEL_FG};
}
.${NS}-btn-primary:hover:not(:disabled) { background: ${BTN_PRIMARY_HOVER}; }
.${NS}-btn-ghost {
  background: transparent;
  border-color: ${BORDER_L2};
  color: ${LABEL_1};
}
.${NS}-btn-ghost:hover:not(:disabled) { background: ${BTN_TOOLBAR_HOVER}; }
.${NS}-btn-danger {
  background: transparent;
  border-color: transparent;
  color: ${ERR};
}
.${NS}-btn-danger:hover:not(:disabled) { background: ${HOVER_DANGER}; }
.${NS}-row-btn {
  background: transparent;
  border: none;
  color: ${LABEL_2};
  padding: 4px 7px;
  border-radius: ${R_XS};
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: ${FONT};
  font-size: 12px;
  transition: background .15s ease, color .15s ease;
}
.${NS}-row-btn:hover { background: ${HOVER_BG}; color: ${LABEL_1}; }
.${NS}-row-btn:focus-visible { outline: 2px solid ${FOCUS}; outline-offset: 1px; }

/* ============================================================
   v0.3.8 控制台（主页面 / 详情页）
   —— 全部颜色走宿主 settings-card 令牌；字号下限 11px。
   ============================================================ */
.${NS}-c,
.${NS}-c-vars,
/* portal 到 body 的弹窗用这个类：这些 --c-* 别名是按 DOM 作用域定义的，
   浮层挂在 body 下拿不到，写 var(--c-…) 会整条声明失效（圆角/边框直接没了）。 */
.${NS}-c-scope {
  --c-card: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1));
  --c-stroke: var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l1));
  --c-l1: var(--dsw-alias-label-primary);
  --c-l2: var(--dsw-alias-label-secondary);
  --c-l3: var(--dsw-alias-label-tertiary);
  --c-l4: var(--dsw-alias-label-dimmed, var(--dsw-alias-label-tertiary));
  --c-brand: var(--dsw-alias-brand-primary);
  /* ⚠️ 链接色不要用 --dsw-alias-brand-text：它在宿主里的语义是
     「落在品牌色块上的文字色」，部分主题会把它解析成接近白色/接近底色。
     我们曾把 5 处链接挂在它上面，浅色主题下对比度掉到 1.00（完全看不见）。
     这里改成「品牌色 55% + 主文字色 45%」——主文字色本身就是
     「在该主题卡片底色上可读」的那个色，混合后有 45% 托底，任何主题都不会糊掉。 */
  --c-link: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-label-primary));
  /* label-dimmed 在浅色主题是 #e1e5ee（几乎白），直接用它 = 小字隐形。
     改成主文字色 40% 混合：深色主题下是中灰，浅色主题下是中灰，两边都读得出来。 */
  --c-l4: color-mix(in srgb, var(--dsw-alias-label-primary) 40%, transparent);
  --c-ok: var(--dsw-alias-state-success-primary);
  --c-warn: var(--dsw-alias-state-warn-primary);
  --c-err: var(--dsw-alias-state-error-primary);
  --c-l2b: var(--dsw-alias-border-l2);
  --c-l3b: var(--dsw-alias-border-l3, var(--dsw-alias-border-l2));
  --c-hover: var(--dsw-alias-interactive-bg-hover);
  --c-layer3: var(--dsw-alias-bg-layer-3);
  --c-r-lg: var(--dsw-radius-lg, 12px);
  --c-r-md: var(--dsw-radius-md, 8px);
  --c-r-sm: var(--dsw-radius-sm, 6px);
}
/* ============================================================
   v0.4.2 · 运行记录行尾删除入口
   —— 默认低调（触屏也可见，不靠 hover 才能发现），hover/focus 才强调危险色；
      与右侧进入详情的箭头保留独立命中区，避免误触。
      ⚠️ 按钮必须带 .c-row-btn 基类：只写 .c-del 会退化成浏览器默认灰方块。
   ============================================================ */
.${NS}-c-rowdel {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-width: 28px; min-height: 28px;
}
.${NS}-c-row-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  height: 28px; min-width: 28px; padding: 0 7px;
  border: 1px solid transparent; border-radius: var(--c-r-sm, 6px);
  background: transparent; color: var(--c-l2, #475569);
  font-family: inherit; font-size: 12px; line-height: 18px; font-weight: 500;
  cursor: pointer; white-space: nowrap;
  transition: opacity .15s ease, color .15s ease, background .15s ease, border-color .15s ease;
}
.${NS}-c-row-btn:hover:not(:disabled) { background: var(--c-hover); color: var(--c-l1); }
.${NS}-c-row-btn:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, var(--c-brand)); outline-offset: 1px; }
.${NS}-c-row-btn:disabled { opacity: .5; cursor: not-allowed; }
.${NS}-c-del { color: var(--c-l3); opacity: .55; }
.${NS}-c-run:hover .${NS}-c-del,
.${NS}-c-del:focus-visible {
  opacity: 1; color: var(--c-err);
  background: var(--dsw-alias-interactive-bg-hover-danger, color-mix(in srgb, var(--c-err) 12%, transparent));
}
/* 行内二次确认的「确认删除」：实色高对比危险按钮，深浅主题同一套（白字 6.5:1）。 */
.${NS}-c-rowdel .${NS}-c-row-ok {
  color: #ffffff; background: #b4232c; border-color: transparent; font-weight: 600;
}
.${NS}-c-rowdel .${NS}-c-row-ok:hover:not(:disabled) {
  color: #ffffff; background: #b4232c; filter: brightness(1.08);
}

/* ============================================================
   v0.4.2 · 浮层主题色岛（Wallpaper Engine 玻璃模式兼容）
   —— 宿主玻璃皮肤会重映射 bg-layer 等令牌并混入半透明釉色；portal 到 body 的
      弹窗若继续读被改写的表面令牌，在部分玻璃配色下会白底+浅字。浮层本应是
      不透明、自解释的可读表面：这里只在 dsh-bot 弹窗/浮层根节点钉住一套成对的
      文字/表面/边框/状态/主按钮/焦点/危险操作色，不改宿主或壁纸插件。深浅由 DSH 的
      body[data-ds-dark-theme] 决定；普通主题与玻璃主题使用同一套色板。 */
.${NS}-c-scope,
.${NS}-c-modal,
.${NS}-c-run-detail,
.${NS}-c-toast {
  color-scheme: light;
  --dsw-alias-bg-layer-1: #eef2f8;
  --dsw-alias-bg-layer-2: #f4f6fb;
  --dsw-alias-bg-layer-3: #ffffff;
  --dsw-alias-border-l1: #d4dce9;
  --dsw-alias-border-l2: #b6c2d5;
  --dsw-alias-border-l3: #d4dce9;
  --dsw-alias-label-primary: #172033;
  --dsw-alias-label-secondary: #39485f;
  --dsw-alias-label-tertiary: #56667e;
  --dsw-alias-label-dimmed: #64748b;
  --dsw-alias-label-primary-foreground: #ffffff;
  --dsw-alias-brand-primary: #3b55e6;
  --dsw-alias-button-primary-fill: #3b55e6;
  --dsw-alias-button-primary-hover: #3248cc;
  --dsw-focus-ring-color: #3b55e6;
  --dsw-alias-state-success-primary: #146c43;
  --dsw-alias-state-success-tertiary: rgba(20, 108, 67, .13);
  --dsw-alias-state-warn-primary: #8a5a00;
  --dsw-alias-state-warn-tertiary: rgba(138, 90, 0, .14);
  --dsw-alias-state-error-primary: #b4232c;
  --dsw-alias-interactive-bg-hover: rgba(23, 32, 51, .07);
  --dsw-alias-interactive-bg-hover-danger: rgba(180, 35, 44, .09);
  --dsh-bot-danger-bg: #b4232c;
  --dsh-bot-danger-fg: #ffffff;
}
body[data-ds-dark-theme] .${NS}-c-scope,
body[data-ds-dark-theme] .${NS}-c-modal,
body[data-ds-dark-theme] .${NS}-c-run-detail,
body[data-ds-dark-theme] .${NS}-c-toast {
  color-scheme: dark;
  --dsw-alias-bg-layer-1: #111826;
  --dsw-alias-bg-layer-2: #192233;
  --dsw-alias-bg-layer-3: #202a3d;
  --dsw-alias-border-l1: #37465e;
  --dsw-alias-border-l2: #4b5d7a;
  --dsw-alias-border-l3: #4b5d7a;
  --dsw-alias-label-primary: #f2f5fb;
  --dsw-alias-label-secondary: #d0d9e8;
  --dsw-alias-label-tertiary: #a8b6cd;
  --dsw-alias-label-dimmed: #94a3bb;
  --dsw-alias-label-primary-foreground: #101826;
  --dsw-alias-brand-primary: #8ea2ff;
  --dsw-alias-button-primary-fill: #8ea2ff;
  --dsw-alias-button-primary-hover: #a3b4ff;
  --dsw-focus-ring-color: #8ea2ff;
  --dsw-alias-state-success-primary: #65d994;
  --dsw-alias-state-success-tertiary: rgba(101, 217, 148, .16);
  --dsw-alias-state-warn-primary: #ffd166;
  --dsw-alias-state-warn-tertiary: rgba(255, 209, 102, .15);
  --dsw-alias-state-error-primary: #ff8a93;
  --dsw-alias-interactive-bg-hover: rgba(255, 255, 255, .09);
  --dsw-alias-interactive-bg-hover-danger: rgba(255, 138, 147, .13);
  --dsh-bot-danger-bg: #c9343d;
  --dsh-bot-danger-fg: #ffffff;
}
/* 运行详情弹窗本身和其中卡片/页脚均使用实色；保留圆角、阴影和布局不变。 */
.${NS}-c-run-detail {
  background: rgba(0, 0, 0, .52);
  color: var(--dsw-alias-label-primary);
}
.${NS}-c-run-detail pre { background: var(--dsw-alias-bg-layer-1) !important; }

/* 只在 .c / .c-vars 上的布局约束（浮层不能继承 100% 高度） */
.${NS}-c,
.${NS}-c-vars {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  color: var(--c-l1);
  font-family: var(--dsw-font-family);
  font-size: 13px;
  line-height: 20px;
}
.${NS}-c *,
.${NS}-c-scope *,
.${NS}-c *::before,
.${NS}-c-scope *::before,
.${NS}-c *::after,
.${NS}-c-scope *::after { box-sizing: border-box; }
.${NS}-c .num, .${NS}-c-scope .num { font-variant-numeric: tabular-nums; }

/* 页面滚动容器 */
.${NS}-c-page {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: calc(28px + var(--dsh-frame-top-clearance, 0px)) clamp(16px, 2vw, 24px) 40px;
}
.${NS}-c-content { width: 100%; max-width: 1120px; margin: 0 auto; }

/* 滚动条 */
.${NS}-c-page::-webkit-scrollbar,
.${NS}-c-pane::-webkit-scrollbar,
.${NS}-c-rail-rows::-webkit-scrollbar,
.${NS}-c-scroll::-webkit-scrollbar { width: 10px; }
.${NS}-c-page::-webkit-scrollbar-thumb,
.${NS}-c-pane::-webkit-scrollbar-thumb,
.${NS}-c-rail-rows::-webkit-scrollbar-thumb,
.${NS}-c-scroll::-webkit-scrollbar-thumb {
  background: var(--c-l2b);
  border-radius: 999px;
  border: 3px solid transparent;
  background-clip: content-box;
}
.${NS}-c-page::-webkit-scrollbar-thumb:hover,
.${NS}-c-pane::-webkit-scrollbar-thumb:hover,
.${NS}-c-rail-rows::-webkit-scrollbar-thumb:hover { background-color: var(--c-l3); background-clip: content-box; }

/* 页头 */
.${NS}-c-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.${NS}-c-head-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.${NS}-c-mark {
  width: 36px; height: 36px; border-radius: 10px; flex: none;
  display: grid; place-items: center;
  color: var(--c-brand);
  background: color-mix(in srgb, var(--c-brand) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--c-brand) 28%, transparent);
}
.${NS}-c-title { margin: 0; font-size: 20px; line-height: 1.4; font-weight: 600; color: var(--c-l1); }
.${NS}-c-sub { margin: 1px 0 0; font-size: 13px; line-height: 20px; color: var(--c-l3); }
.${NS}-c-head-actions { display: flex; align-items: center; gap: 8px; padding-top: 2px; flex: none; }

/* 按钮 */
.${NS}-c-btn {
  height: 32px; padding: 0 12px; border-radius: var(--c-r-md);
  border: 1px solid var(--c-l2b); background: transparent; color: var(--c-l1);
  font-family: inherit; font-size: 13px; line-height: 20px; font-weight: 500;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  cursor: pointer; white-space: nowrap;
}
.${NS}-c-btn:hover:not(:disabled) { background: var(--c-hover); }
.${NS}-c-btn:disabled { opacity: .45; cursor: not-allowed; }
.${NS}-c-btn:focus-visible { outline: 2px solid var(--dsw-focus-ring-color); outline-offset: 1px; }
.${NS}-c-btn.primary { background: var(--dsw-alias-button-primary-fill, var(--c-brand)); border-color: transparent; color: var(--dsw-alias-label-primary-foreground, #1b1210); }
.${NS}-c-btn.primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover, var(--c-brand)); filter: brightness(1.05); }
.${NS}-c-btn.ghost { border-color: transparent; color: var(--c-l2); }
.${NS}-c-btn.ghost:hover:not(:disabled) { color: var(--c-l1); }
.${NS}-c-btn.sm { height: 26px; padding: 0 9px; font-size: 12px; line-height: 18px; border-radius: var(--c-r-sm); }
.${NS}-c-btn.icon { width: 28px; padding: 0; }
.${NS}-c-btn.danger { color: var(--c-err); border-color: color-mix(in srgb, var(--c-err) 38%, transparent); }
.${NS}-c-btn.danger:hover:not(:disabled) { background: color-mix(in srgb, var(--c-err) 10%, transparent); }

/* Tabs */
.${NS}-c-tabs { display: flex; align-items: center; gap: 24px; margin-top: 14px; border-bottom: 1px solid var(--c-stroke); }
.${NS}-c-tab {
  position: relative; padding: 0 0 10px; font-size: 13px; line-height: 20px;
  font-weight: 500; color: var(--c-l3); cursor: pointer; background: none; border: 0;
  font-family: inherit;
}
.${NS}-c-tab:hover { color: var(--c-l2); }
.${NS}-c-tab.on { color: var(--c-l1); }
.${NS}-c-tab.on::after {
  content: ""; position: absolute; left: 0; right: 0; bottom: -1px;
  height: 2px; border-radius: 2px; background: var(--c-brand);
}
.${NS}-c-tabs .grow { flex: 1; }
.${NS}-c-tabs .meta { font-size: 12px; line-height: 18px; color: var(--c-l3); }

/* 数字条：P2 对齐融合稿的四张独立圆角卡（不再共用一条长边框） */
.${NS}-c-stats {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px;
  margin-top: 16px; border: 0; background: transparent;
  border-radius: 0; overflow: visible;
}
.${NS}-c-stat {
  padding: 14px 16px; min-width: 0; border: 1px solid var(--c-stroke);
  background: var(--c-card); border-radius: var(--c-r-lg);
}
.${NS}-c-stat .k { font-size: 11px; line-height: 16px; font-weight: 500; color: var(--c-l3); }
.${NS}-c-stat .v {
  margin-top: 2px; font-size: 28px; line-height: 34px; font-weight: 600;
  letter-spacing: -0.02em; display: flex; align-items: baseline; gap: 4px; color: var(--c-l1);
}
.${NS}-c-stat .v small { font-size: 12px; line-height: 18px; font-weight: 400; color: var(--c-l3); letter-spacing: 0; }
.${NS}-c-stat .h { margin-top: 2px; font-size: 12px; line-height: 18px; color: var(--c-l3); }
.${NS}-c-stat .h b { color: var(--c-ok); font-weight: 500; }

/* 卡片 */
.${NS}-c-card {
  border: 1px solid var(--c-stroke); background: var(--c-card);
  border-radius: var(--c-r-lg); min-width: 0;
}
.${NS}-c-card + .${NS}-c-card { margin-top: 12px; }
.${NS}-c-card-head { display: flex; align-items: center; gap: 8px; padding: 14px 16px 0; }
.${NS}-c-card-title { font-size: 15px; line-height: 22px; font-weight: 600; color: var(--c-l1); }
.${NS}-c-card-count { font-size: 12px; line-height: 18px; color: var(--c-l3); }
.${NS}-c-card-right { margin-left: auto; display: flex; align-items: center; gap: 8px; }
.${NS}-c-card-body { padding: 10px 16px 16px; }
.${NS}-c-card-body.tight { padding: 8px 16px 12px; }

/* 主工作区 */
.${NS}-c-ws { display: grid; grid-template-columns: 296px minmax(0, 1fr); gap: 16px; margin-top: 16px; align-items: start; }

/* 左列表 */
.${NS}-c-rail { display: flex; flex-direction: column; min-height: 0; }
.${NS}-c-rail-head { display: flex; align-items: center; gap: 8px; padding: 12px 12px 8px; }
.${NS}-c-rail-head .t { font-size: 15px; line-height: 22px; font-weight: 600; }
.${NS}-c-rail-head .n { font-size: 12px; color: var(--c-l3); }
.${NS}-c-rail-head .r { margin-left: auto; }
.${NS}-c-rail-rows { padding: 0 8px 8px; }
.${NS}-c-rail-foot { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; border-top: 1px solid var(--c-stroke); }
.${NS}-c-rail-foot .lnk { font-size: 12px; }

.${NS}-c-row {
  position: relative; padding: 10px; border-radius: var(--c-r-md);
  display: flex; flex-direction: column; gap: 4px; cursor: pointer;
  background: transparent; border: 0; width: 100%; text-align: left; color: inherit;
  font-family: inherit;
}
.${NS}-c-row + .${NS}-c-row { margin-top: 2px; }
.${NS}-c-row:hover { background: var(--c-hover); }
.${NS}-c-row.on { background: var(--dsw-alias-bg-layer-2); }
.${NS}-c-row.on::before {
  content: ""; position: absolute; left: 0; top: 10px; bottom: 10px;
  width: 2px; border-radius: 2px; background: var(--c-brand);
}
.${NS}-c-row .l1 { display: flex; align-items: center; gap: 6px; min-width: 0; }
.${NS}-c-row .nm { font-size: 14px; line-height: 22px; font-weight: 500; color: var(--c-l1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${NS}-c-row .bdg { margin-left: auto; flex: none; }
.${NS}-c-row .rl { font-size: 13px; line-height: 20px; color: var(--c-l2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${NS}-c-row .gl { font-size: 12px; line-height: 18px; color: var(--c-l3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${NS}-c-row .gl b { color: var(--c-l2); font-weight: 400; }
.${NS}-c-row .mt { font-size: 12px; line-height: 18px; color: var(--c-l4); }
.${NS}-c-dot { width: 6px; height: 6px; border-radius: 999px; flex: none; }
.${NS}-c-dot.ok { background: var(--c-ok); }
.${NS}-c-dot.warn { background: var(--c-warn); }
.${NS}-c-dot.err { background: var(--c-err); }
.${NS}-c-dot.idle { background: var(--c-l4); }

/* 徽标 / 药丸 */
.${NS}-c-pill {
  display: inline-flex; align-items: center; gap: 4px;
  height: 20px; padding: 0 8px; border-radius: 999px;
  background: var(--c-layer3); color: var(--c-l2);
  font-size: 11px; line-height: 20px; font-weight: 500; white-space: nowrap;
}
.${NS}-c-pill.ok { background: color-mix(in srgb, var(--c-ok) 12%, transparent); color: var(--c-ok); }
.${NS}-c-pill.warn { background: color-mix(in srgb, var(--c-warn) 12%, transparent); color: var(--c-warn); }
.${NS}-c-pill.brand { background: color-mix(in srgb, var(--c-brand) 12%, transparent); color: var(--c-l1); }
.${NS}-c-pill.muted { background: var(--c-layer3); color: var(--c-l3); }
.${NS}-c-link { color: var(--c-link); font-size: 13px; line-height: 20px; text-decoration: none; cursor: pointer; background: none; border: 0; font-family: inherit; padding: 0; }
.${NS}-c-link:hover { text-decoration: underline; }
.${NS}-c-link.sm { font-size: 12px; line-height: 18px; }
/* 「下一步：」提示：用链接色，别用 brand-text（见上方 --c-link 说明） */
.${NS}-c-hint { color: var(--c-link); }

/* 详情头 */
.${NS}-c-dhead { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 2px 2px 12px; }
.${NS}-c-dname { display: flex; align-items: center; gap: 8px; font-size: 18px; line-height: 24px; font-weight: 600; color: var(--c-l1); }
.${NS}-c-drole { margin-top: 3px; font-size: 13px; line-height: 20px; color: var(--c-l2); }
.${NS}-c-dactions { display: flex; align-items: center; gap: 8px; flex: none; }

/* 状态摘要 */
.${NS}-c-sit {
  display: flex; align-items: center; gap: 10px; padding: 12px 14px;
  border-radius: var(--c-r-md);
  border: 1px solid color-mix(in srgb, var(--c-ok) 24%, transparent);
  background: color-mix(in srgb, var(--c-ok) 7%, transparent);
}
.${NS}-c-sit.warn { border-color: color-mix(in srgb, var(--c-warn) 26%, transparent); background: color-mix(in srgb, var(--c-warn) 7%, transparent); }
.${NS}-c-sit.err { border-color: color-mix(in srgb, var(--c-err) 26%, transparent); background: color-mix(in srgb, var(--c-err) 7%, transparent); }
.${NS}-c-sit.brand { border-color: color-mix(in srgb, var(--c-brand) 26%, transparent); background: color-mix(in srgb, var(--c-brand) 7%, transparent); }
.${NS}-c-sit .tx { flex: 1; min-width: 0; }
.${NS}-c-sit .tx b { font-size: 14px; line-height: 22px; font-weight: 500; color: var(--c-l1); }
.${NS}-c-sit .tx span { display: block; margin-top: 1px; font-size: 12px; line-height: 18px; color: var(--c-l3); }

/* 目标 */
.${NS}-c-goal { font-size: 14px; line-height: 22px; color: var(--c-l1); }
.${NS}-c-meter { height: 6px; border-radius: 999px; background: var(--c-layer3); overflow: hidden; margin-top: 12px; }
.${NS}-c-meter i { display: block; height: 100%; border-radius: 999px; background: var(--c-brand); min-width: 3px; }
.${NS}-c-meter-meta { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; font-size: 12px; line-height: 18px; color: var(--c-l3); }
.${NS}-c-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.${NS}-c-chip {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: 11px; line-height: 18px; padding: 1px 8px; border-radius: 6px;
  background: var(--c-layer3); color: var(--c-l3);
}
.${NS}-c-chip b { font-weight: 500; color: var(--c-l2); }

/* 运行行 */
.${NS}-c-run {
  display: grid; grid-template-columns: 6px 40px minmax(0, 1fr) auto auto 12px;
  align-items: center; gap: 10px; padding: 9px 0;
  border-top: 1px solid var(--c-stroke);
  font-size: 12px; line-height: 18px; color: var(--c-l2);
}
.${NS}-c-run:first-of-type { border-top: 0; }
.${NS}-c-run .st { color: var(--c-l1); font-weight: 500; white-space: nowrap; }
.${NS}-c-run .st.err { color: var(--c-err); }
/* 时间列占 1fr：不换行；空间不足时省略而不是被右侧超长费用挤成逐字竖排 */
.${NS}-c-run .wh { color: var(--c-l3); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* 费用列是 auto 轨道：未知费用的 costNote 可能是一整句话，必须限宽+省略；完整内容在 title。
   默认 116px 保证「最近运行」在窄面板下先保住时间列；宽面板由下面的容器查询放宽。 */
.${NS}-c-run .cs { color: var(--c-l2); min-width: 0; max-width: 116px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* 运行卡容器：只有包在 .c-runs 里的列表才随卡片实际宽度放宽费用列（不依赖视口宽度） */
.${NS}-c-runs { container-type: inline-size; }
@container (min-width: 501px) {
  .${NS}-c-run .cs { max-width: 190px; }
}
.${NS}-c-run .id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--c-l4); white-space: nowrap; }
.${NS}-c-run .cv { color: var(--c-l4); display: flex; }

/* ============================================================
   记忆（v0.3.11）：限高滚动 + 时间栏对齐 + 全量弹窗
   —— 旧实现无高度上限，21 条就撑到 1100px，把下面的卡片挤走。
   ============================================================ */
.${NS}-c-memwrap { position: relative; }
.${NS}-c-memwrap::after {
  content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 30px;
  pointer-events: none; opacity: 1; transition: opacity .2s;
  background: linear-gradient(180deg, transparent, var(--c-card));
}
.${NS}-c-memwrap.at-bottom::after { opacity: 0; }

.${NS}-c-memscroll {
  max-height: 258px; overflow-y: auto; overscroll-behavior: contain;
  padding-right: 4px;
}
.${NS}-c-memscroll::-webkit-scrollbar { width: 8px; }
.${NS}-c-memscroll::-webkit-scrollbar-track { background: transparent; }
.${NS}-c-memscroll::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--c-l1) 22%, transparent); border-radius: 8px; }
.${NS}-c-memscroll::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--c-l1) 34%, transparent); }

/* 一行：92px 时间 | 6px 圆点 | 正文 */
.${NS}-c-mem {
  display: grid; grid-template-columns: 92px 6px minmax(0, 1fr);
  gap: 10px; align-items: start;
  padding: 9px 0; border-top: 0.5px solid var(--c-stroke);
}
.${NS}-c-mem:first-child { border-top: 0; }

/* 时间栏：等宽数字，日期/时刻分段着色 → 纵向严格对齐 */
.${NS}-c-mem-time {
  font-size: 11px; line-height: 20px; white-space: nowrap;
  font-variant-numeric: tabular-nums; color: var(--c-l3);
}
.${NS}-c-mem-time .d { color: var(--c-l2); }
.${NS}-c-mem-time .t { color: var(--c-l3); }
.${NS}-c-mem-time .none { color: var(--c-l4); }

.${NS}-c-mem-dot {
  width: 6px; height: 6px; border-radius: 999px;
  background: var(--c-brand); margin-top: 7px;
}
.${NS}-c-mem-dot.pref { background: var(--c-warn); }

.${NS}-c-mem-main { min-width: 0; }
.${NS}-c-mem-text {
  margin: 0; font-size: 13px; line-height: 20px; color: var(--c-l2);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  overflow: hidden; cursor: pointer;
}
.${NS}-c-mem-text.open { -webkit-line-clamp: unset; }
.${NS}-c-mem-text b { color: var(--c-l1); font-weight: 500; }
.${NS}-c-mem-text mark {
  background: rgba(224,116,92,.28); color: var(--c-l1);
  border-radius: 3px; padding: 0 2px;
}
.${NS}-c-kd {
  display: inline-flex; align-items: center; height: 18px; padding: 0 7px;
  border-radius: 999px; background: var(--c-layer3); color: var(--c-l2);
  font-size: 11px; font-weight: 500; white-space: nowrap;
  margin-right: 6px; vertical-align: 1px;
}
.${NS}-c-kd.pref { color: var(--c-warn); background: rgba(224,178,92,.12); }

.${NS}-c-mem-more {
  font-size: 11px; color: var(--c-link);
  cursor: pointer; margin-top: 1px; display: inline-block;
}

/* 记忆行的编辑/删除动作（issue #7 问题 3）。
   用 --c-link 与「展开」同色系，删除用警示色但压暗，避免在长列表里过于刺眼。 */
.${NS}-c-mem-acts {
  display: flex; gap: 10px; margin-top: 2px;
}
.${NS}-c-mem-acts .${NS}-c-mem-more.danger {
  color: var(--dsw-alias-label-secondary);
}
.${NS}-c-mem-acts .${NS}-c-mem-more.danger:hover {
  color: var(--c-danger, #d9534f);
}

/* 记忆编辑面板 */
.${NS}-c-memeditor {
  padding: 10px 16px 12px;
  border-top: 0.5px solid var(--c-stroke);
  background: color-mix(in srgb, var(--c-l1) 30%, transparent);
}

/* 卡片底栏：显示 N/M + 查看全部 */
.${NS}-c-memfoot {
  display: flex; align-items: center; gap: 10px;
  padding: 10px 16px; border-top: 0.5px solid var(--c-stroke);
  font-size: 12px; color: var(--c-l3);
}
.${NS}-c-memfoot .grow { flex: 1; }

/* ---------- 记忆全量弹窗 ---------- */
/* 与运行详情弹窗同一套分层语言：layer3 + 宿主阴影令牌、不加外框。
   上一版三处偏离：手写 0 24px 64px/.55 的阴影（比 --dsw-shadow-lv3 浓约 7 倍）、
   拿 settings-card-stroke（=border-l4，20% 白）当外框、头/工具栏/底部三条通栏细线。
   三者叠在一起就是一块压上去的硬板子。 */
.${NS}-c-mm-back {
  position: fixed; inset: 0; z-index: 10000;
  background: rgba(0,0,0,.45);
  display: flex; align-items: center; justify-content: center;
  padding: 24px; font-family: ${FONT};
  color: var(--c-l1);
}
.${NS}-c-mm {
  width: 100%; max-width: 620px; max-height: min(78vh, 720px);
  display: flex; flex-direction: column; overflow: hidden;
  border-radius: var(--c-r-lg);
  background: var(--c-layer3, var(--dsw-alias-bg-layer-3, #242429));
  box-shadow: var(--dsw-shadow-lv3, 0 12px 32px rgba(0,0,0,.18));
}
.${NS}-c-mm-head {
  flex: none; display: flex; align-items: center; gap: 10px;
  padding: 16px 18px 6px;
}
.${NS}-c-mm-head .t { font-size: 15px; font-weight: 600; color: var(--c-l1); }
.${NS}-c-mm-head .c {
  font-size: 12px; color: var(--c-l3); font-variant-numeric: tabular-nums;
}
.${NS}-c-mm-x {
  margin-left: auto; width: 26px; height: 26px; border-radius: var(--c-r-md);
  border: none; background: transparent; color: var(--c-l3);
  cursor: pointer; display: grid; place-items: center;
  font-size: 15px; line-height: 1; font-family: inherit;
}
.${NS}-c-mm-x:hover { background: var(--c-hover); color: var(--c-l1); }

.${NS}-c-mm-tools {
  flex: none; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 8px 18px 12px;
}
/* 输入框不再用 --c-card（layer2，比弹窗的 layer3 更暗，像凹洞）：
   透明底 + border-l2 描边，聚焦才提亮。 */
.${NS}-c-mm-search {
  flex: 1; min-width: 180px; height: 30px; border-radius: var(--c-r-md);
  border: 1px solid var(--c-l2b); background: transparent;
  color: var(--c-l1); font-size: 12px; padding: 0 10px; outline: none;
  font-family: inherit; transition: border-color .15s ease;
}
.${NS}-c-mm-search::placeholder { color: var(--c-l3); }
.${NS}-c-mm-search:focus { border-color: var(--c-l3); }
.${NS}-c-mm-chip {
  height: 26px; padding: 0 11px; border-radius: 999px;
  border: 1px solid var(--c-l2b); background: transparent;
  color: var(--c-l2); font-size: 11px; font-weight: 500;
  display: inline-flex; align-items: center; gap: 5px;
  cursor: pointer; font-family: inherit;
  transition: background .15s ease, border-color .15s ease, color .15s ease;
}
.${NS}-c-mm-chip:hover { background: var(--c-hover); }
/* ⚠️ 选中态不能再用 --c-layer3：那是弹窗自己的底色，改了等于没改。 */
.${NS}-c-mm-chip.on {
  background: color-mix(in srgb, var(--c-brand) 16%, transparent);
  border-color: color-mix(in srgb, var(--c-brand) 34%, transparent);
  color: var(--c-l1);
}
.${NS}-c-mm-chip .n { color: var(--c-l3); font-variant-numeric: tabular-nums; }
.${NS}-c-mm-chip.on .n { color: var(--c-l2); }

/* 列表：外层负责顶部渐隐（滚起来才出现），内层负责滚动。
   卡片版有底部渐隐、弹窗没有——滚到一半首行被切掉，时间列直接消失。 */
.${NS}-c-mm-listwrap {
  position: relative; flex: 1 1 auto; min-height: 0;
  display: flex; flex-direction: column;
}
.${NS}-c-mm-listwrap::before {
  content: ""; position: absolute; left: 0; right: 0; top: 0; height: 18px; z-index: 1;
  pointer-events: none; opacity: 0; transition: opacity .18s;
  background: linear-gradient(180deg, var(--c-layer3), transparent);
}
.${NS}-c-mm-listwrap.scrolled::before { opacity: 1; }
.${NS}-c-mm-listwrap::after {
  content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 24px; z-index: 1;
  pointer-events: none; opacity: 1; transition: opacity .18s;
  background: linear-gradient(0deg, var(--c-layer3), transparent);
}
.${NS}-c-mm-listwrap.at-bottom::after { opacity: 0; }
.${NS}-c-mm-list {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  padding: 0 18px 6px;
}
.${NS}-c-mm-list::-webkit-scrollbar { width: 8px; }
.${NS}-c-mm-list::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--c-l1) 22%, transparent); border-radius: 8px; }

/* 行：去掉分隔线——23 行通栏横线就是"表格/日志"感的来源。
   改用圆点 + 时间栏当时间轴，悬停整行高亮。 */
.${NS}-c-mm-list .${NS}-c-mem {
  padding: 11px 10px; margin: 0 -10px; border-radius: var(--c-r-sm);
  border-top: 0;
}
.${NS}-c-mm-list .${NS}-c-mem:hover { background: var(--c-hover); }
/* 卡片里 .c-mem p 的 color:l1 权重更高，会把正文压成纯白；
   弹窗里 23 行全是 l1 就是一面文字墙，这里拉回 l2。 */
.${NS}-c-mm-list .${NS}-c-mem-text { color: var(--c-l2); }

.${NS}-c-mm-empty { padding: 28px 8px; text-align: center; font-size: 12px; color: var(--c-l3); }

.${NS}-c-mm-foot {
  flex: none; display: flex; align-items: center; gap: 8px;
  padding: 11px 18px 13px; border-top: 1px solid var(--c-l2b);
  font-size: 11px; color: var(--c-l3);
}
.${NS}-c-mm-foot .grow { flex: 1; }
/* ⚠️ 这条规则特异性 (0,1,1) 高于 .c-mem-text (0,1,0)，
   写 color:l1 会把正文一路压成最高亮度 —— 23 行就是一面白字墙。
   正文一律 l2，强调（**）才用 l1。 */
.${NS}-c-mem p { margin: 0; font-size: 13px; line-height: 20px; color: var(--c-l2); }
.${NS}-c-mem time { display: block; margin-top: 2px; font-size: 12px; line-height: 18px; color: var(--c-l3); }

/* 卡片底部说明块（通知卡的「只覆盖通知项」提示） */
.${NS}-c-hint-block {
  margin-top: 10px; padding-top: 10px;
  border-top: 0.5px solid var(--c-stroke);
  font-size: 11px; line-height: 16px; color: var(--c-l3);
}

/* 空态 */
.${NS}-c-empty { padding: 12px 14px; border-radius: var(--c-r-md); border: 1px dashed var(--c-l2b); background: color-mix(in srgb, var(--c-l1) 2%, transparent); }
.${NS}-c-empty p { margin: 0 0 10px; font-size: 13px; line-height: 20px; color: var(--c-l3); }

/* 键值 / 表单 */
.${NS}-c-kv {
  display: grid; grid-template-columns: 116px minmax(0, 1fr); gap: 12px;
  align-items: center; padding: 9px 0; border-top: 1px solid var(--c-stroke);
  font-size: 13px; line-height: 20px;
}
.${NS}-c-kv:first-of-type { border-top: 0; }
.${NS}-c-kv .k { font-size: 12px; color: var(--c-l3); }
.${NS}-c-kv .v { color: var(--c-l1); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${NS}-c-kv .v.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--c-l2); }
.${NS}-c-form { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 14px; }
.${NS}-c-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.${NS}-c-field.wide { grid-column: 1 / -1; }
.${NS}-c-field > label { font-size: 12px; line-height: 18px; color: var(--c-l3); }
.${NS}-c-input {
  height: 32px; padding: 0 10px; border-radius: var(--c-r-md);
  border: 1px solid var(--c-l2b); background: var(--dsw-alias-bg-layer-1);
  color: var(--c-l1); font-size: 13px; line-height: 30px; font-family: inherit;
  width: 100%; min-width: 0;
}
.${NS}-c-input:focus { outline: 2px solid var(--dsw-focus-ring-color); outline-offset: 0; border-color: transparent; }
textarea.${NS}-c-input { height: auto; padding: 8px 10px; line-height: 20px; resize: vertical; }
select.${NS}-c-input { appearance: auto; }
.${NS}-c-seg { display: inline-flex; border: 1px solid var(--c-l2b); border-radius: var(--c-r-md); overflow: hidden; width: max-content; max-width: 100%; }
.${NS}-c-seg button {
  height: 30px; padding: 0 12px; border: 0; border-left: 1px solid var(--c-l2b);
  background: transparent; color: var(--c-l3); font-size: 12px; font-family: inherit; cursor: pointer;
}
.${NS}-c-seg button:first-child { border-left: 0; }
.${NS}-c-seg button.on { background: var(--c-layer3); color: var(--c-l1); font-weight: 500; }
.${NS}-c-form-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
.${NS}-c-danger { display: flex; align-items: center; gap: 8px; margin-top: 10px; padding-top: 12px; border-top: 1px solid var(--c-stroke); }
.${NS}-c-danger .lb { margin-right: auto; font-size: 11px; font-weight: 500; color: var(--c-l4); }

/* 详情页：双栏独立滚动 */
.${NS}-c-page.split { overflow: hidden; display: flex; flex-direction: column; padding-bottom: 0; }
.${NS}-c-page.split .${NS}-c-content { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.${NS}-c-split {
  flex: 1 1 auto; min-height: 0; display: grid;
  grid-template-columns: 296px minmax(0, 1fr); gap: 16px; margin-top: 16px;
}
.${NS}-c-rail.fill { height: 100%; }
.${NS}-c-rail-rows.fill { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.${NS}-c-pane { height: 100%; min-width: 0; overflow-y: auto; padding: 0 2px 24px 0; }
.${NS}-c-pane-head {
  position: sticky; top: 0; z-index: 3; margin: 0 0 12px; padding: 2px 0 10px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 82%, transparent);
  -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);
}
.${NS}-c-pane-head .row { display: flex; align-items: center; gap: 8px; }
.${NS}-c-back {
  height: 26px; padding: 0 9px; border-radius: var(--c-r-sm);
  border: 1px solid var(--c-l2b); background: transparent; color: var(--c-l2);
  font-size: 12px; font-family: inherit; display: inline-flex; align-items: center; gap: 4px;
  cursor: pointer; flex: none;
}
.${NS}-c-back:hover { background: var(--c-hover); color: var(--c-l1); }


/* 开关 / 设置行 */
.${NS}-c-switch {
  width: 38px; height: 22px; border-radius: 999px; padding: 0;
  /* ⚠️ 关闭态不能用 --c-layer3：它指向 bg-layer-3，而浅色主题下该令牌就是
     #ffffff，与卡片底色完全一致；再配白色 knob，整个开关等于隐形（issue #6-2）。
     改用「主文字色 22% 混合」做底色 + 一条边框，深浅两个主题都能看见。 */
  border: 1px solid var(--c-l2b);
  background: color-mix(in srgb, var(--c-l1) 22%, transparent);
  position: relative; cursor: pointer; flex: none;
  transition: background .15s ease, border-color .15s ease;
}
.${NS}-c-switch .knob {
  position: absolute; top: 2px; left: 2px; width: 16px; height: 16px;
  border-radius: 999px;
  /* knob 跟着主题反转：深色主题给浅色 knob，浅色主题给白色 knob 时会糊在轨道上。 */
  background: var(--dsw-alias-switch-thumb, #ffffff);
  box-shadow: 0 1px 2px rgba(0,0,0,.28);
  transition: left .15s ease;
}
.${NS}-c-switch.on {
  background: var(--c-brand, var(--dsw-alias-brand-primary, #e0745c));
  border-color: transparent;
}
.${NS}-c-switch.on .knob { left: 17px; }
.${NS}-c-switch:disabled { opacity: .45; cursor: not-allowed; }

.${NS}-c-setting { display: flex; align-items: center; gap: 16px; padding: 10px 0; border-top: 1px solid var(--c-stroke); }
.${NS}-c-setting:first-child { border-top: 0; }
.${NS}-c-setting-label { font-size: 13px; line-height: 20px; color: var(--c-l1); }
.${NS}-c-setting-hint { margin-top: 2px; font-size: 12px; line-height: 18px; color: var(--c-l3); }

/* 提示条 / toast */
.${NS}-c-alert {
  display: flex; align-items: flex-start; gap: 8px;
  padding: 10px 12px; border-radius: var(--c-r-md);
  font-size: 13px; line-height: 20px; border: 1px solid var(--c-stroke);
}
.${NS}-c-alert.err {
  color: var(--c-err);
  border-color: color-mix(in srgb, var(--c-err) 30%, transparent);
  background: color-mix(in srgb, var(--c-err) 8%, transparent);
}
.${NS}-c-alert.ok {
  color: var(--c-ok);
  border-color: color-mix(in srgb, var(--c-ok) 28%, transparent);
  background: color-mix(in srgb, var(--c-ok) 8%, transparent);
}
.${NS}-c-alert-x {
  background: none; border: 0; color: inherit; font-size: 16px; line-height: 1;
  cursor: pointer; padding: 0 2px; flex: none; opacity: .8; font-family: inherit;
}
.${NS}-c-alert-x:hover { opacity: 1; }
.${NS}-c-toast {
  position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
  z-index: 10001; min-width: 320px; max-width: min(680px, 90vw);
  box-shadow: var(--dsw-shadow-lv3, none); border-radius: var(--c-r-md);
}
.${NS}-c-toast .${NS}-c-alert { background: var(--dsw-alias-bg-layer-2); backdrop-filter: blur(10px); }

/* 弹窗 */
.${NS}-c-modal {
  position: fixed; inset: 0; z-index: 9999; padding: 20px;
  background: rgba(0, 0, 0, .45);
  display: flex; align-items: center; justify-content: center;
}
.${NS}-c-modal-card {
  width: min(640px, 94vw); max-height: 85vh; overflow: auto;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--c-stroke); border-radius: var(--c-r-lg);
  box-shadow: var(--dsw-shadow-lv3, none); padding: 16px;
  color: var(--c-l1); font-family: var(--dsw-font-family);
}
.${NS}-c-modal-card * { font-family: inherit; }

/* 响应式：窄屏退化为单列 */
@media (max-width: 980px) {
  .${NS}-c-ws, .${NS}-c-split { grid-template-columns: minmax(0, 1fr); }
  .${NS}-c-split .${NS}-c-rail { display: none; }
  .${NS}-c-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .${NS}-c-newbot-grid { grid-template-columns: minmax(0, 1fr) !important; }
}

  /* ---------- v0.3.9 dock 快捷条 ---------- */
  /* 结构：.dockbar（定位/边框/宽度上限）
           └ .dockbar-row（flex 一行，overflow:hidden —— 内容再多也绝不撑破）
           └ 弹层（row 的兄弟节点，可溢出到边框之外） */
  .${NS}-dockbar {
    position: relative; display: flex; align-items: center;
    box-sizing: border-box;
    width: 100%;
    max-width: calc(var(--dsh-composer-card-max-width, 748px) - var(--dsh-composer-dock-inset, 0px) * 4);
    margin: 4px auto 8px;
    min-height: 44px; padding: 0 8px;
    border: 1px solid var(--c-stroke, var(--dsw-alias-border-l2, rgba(255,255,255,.10)));
    border-radius: 12px;
    background: var(--c-card, var(--dsw-alias-settings-card-fill, rgba(255,255,255,.06)));
    font-family: ${FONT};
  }
  .${NS}-dockbar-wrap { display: block; }
  .${NS}-dockbar-row {
    display: flex; align-items: center; gap: 6px;
    flex: 1 1 auto; min-width: 0; overflow: hidden;
    height: 100%;
  }
  /* 主区：身份/状态/花费/模型 —— 空间不够时由它让步 */
  .${NS}-dockbar-main {
    display: flex; align-items: center; gap: 6px;
    flex: 1 1 auto; min-width: 0; overflow: hidden;
  }
  /* 操作区：执行 / 管理中心 / 收起 —— 永远完整可见，先饿死主区也不压它 */
  .${NS}-dockbar-actions {
    display: flex; align-items: center; gap: 6px;
    flex: 0 0 auto;
  }
  /* ⭐ 收起态与展开态共用同一套几何：高度 / 内边距 / 圆角 / 控件高度全部一致。
     此前收起态是 36px 高的全圆角胶囊，展开后变成 44px 的 12px 圆角，
     点一下「展开」整条会突然长高并改变形状，观感很别扭。
     现在收起态只是「内容更少」，外壳尺寸不变。 */
  .${NS}-dockbar.${NS}-dockbar-collapsed {
    min-height: 44px; padding: 0 8px; border-radius: 12px;
  }

  /* 统一的可收缩语义：ghost 元素可缩，按钮不可缩 */
  .${NS}-db-chip, .${NS}-db-model, .${NS}-db-cost { flex: 0 1 auto; min-width: 0; overflow: hidden; }
  .${NS}-db-stat, .${NS}-db-btn { flex: 0 0 auto; }
  .${NS}-db-chip .nm, .${NS}-db-model .txt, .${NS}-db-cost .txt {
    display: block;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;
  }

  .${NS}-db-chip, .${NS}-db-model, .${NS}-db-btn {
    display: inline-flex; align-items: center; gap: 6px;
    border: none; background: transparent; color: var(--c-l1, var(--dsw-alias-label-primary, #ededf0));
    font-family: inherit; cursor: pointer; white-space: nowrap;
  }
  .${NS}-db-chip { min-width: 0; max-width: 210px; height: 30px; padding: 0 8px; border-radius: 8px; font-size: 12px; font-weight: 500; }
  .${NS}-db-chip:hover { background: var(--c-hover, var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.06))); }
  .${NS}-db-chip .mark { width: 16px; height: 16px; border-radius: 5px; background: rgba(224,116,92,.16); border: 0.5px solid rgba(224,116,92,.3); display: grid; place-items: center; color: var(--c-brand, var(--dsw-alias-brand-primary, #e0745c)); flex: none; }
  .${NS}-db-chip .chev { color: var(--c-l3, var(--dsw-alias-label-tertiary, #76777e)); flex: none; display: inline-flex; }
  .${NS}-db-iconbtn { flex: none; padding: 0 6px; color: var(--c-l3, var(--dsw-alias-label-tertiary, #76777e)); }
  .${NS}-db-iconbtn:hover { color: var(--c-l1, #ededf0); }

  .${NS}-db-stat {
    display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 9px;
    border-radius: 999px; border: 0.5px solid var(--c-stroke, var(--dsw-alias-border-l1, rgba(255,255,255,.06)));
    font-size: 11px; font-weight: 500; background: transparent; cursor: pointer; white-space: nowrap;
    font-family: inherit;
  }
  .${NS}-db-stat .dot { width: 7px; height: 7px; border-radius: 999px; background: var(--c-l3, #76777e); flex: none; }
  .${NS}-db-stat .stat-text { overflow: hidden; text-overflow: ellipsis; }
  .${NS}-db-stat-dotonly { padding: 0 9px; }
  .${NS}-db-stat.ok { color: var(--c-ok, var(--dsw-alias-state-success-primary, #6cc08b)); border-color: rgba(108,192,139,.25); }
  .${NS}-db-stat.ok .dot { background: var(--c-ok, #6cc08b); }
  .${NS}-db-stat.err { color: var(--c-err, var(--dsw-alias-state-error-primary, #e06c75)); border-color: rgba(224,108,117,.3); }
  .${NS}-db-stat.err .dot { background: var(--c-err, #e06c75); }
  .${NS}-db-stat.run { color: var(--c-link); border-color: color-mix(in srgb, var(--c-brand) 35%, transparent); }
  .${NS}-db-stat.run .dot { background: var(--c-brand, #e0745c); animation: ${NS}-db-spin 1s linear infinite; }
  @keyframes ${NS}-db-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

  .${NS}-db-cost { flex: 0 0 auto; font-size: 11px; color: var(--c-l2, var(--dsw-alias-label-secondary, #a8a9af)); padding: 0 4px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .${NS}-db-cost .lim { color: var(--c-l3, var(--dsw-alias-label-tertiary, #76777e)); }
  .${NS}-db-cost b { color: var(--c-l1, var(--dsw-alias-label-primary, #ededf0)); font-weight: 500; }
  .${NS}-db-space { flex: 1 1 0; min-width: 2px; }

  .${NS}-db-btn { height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12px; font-weight: 500; border: 1px solid var(--c-stroke, var(--dsw-alias-border-l2, rgba(255,255,255,.10))); }
  .${NS}-db-btn:hover { background: var(--c-hover, var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.06))); }
  .${NS}-db-btn.primary { background: var(--c-brand, var(--dsw-alias-brand-primary, #e0745c)); border-color: transparent; color: var(--dsw-alias-label-primary-foreground, #1b1210); }
  .${NS}-db-btn.primary:hover { filter: brightness(1.06); }
  .${NS}-db-btn.primary:disabled { opacity: .55; cursor: default; filter: none; }

  .${NS}-db-model { min-width: 96px; max-width: 220px; height: 30px; padding: 0 9px; border-radius: 999px; border: 0.5px solid var(--c-stroke, var(--dsw-alias-border-l1, rgba(255,255,255,.06))); font-size: 11px; font-weight: 500; color: var(--c-l2, var(--dsw-alias-label-secondary, #a8a9af)); }
  .${NS}-db-model:hover { color: var(--c-l1, #ededf0); background: var(--c-hover, rgba(255,255,255,.06)); }
  .${NS}-db-model svg { flex: none; opacity: .7; }
  .${NS}-db-model .sep { color: var(--c-l3, var(--dsw-alias-label-tertiary, #76777e)); }

  /* 弹层：head 固定 / list 滚动 / foot 固定 —— 永不顶出屏幕 */
  .${NS}-db-pop {
    position: absolute; bottom: calc(100% + 8px); z-index: 10020;
    width: 280px;
    max-height: min(360px, calc(100vh - 180px));
    display: flex; flex-direction: column;
    padding: 6px;
    border: 1px solid var(--c-stroke, var(--dsw-alias-border-l2, rgba(255,255,255,.10)));
    border-radius: 12px;
    background: var(--c-layer3, var(--dsw-alias-bg-layer-3, #242429));
    box-shadow: 0 12px 32px rgba(0,0,0,.45);
    color: var(--c-l1, var(--dsw-alias-label-primary, #ededf0));
    font-family: ${FONT};
    overflow: hidden;
  }
  .${NS}-db-pop.right { right: 0; }
  .${NS}-db-pop .head { flex: none; font-size: 11px; font-weight: 500; color: var(--c-l3, #76777e); padding: 6px 8px 6px; letter-spacing: .02em; }
  .${NS}-db-pop .list { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  .${NS}-db-pop .list::-webkit-scrollbar { width: 8px; }
  .${NS}-db-pop .list::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--c-l1) 22%, transparent); border-radius: 8px; }
  .${NS}-db-pop .foot { flex: none; border-top: 1px solid var(--c-stroke, var(--dsw-alias-border-l1, rgba(255,255,255,.06))); margin-top: 4px; padding-top: 4px; display: flex; }
  .${NS}-db-pop .item {
    display: flex; align-items: center; gap: 8px; width: 100%;
    padding: 7px 8px; border: none; background: transparent; border-radius: 8px;
    cursor: pointer; text-align: left; color: inherit; font-family: inherit;
  }
  .${NS}-db-pop .item:hover { background: var(--c-hover, rgba(255,255,255,.06)); }
  .${NS}-db-pop .item.active { background: var(--c-hover, rgba(255,255,255,.08)); }
  .${NS}-db-pop .item .nm { font-size: 12px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1 1 auto; }
  .${NS}-db-pop .item .meta { flex: none; display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--c-l3, #76777e); white-space: nowrap; }
  .${NS}-db-pop .item .chev { flex: none; color: var(--c-l3, #76777e); display: inline-flex; }
  .${NS}-db-pop .item.back { color: var(--c-l3, #76777e); font-size: 11px; }
  .${NS}-db-pop .item .dot { width: 6px; height: 6px; border-radius: 999px; background: var(--c-l3, #76777e); flex: none; }
  .${NS}-db-pop .item .dot.g { background: var(--c-ok, #6cc08b); }
  .${NS}-db-pop .item .dot.r { background: var(--c-err, #e06c75); }
  .${NS}-db-pop .desc { font-size: 12px; line-height: 18px; color: var(--c-l2, var(--dsw-alias-label-secondary, #a8a9af)); padding: 8px; }
  .${NS}-db-pop .desc b { color: var(--c-l1, #ededf0); font-weight: 500; }
  .${NS}-db-pop .acts { flex: none; display: flex; gap: 8px; justify-content: flex-end; padding: 4px 6px 6px; }
  .${NS}-db-pop .foot .mi { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; height: 30px; border: none; background: transparent; border-radius: 8px; font-size: 12px; color: var(--c-l2, var(--dsw-alias-label-secondary, #a8a9af)); cursor: pointer; font-family: inherit; }
  .${NS}-db-pop .foot .mi:hover { background: var(--c-hover, rgba(255,255,255,.06)); color: var(--c-l1, #ededf0); }
  .${NS}-db-pop .foot .mi + .mi { border-left: 1px solid var(--c-stroke, var(--dsw-alias-border-l1, rgba(255,255,255,.06))); }

  .${NS}-db-toast {
    /* 屏幕中央（用户：不要挡住 Bot 快捷条）；pointer-events:none 保证不截获点击 */
    position: fixed; top: 50%; left: 50%; bottom: auto; right: auto;
    transform: translate(-50%, -50%);
    height: auto; max-height: 60vh; overflow: hidden;
    margin: 0; box-sizing: border-box;
    padding: 8px 14px; border-radius: 10px; z-index: 10030;
    background: var(--c-layer3, var(--dsw-alias-bg-layer-3, #242429));
    border: 1px solid var(--c-stroke, rgba(255,255,255,.10));
    color: var(--c-l1, var(--dsw-alias-label-primary, #ededf0));
    font-size: 12px; box-shadow: 0 8px 24px rgba(0,0,0,.4);
    font-family: ${FONT};
    pointer-events: none;
    max-width: min(520px, 80vw);
    text-align: center; line-height: 18px;
  }

/* ============================================================
   v0.4.0 · 概览 / 运行历史 / 每日简报
   用户 2026-12-17 明确要求：
   1) 单 Bot 单行、2+ Bot 双列；
   2) 运行历史是真分页，不是滚动列表；
   3) 每日简报卡片等高、卡间有间距。
   ============================================================ */
.${NS}-c-overview-head { display: flex; align-items: flex-end; gap: 12px; margin-top: 18px; flex-wrap: wrap; }
.${NS}-c-overview-title { margin: 0; font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -0.01em; color: var(--c-l1, #ededf0); }
.${NS}-c-overview-sub { margin: 3px 0 0; font-size: 13px; line-height: 20px; color: var(--c-l3, #76777e); }
.${NS}-c-overview-head .btn { margin-left: auto; }
.${NS}-c-overview-note { margin-top: 12px; font-size: 12px; line-height: 20px; color: var(--c-l3, #76777e); padding: 9px 11px; border-radius: 8px; background: var(--c-layer2, rgba(255,255,255,.03)); border: 0.5px solid var(--c-stroke, rgba(255,255,255,.06)); }
.${NS}-c-botcard { min-width: 0; display: flex; flex-direction: column; gap: 9px; padding: 15px 16px; background: var(--c-layer1, rgba(255,255,255,.02)); border: 1px solid var(--c-stroke, rgba(255,255,255,.08)); border-radius: 10px; transition: border-color .15s ease, background .15s ease; }
.${NS}-c-botcard:hover { border-color: color-mix(in srgb, var(--c-brand, #e07856) 38%, var(--c-stroke, rgba(255,255,255,.08))); background: var(--c-hover, rgba(255,255,255,.04)); }
.${NS}-c-botcard:focus-visible { outline: 2px solid color-mix(in srgb, var(--c-brand, #e07856) 70%, transparent); outline-offset: 2px; }
.${NS}-c-botcard-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.${NS}-c-botcard-name { font-size: 15px; line-height: 22px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.${NS}-c-botcard-head .pill { margin-left: auto; flex: none; }
.${NS}-c-botcard-role { font-size: 13px; line-height: 20px; color: var(--c-l2, #a8a9af); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 20px; }
.${NS}-c-botcard-meta { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 12px; line-height: 19px; color: var(--c-l3, #76777e); padding-top: 8px; border-top: 0.5px solid var(--c-stroke, rgba(255,255,255,.06)); }
.${NS}-c-botcard-foot { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 12px; line-height: 19px; color: var(--c-l3, #76777e); }
.${NS}-c-subtabs { display: flex; align-items: center; gap: 8px; margin-top: 14px; padding-bottom: 2px; }
.${NS}-c-subtab { height: 28px; padding: 0 12px; border-radius: 999px; border: 0.5px solid var(--c-stroke, rgba(255,255,255,.08)); background: transparent; color: var(--c-l3, #76777e); font-size: 12px; font-weight: 500; cursor: pointer; font-family: inherit; }
.${NS}-c-subtab:hover { color: var(--c-l1, #ededf0); background: var(--c-hover, rgba(255,255,255,.06)); }
.${NS}-c-subtab.active { background: var(--c-layer3, rgba(255,255,255,.08)); color: var(--c-l1, #ededf0); border-color: transparent; }
.${NS}-c-pager { display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap; margin-top: 10px; padding-top: 10px; border-top: 0.5px solid var(--c-stroke, rgba(255,255,255,.06)); }
.${NS}-c-pager .num { font-size: 11px; color: var(--c-l3, #76777e); }
.${NS}-c-brief-stat { min-width: 0; padding: 10px 12px; border: 0.5px solid var(--c-stroke, rgba(255,255,255,.06)); border-radius: 8px; background: var(--c-layer2, rgba(255,255,255,.03)); display: flex; flex-direction: column; gap: 3px; }
.${NS}-c-brief-stat span { font-size: 11px; line-height: 17px; color: var(--c-l3, #76777e); }
.${NS}-c-brief-stat b { font-size: 15px; line-height: 22px; font-weight: 600; color: var(--c-l1, #ededf0); overflow-wrap: anywhere; }
.${NS}-c-brief-stat small { font-size: 11px; line-height: 17px; color: var(--c-l3, #76777e); }
.${NS}-c-brief-item { display: flex; flex-direction: column; gap: 3px; padding: 9px 10px; border: 0.5px solid color-mix(in srgb, var(--c-warn, #e0b15c) 26%, transparent); border-radius: 8px; background: color-mix(in srgb, var(--c-warn, #e0b15c) 6%, transparent); margin-bottom: 8px; }
.${NS}-c-brief-item:last-child { margin-bottom: 0; }
.${NS}-c-brief-item b { font-size: 12px; color: var(--c-l1, #ededf0); font-weight: 500; }
.${NS}-c-brief-item span { font-size: 12px; line-height: 19px; color: var(--c-l2, #a8a9af); }
.${NS}-c-brief-line { padding: 9px 10px; border-bottom: 0.5px solid var(--c-stroke, rgba(255,255,255,.06)); }
.${NS}-c-brief-line:last-child { border-bottom: 0; }
.${NS}-c-brief-bot { display: flex; align-items: baseline; gap: 10px; font-size: 13px; font-weight: 500; color: var(--c-l1, #ededf0); min-width: 0; }
.${NS}-c-brief-bot span { margin-left: auto; font-size: 11px; font-weight: 400; color: var(--c-l3, #76777e); white-space: nowrap; }
.${NS}-c-brief-say { margin-top: 3px; font-size: 12px; line-height: 19px; color: var(--c-l2, #a8a9af); }

/* v0.4.0 · 高级配置 / CUA / 漏斗 / 配方包 通用小件 */
.${NS}-c-note { margin-top: 6px; padding: 8px 10px; border-radius: 8px; font-size: 12px; line-height: 18px; color: var(--c-l2, #a8a9af); background: var(--c-layer2, rgba(255,255,255,.03)); border: 0.5px solid var(--c-stroke, rgba(255,255,255,.06)); }
.${NS}-c-note.ok { border-color: color-mix(in srgb, var(--c-ok, #6cc08b) 30%, transparent); background: color-mix(in srgb, var(--c-ok, #6cc08b) 6%, transparent); }
.${NS}-c-note.warn { border-color: color-mix(in srgb, var(--c-warn, #e0b15c) 30%, transparent); background: color-mix(in srgb, var(--c-warn, #e0b15c) 6%, transparent); }
.${NS}-c-note.err { border-color: color-mix(in srgb, var(--c-err, #e06c75) 34%, transparent); background: color-mix(in srgb, var(--c-err, #e06c75) 7%, transparent); }
.${NS}-c-adv-sec { margin-top: 14px; padding-top: 12px; border-top: 0.5px solid var(--c-stroke, rgba(255,255,255,.06)); }
.${NS}-c-adv-sec:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
.${NS}-c-adv-title { font-size: 13px; line-height: 20px; font-weight: 600; color: var(--c-l1, #ededf0); }
.${NS}-c-kv { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; border: 0.5px solid var(--c-stroke, rgba(255,255,255,.06)); border-radius: 8px; background: var(--c-layer2, rgba(255,255,255,.03)); min-width: 0; }
.${NS}-c-kv span { font-size: 11px; line-height: 17px; color: var(--c-l3, #76777e); }
.${NS}-c-kv b { font-size: 12px; line-height: 19px; font-weight: 500; color: var(--c-l1, #ededf0); overflow-wrap: anywhere; }
.${NS}-c-chip { display: inline-flex; align-items: center; height: 24px; padding: 0 8px; border-radius: 999px; border: 0.5px solid color-mix(in srgb, var(--c-warn, #e0b15c) 34%, transparent); background: color-mix(in srgb, var(--c-warn, #e0b15c) 8%, transparent); font-size: 11px; color: var(--c-l1, #ededf0); }
.${NS}-c-rule { display: flex; align-items: center; gap: 10px; padding: 6px 2px; border-bottom: 0.5px solid var(--c-stroke, rgba(255,255,255,.06)); font-size: 12px; color: var(--c-l2, #a8a9af); }
.${NS}-c-rule:last-child { border-bottom: 0; }
.${NS}-c-rule > span:first-child { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${NS}-c-seg { height: 22px; padding: 0 7px; border-radius: 6px; border: 0.5px solid var(--c-stroke, rgba(255,255,255,.10)); background: transparent; color: var(--c-l3, #76777e); font-size: 11px; cursor: pointer; font-family: inherit; }
.${NS}-c-seg.on { background: color-mix(in srgb, var(--c-brand, #e07856) 18%, transparent); border-color: color-mix(in srgb, var(--c-brand, #e07856) 40%, transparent); color: var(--c-l1, #ededf0); }

/* v0.4.0 · A1 模板配方 */
.${NS}-c-recipes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }
@media (max-width: 720px) { .${NS}-c-recipes { grid-template-columns: 1fr; } }
.${NS}-c-recipe { display: flex; flex-direction: column; gap: 4px; padding: 14px 15px; text-align: left; border-radius: 10px; border: 1px solid var(--c-stroke, rgba(255,255,255,.08)); background: var(--c-layer1, rgba(255,255,255,.02)); color: var(--c-l1, #ededf0); cursor: pointer; font-family: inherit; transition: border-color .15s ease, background .15s ease, transform .15s ease; min-width: 0; }
.${NS}-c-recipe:hover { border-color: color-mix(in srgb, var(--c-brand, #e07856) 40%, var(--c-stroke, rgba(255,255,255,.08))); background: var(--c-hover, rgba(255,255,255,.04)); transform: translateY(-1px); }
.${NS}-c-recipe:focus-visible { outline: 2px solid color-mix(in srgb, var(--c-brand, #e07856) 70%, transparent); outline-offset: 2px; }
.${NS}-c-recipe-icon { font-size: 20px; line-height: 26px; }
.${NS}-c-recipe-name { font-size: 14px; line-height: 21px; font-weight: 600; }
.${NS}-c-recipe-desc { font-size: 12px; line-height: 19px; color: var(--c-l2, #a8a9af); }
.${NS}-c-recipe-go { margin-top: 4px; font-size: 11px; color: var(--c-brand, #e07856); }

.${NS}-c-botcard-goal { display: flex; gap: 6px; font-size: 12px; line-height: 19px; color: var(--c-l3, #76777e); min-height: 19px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.${NS}-c-botcard-goal-k { color: var(--c-l2, #a8a9af); flex: none; }

/* ============================================================
   v0.4.4 · 反馈与支持
   ============================================================ */
/* 反馈类型：独立分段控件（不复用设置页的紧凑 c-seg，避免当前主题下激活态不清） */
.${NS}-fb-seg {
  display: inline-flex; align-items: center; gap: 3px; padding: 3px;
  border: 1px solid var(--c-l2b); border-radius: 10px;
  background: var(--c-layer2, rgba(255,255,255,.04));
  max-width: 100%; flex-wrap: wrap;
}
.${NS}-fb-seg-btn {
  height: 30px; padding: 0 14px; border: 0; border-radius: 7px;
  background: transparent; color: var(--c-l3); cursor: pointer;
  font-family: inherit; font-size: 12px; line-height: 18px; font-weight: 500;
  display: inline-flex; align-items: center; justify-content: center;
  transition: background .15s ease, color .15s ease, box-shadow .15s ease;
}
.${NS}-fb-seg-btn:hover { color: var(--c-l1); background: var(--c-hover); }
.${NS}-fb-seg-btn:focus-visible { outline: 2px solid var(--dsw-focus-ring-color); outline-offset: 1px; }
.${NS}-fb-seg-btn.on {
  color: var(--c-l1); font-weight: 600;
  background: color-mix(in srgb, var(--c-brand, #e07856) 22%, var(--c-layer3));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c-brand, #e07856) 55%, transparent), 0 1px 2px rgba(0,0,0,.18);
}
.${NS}-fb { margin-top: 16px; display: flex; flex-direction: column; gap: 16px; }
.${NS}-fb-intro { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.${NS}-fb-heading { margin: 0; font-size: 19px; line-height: 27px; font-weight: 600; color: var(--c-l1); }
.${NS}-fb-sub { margin: 3px 0 0; font-size: 13px; line-height: 21px; color: var(--c-l2); max-width: 760px; }
.${NS}-fb-grid { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(270px, .78fr); gap: 16px; align-items: start; }
.${NS}-fb-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.${NS}-fb-col .${NS}-c-card + .${NS}-c-card { margin-top: 0; }
.${NS}-fb-star { border-color: color-mix(in srgb, var(--c-brand, #e07856) 34%, var(--c-stroke, transparent)); background: linear-gradient(135deg, color-mix(in srgb, var(--c-brand, #e07856) 15%, var(--c-card, transparent)), var(--c-card, transparent) 68%); padding: 16px; }
.${NS}-fb-star-row { display: flex; align-items: center; gap: 12px; }
.${NS}-fb-star-ic { width: 42px; height: 42px; flex: none; border-radius: 12px; display: grid; place-items: center; color: var(--dsw-alias-state-warn-primary, #f5b942); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f5b942) 16%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f5b942) 30%, transparent); }
.${NS}-fb-star-title { font-size: 15px; line-height: 22px; font-weight: 600; color: var(--c-l1); }
.${NS}-fb-star-desc { margin-top: 2px; font-size: 12px; line-height: 19px; color: var(--c-l2); }
.${NS}-fb-star-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 12px; }
.${NS}-fb-ext { display: inline-flex; color: var(--c-l3); align-items: center; }
.${NS}-fb-link { width: 100%; display: flex; align-items: center; gap: 10px; padding: 9px 8px; border: 0; border-radius: var(--c-r-md); background: transparent; color: inherit; text-align: left; font-family: inherit; cursor: pointer; transition: background .15s ease; }
.${NS}-fb-link + .${NS}-fb-link { margin-top: 2px; }
.${NS}-fb-link:hover, .${NS}-fb-link:focus-visible { background: var(--c-hover); }
.${NS}-fb-link:focus-visible { outline: 2px solid var(--dsw-focus-ring-color); outline-offset: 1px; }
.${NS}-fb-link-body { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.${NS}-fb-link-title { font-size: 13px; line-height: 20px; font-weight: 500; color: var(--c-l1); }
.${NS}-fb-link.warn .${NS}-fb-link-title { color: var(--c-warn); }
.${NS}-fb-link-desc { font-size: 11px; line-height: 17px; color: var(--c-l3); }
.${NS}-fb-link-arrow { flex: none; display: inline-flex; color: var(--c-l3); }
.${NS}-fb-diag { margin-top: 12px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--c-stroke); background: var(--c-layer2, rgba(255,255,255,.03)); }
.${NS}-fb-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 14px; }
.${NS}-fb-privacy { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--c-stroke); font-size: 11px; line-height: 18px; color: var(--c-l3); }
.${NS}-fb-about-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.${NS}-c-form > * { grid-column: 1 / -1; }
@media (max-width: 980px) {
  .${NS}-fb-grid { grid-template-columns: minmax(0, 1fr); }
  .${NS}-fb-col:last-child { order: -1; }
}
@media (max-width: 640px) {
  .${NS}-c-tabs { overflow-x: auto; gap: 18px; white-space: nowrap; }
  .${NS}-c-tabs .meta { display: none; }
  .${NS}-fb-star-actions .${NS}-c-btn { flex: 1 1 auto; }
  .${NS}-fb-actions .${NS}-c-btn { flex: 0 1 auto; }
}

`;
  document.head.appendChild(el);
}
// ============================================================
// 状态上报
// ============================================================

function report(status, detail) {
  try {
    fetch('/_dsh-bot/client-status', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dsh-bot': '1' },
      body: JSON.stringify({ status, detail: detail ?? null, version: BOT_BUILD, at: new Date().toISOString() }),
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

  /** 把用户可读的节奏转成 cron（只支持本面板提供的三种模式） */
  function buildCadence(mode, hours, time, days, custom) {
    if (mode === 'none') return '';
    if (mode === 'custom') return custom || '';
    const [hhRaw, mmRaw] = String(time || '09:00').split(':');
    const hh = Math.min(23, Math.max(0, Number(hhRaw) || 0));
    const mm = Math.min(59, Math.max(0, Number(mmRaw) || 0));
    if (mode === 'hours') {
      const n = Math.min(24, Math.max(1, Number(hours) || 12));
      if (n >= 24) return `0 0 * * *`;
      return `0 */${n} * * *`;
    }
    if (mode === 'daily') return `${mm} ${hh} * * *`;
    if (mode === 'weekly') {
      const list = (days && days.length ? days : [1]).join(',');
      return `${mm} ${hh} * * ${list}`;
    }
    return '';
  }

  /** 反向解析：把已有 cron 还原成可编辑的 UI 状态 */
  function parseCadence(cron) {
    const raw = String(cron || '').trim();
    if (!raw) return { mode: 'none', hours: 12, time: '09:00', days: [1], custom: '' };
    const parts = raw.split(/\s+/);
    if (parts.length !== 5) return { mode: 'custom', hours: 12, time: '09:00', days: [1], custom: raw };
    const [mi, ho, dom, mon, dow] = parts;
    const num = (s) => /^\d+$/.test(s);
    if (mi === '0' && /^\*\/\d+$/.test(ho) && dom === '*' && mon === '*' && dow === '*') {
      return { mode: 'hours', hours: Number(ho.slice(2)), time: '09:00', days: [1], custom: '' };
    }
    if (num(mi) && num(ho) && dom === '*' && mon === '*' && dow === '*') {
      return { mode: 'daily', hours: 12, time: `${ho.padStart(2, '0')}:${mi.padStart(2, '0')}`, days: [1], custom: '' };
    }
    if (num(mi) && num(ho) && dom === '*' && mon === '*' && /^[0-6](,[0-6])*$/.test(dow)) {
      return { mode: 'weekly', hours: 12, time: `${ho.padStart(2, '0')}:${mi.padStart(2, '0')}`, days: dow.split(',').map(Number), custom: '' };
    }
    return { mode: 'custom', hours: 12, time: '09:00', days: [1], custom: raw };
  }

  /** 人话描述当前节奏 */
  function describeCadence(mode, hours, time, days, custom) {
    if (mode === 'none') return '不自动执行（只手动触发）';
    if (mode === 'custom') return `自定义 cron：${custom || '（空）'}`;
    if (mode === 'hours') {
      const n = Math.min(24, Math.max(1, Number(hours) || 12));
      return n >= 24
        ? '每天 00:00 执行一次'
        : `每 ${n} 小时执行一次（每天 ${Math.floor(24 / n)} 次，整点）`;
    }
    if (mode === 'daily') return `每天 ${time || '09:00'} 执行一次`;
    if (mode === 'weekly') {
      const names = ['日', '一', '二', '三', '四', '五', '六'];
      const list = (days && days.length ? days : [1]).map((d) => `周${names[d]}`).join('、');
      return `每 ${list} 的 ${time || '09:00'} 执行`;
    }
    return '';
  }

report('bundle-executing', 'v2 design-system');

// ============================================================
// 插件
// ============================================================

// ============================================================
// 加载哨兵：文件一旦被宿主执行就立即上报（factory 之前）。
// 用于区分「文件没被加载」vs「加载后抛错」两种故障。
// ============================================================
try {
  fetch('/_dsh-bot/client-status', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-dsh-bot': '1' },
    body: JSON.stringify({ status: 'sentinel', detail: 'bundle file evaluated', at: new Date().toISOString() }),
  }).catch(function () {});
} catch (e) {}
window.__ModuleLoader__.load({
  id: '@zifeng1023/dsh-bot',
  factory: (require) => {
    // 刀1 v0.3.9：需要 layout.selectPanel 打开管理中心；layout 由宿主 ui-layout 提供，
    // 旧宿主没有时 ctx.layout 为 undefined（所有调用点都有 try/catch 降级）。
    const inject = ['slots', 'layout'];

    // ⭐ 在这里给模块级的 React / h 赋值。
    //    图标组件在模块顶层定义，它们闭包引用这两个变量；
    //    必须在 apply 之前就绪，否则渲染时会抛 "h is not a function"。
    React = require('react');
    h = React.createElement;
    /** react-dom 可能不存在（旧宿主）；拿不到就回退为原地渲染 */
    let ReactDOM = null;
    try {
      ReactDOM = require('react-dom');
    } catch {
      ReactDOM = null;
    }
    /** 渲染到 document.body：绕开聊天输入区里「有 transform 的祖先」对 fixed 的影响 */
    function portal(node) {
      try {
        if (ReactDOM?.createPortal && typeof document !== 'undefined' && document.body) {
          return ReactDOM.createPortal(node, document.body);
        }
      } catch {
        /* 回退 */
      }
      return node;
    }

    function apply(ctx) {
      /** 侧边栏入口的运行时开关（设置页与首次引导共用；必须在 apply 作用域内） */
      const sidebarController = { apply: (_enabled) => {} };
      try {
        injectStyle();

        // ---------- 格式化 ----------
        const fmtCny = (n) =>
          Number.isFinite(n) ? (n < 0.01 ? `¥${n.toFixed(4)}` : `¥${n.toFixed(2)}`) : '¥0';

        // ⭐ 成本三态展示：免费 / 未知 / 精确金额。
        //    「¥0」有两种含义（真免费 vs 算不出来），长得必须不一样。
        const fmtCost = (usage) => {
          if (!usage) return '—';
          if (usage.costKind === 'free') return '免费';
          const c = usage.costCny;
          if (c === undefined || c === null || Number.isNaN(c) || usage.costKind === 'unknown') {
            return usage.costNote ? `未知（${usage.costNote}）` : '未知';
          }
          return fmtCny(c);
        };

        // 列表行用的紧凑成本：完整原因（costNote）可能是一整句话，只放 title / 详情里，
        // 行内显示「未知」即可——否则会把同一行的状态与时间挤到逐字换行。
        const fmtCostShort = (usage) => {
          const full = fmtCost(usage);
          return full.startsWith('未知（') ? '未知' : full;
        };

        const fmtAgo = (iso) => {
          if (!iso) return '从未';
          const ms = Date.now() - Date.parse(iso);
          if (!Number.isFinite(ms)) return '—';
          if (ms < 60_000) return '刚刚';
          if (ms < 3_600_000) return `${Math.floor(ms / 60_000)} 分钟前`;
          if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)} 小时前`;
          return `${Math.floor(ms / 86_400_000)} 天前`;
        };

        const statusColor = (s) =>
          s === 'success' ? OK : s === 'failed' ? ERR : s === 'partial' ? WARN : LABEL_3;

        const statusText = (s) =>
          s === 'success'
            ? '成功'
            : s === 'failed'
              ? '失败'
              : s === 'partial'
                ? '部分'
                : s === 'budget_exceeded'
                  ? '超预算'
                  : s || '—';

        // ---------- 目标（「守得住」） ----------
        const goalStatusText = (s) =>
          ({
            proposed: '待接受',
            active: '进行中',
            pending_confirmation: '待你确认',
            achieved: '已达成',
            blocked: '卡住了',
            abandoned: '已放弃',
          })[s] || s || '';

        const goalStatusColor = (s) =>
          s === 'active'
            ? BRAND
            : s === 'pending_confirmation'
              ? WARN
              : s === 'blocked'
                ? ERR
                : s === 'achieved'
                  ? OK
                  : LABEL_3;

        const goalTypeText = (t) => (t === 'standing' ? '常驻守护' : '一次性');
        // ---------- 通用按钮 ----------
        function Btn({ children, onClick, kind = 'ghost', disabled, title, icon }) {
          return h(
            'button',
            {
              className: `${NS}-btn ${NS}-btn-${kind}`,
              onClick,
              disabled,
              title,
              type: 'button',
            },
            icon || null,
            children,
          );
        }

        // ============================================================
        // 内嵌表单
        //
        // ⚠️ 为什么不用 window.prompt / window.confirm：
        //    DSH 跑在 Electron 的渲染进程里，prompt() 被直接禁用
        //    （报 "prompt() is not supported"），confirm() 恒返回 false。
        //    用它们的结果是按钮"点了没反应"或直接红框报错。
        //    所以所有输入都走真正的 DOM 表单。
        // ============================================================

        /** 下拉框样式（与 Input 一致，避免观感割裂） */
        const SELECT_STYLE = {
          flex: 1,
          boxSizing: 'border-box',
          fontFamily: FONT,
          fontSize: 12,
          color: LABEL_1,
          background: BG_L1,
          border: `1px solid ${BORDER_L2}`,
          borderRadius: R_SM,
          padding: '5px 8px',
          outline: 'none',
          cursor: 'pointer',
        };

        function Input({ value, onChange, placeholder, multiline, onEnter, autoFocus }) {
          const base = {
            width: '100%',
            boxSizing: 'border-box',
            fontFamily: FONT,
            fontSize: 12,
            lineHeight: 1.6,
            color: LABEL_1,
            background: BG_L1,
            border: `1px solid ${BORDER_L2}`,
            borderRadius: R_SM,
            padding: '5px 8px',
            outline: 'none',
            resize: 'none',
          };          if (multiline) {
            return h('textarea', {
              style: { ...base, minHeight: 48 },
              value,
              placeholder,
              autoFocus,
              onChange: (e) => onChange(e.target.value),
            });
          }
          return h('input', {
            style: base,
            type: 'text',
            value,
            placeholder,
            autoFocus,
            onChange: (e) => onChange(e.target.value),
            onKeyDown: (e) => {
              if (e.key === 'Enter' && onEnter) onEnter();
            },
          });
        }

        /**
         * 表单容器。
         *
         * 支持三种形态：
         *   · goal      —— 设目标（描述 + 类型）
         *   · reject    —— 驳回意见
         *   · createBot —— 建 Bot（名字 + 职责 + 可选目标）
         */
        function FormPanel({ form, onClose, onSubmit, busy }) {
          // v0.4.0 A1：模板配方可以预填；用户仍可改任何字段。
          const prefill = form.prefill ?? {};
          const [name, setName] = React.useState(prefill.name ?? '');
          const [role, setRole] = React.useState(prefill.role ?? '');
          const [goal, setGoal] = React.useState(prefill.goal ?? '');
          const [note, setNote] = React.useState('');
          // 「调整」目标时回填当前描述；新建时 prefill.goal 为空。
          const [desc, setDesc] = React.useState(prefill.goal ?? '');
          const [type, setType] = React.useState(prefill.goalType ?? 'one-shot');
          // ⭐ 执行节奏：这一栏决定「持续任务」会不会真的自动跑
          const [cadence, setCadence] = React.useState(prefill.cadence ?? '');
          const [customTime, setCustomTime] = React.useState('09:00');
          // 模型编辑用
          const [provider, setProvider] = React.useState(form.provider ?? '');
          const [modelName, setModelName] = React.useState(form.model ?? '');
          // 真实可用的 provider / model 列表（来自 /_dsh-bot/models）
          const [providerList, setProviderList] = React.useState([]);
          const [modelsLoading, setModelsLoading] = React.useState(true);

          React.useEffect(() => {
            if (form.kind !== 'model') return;
            let alive = true;
            setModelsLoading(true);
            (async () => {
              try {
                const r = await fetch('/_dsh-bot/models', {
                  headers: { accept: 'application/json' },
                });
                const j = await r.json();
                if (alive && j?.ok) setProviderList(j.value?.available ?? []);
              } catch {
                /* 拿不到就退化成手填 */
              } finally {
                if (alive) setModelsLoading(false);
              }
            })();
            return () => {
              alive = false;
            };
          }, [form.kind]);

          const availableProviders = providerList.map((x) => x?.provider).filter(Boolean);
          const modelsForProvider =
            providerList.find((x) => x?.provider === provider)?.models ?? [];

          /** 把选择器状态收敛成最终的 cron */
          const resolvedCadence = () => {
            // 周期节奏只属于常驻守护；一次性目标无论表单里残留什么都只手动。
            if (type !== 'standing') return undefined;
            // 显式空字符串用于覆盖从描述自动识别（用户选择不自动跑）。
            if (!cadence) return '';
            if (cadence === 'custom') return timeToCron(customTime);
            return cadence;
          };

          const submit = () => {
            if (form.kind === 'goal') {
              if (!desc.trim()) return;
              onSubmit('goalSet', {
                description: desc.trim(),
                goalType: type,
                cadence: resolvedCadence(),
                ...(form.replace === true ? { replace: true } : {}),
              });
            } else if (form.kind === 'unblock') {
              onSubmit('goalUnblock', { note: note.trim() });
            } else if (form.kind === 'giveup') {
              onSubmit('goalGiveup', { note: note.trim() });
            } else if (form.kind === 'reject') {
              onSubmit('goalReject', { note: note.trim() || '还没做完' });
            } else if (form.kind === 'model') {
              if (!provider.trim() || !modelName.trim()) return;
              onSubmit('botModel', {
                provider: provider.trim(),
                model: modelName.trim(),
              });
            } else if (form.kind === 'createBot') {
              if (!name.trim() || !role.trim()) return;
              onSubmit('botCreate', {
                name: name.trim(),
                role: role.trim(),
                goal: goal.trim() || undefined,
                goalType: type,
                cadence: resolvedCadence(),
              });
            }
          };

          const title =
            form.kind === 'goal'
              ? form.replace === true
                ? `调整「${form.botName}」的目标`
                : `给「${form.botName}」设目标`
              : form.kind === 'unblock'
                ? '你是怎么解决的？（可选，会记进目标进展）'
                : form.kind === 'giveup'
                  ? '为什么放弃？（会记进目标史）'
                  : form.kind === 'reject'
                    ? '驳回这个目标的理由'
                    : form.kind === 'model'
                      ? `改「${form.botName}」用的模型`
                      : '新建一个 Bot';

          return h(
            'div',
            {
              style: {
                margin: '8px 12px',
                padding: '10px',
                borderRadius: R_SM,
                background: BG_L2,
                border: `1px solid ${BORDER_L2}`,
              },
            },
            h(
              'div',
              {
                style: {
                  fontSize: 11,
                  fontWeight: 600,
                  color: LABEL_1,
                  marginBottom: 8,
                },
              },
              title,
            ),

            form.kind === 'createBot'
              ? h(
                  'div',
                  { style: { display: 'flex', gap: 6, marginBottom: 6 } },
                  h('div', { style: { flex: 1 } },
                    h(Input, {
                      value: name,
                      onChange: setName,
                      placeholder: '名字，如「文件管家」',
                      autoFocus: true,
                    }),
                  ),
                  h('div', { style: { flex: 2 } },
                    h(Input, {
                      value: role,
                      onChange: setRole,
                      placeholder: '职责，如「整理下载文件夹」',
                    }),
                  ),
                )
              : null,

            form.kind === 'createBot' || form.kind === 'goal'
              ? h(Input, {
                  value: form.kind === 'goal' ? desc : goal,
                  onChange: form.kind === 'goal' ? setDesc : setGoal,
                  placeholder:
                    form.kind === 'goal'
                      ? '目标，如「整理下载文件夹」'
                      : '目标（可留空，稍后再设）',
                  onEnter: submit,
                  autoFocus: form.kind === 'goal',
                })
              : null,

            form.kind === 'goal' && form.replace === true
              ? h(
                  'div',
                  { style: { fontSize: 11, lineHeight: '18px', color: LABEL_3, marginTop: 6 } },
                  '保存后会归档当前目标（可在目标史里查看），新目标从现在开始生效。',
                )
              : null,

            form.kind === 'reject' ||
            form.kind === 'unblock' ||
            form.kind === 'giveup'
              ? h(Input, {
                  value: note,
                  onChange: setNote,
                  placeholder:
                    form.kind === 'reject'
                      ? '哪里还没做好？（Bot 会看到这条）'
                      : form.kind === 'unblock'
                        ? '如：已重配 /admin 鉴权'
                        : '如：这个站点已经不维护了',
                  onEnter: submit,
                  autoFocus: true,
                })
              : null,

            // 模型编辑：provider + model
            //
            // 优先用下拉（从 /models 拿真实可用的 provider），
            // 拿不到才退化成手填。手输 provider 名极易打错，
            // 而打错的后果是执行时拿不到模型（EMPTY_OUTPUT）。
            form.kind === 'model'
              ? h(
                  'div',
                  null,
                  h(
                    'div',
                    { style: { display: 'flex', gap: 6, alignItems: 'center' } },
                    availableProviders && availableProviders.length > 0
                      ? h(
                          'select',
                          {
                            style: SELECT_STYLE,
                            value: provider,
                            onChange: (e) => setProvider(e.target.value),
                          },
                          h('option', { value: '' }, '选择 provider…'),
                          ...availableProviders.map((p) =>
                            h('option', { key: p, value: p }, p),
                          ),
                        )
                      : h(
                          'div',
                          { style: { flex: 1 } },
                          h(Input, {
                            value: provider,
                            onChange: setProvider,
                            placeholder: 'provider，如 trae',
                            autoFocus: true,
                          }),
                        ),

                    modelsForProvider && modelsForProvider.length > 0
                      ? h(
                          'select',
                          {
                            style: { ...SELECT_STYLE, flex: 1.3 },
                            value: modelName,
                            onChange: (e) => setModelName(e.target.value),
                          },
                          h('option', { value: '' }, '选择模型…'),
                          ...modelsForProvider.map((mo) =>
                            h('option', { key: mo, value: mo }, mo),
                          ),
                        )
                      : h(
                          'div',
                          { style: { flex: 1.3 } },
                          h(Input, {
                            value: modelName,
                            onChange: setModelName,
                            placeholder: 'model，如 deepseek-v4.1-flash',
                            onEnter: submit,
                          }),
                        ),
                  ),
                  h(
                    'div',
                    { style: { fontSize: 10, color: LABEL_3, marginTop: 5 } },
                    modelsLoading
                      ? '正在读取这个环境可用的模型…'
                      : availableProviders.length === 0
                        ? '读取不到模型列表，请手填。'
                        : modelsForProvider.length === 0
                          ? `provider「${provider || '未选'}」没有报告可用模型，请手填 model。`
                          : '下拉里是这个环境真实可用的选项。',
                  ),
                  // ⭐ 渠道适配提示（v0.3.1）：本插件的工具循环协议对 DeepSeek
                  //    系适配器打磨最充分；其他渠道可能存在空内容/流中断等
                  //    兼容性问题（详见 docs 渠道能力表，v0.5.0 起系统性支持）。
                  h(
                    'div',
                    {
                      style: {
                        fontSize: 10, color: WARN, marginTop: 5, lineHeight: 1.7,
                        padding: '5px 8px', borderRadius: R_SM, background: BG_L3,
                      },
                    },
                    '💡 建议：优先选 deepseek-official / deepseek-account 渠道——',
                    h('br'),
                    '本插件对 DeepSeek 系模型适配与验证最充分，其他渠道（如 our-free-model / zcode 等）可能出现空回复或流中断，正在逐步优化中（每版公告会注明）。',
                  ),
                )
              : null,

            // 类型选择 + 执行节奏
            form.kind === 'goal' || form.kind === 'createBot'
              ? h(
                  'div',
                  { style: { marginTop: 8 } },
                  h(
                    'div',
                    {
                      style: {
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        fontSize: 11,
                        color: LABEL_2,
                      },
                    },
                    h('span', { style: { color: LABEL_3 } }, '类型'),
                    ...[
                      ['one-shot', '一次性（做完就归档）'],
                      ['standing', '常驻守护（一直守着）'],
                    ].map(([v, label]) =>
                      h(
                        'label',
                        {
                          key: v,
                          style: {
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            cursor: 'pointer',
                            color: type === v ? LABEL_1 : LABEL_2,
                          },
                        },
                        h('input', {
                          type: 'radio',
                          checked: type === v,
                          onChange: () => {
                            setType(v);
                            if (v === 'one-shot') setCadence('');
                            else if (!cadence || cadence === 'none') setCadence('0 9 * * *');
                          },
                          style: { margin: 0, cursor: 'pointer' },
                        }),
                        label,
                      ),
                    ),
                  ),

                  // ⭐ 执行节奏：改成选择器。
                  //
                  // 之前是自由文本「每 4 小时」，靠 parseCadence 猜。
                  // 猜不中就静默变成"没有节奏"——用户以为设好了，
                  // 面板却一直警告它会自己停。这种"猜"不该由用户承担。
                  // 现在直接给常用选项 + 精确时间，所见即所得。
                  type === 'standing'
                    ? h(
                    'div',
                    { style: { marginTop: 8 } },
                    h(
                      'div',
                      { style: { fontSize: 11, color: LABEL_3, marginBottom: 5 } },
                      '多久自动跑一次',
                    ),
                    h(
                      'div',
                      { style: { display: 'flex', gap: 5, flexWrap: 'wrap' } },
                      ...CADENCE_PRESETS.map((p) =>
                        h(
                          'button',
                          {
                            key: p.value,
                            type: 'button',
                            onClick: () => setCadence(p.value),
                            style: {
                              fontFamily: FONT,
                              fontSize: 11,
                              lineHeight: '18px',
                              padding: '3px 9px',
                              borderRadius: R_SM,
                              cursor: 'pointer',
                              background:
                                cadence === p.value ? BRAND : BG_L1,
                              color:
                                cadence === p.value ? LABEL_FG : LABEL_2,
                              border: `1px solid ${
                                cadence === p.value ? BRAND : BORDER_L2
                              }`,
                              transition: 'all .12s ease',
                            },
                          },
                          p.label,
                        ),
                      ),
                    ),
                    // 自定义时间（时:分）
                    cadence === 'custom'
                      ? h(
                          'div',
                          {
                            style: {
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              marginTop: 6,
                              fontSize: 11,
                              color: LABEL_2,
                            },
                          },
                          h('span', { style: { color: LABEL_3 } }, '每天'),
                          h(Input, {
                            value: customTime,
                            onChange: setCustomTime,
                            placeholder: 'HH:MM',
                          }),
                          h('span', { style: { color: LABEL_3 } }, '执行'),
                        )
                      : null,
                    h(
                      'div',
                      {
                        style: {
                          fontSize: 10,
                          marginTop: 5,
                          color: cadence ? LABEL_3 : WARN,
                        },
                      },
                      cadence
                        ? 'Bot 会按这个节奏自己醒来干活，不用你守着'
                        : '⚠️ 不选的话它不会自己跑 —— 只有你点「执行」才动一次',
                    ),
                  )
                    : h(
                        'div',
                        { style: { marginTop: 8, fontSize: 11, lineHeight: '18px', color: LABEL_3, padding: '8px 10px', border: `1px solid ${BORDER_L2}`, borderRadius: R_SM } },
                        h('b', { style: { color: LABEL_2 } }, '一次性目标 · 仅手动执行，不设周期。'),
                        ' 做到完成就等你确认归档；需要定时自动跑，请选择「常驻守护」。',
                      ),
                )
              : null,

            h(
              'div',
              {
                style: {
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 6,
                  marginTop: 10,
                },
              },
              h(Btn, { onClick: onClose, disabled: busy }, '取消'),
              h(
                Btn,
                { kind: 'primary', onClick: submit, disabled: busy },
                form.kind === 'reject' ? '驳回' : form.kind === 'goal' && form.replace === true ? '保存并替换' : '确定',
              ),
            ),
          );
        }

        /**
         * 需要二次确认的动作按钮。
         *
         * 取代 window.confirm：第一次点击进入 armed 态（按钮变红、文案变确认），
         * 3 秒内再点一次才真正执行。
         */
        function ConfirmBtn({ label, confirmLabel, icon, kind, onConfirm, disabled }) {
          const [armed, setArmed] = React.useState(false);

          React.useEffect(() => {
            if (!armed) return;
            const t = setTimeout(() => setArmed(false), 3000);
            return () => clearTimeout(t);
          }, [armed]);

          return h(
            Btn,
            {
              kind: armed ? 'danger' : kind,
              disabled,
              icon: armed ? null : icon,
              onClick: () => {
                if (armed) {
                  setArmed(false);
                  onConfirm();
                } else {
                  setArmed(true);
                }
              },
            },
            armed ? confirmLabel : label,
          );
        }

        // ---------- 预算条 ----------
        function Meter({ value, max }) {
          const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
          const color = pct > 80 ? ERR : pct > 50 ? WARN : OK;
          return h(
            'div',
            {
              style: {
                height: 4,
                width: '100%',
                borderRadius: 999,
                background: BG_L3,
                overflow: 'hidden',
                marginTop: 6,
              },
            },
            h('div', {
              style: {
                height: '100%',
                width: `${pct}%`,
                background: color,
                borderRadius: 999,
                transition: 'width .35s cubic-bezier(.4,0,.2,1)',
              },
            }),
          );
        }

        // ---------- 状态徽标 ----------
        function Badge({ children, tone = 'neutral' }) {
          const map = {
            ok: { bg: OK_TER, fg: OK },
            warn: { bg: WARN_TER, fg: WARN },
            err: { bg: 'transparent', fg: ERR },
            neutral: { bg: BG_L3, fg: LABEL_2 },
            brand: { bg: BG_L3, fg: BRAND },
          };
          const t = map[tone] || map.neutral;
          return h(
            'span',
            {
              style: {
                fontSize: 11,
                lineHeight: '16px',
                padding: '1px 7px',
                borderRadius: 999,
                background: t.bg,
                color: t.fg,
                fontFamily: FONT,
                whiteSpace: 'nowrap',
              },
            },
            children,
          );
        }
        // ============================================================
        // 设置页
        //
        // DSH 没有通用的 settings slot（官方插件都挂在对话区），
        // 所以做成面板内的一个独立视图，从头部齿轮进入。
        //
        // 分组遵循「改这个是为了什么」而不是「技术上属于哪类」：
        //   通知（什么时候打扰我）/ 模型（用啥干活）/ 预算（能花多少）
        //   目标（怎么推进）/ 高级（省钱与安全）/ 数据（清记录）
        // ============================================================

        /** 一行开关 */
        function ToggleRow({ label, hint, value, onChange }) {
          return h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '6px 0',
              },
            },
            h(
              'div',
              { style: { flex: 1, minWidth: 0 } },
              h('div', { style: { fontSize: 12, color: LABEL_1 } }, label),
              hint
                ? h(
                    'div',
                    { style: { fontSize: 10, color: LABEL_3, marginTop: 2 } },
                    hint,
                  )
                : null,
            ),
            h(
              'button',
              {
                type: 'button',
                onClick: () => onChange(!value),
                style: {
                  width: 36,
                  height: 20,
                  borderRadius: 999,
                  border: 'none',
                  cursor: 'pointer',
                  background: value ? BRAND : BORDER_L2,
                  position: 'relative',
                  flexShrink: 0,
                  transition: 'background .15s ease',
                },
                'aria-pressed': value,
              },
              h('span', {
                style: {
                  position: 'absolute',
                  top: 2,
                  left: value ? 18 : 2,
                  width: 16,
                  height: 16,
                  borderRadius: 999,
                  background: LABEL_FG,
                  transition: 'left .15s ease',
                },
              }),
            ),
          );
        }

        /** 一行数字/文本输入 */
        function FieldRow({ label, hint, value, onChange, placeholder, width }) {
          return h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '6px 0',
              },
            },
            h(
              'div',
              { style: { flex: 1, minWidth: 0 } },
              h('div', { style: { fontSize: 12, color: LABEL_1 } }, label),
              hint
                ? h(
                    'div',
                    { style: { fontSize: 10, color: LABEL_3, marginTop: 2 } },
                    hint,
                  )
                : null,
            ),
            h(
              'div',
              { style: { width: width ?? 120, flexShrink: 0 } },
              h(Input, { value, onChange, placeholder }),
            ),
          );
        }

        /**
         * 最近运行列表（设置页「最近运行」组）。
         *
         * 花费透明是硬要求：每一轮必须能回答「谁在跑、花了多少、
         * 钱花在哪」。三态展示沿用 fmtCost 的契约：
         *   exact=付费（显示金额）/ free=免费 / unknown=无价目数据。
         *
         * 两种形态（用户可切换，偏好存 localStorage）：
         *   compact = 固定高度内部滚动（约 6 条记录的高度）
         *   paged   = 分页器（每页 5 条，页面干净）
         */
        const RUNS_MODE_KEY = 'dsh-bot:runsMode';
        const RUNS_PAGE_SIZE = 5;
        // compact 形态固定高度：行高约 44px，6 行 + 边距
        const RUNS_COMPACT_HEIGHT = 6 * 44 + 8;



        // v0.4.2 Glass 修复（强化）：运行详情是 body portal，不能只靠样式表类。
        // 每次打开时按 DSH 的根主题属性选定实色色板，以内联 CSS 自定义属性钉在弹窗根上；
        // 内联优先级高于玻璃插件通过 body 继承/重映射的令牌，子组件/Badge 都可直接读取。
        // ⚠️ 必须与 30-style.js 的「浮层主题色岛」保持同一套值：CSS 供 toast/无角色浮层兜底，
        //    这里的内联变量优先级更高，负责穿透玻璃皮肤对内层 role=dialog 的重声明。
        //    除文字/表面/边框/状态色外，还包括主按钮前景、品牌色、焦点环与危险操作底色。
        const RUN_DETAIL_THEME_LIGHT = {
          '--dsw-alias-bg-layer-1': '#eef2f8', '--dsw-alias-bg-layer-2': '#f4f6fb', '--dsw-alias-bg-layer-3': '#ffffff',
          '--dsw-alias-border-l1': '#d4dce9', '--dsw-alias-border-l2': '#b6c2d5', '--dsw-alias-border-l3': '#d4dce9',
          '--dsw-alias-label-primary': '#172033', '--dsw-alias-label-secondary': '#39485f', '--dsw-alias-label-tertiary': '#56667e', '--dsw-alias-label-dimmed': '#64748b',
          '--dsw-alias-label-primary-foreground': '#ffffff',
          '--dsw-alias-brand-primary': '#3b55e6', '--dsw-alias-button-primary-fill': '#3b55e6', '--dsw-alias-button-primary-hover': '#3248cc', '--dsw-focus-ring-color': '#3b55e6',
          '--dsw-alias-state-success-primary': '#146c43', '--dsw-alias-state-success-tertiary': 'rgba(20,108,67,.13)',
          '--dsw-alias-state-warn-primary': '#8a5a00', '--dsw-alias-state-warn-tertiary': 'rgba(138,90,0,.14)',
          '--dsw-alias-state-error-primary': '#b4232c',
          '--dsw-alias-interactive-bg-hover': 'rgba(23,32,51,.07)', '--dsw-alias-interactive-bg-hover-danger': 'rgba(180,35,44,.09)',
          '--dsh-bot-danger-bg': '#b4232c', '--dsh-bot-danger-fg': '#ffffff',
        };
        const RUN_DETAIL_THEME_DARK = {
          '--dsw-alias-bg-layer-1': '#111826', '--dsw-alias-bg-layer-2': '#192233', '--dsw-alias-bg-layer-3': '#202a3d',
          '--dsw-alias-border-l1': '#37465e', '--dsw-alias-border-l2': '#4b5d7a', '--dsw-alias-border-l3': '#4b5d7a',
          '--dsw-alias-label-primary': '#f2f5fb', '--dsw-alias-label-secondary': '#d0d9e8', '--dsw-alias-label-tertiary': '#a8b6cd', '--dsw-alias-label-dimmed': '#94a3bb',
          '--dsw-alias-label-primary-foreground': '#101826',
          '--dsw-alias-brand-primary': '#8ea2ff', '--dsw-alias-button-primary-fill': '#8ea2ff', '--dsw-alias-button-primary-hover': '#a3b4ff', '--dsw-focus-ring-color': '#8ea2ff',
          '--dsw-alias-state-success-primary': '#65d994', '--dsw-alias-state-success-tertiary': 'rgba(101,217,148,.16)',
          '--dsw-alias-state-warn-primary': '#ffd166', '--dsw-alias-state-warn-tertiary': 'rgba(255,209,102,.15)',
          '--dsw-alias-state-error-primary': '#ff8a93',
          '--dsw-alias-interactive-bg-hover': 'rgba(255,255,255,.09)', '--dsw-alias-interactive-bg-hover-danger': 'rgba(255,138,147,.13)',
          '--dsh-bot-danger-bg': '#c9343d', '--dsh-bot-danger-fg': '#ffffff',
        };
        function overlayThemeVars() {
          let dark = false;
          try { dark = document.body.hasAttribute('data-ds-dark-theme') || document.documentElement.hasAttribute('data-ds-dark-theme'); } catch { /* default light */ }
          return dark ? RUN_DETAIL_THEME_DARK : RUN_DETAIL_THEME_LIGHT;
        }

        /** 单轮运行详情弹窗 */
        // ============================================================
        // v0.4.0 · 运行详情（v040-fusion 融合布局）
        //   顶部状态行 + 4 个统计块 + 产出 + 可展开工具步骤 + 目标评估。
        //   任何入口（运行历史 / 简报 / 详情页最近运行）共用同一弹窗。
        // ============================================================
        function RunDetailModal({ run, onClose, onDelete }) {
          const [confirmDel, setConfirmDel] = React.useState(false);
          const [deleting, setDeleting] = React.useState(false);
          const [delErr, setDelErr] = React.useState('');
          // v0.4.2：确认态默认焦点放在「取消」（更安全）；Esc 先取消确认，再按一次才关闭弹窗。
          const cancelRef = React.useRef(null);
          const confirmRef = React.useRef(false);
          confirmRef.current = confirmDel;
          React.useEffect(() => {
            const onKey = (e) => {
              if (e.key !== 'Escape') return;
              if (confirmRef.current) { setConfirmDel(false); setDelErr(''); } else { onClose(); }
            };
            document.addEventListener('keydown', onKey);
            return () => document.removeEventListener('keydown', onKey);
          }, [onClose]);
          React.useEffect(() => { if (confirmDel) { try { cancelRef.current?.focus(); } catch { /* ignore */ } } }, [confirmDel]);
          const cancelConfirm = () => { if (deleting) return; setConfirmDel(false); setDelErr(''); };
          const u = run.usage ?? {};
          const tokenRows = [
            ['输入', u.inputTokens],
            ['输出', u.outputTokens],
            ['缓存命中', u.cacheHitTokens],
            ['缓存未命中', u.cacheMissTokens],
            ['思考', u.reasoningTokens],
          ];
          const totalTokens = tokenRows.reduce((s, [, v]) => s + (Number(v) || 0), 0);
          const nfmt = (n) => String(Number(n) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
          const costLabel = fmtCost(u);
          const costTone = u.costKind === 'free' ? OK : u.costKind === 'unknown' ? WARN : LABEL_1;
          const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('zh-CN', { hour12: false }) : '—');
          const stepList = Array.isArray(run.steps) ? run.steps : [];
          const toolStepCount = stepList.filter((s) => s.kind === 'tool').length || (run.toolSteps?.length ?? 0);
          const durMs = (() => {
            const a = Date.parse(run.startedAt);
            const b = Date.parse(run.endedAt);
            if (Number.isFinite(a) && Number.isFinite(b) && b >= a) return b - a;
            return stepList.reduce((s, x) => s + (Number(x.durationMs) || 0), 0);
          })();
          const durText = durMs >= 1000 ? (durMs / 1000).toFixed(1) + ' 秒' : durMs + ' ms';
          const llmOutput = (() => {
            if (typeof run.outputPreview === 'string' && run.outputPreview) return run.outputPreview;
            for (let i = stepList.length - 1; i >= 0; i--) {
              const s = stepList[i];
              if (s?.kind === 'llm' && typeof s.result?.output === 'string') return s.result.output;
            }
            return '';
          })();
          const assessment = run.goalAssessment;
          const title = '运行详情 · ' + (run.botName ?? '本轮');
          const statusTone = run.status === 'success' ? 'ok' : run.status === 'failed' ? 'err' : run.status === 'budget_exceeded' ? 'err' : 'warn';

          const exportMd = () => {
            const lines = [
              '# ' + title,
              '',
              '- 运行 ID：' + run.id,
              '- 时间：' + fmtTime(run.startedAt) + ' → ' + fmtTime(run.endedAt) + '（' + durText + '）',
              '- 状态：' + statusText(run.status) + (run.dryRun ? '（演习）' : '（真实执行）'),
              '- 触发：' + cTriggerText(run.trigger),
              '- 花费：' + costLabel + (u.costKind === 'unknown' ? '（限额不生效）' : ''),
              '- token：输入 ' + nfmt(u.inputTokens) + ' · 输出 ' + nfmt(u.outputTokens) + ' · 合计 ' + nfmt(totalTokens),
              run.snapshotId ? '- 执行前快照：' + run.snapshotId : null,
              '',
              '## 运行输出',
              '',
              llmOutput || '（无文本输出）',
              '',
              '## 工具调用',
              '',
              ...((run.toolSteps ?? []).map((t) => '- ' + t.name + '（' + (t.durationMs ?? 0) + 'ms）' + (t.blocked ? ' [被拦截]' : '') + (t.error ? ' ' + (t.error.message ?? '') : ''))),
              '',
              '## 目标评估',
              '',
              assessment ? (assessment.note || '—') + (assessment.nextStep ? '\n下一步：' + assessment.nextStep : '') : '（无）',
              '',
              '## 演习预览',
              '',
              ...((run.dryRunPreviews ?? []).length
                ? (run.dryRunPreviews ?? []).map((pv) => '- ' + pv.tool + '（' + pv.effect + '）' + (pv.target ? ' ' + pv.target : '') + (pv.note ? '\n  ' + pv.note : ''))
                : ['（无）']),
            ].filter((x) => x !== null);
            const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'run-' + run.id + '.md';
            document.body.appendChild(a); a.click();
            setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
          };

          const stat = (k, v, sub) => h(
            'div',
            { style: { minWidth: 0, padding: '9px 11px', border: `1px solid ${BORDER_L1}`, borderRadius: R_SM, background: BG_L2 || BG_L3 } },
            h('div', { style: { fontSize: 10, color: LABEL_3 } }, k),
            h('div', { style: { fontSize: 15, fontWeight: 600, color: LABEL_1, lineHeight: 1.4, overflowWrap: 'anywhere' } }, v),
            sub ? h('div', { style: { fontSize: 10, color: LABEL_3 } }, sub) : null,
          );

          const toolRow = (t, i) => {
            const cua = t.name === 'cua' || t.name === 'cua_run_code';
            const fallbackUsed = !!(t.args && t.args.modelFallbackUsed === true);
            // P1：原始 /bot run 的工具 result 是 string，aggregate 给的是 resultPreview；
            // 两种入口都能展开看到 args 与结果，不再只显示「没有记录额外错误」。
            let rawResult = '';
            if (!cua) {
              if (typeof t.resultPreview === 'string') rawResult = t.resultPreview;
              else if (typeof t.result === 'string') rawResult = t.result;
              else if (typeof t.result?.output === 'string') rawResult = t.result.output;
              else if (t.result !== undefined) { try { rawResult = JSON.stringify(t.result, null, 2); } catch { rawResult = String(t.result); } }
            }
            const resultLen = typeof t.resultLength === 'number' ? t.resultLength : rawResult.length;
            const resultClip = rawResult.length > 4000 ? rawResult.slice(0, 4000) : rawResult;
            let argsText = '';
            if (!cua && t.args !== undefined) { try { argsText = JSON.stringify(t.args, null, 2); } catch { argsText = String(t.args); } }
            if (argsText === '{}') argsText = '';
            const hasDetail = !!(t.blocked?.reason || t.error || cua || resultClip || argsText);
            return h(
              'details',
              { key: i, style: { marginTop: 6, border: `1px solid ${BORDER_L1}`, borderRadius: R_SM, background: BG_L3 } },
              h(
                'summary',
                { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', cursor: 'pointer', listStyle: 'none', fontSize: 11, color: LABEL_1 } },
                h('span', { style: { color: LABEL_3, flexShrink: 0, width: 56 } }, nfmt(t.durationMs) + 'ms'),
                h('span', { style: { fontFamily: 'ui-monospace, monospace' } }, t.name),
                fallbackUsed ? h(Badge, { tone: 'brand' }, '备用模型接管') : null,
                t.blocked ? h(Badge, { tone: 'warn' }, '策略/演习拦截') : null,
                t.error ? h(Badge, { tone: 'err' }, t.error.code || '错误') : null,
                cua ? h(Badge, { tone: 'warn' }, '外部操作 · 不可回滚') : null,
                h('span', { style: { marginLeft: 'auto', color: LABEL_3 } }, '详情'),
              ),
              h(
                'div',
                { style: { padding: '6px 10px 8px', borderTop: `1px solid ${BORDER_L1}` } },
                fallbackUsed ? h('div', { style: { fontSize: 11, color: LABEL_1, lineHeight: 1.7, marginBottom: 4 } }, '主模型 ' + String(t.args?.modelFallbackFrom || '') + ' 运行中 ' + String(t.args?.modelFallbackReason || 'INTERNAL') + '；同模型重试后改由备用模型 ' + String(t.args?.modelFallbackTo || '') + ' 重试一次并接管。费用按两次实际调用合并。') : null,
                t.blocked?.reason ? h('div', { style: { fontSize: 11, color: WARN, whiteSpace: 'pre-wrap', lineHeight: 1.6 } }, t.blocked.reason) : null,
                t.error ? h('div', { style: { fontSize: 11, color: ERR, whiteSpace: 'pre-wrap', lineHeight: 1.6 } }, (t.error.code ? t.error.code + ': ' : '') + (t.error.message ?? '')) : null,
                cua ? h('div', { style: { fontSize: 11, color: WARN, lineHeight: 1.7, marginTop: 2 } }, '电脑操作在 Bot 工作区之外；工作区快照不能回滚它。审计只保留脱敏的方法 / 应用 / 结果码。') : null,
                argsText ? h('div', { style: { marginTop: 6 } },
                  h('div', { style: { fontSize: 10, color: LABEL_3, marginBottom: 3 } }, '调用参数'),
                  h('pre', { style: { margin: 0, padding: 8, borderRadius: R_SM, background: BG_L2 || BG_L3, border: `1px solid ${BORDER_L1}`, color: LABEL_2, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 11, lineHeight: 1.65, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 160, overflow: 'auto' } }, argsText),
                ) : null,
                resultClip ? h('div', { style: { marginTop: 6 } },
                  h('div', { style: { fontSize: 10, color: LABEL_3, marginBottom: 3 } }, '结果预览 · ' + nfmt(resultLen) + ' 字' + (resultLen > resultClip.length ? '（已截断，最多展示 4000 字）' : '')),
                  h('pre', { style: { margin: 0, padding: 8, borderRadius: R_SM, background: BG_L2 || BG_L3, border: `1px solid ${BORDER_L1}`, color: LABEL_2, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 11, lineHeight: 1.65, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 200, overflow: 'auto' } }, resultClip + (resultLen > resultClip.length ? '\n…（已截断）' : '')),
                ) : null,
                !hasDetail ? h('div', { style: { fontSize: 11, color: LABEL_3 } }, '本轮没有记录参数或结果预览。') : null,
              ),
            );
          };

          const section = (titleText, sub, body) => h(
            'div',
            { style: { marginTop: 14, paddingTop: 12, borderTop: `1px solid ${BORDER_L1}` } },
            h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 } },
              h('div', { style: { fontSize: 12, fontWeight: 600, color: LABEL_2 } }, titleText),
              sub ? h('div', { style: { fontSize: 10, color: LABEL_3 } }, sub) : null,
            ),
            body,
          );

          return h(
            'div',
            {
              onClick: (e) => { if (e.target !== e.currentTarget) return; if (confirmRef.current) cancelConfirm(); else onClose(); },
              className: NS + '-c-run-detail',
              style: {
                ...overlayThemeVars(),
                position: 'fixed', inset: 0, zIndex: 10000,
                background: 'rgba(0,0,0,.45)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: FONT, padding: 24, boxSizing: 'border-box',
              },
            },
            h(
              'div',
              {
                onClick: (e) => e.stopPropagation(),
                role: 'dialog',
                'aria-modal': 'true',
                style: {
                  ...overlayThemeVars(),
                  width: 'min(900px, 100%)', maxHeight: '88vh', display: 'flex', flexDirection: 'column',
                  background: BG_L3, borderRadius: R_LG, boxShadow: SHADOW, overflow: 'hidden',
                },
              },
              // 头部
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderBottom: `1px solid ${BORDER_L1}`, flex: 'none' } },
                h('div', { style: { fontSize: 14, fontWeight: 600, color: LABEL_1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, title),
                h('span', { style: { fontSize: 11, color: LABEL_3, fontFamily: 'ui-monospace, monospace' } }, '#' + run.id),
                h(Badge, { tone: run.dryRun ? 'brand' : 'neutral' }, run.dryRun ? '演习' : '真实执行'),
                h('button', {
                  onClick: onClose, type: 'button',
                  style: { marginLeft: 'auto', border: 'none', background: 'transparent', cursor: 'pointer', color: LABEL_2, fontSize: 14 },
                  'aria-label': '关闭',
                }, '✕'),
              ),
              // 滚动体
              h(
                'div',
                { style: { padding: '14px 16px', overflowY: 'auto', flex: '1 1 auto', minHeight: 0 } },
                h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
                  h(Badge, { tone: statusTone }, statusText(run.status)),
                  h('span', { style: { fontSize: 12, color: LABEL_2 } }, cWhen(run.startedAt) + ' · ' + cTriggerText(run.trigger)),
                  h('span', { style: { marginLeft: 'auto', fontSize: 12, color: LABEL_3 } }, stepList.length + ' 步 · ' + toolStepCount + ' 次工具调用'),
                ),
                h(
                  'div',
                  { style: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 8, marginTop: 10 } },
                  stat('耗时', durText),
                  stat('花费', costLabel, u.costKind === 'unknown' ? '费用未知 · 限额不生效' : u.costKind === 'free' ? '免费渠道' : '按 token 计价'),
                  stat('输入 / 输出', nfmt(u.inputTokens) + ' / ' + nfmt(u.outputTokens)),
                  stat('token 总量', nfmt(totalTokens), '含缓存与思考'),
                ),
                run.snapshotId ? h('div', { style: { fontSize: 11, color: LABEL_3, marginTop: 8 } }, '执行前快照：' + run.snapshotId) : null,
                run.modelFallback ? h('div', { style: { fontSize: 11, color: WARN, padding: '6px 8px', borderRadius: R_SM, background: BG_L3, marginTop: 8 } }, '⚠ ' + run.modelFallback) : null,
                run.modelSwitch ? h('div', { style: { fontSize: 11, color: WARN, padding: '6px 8px', borderRadius: R_SM, background: BG_L3, marginTop: 8 } }, '⚠ ' + run.modelSwitch) : null,
                stepList.some((x) => x.args && x.args.modelFallbackUsed === true) ? h('div', { style: { fontSize: 11, color: WARN, padding: '6px 8px', borderRadius: R_SM, background: BG_L3, marginTop: 8 } }, '⚠ 主模型运行中失败，已由备用模型接管一次；这是真实调用，费用按各自模型合并。') : null,
                run.error ? h('div', { style: { fontSize: 11, color: ERR, padding: '6px 8px', borderRadius: R_SM, background: BG_L3, marginTop: 8 } }, run.error.code + ': ' + run.error.message) : null,

                // A2 演习预览
                (() => {
                  const previews = Array.isArray(run.dryRunPreviews) ? run.dryRunPreviews : [];
                  if (!previews.length) return null;
                  return section('演习预览', previews.length + ' 项被拦截的副作用', h('div', null,
                    ...previews.slice(0, 10).map((pv, i) => h('div', { key: i, style: { marginTop: i ? 8 : 0 } },
                      h('div', { style: { display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 11, color: LABEL_1, flexWrap: 'wrap' } },
                        h('span', { style: { fontFamily: 'ui-monospace, monospace' } }, pv.tool),
                        h(Badge, { tone: pv.effect === 'external' ? 'warn' : 'neutral' }, pv.effect === 'external' ? '外部副作用' : pv.effect === 'local' ? '本地写' : '只读'),
                        pv.target ? h('span', { style: { fontSize: 10, color: LABEL_3, wordBreak: 'break-all' } }, pv.target) : null,
                      ),
                      pv.diff ? h('pre', {
                        style: { margin: '6px 0 0', padding: 8, borderRadius: R_SM, background: BG_L3, fontSize: 11, lineHeight: 1.65, maxHeight: 180, overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
                      }, ...pv.diff.split('\n').map((line, li) => h('div', {
                        key: li,
                        style: {
                          color: line.startsWith('+') ? OK : line.startsWith('-') ? ERR : LABEL_1,
                          background: line.startsWith('+') ? 'color-mix(in srgb, ' + OK + ' 10%, transparent)' : line.startsWith('-') ? 'color-mix(in srgb, ' + ERR + ' 10%, transparent)' : 'transparent',
                        },
                      }, line || ' '))) : null,
                      pv.note ? h('div', { style: { fontSize: 10, color: WARN, marginTop: 4, lineHeight: 1.6 } }, pv.note) : null,
                      pv.truncated ? h('div', { style: { fontSize: 10, color: LABEL_3, marginTop: 2 } }, '已截断（最多 2000 字符）') : null,
                    )),
                      h('div', { style: { fontSize: 10, color: LABEL_3, marginTop: 6 } }, '演习没有执行这些工具；真实执行前仍会按既有策略与确认闸门。'),
                  ));
                })(),

                // 产出
                section('本轮产出', (llmOutput.length ? llmOutput.length.toLocaleString() + ' 字' : '无文本'), h('div', null,
                  h('div', { style: { display: 'flex', gap: 8, marginBottom: 4 } },
                    h('button', {
                      type: 'button', onClick: () => { try { navigator.clipboard.writeText(llmOutput); } catch {} },
                      style: { border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 10, color: BRAND, textDecoration: 'underline', padding: 0 },
                    }, '复制全文'),
                  ),
                  h('pre', {
                    style: { margin: 0, fontSize: 11, color: LABEL_1, padding: 8, borderRadius: R_SM, background: BG_L3, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', maxHeight: 260, overflow: 'auto', lineHeight: 1.6 },
                  }, llmOutput || '（无文本输出——若本轮产出为文件，见运行归档或工具详情）'),
                )),

                // 工具调用
                section('工具调用', toolStepCount + ' 次', h('div', null,
                  (run.toolSteps?.length
                    ? run.toolSteps.map(toolRow)
                    : (stepList.filter((s) => s.kind === 'tool').length
                      ? stepList.filter((s) => s.kind === 'tool').map(toolRow)
                      : h('div', { style: { fontSize: 11, color: LABEL_3 } }, '本轮没有工具调用。'))),
                )),

                // 目标评估
                section('目标评估', '对当前目标的影响', h('div', null,
                  h('div', { style: { fontSize: 12, lineHeight: 1.7, color: LABEL_1, whiteSpace: 'pre-wrap' } }, assessment?.note || '（本轮没有留下评估说明）'),
                  assessment?.nextStep ? h('div', { style: { fontSize: 11, lineHeight: 1.7, color: LABEL_3, marginTop: 6 } }, '下一步：' + assessment.nextStep) : null,
                  assessment?.needsHuman ? h('div', { style: { fontSize: 11, color: WARN, marginTop: 6 } }, '⭐ 这轮认为需要你介入（提醒类不阻塞巡检）') : null,
                )),
              ),
              // 底部
              // v0.4.2：确认态不再挤在单行 flex 里。页脚分两行：第一行操作（导出 / 删除 / 关闭），
              // 第二行仅在确认态出现，放完整说明 + 取消（默认焦点）+ 实色危险「确认删除」。
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 16px 12px', borderTop: `1px solid ${BORDER_L1}`, flex: 'none', background: BG_L2 || BG_L3 } },
                h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', rowGap: 8 } },
                h('button', {
                  type: 'button', onClick: exportMd,
                  style: { display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 10px', borderRadius: R_SM, border: `1px solid ${BORDER_L2}`, background: 'transparent', color: LABEL_1, cursor: 'pointer', fontSize: 12, fontFamily: FONT, flexShrink: 0 },
                }, '导出这条 .md'),
                h('span', { style: { fontSize: 10, color: LABEL_3, flex: '0 1 auto', minWidth: 0, lineHeight: '16px' } }, '含全文输出、工具调用、演习预览与目标评估'),
                onDelete && !confirmDel
                  ? h('button', {
                      type: 'button',
                      onClick: () => { setConfirmDel(true); setDelErr(''); },
                      style: { display: 'inline-flex', alignItems: 'center', height: 28, padding: '0 8px', borderRadius: R_SM, border: 'none', background: 'transparent', color: ERR, cursor: 'pointer', fontSize: 12, fontFamily: FONT, flexShrink: 0, whiteSpace: 'nowrap' },
                      'aria-label': '删除这条运行记录',
                    }, '删除这条记录')
                  : null,
                h('span', { style: { flex: '1 1 auto' } }),
                h('button', {
                  type: 'button', onClick: onClose,
                  style: { height: 28, padding: '0 12px', borderRadius: R_SM, border: 'none', background: 'var(--dsw-alias-button-primary-fill, ' + BRAND + ')', color: 'var(--dsw-alias-label-primary-foreground, #fff)', cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: FONT, flexShrink: 0, whiteSpace: 'nowrap' },
                }, '关闭'),
                ),
                confirmDel
                  ? h(
                      'div',
                      { role: 'alertdialog', 'aria-label': '确认删除运行记录', style: { display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: R_SM, border: `1px solid color-mix(in srgb, ${ERR} 38%, transparent)`, background: 'color-mix(in srgb, ' + ERR + ' 8%, transparent)' } },
                      h('div', { style: { fontSize: 12, fontWeight: 600, color: LABEL_1, lineHeight: '18px' } }, '删除这条运行记录？'),
                      h('div', { style: { fontSize: 11, lineHeight: '17px', color: LABEL_2 } }, '只删除历史记录，不可恢复；不会撤销工作区快照、记忆、目标进度或电脑操作；该条不再计入今日 / 本月已记录花费与简报统计（供应商账单不变）。'),
                      h(
                        'div',
                        { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' } },
                        delErr ? h('span', { style: { fontSize: 11, color: ERR, flex: '1 1 160px', lineHeight: '16px' } }, '删除失败：' + delErr + '（记录仍在，可重试）') : h('span', { style: { flex: '1 1 auto' } }),
                        h('button', {
                          type: 'button', ref: cancelRef, disabled: deleting, onClick: cancelConfirm,
                          style: { height: 28, padding: '0 12px', borderRadius: R_SM, border: `1px solid ${BORDER_L2}`, background: 'var(--dsw-alias-bg-layer-3, #fff)', color: LABEL_1, cursor: deleting ? 'not-allowed' : 'pointer', fontSize: 12, fontFamily: FONT, flexShrink: 0, whiteSpace: 'nowrap' },
                        }, '取消'),
                        h('button', {
                          type: 'button', disabled: deleting,
                          onClick: async () => {
                            setDelErr(''); setDeleting(true);
                            try {
                              const res = await onDelete(run);
                              if (res && res.error) { setDelErr(String(res.error)); return; }
                              onClose();
                            } catch (e) { setDelErr(String(e?.message ?? e)); }
                            finally { setDeleting(false); }
                          },
                          style: { height: 28, padding: '0 12px', borderRadius: R_SM, border: '1px solid transparent', background: 'var(--dsh-bot-danger-bg, #b4232c)', color: 'var(--dsh-bot-danger-fg, #ffffff)', cursor: deleting ? 'not-allowed' : 'pointer', fontSize: 12, fontWeight: 600, opacity: deleting ? .65 : 1, fontFamily: FONT, flexShrink: 0, whiteSpace: 'nowrap' },
                          'aria-label': '确认删除这条运行记录',
                        }, deleting ? '删除中…' : '确认删除'),
                      ),
                    )
                  : null,
              ),
            ),
          );
        }




        //
        // 核心洞察：用户说"挤成一坨，不可阅览"，本质不是排版问题，
        // 而是**该显示的和不该显示的都在显示**。
        //
        // 所以这里换个思路：不再"有什么数据画什么"，
        // 而是先判断 Bot 现在处于什么状态，只画那个状态需要的东西。
        //
        //   ┌─────────────┬──────────────────────────────┐
        //   │ Bot 状态     │ 需要显示                      │
        //   ├─────────────┼──────────────────────────────┤
        //   │ 没有目标     │ 一行提示 + [设目标]           │
        //   │ 待你确认     │ 目标 + 确认/驳回（大按钮）     │
        //   │ 卡住了       │ 目标 + 原因 + 怎么处理         │
        //   │ 上次失败     │ 目标 + 失败原因 + [看看]       │
        //   │ 正常         │ 目标 + 一行最近结果            │
        //   │ 空闲         │ 目标 + "一切都好"             │
        //   └─────────────┴──────────────────────────────┘
        //
        // 其余内容（记忆、例行、模型、预算、快照）收进「更多」。
        // ============================================================
// ============================================================
// v0.3.9 刀1：旧 dock 完整面板已删除（能力归属 0.3.8 控制台，见 PLAN-v0.3.9）。
// 本分片只保留侧边栏图标；新的快捷条在 85-dockbar.js。
// ============================================================

        /** 侧边栏图标（只画字形，颜色跟随 currentColor） */
        function BotSidebarIcon({ size = 16 }) {
          return h(
            'svg',
            { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
            h('rect', { x: 4, y: 6.5, width: 16, height: 12, rx: 3, stroke: 'currentColor', strokeWidth: 1.6 }),
            h('circle', { cx: 9, cy: 12.5, r: 1.4, fill: 'currentColor' }),
            h('circle', { cx: 15, cy: 12.5, r: 1.4, fill: 'currentColor' }),
            h('path', { d: 'M12 6.5V4', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
          );
        }

        // ============================================================
        // v0.3.9 dock 快捷条（刀1）
        //
        // 旧 BotDock 完整面板已删除（能力归属 0.3.8 控制台，见 PLAN-v0.3.9.md）。
        // 现在对话输入框上方只有一条快捷条：
        //   [Bot 切换] [状态] [今日花费·当前Bot] —— [模型快切] [执行] [管理中心] [收起]
        // 决策（2026-11-20）：
        //   · 会话未关联 Bot → chip 显示「未关联」，点开菜单选择即关联（记 localStorage）
        //   · 花费只显示当前 Bot，全队合计在控制台
        //   · 收起 = 一行胶囊（Bot 名 + 状态点 + 模型 pill + 展开）
        //   · 模型快切 pill 两击换模型；完整编辑在详情页配置卡
        // ============================================================

        const DOCK_COLLAPSE_KEY = NS + ':dockCollapsed';
        const DOCK_BOT_KEY = NS + ':dockBotId';

        /** localStorage 安全读写 */
        const dockLs = {
          get(k) { try { return localStorage.getItem(k); } catch { return null; } },
          set(k, v) { try { localStorage.setItem(k, v); } catch {} },
        };

        /** 状态点样式（成功/失败/部分/运行中/从未） */
        function dockStatOf(bot, running, runningDry = true) {
          if (running) return { cls: NS + '-db-stat run', label: runningDry ? '演习中' : '真跑中' };
          if (!bot) return { cls: NS + '-db-stat idle', label: '未关联' };
          const s = bot.lastRunStatus;
          if (!s) return { cls: NS + '-db-stat idle', label: '从未运行' };
          if (s === 'success') return { cls: NS + '-db-stat ok', label: '成功 · ' + fmtAgo(bot.lastRunAt) };
          if (s === 'failed') return { cls: NS + '-db-stat err', label: '失败 · ' + fmtAgo(bot.lastRunAt) };
          if (s === 'partial') return { cls: NS + '-db-stat err', label: '部分 · ' + fmtAgo(bot.lastRunAt) };
          return { cls: NS + '-db-stat', label: statusText(s) + ' · ' + fmtAgo(bot.lastRunAt) };
        }

        /** 机器人形小图标（复用侧边栏字形） */
        /** SVG 雪佛龙（下拉 / 上收），不再用字符 ▾ ⌃（不同字体下渲染丑陋） */
        function ChevDown({ size = 10 }) {
          return h('svg', { width: size, height: size, viewBox: '0 0 12 12', fill: 'none', 'aria-hidden': 'true' },
            h('path', { d: 'M2.5 4.5L6 8l3.5-3.5', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }));
        }
        function ChevUp({ size = 10 }) {
          return h('svg', { width: size, height: size, viewBox: '0 0 12 12', fill: 'none', 'aria-hidden': 'true' },
            h('path', { d: 'M2.5 7.5L6 4l3.5 3.5', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }));
        }

        function DockBotMark() {
          return h('span', { className: 'mark' }, h(BotSidebarIcon, { size: 10 }));
        }

        /** toast：短暂提示后消失（旧宿主没有 selectPanel 时的降级引导） */
        function DockToast({ text }) {
          if (!text) return null; // 空 toast 不渲染（否则输入框上方会多出一个无意义的小方块）
          return portal(h('div', { className: NS + '-db-toast' }, text));
        }

        /**
         * 打开管理中心。优先 ctx.layout.selectPanel('dsh-bot')（rc.5）；
         * 失败（旧宿主 / 未注册）→ toast 引导走侧边栏图标。
         */
        function openConsole(ctx) {
          try {
            if (ctx?.layout && typeof ctx.layout.selectPanel === 'function') {
              ctx.layout.selectPanel('dsh-bot');
              return true;
            }
          } catch (e) {
            report('select-panel-error', String(e?.message ?? e));
          }
          return false;
        }

        /**
         * DockBar —— 快捷条本体。
         * 数据源：/overview（Bot 列表 + 状态 + 今日花费，10s 轮询 + 可见性感知）。
         */
        /**
         * 模型快切菜单：provider 列表 → 模型列表，两击完成切换。
         */
        /**
         * 模型快切菜单：provider 列表 → 模型列表，两击完成切换。
         * 布局：head（固定）/ list（滚动）/ foot（固定）—— provider 有 14 个时也不会顶出屏幕。
         */
        function ModelMenu({ shown, models, pickProvider, setPickProvider, setModel, openConsoleSafe }) {
          const modelsFor = (pickProvider
            ? ((models ?? []).find((x) => x && x.provider === pickProvider)?.models ?? [])
            : []);
          const providerList = (models ?? []).filter((x) => x && typeof x.provider === 'string');
          return h('div', { className: NS + '-db-pop right' },
            h('div', { className: 'head' },
              !pickProvider
                ? '切换到哪个 provider？（' + providerList.length + '）'
                : pickProvider + ' · ' + modelsFor.length + ' 个模型',
            ),
            h('div', { className: 'list' },
              !pickProvider
                ? providerList.map((x) =>
                    h('button',
                      {
                        key: x.provider,
                        className: 'item' + (x.provider === shown.model?.provider ? ' active' : ''),
                        onClick: () => setPickProvider(x.provider),
                      },
                      h('span', { className: 'nm' }, x.provider),
                      h('span', { className: 'meta' }, ((x.models ?? []).length) + ' 个'),
                      h('span', { className: 'chev' }, h(ChevDown, { size: 9 })),
                    ),
                  )
                : [
                    ...modelsFor.map((m) =>
                      h('button',
                        {
                          key: m,
                          className: 'item' + (m === shown.model?.model && pickProvider === shown.model?.provider ? ' active' : ''),
                          onClick: () => void setModel(pickProvider, m),
                        },
                        h('span', { className: 'nm' }, m),
                        m === shown.model?.model && pickProvider === shown.model?.provider
                          ? h('span', { className: 'meta' }, '当前')
                          : null,
                      ),
                    ),
                    modelsFor.length === 0
                      ? h('div', { className: 'desc' }, '这个 provider 没有返回模型列表，可在详情页手动填写。')
                      : null,
                    h('button', { className: 'item back', onClick: () => setPickProvider(null) },
                      h('span', { className: 'nm' }, '← 返回 provider'),
                    ),
                  ],
            ),
            h('div', { className: 'foot' },
              h('button', { className: 'mi', onClick: openConsoleSafe }, '完整编辑在详情页 →'),
            ),
          );
        }

        function DockBar({ ctx, onOpenConsole }) {
          const [bots, setBots] = React.useState(null); // null = 加载中
          const [menuOpen, setMenuOpen] = React.useState(false);
          const [runPop, setRunPop] = React.useState(false);
          const [modelPop, setModelPop] = React.useState(false);
          const [models, setModels] = React.useState(null);
          const [busy, setBusy] = React.useState(false);
          const [runningBot, setRunningBot] = React.useState(null); // 正在演习/真跑的 botId
          const [toast, setToast] = React.useState('');
          const [collapsed, setCollapsed] = React.useState(() => dockLs.get(DOCK_COLLAPSE_KEY) === '1');
          const [assocId, setAssocId] = React.useState(() => dockLs.get(DOCK_BOT_KEY) || '');
          const rootRef = React.useRef(null);

          // 点击空白处关闭弹层
          React.useEffect(() => {
            if (!menuOpen && !runPop && !modelPop) return undefined;
            const close = (e) => {
              if (rootRef.current && !rootRef.current.contains(e.target)) {
                setMenuOpen(false); setRunPop(false); setModelPop(false);
              }
            };
            document.addEventListener('mousedown', close);
            return () => document.removeEventListener('mousedown', close);
          }, [menuOpen, runPop, modelPop]);

          // 轮询 overview（10s）；页面隐藏时不拉
          React.useEffect(() => {
            let stop = false;
            let timer = null;
            const tick = async () => {
              if (stop || document.hidden) return;
              try {
                const r = await fetch('/_dsh-bot/overview', { headers: { accept: 'application/json' } });
                const j = await r.json();
                if (!stop && j?.ok) setBots(Array.isArray(j.value?.bots) ? j.value.bots : []);
              } catch { /* 下轮再试 */ }
            };
            void tick();
            timer = setInterval(tick, 10_000);
            return () => { stop = true; if (timer) clearInterval(timer); };
          }, []);

          // 执行后的运行状态跟踪：30s 内每 2s 查最近一轮
          React.useEffect(() => {
            if (!runningBot) return undefined;
            const t0 = Date.now();
            const timer = setInterval(async () => {
              try {
                const r = await fetch('/_dsh-bot/runs/list?botId=' + encodeURIComponent(runningBot) + '&limit=1', { headers: { accept: 'application/json' } });
                const j = await r.json();
                const run = j?.value?.runs?.[0];
                const started = run && Date.parse(run.startedAt || '') > t0 - 2000;
                const done = run && run.status && run.status !== 'running' && started && Date.parse(run.endedAt || '') > t0;
                if (done) {
                  setRunningBot(null);
                  setToast((run.status === 'success' ? '演习完成' : statusText(run.status)) + ' · 详情见运行记录');
                  setTimeout(() => setToast(''), 4000);
                } else if (Date.now() - t0 > 120_000) {
                  setRunningBot(null);
                  setToast('仍在运行，可去运行记录查看进度');
                  setTimeout(() => setToast(''), 4000);
                }
              } catch { /* 下轮再试 */ }
            }, 2000);
            return () => clearInterval(timer);
          }, [runningBot]);

          // ⚠️ 防御：overview 异常时 bots 里可能出现 null/非对象条目，任何一次 map 抛错都会让整条快捷条崩掉
          const list = (Array.isArray(bots) ? bots : []).filter((b) => b && typeof b === 'object');
          const assoc = list.find((b) => b.id === assocId) || null;
          const shown = assoc || list[0] || null;

          /** 关联 Bot（或切换） */
          const pickBot = (b) => {
            setAssocId(b.id);
            dockLs.set(DOCK_BOT_KEY, b.id);
            setMenuOpen(false);
          };

          /** 执行（dryRun 默认 true） */
          const doRun = async (dryRun) => {
            if (!shown || busy) return;
            setBusy(true);
            setRunPop(false);
            try {
              const r = await fetch('/_dsh-bot/run', {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-dsh-bot': '1' },
                // confirm: true —— 用户已在上一步的确认浮层里显式点过（演习同样需要，
                // 这是 /run 路由的既有安全设计：任何执行都必须带显式确认）
                body: JSON.stringify({ botId: shown.id, dryRun, confirm: true }),
              });
              const j = await r.json();
              if (j?.ok) {
                setRunningDry(dryRun);
                setRunningBot(shown.id);
                setToast(dryRun ? '演习已启动' : '真实执行已启动');
              } else {
                setToast('启动失败：' + (j?.message || '未知错误'));
              }
            } catch (e) {
              setToast('启动失败：' + String(e?.message ?? e));
            } finally {
              setBusy(false);
              setTimeout(() => setToast(''), 4000);
            }
          };

          /** 拉模型列表（首次展开模型菜单） */
          const ensureModels = async () => {
            if (models) return;
            try {
              const r = await fetch('/_dsh-bot/models', { headers: { accept: 'application/json' } });
              const j = await r.json();
              if (j?.ok) setModels(j.value?.available ?? []);
            } catch { setModels([]); }
          };

          /** 两击换模型：选 provider → 选 model → POST /bot/model */
          const [pickProvider, setPickProvider] = React.useState(null);
          /** 当前这一轮是演习还是真跑（状态条文案要区分，否则用户以为演习在跑） */
          const [runningDry, setRunningDry] = React.useState(true);
          const setModel = async (provider, model) => {
            if (!shown) return;
            setModelPop(false); setPickProvider(null);
            try {
              const r = await fetch('/_dsh-bot/bot/model', {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-dsh-bot': '1' },
                body: JSON.stringify({ botId: shown.id, provider, model }),
              });
              const j = await r.json();
              setToast(j?.ok ? '模型已切到 ' + provider + ' / ' + model : '切换失败：' + (j?.message || '?'));
              // 刷新列表（overview 里的 model 字段）
              try {
                const r2 = await fetch('/_dsh-bot/overview', { headers: { accept: 'application/json' } });
                const j2 = await r2.json();
                if (j2?.ok) setBots(Array.isArray(j2.value?.bots) ? j2.value.bots : []);
              } catch {}
            } catch (e) {
              setToast('切换失败：' + String(e?.message ?? e));
            }
            setTimeout(() => setToast(''), 4000);
          };

          const toggleCollapse = () => {
            setCollapsed((prev) => {
              dockLs.set(DOCK_COLLAPSE_KEY, prev ? '0' : '1');
              return !prev;
            });
          };

          const openConsoleSafe = () => {
            if (!onOpenConsole()) setToast('请在左侧边栏点 dsh-bot 图标打开管理中心');
            setTimeout(() => setToast(''), 4000);
          };

          // ============================================================
          const stat = dockStatOf(shown, !!runningBot, runningDry);
          const running = runningBot != null;

          // 渲染：收起态与展开态共用同一套弹层，只有行内容不同。
          // 每个控件各司其职（不再"全部跳管理中心"）：
          //   Bot chip  → Bot 切换菜单
          //   状态 chip → 管理中心（看最近运行）
          //   模型 pill → 模型快切菜单
          //   箭头      → 收起 / 展开
          // ============================================================
          const toastEl = toast ? portal(h('div', { className: NS + '-db-toast' }, toast)) : null;

          const botMenuEl = menuOpen
            ? h('div', { className: NS + '-db-pop', style: { left: 0 } },
                h('div', { className: 'head' }, '全部 Bot（' + list.length + '）'),
                h('div', { className: 'list' },
                  ...list.map((b) => {
                    const st = b.lastRunStatus === 'success' ? 'g' : b.lastRunStatus === 'failed' ? 'r' : '';
                    return h('button', {
                      key: b.id,
                      className: 'item' + (shown?.id === b.id ? ' active' : ''),
                      onClick: () => pickBot(b),
                    },
                      h('span', { className: 'nm' }, b.name),
                      h('span', { className: 'meta' },
                        h('span', null, fmtCny(b.todayCostCny)),
                        h('span', { className: 'dot ' + st }),
                      ),
                    );
                  }),
                  list.length === 0 ? h('div', { className: 'desc' }, '还没有 Bot') : null,
                ),
                h('div', { className: 'foot' },
                  h('button', { className: 'mi', onClick: openConsoleSafe }, '＋ 新建 Bot'),
                  h('button', { className: 'mi', onClick: openConsoleSafe }, '管理中心'),
                ),
              )
            : null;

          const modelMenuEl = modelPop && shown
            ? h(ModelMenu, { shown, models, pickProvider, setPickProvider, setModel, openConsoleSafe })
            : null;

          const runConfirmEl = runPop && shown && !collapsed
            ? h('div', { className: NS + '-db-pop right' },
                h('div', { className: 'head' }, '演习「' + shown.name + '」的当前目标？'),
                h('div', { className: 'desc' },
                  '演习完整走一遍流程，', h('b', null, '不写任何文件、不花钱'), '；输出满意后可在运行详情里放行。真跑会实际执行。',
                ),
                h('div', { className: 'acts' },
                  h('button', { className: NS + '-db-btn', disabled: busy, onClick: () => void doRun(false) }, '真跑一次'),
                  h('button', { className: NS + '-db-btn primary', disabled: busy, onClick: () => void doRun(true) }, '演习一次'),
                ),
              )
            : null;

          /** 花费（收起态展示；展开态腾出空间给模型与操作） */
          const costEl = shown
            ? h('span', { className: NS + '-db-cost' },
                h('span', { className: 'txt' },
                  h('b', null, fmtCny(shown.todayCostCny)),
                  running ? '' : h('span', { className: 'lim' }, ' / ' + fmtCny(shown.budget?.dailyCny)),
                ),
              )
            : null;

          /** 模型 pill（两态共用，点击开模型菜单） */
          const modelEl = shown
            ? h('button', {
                className: NS + '-db-model',
                onClick: () => { setModelPop(!modelPop); setMenuOpen(false); setRunPop(false); void ensureModels(); },
                title: '当前模型：' + (shown.model?.provider || '?') + ' / ' + (shown.model?.model || '?'),
              },
                h('span', { className: 'txt' }, shown.model?.provider || '?', h('span', { className: 'sep' }, ' / '), shown.model?.model || '?'),
                h(ChevDown, { size: 9 }),
              )
            : null;

          /** Bot chip（两态共用，点击开 Bot 菜单） */
          const botChipEl = h('button', {
            className: NS + '-db-chip',
            onClick: () => { setMenuOpen(!menuOpen); setRunPop(false); setModelPop(false); },
            title: shown ? '当前 Bot：' + shown.name + '（点击切换）' : '未关联 Bot（点击选择）',
          },
            shown ? h(DockBotMark, null) : null,
            h('span', { className: 'nm' }, shown ? shown.name : '未关联'),
            h('span', { className: 'chev' }, h(ChevDown, null)),
          );

          // ---------- 收起态：一行胶囊 ----------
          // 左：身份 + 状态点 / 右：今日花费 + 模型 + 展开
          if (collapsed) {
            return h('div', { className: NS + '-dockbar-wrap' },
              toastEl,
              h('div', {
                className: NS + '-dock ' + NS + '-dockbar ' + NS + '-dockbar-collapsed',
                ref: rootRef,
              },
                h('div', { className: NS + '-dockbar-row' },
                  h('div', { className: NS + '-dockbar-main' },
                    botChipEl,
                    h('button', { className: stat.cls + ' ' + NS + '-db-stat-dotonly', title: '最近一轮：' + stat.label + ' · 点击查看运行记录', onClick: openConsoleSafe },
                      h('span', { className: 'dot' }),
                    ),
                  ),
                  h('div', { className: NS + '-dockbar-actions' },
                    costEl,
                    modelEl,
                    h('button', { className: NS + '-db-chip ' + NS + '-db-iconbtn', onClick: toggleCollapse, title: '展开快捷条' },
                      h(ChevUp, null),
                    ),
                  ),
                ),
                botMenuEl,
                modelMenuEl,
              ),
            );
          }

          // ---------- 展开态 ----------
          return h('div', { className: NS + '-dockbar-wrap' },
            toastEl,
            h('div', { className: NS + '-dock ' + NS + '-dockbar', ref: rootRef },
              h('div', { className: NS + '-dockbar-row' },
                h('div', { className: NS + '-dockbar-main' },
                  botChipEl,
                  h('button', { className: stat.cls, onClick: openConsoleSafe, title: '最近一轮：' + stat.label + ' · 点击查看运行记录' },
                    h('span', { className: 'dot' }),
                    h('span', { className: 'stat-text' }, stat.label),
                  ),
                  h('span', { className: NS + '-db-space' }),
                  modelEl,
                ),
                h('div', { className: NS + '-dockbar-actions' },
                  h('button', { className: NS + '-db-btn primary', disabled: busy || running || !shown, onClick: () => { setRunPop(!runPop); setMenuOpen(false); setModelPop(false); } },
                    running ? (runningDry ? '◐ 演习中' : '◐ 真跑中') : '⚡ 执行',
                  ),
                  h('button', { className: NS + '-db-btn', onClick: openConsoleSafe, title: '打开管理中心' }, '管理中心 →'),
                  h('button', { className: NS + '-db-chip ' + NS + '-db-iconbtn', onClick: toggleCollapse, title: '收起为一行胶囊' }, h(ChevUp, null)),
                ),
              ),
              botMenuEl,
              runConfirmEl,
              modelMenuEl,
            ),
          );
        }

        // ============================================================
        // v0.3.8 控制台
        //
        // 设计稿：docs/mock/v038-main.html / v038-detail.html
        // 约定：
        //   · 主视图 = 概览（状态 / 目标 / 运行 / 记忆）
        //   · 详情页 = 独立视图，左列表固定 + 右详情独立滚动
        //   · 所有颜色走宿主设计令牌；正文 13px，最小 11px
        // ============================================================

        const CONSOLE_TABS = [
          ['bots', 'Bot'],
          ['runs', '运行记录'],
          ['settings', '设置'],
          ['doctor', '诊断'],
          ['feedback', '反馈'],
        ];

        const cpost = async (path, body) => {
          try {
            const r = await fetch('/_dsh-bot' + path, {
              method: 'POST',
              headers: { 'content-type': 'application/json', 'x-dsh-bot': '1' },
              body: JSON.stringify(body ?? {}),
            });
            return await r.json();
          } catch (e) {
            return { ok: false, message: String(e?.message || e) };
          }
        };

        const cget = async (path) => {
          const r = await fetch('/_dsh-bot' + path, {
            headers: { accept: 'application/json' },
          });
          return r.json();
        };

        /** 人话版 cron（复用 0.3.7 的纯函数） */
        const cCadenceText = (cron) => {
          if (!cron) return '不自动执行';
          const p = parseCadence(cron);
          return describeCadence(p.mode, p.hours, p.time, p.days, p.custom);
        };

        /** 金额：<1 元保留 4 位（¥0.0136），否则 2 位 */
        const cMoney = (n) =>
          Number.isFinite(n) ? (n < 1 ? '¥' + n.toFixed(4) : '¥' + n.toFixed(2)) : '¥0';

        /** 紧凑时间：今天 00:00 / 11-13 00:00 */
        const cWhen = (iso) => {
          if (!iso) return '—';
          const d = new Date(iso);
          if (!Number.isFinite(d.getTime())) return '—';
          const now = new Date();
          const hh = String(d.getHours()).padStart(2, '0');
          const mm = String(d.getMinutes()).padStart(2, '0');
          const sameDay =
            d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate();
          if (sameDay) return '今天 ' + hh + ':' + mm;
          return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + hh + ':' + mm;
        };

        const cTriggerText = (t) =>
          t === 'goal' ? '目标轮' : t === 'schedule' ? '定时' : t === 'manual' ? '手动' : t || '—';

        /** Bot 列表行的状态点 / 徽标 */
        const cBotBadge = (b) => {
          if (b?.blocked) return { dot: 'err', tone: 'err', text: '卡住了' };
          if (b?.pendingConfirmCount > 0) return { dot: 'warn', tone: 'warn', text: '待确认' };
          if (b?.awaitingReviewCount > 0) return { dot: 'warn', tone: 'warn', text: '待你查看' };
          if (b?.lastRunStatus === 'failed' || b?.lastRunStatus === 'budget_exceeded')
            return { dot: 'err', tone: 'err', text: statusText(b.lastRunStatus) };
          if (b?.lastRunStatus === 'success') return { dot: 'ok', tone: 'ok', text: '正常' };
          if (b?.lastRunStatus === 'partial') return { dot: 'warn', tone: 'warn', text: '部分完成' };
          return { dot: 'idle', tone: 'muted', text: '空闲' };
        };

        /**
         * 统一的 Bot 动作层（HTTP）。
         *
         * 和旧 dock 里的 act() 分开：这里只负责「动作 → 结果」，
         * 不持有 UI 状态，便于两个入口共用同一套语义。
         */
        async function runBotAction(kind, bot, extra) {
          let j;
          if (kind === 'dry') {
            j = await cpost('/dry-run', { botId: bot.id });
            if (j?.ok) {
              const st = j.value?.status;
              const blocked = (j.value?.steps || []).filter((s) => s.blocked).length;
              if (st === 'failed') {
                return { error: '演习失败：' + (j.value?.error?.message ?? '未知原因') };
              }
              return { notice: '先看看完成：' + blocked + ' 步会被拦截，未产生真实影响' };
            }
          } else if (kind === 'run') {
            j = await cpost('/run', { botId: bot.id, confirm: true });
            if (j?.ok) {
              const st = j.value?.status;
              const errMsg = j.value?.error?.message;
              const autoNote = j?.notice ? String(j.notice) : '';
              if (st === 'failed' || st === 'budget_exceeded') {
                return { error: '执行失败（' + st + '）' + (errMsg ? '：' + errMsg : '') + (autoNote ? '；' + autoNote : '') };
              }
              if (st === 'partial') {
                const blocked = (j.value?.steps || []).filter((s) => s.blocked).length;
                return { notice: '执行部分完成' + (blocked ? '，' + blocked + ' 步被跳过' : '') + (autoNote ? '；' + autoNote : '') };
              }
              return { notice: '执行完成' + (autoNote ? '；' + autoNote : ''), value: j.value };
            }
            if (j?.code === 'PRECHECK_FAILED') return { error: j.message };
          } else if (kind === 'snapshot') {
            j = await cpost('/snapshot', { botId: bot.id });
            if (j?.ok) return { notice: '已创建快照（' + j.value.fileCount + ' 个文件）' };
          } else if (kind === 'rollback') {
            j = await cpost('/rollback', { botId: bot.id, confirm: true, snapshotId: extra?.snapshotId });
            if (j?.ok) {
              return {
                notice: '已回滚：恢复 ' + j.value.restored.length + ' 个，删除 ' + j.value.removed.length + ' 个',
              };
            }
          } else if (kind === 'goalConfirm') {
            j = await cpost('/goal/confirm', { botId: bot.id, confirm: true, note: extra?.note });
            if (j?.ok) return { notice: '已确认达成并归档，下面看看建议的下一步' };
          } else if (kind === 'goalReject') {
            j = await cpost('/goal/reject', { botId: bot.id, note: extra?.note ?? '还没做完' });
            if (j?.ok) return { notice: '已驳回，目标回到进行中' };
          } else if (kind === 'goalUnblock') {
            j = await cpost('/goal/unblock', { botId: bot.id, note: extra?.note });
            if (j?.ok) return { notice: '已解除阻塞，目标回到进行中' };
          } else if (kind === 'goalGiveup') {
            j = await cpost('/goal/giveup', { botId: bot.id, note: extra?.note });
            if (j?.ok) return { notice: '已放弃并归档' };
          } else if (kind === 'goalAccept') {
            j = await cpost('/goal/accept', { botId: bot.id, goalId: extra?.goalId ?? bot.goalId });
            if (j?.ok) return { notice: '已接受，Bot 开始守护新目标' };
          } else if (kind === 'goalDismiss') {
            j = await cpost('/goal/dismiss', { botId: bot.id });
            if (j?.ok) return { notice: '已忽略建议' };
          } else if (kind === 'goalSet') {
            j = await cpost('/goal/set', {
              botId: bot.id,
              description: extra?.description,
              goalType: extra?.goalType,
              cadence: extra?.cadence,
              ...(extra?.replace === true ? { replace: true } : {}),
            });
            if (j?.ok) return { notice: extra?.replace === true ? '目标已更新，旧目标已归档' : '目标已设定' };
          } else if (kind === 'botCreate') {
            j = await cpost('/bot/create', {
              name: extra?.name,
              role: extra?.role,
              goal: extra?.goal,
              goalType: extra?.goalType,
              cadence: extra?.cadence,
              ...(extra?.model ? { model: extra.model } : {}),
              ...(extra?.budget ? { budget: extra.budget } : {}),
              ...(Array.isArray(extra?.allowedTools) && extra.allowedTools.length ? { allowedTools: extra.allowedTools } : {}),
            });
            if (j?.ok) return { notice: '已创建「' + extra?.name + '」', value: j.value };
          } else if (kind === 'botModel') {
            j = await cpost('/bot/model', {
              botId: bot.id,
              provider: extra?.provider,
              model: extra?.model,
              reasoningEffort: extra?.reasoningEffort,
            });
            if (j?.ok) return { notice: '模型已更新' };
          } else if (kind === 'clearRuns') {
            j = await cpost('/runs/clear', { botId: bot.id, confirm: true });
            if (j?.ok) return { notice: '已清空 ' + j.value.removed + ' 条运行记录' };
          } else if (kind === 'botDelete') {
            j = await cpost('/bot/delete', { botId: bot.id, confirm: true });
            if (j?.ok) return { notice: '已删除「' + bot.name + '」', deleted: true };
          } else if (kind === 'botUpdate') {
            j = await cpost('/bot/update', { botId: bot.id, ...extra });
            if (j?.ok) return { notice: '已保存', value: j.value };
          }
          if (j && !j.ok) return { error: j.message || '操作失败' };
          return {};
        }

        // ---------- 基础组件 ----------
        function CBtn({ children, kind, size, icon, onClick, disabled, title, style }) {
          const cls = [NS + '-c-btn', kind || '', size || ''].filter(Boolean).join(' ');
          return h(
            'button',
            { type: 'button', className: cls, onClick, disabled, title, style },
            icon || null,
            children || null,
          );
        }

        function CCard({ children, className, style }) {
          return h(
            'div',
            { className: NS + '-c-card' + (className ? ' ' + className : ''), style },
            children,
          );
        }

        function CCardHead({ title, count, right, children }) {
          return h(
            'div',
            { className: NS + '-c-card-head' },
            h('span', { className: NS + '-c-card-title' }, title),
            count != null ? h('span', { className: NS + '-c-card-count num' }, count) : null,
            children || null,
            right ? h('span', { className: NS + '-c-card-right' }, right) : null,
          );
        }

        function CPill({ tone, children }) {
          return h('span', { className: NS + '-c-pill ' + (tone || '') }, children);
        }

        function CLink({ children, onClick, style }) {
          return h('button', { type: 'button', className: NS + '-c-link', onClick, style }, children);
        }

        function CTabs({ tab, onTab, meta }) {
          return h(
            'div',
            { className: NS + '-c-tabs' },
            ...CONSOLE_TABS.map(([id, label]) =>
              h(
                'button',
                {
                  key: id,
                  type: 'button',
                  className: NS + '-c-tab' + (tab === id ? ' on' : ''),
                  onClick: () => onTab(id),
                },
                label,
              ),
            ),
            h('span', { className: 'grow' }),
            meta ? h('span', { className: 'meta num' }, meta) : null,
          );
        }

        function CStat({ k, v, unit, hint }) {
          return h(
            'div',
            { className: NS + '-c-stat' },
            h('div', { className: 'k' }, k),
            h('div', { className: 'v num' }, v, unit ? h('small', null, unit) : null),
            hint ? h('div', { className: 'h' }, hint) : null,
          );
        }

        // ---------- 列表 ----------
        function BotRow({ bot, selected, onClick }) {
          const bg = cBotBadge(bot);
          return h(
            'button',
            {
              type: 'button',
              className: NS + '-c-row' + (selected ? ' on' : ''),
              onClick,
            },
            h(
              'div',
              { className: 'l1' },
              h('span', { className: NS + '-c-dot ' + bg.dot }),
              h('span', { className: 'nm' }, bot.name),
              h('span', { className: 'bdg' }, h(CPill, { tone: bg.tone }, bg.text)),
            ),
            h('div', { className: 'rl' }, bot.role),
            bot.goalDescription
              ? h('div', { className: 'gl' }, '守：', h('b', null, bot.goalDescription))
              : h('div', { className: 'gl' }, '还没有目标 — 点「设目标」让他知道该守什么'),
            h(
              'div',
              { className: 'mt num' },
              bot.runCount + ' 次运行 · 上次 ' + fmtAgo(bot.lastRunAt) +
                (bot.todayCostCny ? ' · ' + cMoney(bot.todayCostCny) : ''),
            ),
          );
        }

        function BotRail({ bots, selectedId, onSelect, onCreate, fill }) {
          return h(
            'aside',
            { className: NS + '-c-card ' + NS + '-c-rail' + (fill ? ' fill' : '') },
            h(
              'div',
              { className: NS + '-c-rail-head' },
              h('span', { className: 't' }, 'Bot'),
              h('span', { className: 'n num' }, String(bots.length)),
              h(
                'span',
                { className: 'r' },
                h(CBtn, {
                  kind: 'ghost',
                  size: 'icon',
                  icon: h(
                    'svg',
                    { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none' },
                    h('path', {
                      d: 'M12 5v14M5 12h14',
                      stroke: 'currentColor',
                      strokeWidth: 1.7,
                      strokeLinecap: 'round',
                    }),
                  ),
                  onClick: onCreate,
                  title: '新建 Bot',
                }),
              ),
            ),
            h(
              'div',
              { className: NS + '-c-rail-rows' + (fill ? ' fill' : '') },
              bots.length === 0
                ? h(
                    'div',
                    { className: NS + '-c-empty', style: { margin: '4px 4px 8px' } },
                    h('p', null, '还没有 Bot。创建一个，他会带着目标、记忆和工作区常驻。'),
                    h(CBtn, { size: 'sm', onClick: onCreate }, '新建 Bot'),
                  )
                : bots.map((b) =>
                    h(BotRow, {
                      key: b.id,
                      bot: b,
                      selected: b.id === selectedId,
                      onClick: () => onSelect(b.id),
                    }),
                  ),
            ),
            h(
              'div',
              { className: NS + '-c-rail-foot' },
              h(CLink, { onClick: onCreate }, '＋ 新建 Bot'),
              h(
                'span',
                { className: NS + '-c-card-count' },
                bots.reduce((n, b) => n + (b.pendingConfirmCount || 0) + (b.blocked ? 1 : 0), 0) + ' 个待处理',
              ),
            ),
          );
        }

        // ---------- 状态摘要 ----------
        function BotSituation({ bot, detail, act, busy, onForm }) {
          if (!detail) {
            return h(
              'div',
              { className: NS + '-c-sit', style: { marginBottom: 12 } },
              h('span', { className: NS + '-c-dot idle', style: { width: 8, height: 8 } }),
              h('div', { className: 'tx' }, h('b', null, '正在读取这个 Bot…')),
            );
          }
          const goal = detail?.goal;
          const runs = detail?.runs ?? [];
          const last = runs[0];
          const proposals = detail?.proposals ?? [];

          const box = (tone, title, sub, actions) =>
            h(
              'div',
              { className: NS + '-c-sit ' + (tone || ''), style: { marginBottom: 12 } },
              h('span', {
                className:
                  NS + '-c-dot ' +
                  (tone === 'err' ? 'err' : tone === 'warn' || tone === 'brand' ? 'warn' : 'ok'),
                style: { width: 8, height: 8 },
              }),
              h(
                'div',
                { className: 'tx' },
                h('b', null, title),
                sub ? h('span', null, sub) : null,
              ),
              actions
                ? h('div', { style: { display: 'flex', gap: 6, flexShrink: 0 } }, ...actions)
                : null,
            );

          if (proposals.length > 0) {
            return box(
              'brand',
              '他建议了 ' + proposals.length + ' 个下一步',
              proposals[0]?.description ?? '接受后他会开始守护新目标',
              [
                h(CBtn, {
                  key: 'a',
                  size: 'sm',
                  kind: 'primary',
                  disabled: busy,
                  onClick: () => act('goalAccept', bot, { goalId: proposals[0]?.id }),
                }, '接受'),
                h(CBtn, {
                  key: 'd',
                  size: 'sm',
                  disabled: busy,
                  onClick: () => act('goalDismiss', bot),
                }, '忽略'),
              ],
            );
          }
          if (goal?.status === 'pending_confirmation') {
            return box(
              'warn',
              '上一轮认为目标达成了，等你确认',
              goal.progress || goal.description,
              [
                h(CBtn, {
                  key: 'c',
                  size: 'sm',
                  kind: 'primary',
                  disabled: busy,
                  onClick: () => act('goalConfirm', bot),
                }, '确认达成'),
                h(CBtn, {
                  key: 'r',
                  size: 'sm',
                  disabled: busy,
                  onClick: () => act('goalReject', bot),
                }, '驳回'),
              ],
            );
          }
          // ⭐ v0.4.0 B4：提醒类「需要你看一下」不阻塞巡检。
          //   与 blocked 分开呈现：黄色提示 + 已查看，巡检继续。
          if (goal?.status === 'awaiting_review') {
            return box(
              'warn',
              '有 1 条待你查看 · 巡检没有停',
              goal.progress || '这条提醒需要你看一眼，但不影响下一轮自动执行',
              [
                h(CBtn, {
                  key: 'v',
                  size: 'sm',
                  kind: 'primary',
                  disabled: busy,
                  onClick: () => onForm({ kind: 'unblock', botId: bot.id, botName: bot.name }),
                }, '已查看，继续巡检'),
              ],
            );
          }

          if (goal?.status === 'blocked') {
            return box(
              'err',
              '他卡住了',
              goal.progress || '处理完外部条件后，点「已处理好」继续',
              [
                h(CBtn, {
                  key: 'u',
                  size: 'sm',
                  kind: 'primary',
                  disabled: busy,
                  // ⭐ 走表单而不是直接 unblock：unblock 表单（60-forms.js）和
                  //    /goal/unblock 的 note 参数都已经存在，只是这里没接上，
                  //    导致 Bot 只知道「被解除了」，不知道人是怎么处理的，
                  //    下一轮往往重复报告同一件事（issue #6-3）。说明可留空。
                  onClick: () => onForm({ kind: 'unblock', botId: bot.id, botName: bot.name }),
                }, '已处理好'),
                h(CBtn, {
                  key: 'g',
                  size: 'sm',
                  disabled: busy,
                  onClick: () => onForm({ kind: 'giveup', botId: bot.id, botName: bot.name }),
                }, '放弃'),
              ],
            );
          }
          if (last?.status === 'failed' || last?.status === 'budget_exceeded') {
            return box(
              'err',
              last.status === 'budget_exceeded' ? '预算用完了' : '上次执行失败了',
              last.error?.message ?? '没有记录到原因',
              [
                h(CBtn, {
                  key: 'd',
                  size: 'sm',
                  disabled: busy,
                  onClick: () => act('dry', bot),
                }, '先看看'),
                h(CBtn, {
                  key: 'r',
                  size: 'sm',
                  kind: 'primary',
                  disabled: busy,
                  onClick: () => act('run', bot),
                }, '重跑'),
              ],
            );
          }
          if (!goal) {
            return box(
              'warn',
              '他还没有目标，不知道该守什么',
              '可以手动执行，但不会被自动推进',
              [
                h(CBtn, {
                  key: 's',
                  size: 'sm',
                  kind: 'primary',
                  disabled: busy,
                  onClick: () => onForm({ kind: 'goal', botId: bot.id, botName: bot.name }),
                }, '设目标'),
              ],
            );
          }
          if (goal.status === 'achieved' || goal.status === 'abandoned') {
            return box(
              'ok',
              goal.status === 'achieved' ? '目标已达成' : '目标已放弃',
              goal.progress || '可以在下面「目标」里设一个新的',
              null,
            );
          }
          const standing = goal.type === 'standing';
          return box(
            'ok',
            last ? '一切都好：上一轮' + statusText(last.status) + '，用了 ' + fmtCost(last.usage) : '还没有运行过',
            last
              ? '上次 ' + cWhen(last.startedAt) + ' · ' + (standing ? '周期 ' + cCadenceText(goal.cadence) : '一次性 · 仅手动执行')
              : standing ? '点「执行」跑一次，或者等自动周期' : '一次性目标仅手动执行：点「执行」跑一次',
            null,
          );
        }

        // ---------- 目标卡 ----------
        function BotGoalCard({ detail, busy, onForm, bot }) {
          if (!detail) {
            return h(
              CCard,
              null,
              h(CCardHead, { title: '目标' }),
              h(
                'div',
                { className: NS + '-c-card-body' },
                h('div', { className: NS + '-c-empty' }, h('p', null, '正在读取…')),
              ),
            );
          }
          const goal = detail?.goal;
          if (!goal) {
            return h(
              CCard,
              null,
              h(CCardHead, { title: '目标' }),
              h(
                'div',
                { className: NS + '-c-card-body' },
                h(
                  'div',
                  { className: NS + '-c-empty' },
                  h('p', null, '还没有目标。目标是 Bot 的「守则」：写清要盯什么、多久看一次。'),
                  h(CBtn, {
                    size: 'sm',
                    kind: 'primary',
                    disabled: busy,
                    onClick: () => onForm({ kind: 'goal', botId: bot.id, botName: bot.name }),
                  }, '设目标'),
                ),
              ),
            );
          }
          const tone =
            goal.status === 'pending_confirmation' ? 'warn' :
            goal.status === 'blocked' ? 'err' :
            goal.status === 'achieved' ? 'ok' :
            goal.status === 'abandoned' ? 'muted' : 'brand';
          const goalIsStanding = goal.type === 'standing';
          const goalLive = goal.status !== 'achieved' && goal.status !== 'abandoned';
          const openEditGoal = () => onForm({
            kind: 'goal', botId: bot.id, botName: bot.name, replace: goalLive,
            // 回填当前目标，避免「调整」打开一个空表单、保存时又报「已经在守」
            prefill: { goal: goal.description, goalType: goal.type, cadence: goal.cadence ?? '' },
          });
          const lastRun = detail?.runs?.[0];
          const hasNew = lastRun?.goalAssessment?.hasNewSituation === true;
          const sinceDays = goal.createdAt && Number.isFinite(Date.parse(goal.createdAt))
            ? Math.max(0, Math.floor((Date.now() - Date.parse(goal.createdAt)) / 86400000)) : null;
          const toolNames = Array.isArray(bot?.lastRunToolNames) ? bot.lastRunToolNames : [];
          const lastToolText = !lastRun ? '—' : toolNames.length
            ? toolNames.join(' / ') + ' · ' + (bot?.lastRunToolCount ?? 0) + ' 次' : '无工具调用';
          const allowedTools = Array.isArray(detail?.bot?.capabilities?.allowedTools) ? detail.bot.capabilities.allowedTools : [];
          const modelLabel = bot?.model ? [bot.model.model, bot.model.reasoningEffort].filter(Boolean).join(' · ') : '—';
          const softBox = { marginTop: 8, padding: '9px 11px', border: '0.5px solid var(--c-stroke, rgba(255,255,255,.08))', borderRadius: 8, background: 'var(--c-layer1, transparent)' };
          return h(
            CCard,
            null,
            h(CCardHead, {
              title: '目标',
              right: h('span', { style: { display: 'flex', alignItems: 'center', gap: 12 } },
                h(CLink, { onClick: openEditGoal }, goalLive ? '调整' : '设新目标'),
                goalLive
                  ? h(CLink, { onClick: () => onForm({ kind: 'giveup', botId: bot.id, botName: bot.name }) }, '放弃…')
                  : null,
              ),
            }),
            h(
              'div',
              { className: NS + '-c-card-body' },
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 } },
                h(CPill, { tone }, goalStatusText(goal.status)),
                h(CPill, { tone: 'muted' }, goalIsStanding ? '常驻守护' : '一次性'),
                sinceDays != null ? h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' } }, '已值守 ' + sinceDays + ' 天') : null,
              ),
              h('div', { className: NS + '-c-goal' }, goal.description),
              goal.progress
                ? h('div', { style: softBox },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', marginBottom: 4 } },
                      h('span', null, '上一轮进展'),
                      hasNew ? h(CPill, { tone: 'brand' }, '有新情况') : null,
                      goal.updatedAt ? h('span', { style: { marginLeft: 'auto' } }, cWhen(goal.updatedAt)) : null,
                    ),
                    h('div', { style: { fontSize: 13, lineHeight: '21px', color: 'var(--dsw-alias-label-secondary)' } }, goal.progress),
                  )
                : null,
              goal.nextStep
                ? h('div', { style: { ...softBox, display: 'flex', gap: 8, alignItems: 'flex-start' } },
                    h('span', { style: { color: 'var(--dsw-alias-brand-primary)', fontSize: 13, lineHeight: '19px' } }, '→'),
                    h('div', { style: { minWidth: 0 } },
                      h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', marginBottom: 2 } }, '下一步'),
                      h('div', { style: { fontSize: 12, lineHeight: '20px', color: 'var(--dsw-alias-label-secondary)' } }, goal.nextStep),
                    ),
                  )
                : null,
              h(
                'div',
                { className: NS + '-c-chips' },
                goalIsStanding
                  ? h('span', { className: NS + '-c-chip' }, '执行周期 ', h('b', null, cCadenceText(goal.cadence)))
                  : h('span', { className: NS + '-c-chip' }, '执行方式 ', h('b', null, '仅手动执行（一次性）')),
                goalIsStanding && bot?.goalNextRunAt ? h('span', { className: NS + '-c-chip' }, '下次 ', h('b', null, cWhen(bot.goalNextRunAt))) : null,
                goal.lastFiredAt ? h('span', { className: NS + '-c-chip' }, '上次自动 ', h('b', null, fmtAgo(goal.lastFiredAt))) : null,
                h('span', { className: NS + '-c-chip' }, '模型 ', h('b', null, modelLabel)),
                lastRun ? h('span', { className: NS + '-c-chip' }, '最近使用 ', h('b', null, lastToolText)) : null,
                h('span', { className: NS + '-c-chip', title: 'allowedTools 未配置：只读/本地写默认可用，外部副作用默认不授权。' }, '工具白名单 ', h('b', null, allowedTools.length ? allowedTools.join(', ') : '未配置')),
              ),
            ),
          );
        }

        // ---------- 运行卡 ----------
        function BotRunsCard({ runs, preview, onAll, onOpen, botName }) {
          const [page, setPage] = React.useState(0);
          const pageSize = 5;
          const total = runs.length;
          const pages = Math.max(1, Math.ceil(total / pageSize));
          const safePage = Math.min(page, pages - 1);
          const view = preview
            ? runs.slice(0, 4)
            : runs.slice(safePage * pageSize, safePage * pageSize + pageSize);
          return h(
            CCard,
            null,
            h(CCardHead, {
              title: '最近运行',
              count: '共 ' + total + ' 条',
              right: preview
                ? h(CLink, { onClick: onAll }, '全部 →')
                : h(CBtn, { size: 'sm', onClick: onAll }, '全部'),
            }),
            h(
              'div',
              { className: NS + '-c-card-body tight ' + NS + '-c-runs' },
              total === 0
                ? h(
                    'div',
                    { className: NS + '-c-empty' },
                    h('p', null, '还没有运行记录。点右上角「执行」跑一次。'),
                  )
                : [
                    ...view.map((r) =>
                      h(
                        'div',
                        {
                          key: r.id,
                          className: NS + '-c-run',
                          style: { cursor: onOpen ? 'pointer' : 'default' },
                          onClick: onOpen ? () => onOpen(botName ? { ...r, botName } : r) : undefined,
                        },
                        h('span', {
                          className:
                            NS + '-c-dot ' +
                            (r.status === 'success' ? 'ok' : r.status === 'failed' ? 'err' : 'warn'),
                        }),
                        h('span', { className: 'st' + (r.status === 'success' ? '' : ' err') }, statusText(r.status)),
                        h('span', { className: 'wh num' }, cWhen(r.startedAt) + ' · ' + cTriggerText(r.trigger)),
                        h('span', { className: 'cs num', title: fmtCost(r.usage) }, fmtCostShort(r.usage)),
                        h('span', { className: 'id' }, '#' + String(r.id).slice(0, 12)),
                        h('span', { className: 'cv' }, h(IconChevron, { size: 12 })),
                      ),
                    ),
                    !preview && total > pageSize
                      ? h(
                          'div',
                          {
                            key: 'pager',
                            style: {
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginTop: 8,
                              paddingTop: 10,
                              borderTop: '1px solid var(--dsw-alias-border-l1)',
                            },
                          },
                          h('span', { className: NS + '-c-card-count num' }, '第 ' + (safePage + 1) + ' / ' + pages + ' 页'),
                          h(
                            'div',
                            { style: { display: 'flex', gap: 6 } },
                            h(CBtn, { size: 'sm', disabled: safePage === 0, onClick: () => setPage(safePage - 1) }, '上一页'),
                            h(CBtn, { size: 'sm', disabled: safePage >= pages - 1, onClick: () => setPage(safePage + 1) }, '下一页'),
                          ),
                        )
                      : null,
                  ],
            ),
          );
        }

        // ---------- 记忆卡 ----------
        // ---------- 记忆（v0.3.11：限高滚动 + 时间栏 + 全量弹窗） ----------
        //
        // 旧实现是「无上限平铺」：21 条就把卡片撑到 1100px，把下面的配置/快照卡挤走。
        // 现在的结构：
        //   · 卡片高度恒定（约 5 条），内部滚动，底部渐隐提示「还有」
        //   · 每行左侧固定时间栏（等宽数字），日期与时刻分两段着色 → 纵向严格对齐
        //   · 「查看全部」打开弹窗：搜索实时高亮 + 事实/偏好筛选
        //
        // 时间从正文前缀解析：semantic.facts 是 string[]，时间戳由模型写在开头
        //（形如 "[11-26 16:00] …"），当前数据 100% 命中，零迁移成本。

        /** 把 "[MM-DD HH:mm] 正文" 拆成 { day, time, body, kind } */
        function parseMemoryEntry(text, kind) {
          const raw = String(text ?? '').trim();
          const m = raw.match(/^\[(\d{2}-\d{2}) (\d{2}:\d{2})\]\s*/);
          // raw 保留完整原文：删除/编辑时要按它回到源数组里定位（见 indexIn）
          if (m) return { day: m[1], time: m[2], body: raw.slice(m[0].length), kind, raw };
          return { day: null, time: null, body: raw, kind, raw };
        }

        /** 语义记忆 → 行数组（事实在前、偏好在后，各自保持写入顺序） */
        function memoryRows(semantic) {
          const facts = (semantic?.facts ?? []).map((t) => parseMemoryEntry(t, 'fact'));
          const prefs = (semantic?.preferences ?? []).map((t) => parseMemoryEntry(t, 'preference'));
          return [...facts, ...prefs];
        }

        /** 排序：有时间的按 day+time 排，无时间的（偏好）沉到最后 */
        function sortMemoryRows(rows, order) {
          const key = (e) => (e.day ? e.day + e.time : '');
          const sorted = [...rows].sort((a, b) => {
            const ka = key(a);
            const kb = key(b);
            if (!ka && !kb) return 0;
            if (!ka) return 1;
            if (!kb) return -1;
            return kb.localeCompare(ka);
          });
          return order === 'newest' ? sorted : sorted.reverse();
        }

        /**
         * 记忆正文渲染：把模型的 **强调** 变成 <b>，并按搜索词加 <mark>。
         * 先按 ** 分段（交替加粗）再逐段 escape + 高亮，避免把标记当字面量、也避免注入。
         */
        function renderMemoryBody(text, query) {
          const segs = String(text ?? '').split('**');
          const esc = (s) =>
            s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
          return segs
            .map((seg, i) => {
              if (!seg) return '';
              let html;
              if (query) {
                const lower = seg.toLowerCase();
                const needle = query.toLowerCase();
                let out = '';
                let from = 0;
                let at;
                while ((at = lower.indexOf(needle, from)) >= 0) {
                  out += esc(seg.slice(from, at));
                  out += '<mark>' + esc(seg.slice(at, at + needle.length)) + '</mark>';
                  from = at + needle.length;
                }
                out += esc(seg.slice(from));
                html = out;
              } else {
                html = esc(seg);
              }
              return i % 2 === 1 ? '<b>' + html + '</b>' : html;
            })
            .join('');
        }

        /** 一行：时间 | 圆点 | 正文（两行截断，点击展开） */
        function MemRow({ entry, query, editable, onEdit, onRemove, saving }) {
          const [open, setOpen] = React.useState(false);
          const [clipped, setClipped] = React.useState(false);
          const textRef = React.useRef(null);

          React.useEffect(() => {
            const el = textRef.current;
            if (el) setClipped(el.scrollHeight > el.clientHeight + 2);
          }, [query, entry.body, open]);

          const isPref = entry.kind === 'preference';
          return h(
            'div',
            { className: NS + '-c-mem' },
            h(
              'div',
              { className: NS + '-c-mem-time' },
              entry.day
                ? [
                    h('span', { key: 'd', className: 'd' }, entry.day),
                    ' ',
                    h('span', { key: 't', className: 't' }, entry.time),
                  ]
                : h('span', { className: 'none' }, '—'),
            ),
            h('div', { className: NS + '-c-mem-dot' + (isPref ? ' pref' : '') }),
            h(
              'div',
              { className: NS + '-c-mem-main' },
              h('p', {
                ref: textRef,
                className: NS + '-c-mem-text' + (open ? ' open' : ''),
                onClick: () => setOpen((v) => !v),
                dangerouslySetInnerHTML: {
                  __html:
                    (isPref ? '<span class="' + NS + '-c-kd pref">偏好</span>' : '') +
                    renderMemoryBody(entry.body, query),
                },
              }),
              clipped || open
                ? h(
                    'span',
                    { className: NS + '-c-mem-more', onClick: () => setOpen((v) => !v) },
                    open ? '收起' : '展开',
                  )
                : null,
              editable
                ? h(
                    'span',
                    { className: NS + '-c-mem-acts' },
                    h(
                      'span',
                      {
                        className: NS + '-c-mem-more',
                        onClick: () => !saving && onEdit(entry),
                      },
                      '编辑',
                    ),
                    h(
                      'span',
                      {
                        className: NS + '-c-mem-more danger',
                        onClick: () => {
                          if (saving) return;
                          if (confirm('删除这条记忆？删除后它不会再出现在系统提示里。')) onRemove(entry);
                        },
                      },
                      '删除',
                    ),
                  )
                : null,
            ),
          );
        }

        /** 全量记忆弹窗：搜索 + 事实/偏好筛选（v0.3.11 方案 B） */
        /** 情景记忆行：来自 memory.jsonl，只读；与语义记忆共用时间轴样式 */
        function episodeRow(ep, query, idx) {
          const d = new Date(ep?.ts ?? '');
          const ok = Number.isFinite(d.getTime());
          const day = ok ? String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : '—';
          const tim = ok ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '';
          const kindText = ({ observation: '观察', decision: '决策', outcome: '结果', fact: '事实', preference: '偏好' })[ep?.kind] || '情景';
          const tags = Array.isArray(ep?.tags) && ep.tags.length ? ep.tags.join(' · ') : '';
          return h(
            'div',
            { key: String(ep?.runId ?? ep?.ts ?? kindText) + '-' + (idx ?? 0), className: NS + '-c-mem' },
            h('div', { className: NS + '-c-mem-time' },
              ok
                ? [h('span', { key: 'd', className: 'd' }, day), ' ', h('span', { key: 't', className: 't' }, tim)]
                : h('span', { className: 'none' }, '—'),
            ),
            h('div', { className: NS + '-c-mem-dot' }),
            h('div', { className: NS + '-c-mem-main' },
              h('p', {
                className: NS + '-c-mem-text open',
                dangerouslySetInnerHTML: {
                  __html: '<span style="font-size:10px;color:var(--c-l3);margin-right:6px;">' + kindText + '</span>' + renderMemoryBody(String(ep?.summary ?? ''), query),
                },
              }),
              tags ? h('div', { style: { marginTop: 3, fontSize: 10, color: 'var(--c-l3)' } }, '标签：' + tags) : null,
            ),
          );
        }

        function MemoryModal({ rows, episodes: episodeProp, order, onClose }) {
          const [q, setQ] = React.useState('');
          const [kind, setKind] = React.useState('all');
          const [layer, setLayer] = React.useState('semantic');
          const [scrolled, setScrolled] = React.useState(false);
          const [atBottom, setAtBottom] = React.useState(false);
          const listRef = React.useRef(null);
          const episodes = Array.isArray(episodeProp) ? episodeProp : [];

          React.useEffect(() => {
            const onKey = (e) => {
              if (e.key === 'Escape') onClose();
            };
            document.addEventListener('keydown', onKey);
            return () => document.removeEventListener('keydown', onKey);
          }, [onClose]);

          const counts = {
            all: rows.length,
            fact: rows.filter((r) => r.kind === 'fact').length,
            preference: rows.filter((r) => r.kind === 'preference').length,
          };
          const needle = q.trim().toLowerCase();
          const list = sortMemoryRows(rows, order).filter((r) => {
            if (kind !== 'all' && r.kind !== kind) return false;
            if (!needle) return true;
            return r.body.toLowerCase().includes(needle) || String(r.day ?? '').includes(needle);
          });
          const episodeRows = episodes.slice().sort((a, b) => {
            const cmp = String(a?.ts ?? '').localeCompare(String(b?.ts ?? ''));
            return order === 'newest' ? -cmp : cmp;
          }).filter((ep) => {
            if (!needle) return true;
            return [ep.summary, ep.kind, ep.ts, ...(Array.isArray(ep.tags) ? ep.tags : [])]
              .some((v) => String(v ?? '').toLowerCase().includes(needle));
          });

          // 首屏 / 筛选后重新量一次：内容不超过一屏时不该有底部渐隐
          React.useEffect(() => {
            const el = listRef.current;
            if (el) setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
          }, [list.length]);

          return portal(
            h(
              'div',
              {
                className: NS + '-c-mm-back',
                onClick: (e) => {
                  if (e.target === e.currentTarget) onClose();
                },
              },
              h(
                'div',
                { className: NS + '-c-mm ' + NS + '-c-scope', style: { ...overlayThemeVars() } },
                h(
                  'div',
                  { className: NS + '-c-mm-head' },
                  h('span', { className: 't' }, '记忆'),
                  h('span', { className: 'c num' }, rows.length + ' 条语义 · ' + episodes.length + ' 条情景'),
                  h('button', { className: NS + '-c-mm-x', onClick: onClose, title: '关闭（Esc）' }, '✕'),
                ),
                h(
                  'div',
                  { className: NS + '-c-mm-tools', style: { paddingBottom: 4 } },
                  ...[['semantic', '语义记忆', rows.length], ['episodic', '情景记忆', episodes.length]].map(([k, label, n]) =>
                    h('button', {
                      key: k, type: 'button',
                      className: NS + '-c-mm-chip' + (layer === k ? ' on' : ''),
                      onClick: () => { setLayer(k); setScrolled(false); },
                    }, label, h('span', { className: 'n num' }, n)),
                  ),
                  h('span', { style: { marginLeft: 'auto', fontSize: 11, color: 'var(--c-l3)' } }, '语义：可编辑 · 情景：只读记录'),
                ),
                h(
                  'div',
                  { className: NS + '-c-mm-tools' },
                  h('input', {
                    className: NS + '-c-mm-search',
                    value: q,
                    placeholder: layer === 'semantic' ? '搜索语义记忆内容（如 npm、403、stars）…' : '搜索情景记忆摘要、标签、类型…',
                    onChange: (e) => setQ(e.target.value),
                  }),
                  ...(layer === 'semantic' ? [
                    ['all', '全部'],
                    ['fact', '事实'],
                    ['preference', '偏好'],
                  ].map(([k, label]) =>
                    h(
                      'button',
                      {
                        key: k,
                        className: NS + '-c-mm-chip' + (kind === k ? ' on' : ''),
                        onClick: () => setKind(k),
                      },
                      label,
                      h('span', { className: 'n num' }, counts[k]),
                    ),
                  ) : []),
                ),
                h(
                  'div',
                  {
                    className:
                      NS + '-c-mm-listwrap' + (scrolled ? ' scrolled' : '') + (atBottom ? ' at-bottom' : ''),
                  },
                  h(
                    'div',
                    {
                      className: NS + '-c-mm-list',
                      key: layer,
                      ref: listRef,
                      onScroll: (e) => {
                        const el = e.currentTarget;
                        setScrolled(el.scrollTop > 2);
                        setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
                      },
                    },
                    (layer === 'semantic' ? list : episodeRows).length === 0
                      ? h('div', { className: NS + '-c-mm-empty' }, layer === 'semantic' ? '没有匹配的语义记忆' : '没有匹配的情景记忆')
                      : layer === 'semantic'
                        ? list.map((r, i) => h(MemRow, { key: i, entry: r, query: q.trim() }))
                        : episodeRows.map((ep, i) => episodeRow(ep, q.trim(), i)),
                  ),
                ),
                h(
                  'div',
                  { className: NS + '-c-mm-foot' },
                  h('span', null, layer === 'semantic' ? 'Esc 关闭 · 点击任意一条展开全文' : 'Esc 关闭 · 情景记忆是运行留下的原始记录，只读'),
                  h('span', { className: 'grow' }),
                  layer === 'semantic' && (kind !== 'all' || needle)
                    ? h('span', { className: 'num' }, '筛选出 ' + list.length + ' / ' + rows.length + ' 条')
                    : layer === 'episodic' && needle
                      ? h('span', { className: 'num' }, '筛选出 ' + episodeRows.length + ' / ' + episodes.length + ' 条')
                    : null,
                ),
              ),
            ),
          );
        }

        function BotMemoryCard({ semantic, memories, limit, bot, onChanged, busy }) {
          const rows = memoryRows(semantic);
          const episodes = Array.isArray(memories) ? memories : [];
          const [order, setOrder] = React.useState('newest');
          const [openAll, setOpenAll] = React.useState(false);
          const [atBottom, setAtBottom] = React.useState(false);
          const scrollRef = React.useRef(null);
          // ⭐ v0.3.13（issue #7 问题 3）：此前记忆只能由程序写入，用户想说
          //   「这事处理过了，别再提醒」只能塞进「附加说明」。现在卡片里可以直接
          //   增/改/删事实与偏好，写的就是被注入系统提示的 semantic.json。
          const [editing, setEditing] = React.useState(null); // {kind,index,text}
          const [draft, setDraft] = React.useState('');
          const [saving, setSaving] = React.useState(false);

          const canEdit = !!(bot && bot.id && onChanged);

          /**
           * 行 -> 源数组下标。
           * rows 是「facts 在前、preferences 在后」拼出来的，而记忆正文前面可能带
           * "[MM-DD HH:mm] " 前缀，所以按**完整原文**在源数组里找，比用行号稳妥
           * （排序会打乱顺序，行号对不上）。
           */
          const indexIn = (e) => {
            const src = e.kind === 'preference' ? (semantic?.preferences ?? []) : (semantic?.facts ?? []);
            const want = e.raw != null ? String(e.raw) : e.body;
            const i = src.findIndex((x) => String(x) === want);
            if (i >= 0) return i;
            // 退回「按正文匹配」：万一原文被改写，至少还能定位
            return src.findIndex((x) => parseMemoryEntry(x, e.kind).body === e.body);
          };

          const submit = async (op, kind, index, text) => {
            setSaving(true);
            try {
              const j = await cpost('/memory/update', {
                botId: bot.id, op, kind, index, text,
              });
              if (!j?.ok) throw new Error(j?.message || '保存失败');
              setEditing(null);
              setDraft('');
              if (onChanged) onChanged();
            } catch (e) {
              alert('保存记忆失败：' + String(e?.message ?? e));
            } finally {
              setSaving(false);
            }
          };

          const sorted = sortMemoryRows(rows, order);
          const preview = limit ? sorted.slice(0, limit) : sorted;

          const onScroll = () => {
            const el = scrollRef.current;
            if (!el) return;
            setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
          };

          return h(
            CCard,
            null,
            h(CCardHead, {
              title: '记忆',
              count: rows.length || episodes.length ? episodes.length + ' 条情景 · ' + rows.length + ' 条语义' : '空',
              right: rows.length || episodes.length
                ? h(
                    CLink,
                    { onClick: () => setOrder(order === 'newest' ? 'oldest' : 'newest') },
                    order === 'newest' ? '最新在前' : '最早在前',
                  )
                : null,
            }),
            h(
              'div',
              { className: NS + '-c-card-body tight' },
              rows.length === 0
                ? h(
                    'div',
                    { className: NS + '-c-empty' },
                    h('p', null, '还没有沉淀下来的事实。跑几轮后，他会记住稳定的结论。'),
                    canEdit
                      ? h(
                          CLink,
                          { onClick: () => { setEditing({ kind: 'fact', entry: null }); setDraft(''); } },
                          '＋ 手动添加一条',
                        )
                      : null,
                  )
                : h(
                    'div',
                    { className: NS + '-c-memwrap' + (atBottom ? ' at-bottom' : '') },
                    h(
                      'div',
                      { className: NS + '-c-memscroll', ref: scrollRef, onScroll },
                      preview.map((r, i) =>
                        h(MemRow, {
                          key: i,
                          entry: r,
                          editable: canEdit,
                          saving,
                          // rows 是 facts+prefs 拼起来的，索引要换算回各自的数组
                          onEdit: (e) => {
                            setEditing({ kind: e.kind, entry: e });
                            setDraft(e.body);
                          },
                          onRemove: (e) => submit('remove', e.kind === 'preference' ? 'preference' : 'fact', indexIn(e), ''),
                        }),
                      ),
                    ),
                  ),
            ),
            rows.length > 0 || episodes.length > 0
              ? h(
                  'div',
                  { className: NS + '-c-memfoot' },
                  h(
                    'span',
                    { className: 'num' },
                    limit && preview.length < rows.length
                      ? '显示前 ' + preview.length + ' 条 · 共 ' + rows.length + ' 条'
                      : '共 ' + rows.length + ' 条语义 · 可滚动查看',
                  ),
                  h('span', { className: 'grow' }),
                  canEdit
                    ? h(
                        CLink,
                        { onClick: () => { setEditing({ kind: 'fact', entry: null }); setDraft(''); } },
                        '＋ 新增记忆',
                      )
                    : null,
                  h(CLink, { onClick: () => setOpenAll(true) }, '查看全部（' + episodes.length + ' 情景 · ' + rows.length + ' 语义） →'),
                )
              : null,
            // 编辑面板：/memory/update 直接写 semantic.json（即被注入系统提示的那份）
            editing
              ? h(
                  'div',
                  { className: NS + '-c-memeditor' },
                  h(
                    'div',
                    { className: NS + '-c-memfoot' },
                    h('span', null, editing.entry ? '编辑记忆' : '新增记忆'),
                    h('span', { className: 'grow' }),
                    h(CLink, { onClick: () => { setEditing(null); setDraft(''); } }, '取消'),
                  ),
                  h('textarea', {
                    className: NS + '-c-input',
                    style: { width: '100%', minHeight: 64, resize: 'vertical', marginTop: 6 },
                    value: draft,
                    placeholder: '一句话事实，例如「10-12 的账单已处理，不用再提醒」',
                    onChange: (e) => setDraft(e.target.value),
                  }),
                  h(
                    'div',
                    { style: { display: 'flex', gap: 6, marginTop: 6, alignItems: 'center' } },
                    h(
                      CBtn,
                      {
                        size: 'sm',
                        kind: 'primary',
                        disabled: saving || !draft.trim(),
                        onClick: () =>
                          submit(
                            editing.entry ? 'update' : 'add',
                            editing.kind,
                            editing.entry ? indexIn(editing.entry) : -1,
                            draft.trim(),
                          ),
                      },
                      saving ? '保存中…' : '保存',
                    ),
                    h(
                      'select',
                      {
                        className: NS + '-c-input',
                        style: { width: 110 },
                        value: editing.kind,
                        disabled: !!editing.entry,
                        onChange: (e) => setEditing({ ...editing, kind: e.target.value }),
                      },
                      h('option', { value: 'fact' }, '事实'),
                      h('option', { value: 'preference' }, '偏好'),
                    ),
                    h('span', { className: NS + '-c-card-count' }, '会进入系统提示'),
                  ),
                )
              : null,
            openAll ? h(MemoryModal, { rows, episodes, order, onClose: () => setOpenAll(false) }) : null,
          );
        }

        // ---------- 概览 ----------
        function BotOverview({ bot, detail, act, busy, onDetail, onForm, onOpenRun, onChanged }) {
          const badge = cBotBadge(bot);
          return h(
            'div',
            null,
            h(
              'div',
              { className: NS + '-c-dhead' },
              h(
                'div',
                null,
                h(
                  'div',
                  { className: NS + '-c-dname' },
                  bot.name,
                  h(CPill, { tone: badge.tone }, badge.text),
                ),
                h('div', { className: NS + '-c-drole' }, bot.role),
              ),
              h(
                'div',
                { className: NS + '-c-dactions' },
                h(
                  CBtn,
                  {
                    kind: 'primary',
                    icon: h(IconRun, { size: 13 }),
                    disabled: busy,
                    onClick: () => act('run', bot),
                  },
                  '执行',
                ),
                h(CBtn, { onClick: onDetail }, '查看详情'),
              ),
            ),
            h(BotSituation, { bot, detail, act, busy, onForm }),
            h(BotGoalCard, { bot, detail, busy, onForm }),
            h(BotRunsCard, { runs: detail?.runs ?? [], preview: true, onAll: onDetail, onOpen: onOpenRun, botName: bot.name }),
            h(BotMemoryCard, { semantic: detail?.semantic, memories: detail?.memories, limit: 3, bot, onChanged, busy }),
          );
        }

        // ---------- 通知卡（v0.3.9 刀 2：单 Bot 覆盖，清空即恢复跟随全局） ----------
        function BotNotifyCard({ bot, busy, onChanged }) {
          const [state, setState] = React.useState(null); // { effective, global, overrides }
          const [err, setErr] = React.useState('');
          const [saving, setSaving] = React.useState(false);
          const botId = bot.id;

          const load = React.useCallback(async () => {
            try {
              const j = await cget('/settings?botId=' + encodeURIComponent(botId));
              if (!j?.ok) throw new Error(j?.message || '读取失败');
              setState(j.value ?? null);
              setErr('');
            } catch (e) {
              setErr(String(e?.message ?? e));
            }
          }, [botId]);

          React.useEffect(() => { void load(); }, [load]);

          /** 保存覆盖项；clear 里的键会从单 Bot 文件删除 → 恢复跟随全局 */
          const save = async (patch, clear) => {
            setSaving(true);
            try {
              const j = await cpost('/settings', { botId, settings: patch ?? {}, clear: clear ?? [] });
              if (!j?.ok) throw new Error(j?.message || '保存失败');
              await load();
              onChanged?.();
            } catch (e) {
              setErr(String(e?.message ?? e));
            } finally {
              setSaving(false);
            }
          };

          if (err && !state) {
            return h(CCard, null,
              h(CCardHead, { title: '通知' }),
              h('div', { className: NS + '-c-card-body' }, h('div', { className: NS + '-c-err' }, err)));
          }
          if (!state) {
            return h(CCard, null,
              h(CCardHead, { title: '通知' }),
              h('div', { className: NS + '-c-card-body' }, h('div', { className: NS + '-c-empty' }, h('p', null, '正在读取通知设置…'))));
          }

          const eff = state.effective ?? {};
          const glob = state.global ?? {};
          const overrides = state.overrides ?? [];
          const has = (k) => overrides.indexOf(k) >= 0;
          const disabled = busy || saving;

          /** 一行：左侧标签 + 「跟随全局 / 已覆盖」，右侧开关或时段 + 恢复按钮 */
          const row = (key, label, hint, globalText, control) =>
            h(CRow, {
              label,
              hint: has(key) ? '已覆盖全局 · ' + hint : '跟随全局：' + globalText,
            }, h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
              control,
              has(key)
                ? h(CLink, { onClick: () => void save({}, [key]) }, '恢复跟随')
                : null,
            ));

          const quiet = eff.quietHours;

          return h(CCard, null,
            h(CCardHead, {
              title: '通知',
              right: h('span', { className: NS + '-c-card-count' }, '仅对这个 Bot 生效'),
            }),
            h('div', { className: NS + '-c-card-body' },
              row('notifySystem', '运行完成后系统通知', '关掉后这个 Bot 不再弹桌面通知',
                glob.notifySystem === false ? '关' : '开',
                h(CSwitch, {
                  value: eff.notifySystem !== false,
                  disabled,
                  onChange: (v) => void save({ notifySystem: v }, []),
                })),

              row('notifyOnlyOnDecision', '仅异常时打扰', '自动轮次只在失败/部分成功时提醒',
                glob.notifyOnlyOnDecision !== false ? '开' : '关',
                h(CSwitch, {
                  value: eff.notifyOnlyOnDecision !== false,
                  disabled,
                  onChange: (v) => void save({ notifyOnlyOnDecision: v }, []),
                })),

              h(CRow, {
                label: '免打扰时段',
                hint: has('quietHours')
                  ? '已覆盖全局 · ' + (quiet ? quiet.start + ' – ' + quiet.end : '不启用')
                  : '跟随全局：' + (glob.quietHours ? glob.quietHours.start + ' – ' + glob.quietHours.end : '不启用'),
              }, h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                quiet
                  ? h('div', { style: { display: 'flex', gap: 6 } },
                      h('input', {
                        type: 'time', className: NS + '-c-input', style: { width: 136 },
                        value: quiet.start, disabled,
                        onChange: (e) => void save({ quietHours: { start: e.target.value || '22:00', end: quiet.end } }, []),
                      }),
                      h('input', {
                        type: 'time', className: NS + '-c-input', style: { width: 136 },
                        value: quiet.end, disabled,
                        onChange: (e) => void save({ quietHours: { start: quiet.start, end: e.target.value || '08:00' } }, []),
                      }),
                    )
                  : null,
                h(CSwitch, {
                  value: !!quiet,
                  disabled,
                  onChange: (v) => void save({ quietHours: v ? { start: '22:00', end: '08:00' } : null }, []),
                }),
                has('quietHours') ? h(CLink, { onClick: () => void save({}, ['quietHours']) }, '恢复跟随') : null,
              )),

              err ? h('div', { className: NS + '-c-err', style: { marginTop: 8 } }, err) : null,
              h('div', { className: NS + '-c-hint-block' },
                '只有通知相关项可按 Bot 覆盖；其余设置（预算 / 模型 / 快照）始终针对单个 Bot。'),
            ),
          );
        }


        // ---------- 配置卡（可编辑） ----------
        function BotConfigCard({ bot, detail, busy, onSave }) {
          const [editing, setEditing] = React.useState(false);
          const [name, setName] = React.useState('');
          const [role, setRole] = React.useState('');
          const [note, setNote] = React.useState('');
          const [mode, setMode] = React.useState('none');
          const [hours, setHours] = React.useState(12);
          const [time, setTime] = React.useState('09:00');
          const [days, setDays] = React.useState([1]);
          const [custom, setCustom] = React.useState('');
          const [provider, setProvider] = React.useState('');
          const [modelName, setModelName] = React.useState('');
          const [fallbackProvider, setFallbackProvider] = React.useState('');
          const [fallbackModel, setFallbackModel] = React.useState('');
          const [daily, setDaily] = React.useState('5');
          const [monthly, setMonthly] = React.useState('100');
          const [onExceed, setOnExceed] = React.useState('stop');
          const [providers, setProviders] = React.useState([]);
          const [err, setErr] = React.useState('');
          const goalIsStanding = detail?.goal?.type === 'standing';

          const openEdit = () => {
            setName(bot.name ?? '');
            setRole(bot.role ?? '');
            setNote(bot.systemPromptExtra ?? '');
            const p = parseCadence(detail?.goal?.cadence);
            setMode(p.mode);
            setHours(p.hours);
            setTime(p.time);
            setDays(p.days);
            setCustom(p.custom);
            setProvider(bot.model?.provider ?? '');
            setModelName(bot.model?.model ?? '');
            setFallbackProvider(bot.modelFallback?.provider ?? '');
            setFallbackModel(bot.modelFallback?.model ?? '');
            setDaily(String(bot.budget?.dailyCny ?? 5));
            setMonthly(String(bot.budget?.monthlyCny ?? 100));
            setOnExceed(bot.budget?.onExceed ?? 'stop');
            setErr('');
            setEditing(true);
            void (async () => {
              try {
                const j = await cget('/models');
                if (j?.ok) setProviders(j.value?.available ?? []);
              } catch {
                /* 拿不到就手填 */
              }
            })();
          };

          const save = async () => {
            if (!name.trim() || !role.trim()) {
              setErr('名称和职责不能为空');
              return;
            }
            const d = Number(daily);
            const m = Number(monthly);
            if (!Number.isFinite(d) || d <= 0 || d > 1000) {
              setErr('每日预算需要是 0–1000 之间的数字');
              return;
            }
            if (!Number.isFinite(m) || m < d) {
              setErr('每月预算不能小于每日预算');
              return;
            }
            const cadence = goalIsStanding ? buildCadence(mode, hours, time, days, custom) : undefined;
            const res = await onSave({
              name: name.trim(),
              role: role.trim(),
              systemPromptExtra: note,
              cadence,
              budget: { dailyCny: d, monthlyCny: m, onExceed },
              // v0.3.9 刀 3：模型并入同一 POST，避免「名字改了模型没改」的半失败
              model: { provider, model: modelName },
              // issue #9：不选则 null 清除旧备用模型；后端会校验可用性与不得等于主模型
              modelFallback: fallbackProvider && fallbackModel ? { provider: fallbackProvider, model: fallbackModel } : null,
            });
            if (res?.error) {
              setErr(res.error);
              return;
            }
            setEditing(false);
          };

          if (!editing) {
            const b = detail?.budget;
            const pct = b?.dailyLimit ? Math.min(100, (b.today / b.dailyLimit) * 100) : 0;
            return h(
              CCard,
              null,
              h(CCardHead, {
                title: '配置',
                right: h(CBtn, { size: 'sm', onClick: openEdit, disabled: busy }, '编辑'),
              }),
              h(
                'div',
                { className: NS + '-c-card-body' },
                h(
                  'div',
                  { className: NS + '-c-kv' },
                  h('span', { className: 'k' }, '名称'),
                  h('span', { className: 'v' }, bot.name),
                ),
                h(
                  'div',
                  { className: NS + '-c-kv' },
                  h('span', { className: 'k' }, '模型'),
                  h('span', { className: 'v' }, (bot.model?.provider ?? '—') + ' / ' + (bot.model?.model ?? '—')),
                ),
                h(
                  'div',
                  { className: NS + '-c-kv' },
                  h('span', { className: 'k' }, '备用模型'),
                  h('span', { className: 'v' }, bot.modelFallback ? (bot.modelFallback.provider + ' / ' + bot.modelFallback.model + ' · 仅运行中失败时兜底一次') : '未设置（仅主模型）'),
                ),
                h(
                  'div',
                  { className: NS + '-c-kv' },
                  h('span', { className: 'k' }, '执行周期'),
                  h('span', { className: 'v' }, !detail?.goal ? '未设置目标' : goalIsStanding ? cCadenceText(detail.goal.cadence) : '仅手动执行（一次性）'),
                ),
                h(
                  'div',
                  { className: NS + '-c-kv' },
                  h('span', { className: 'k' }, '预算'),
                  h(
                    'span',
                    { className: 'v' },
                    '每日 ' + fmtCny(bot.budget?.dailyCny) + ' · 每月 ' + fmtCny(bot.budget?.monthlyCny) +
                      ' · ' + (bot.budget?.onExceed === 'stop' ? '超限停止' : '超限降级'),
                  ),
                ),
                h(
                  'div',
                  { className: NS + '-c-kv' },
                  h('span', { className: 'k' }, '今日已用'),
                  h(
                    'span',
                    { className: 'v num' },
                    cMoney(b?.today ?? 0) + ' / ' + cMoney(b?.dailyLimit ?? 0) + '（' + pct.toFixed(1) + '%）',
                  ),
                ),
                h(
                  'div',
                  { className: NS + '-c-kv' },
                  h('span', { className: 'k' }, '工作区'),
                  h('span', { className: 'v mono', title: bot.workspace }, bot.workspace),
                ),
              ),
            );
          }

          const modelsFor = providers.find((x) => x?.provider === provider)?.models ?? [];
          const fallbackModelsFor = providers.find((x) => x?.provider === fallbackProvider)?.models ?? [];
          return h(
            CCard,
            null,
            h(CCardHead, {
              title: '配置',
              right: h(CPill, { tone: 'brand' }, '编辑中'),
            }),
            h(
              'div',
              { className: NS + '-c-card-body' },
              h(
                'div',
                { className: NS + '-c-form' },
                h(
                  'div',
                  { className: NS + '-c-field' },
                  h('label', null, '名称'),
                  h('input', {
                    className: NS + '-c-input',
                    value: name,
                    onChange: (e) => setName(e.target.value),
                    placeholder: 'Bot 名称',
                  }),
                ),
                h(
                  'div',
                  { className: NS + '-c-field' },
                  h('label', null, '模型'),
                  h(
                    'div',
                    { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 } },
                    h(
                      'select',
                      {
                        className: NS + '-c-input',
                        value: provider,
                        onChange: (e) => {
                          setProvider(e.target.value);
                          const first = providers.find((x) => x?.provider === e.target.value)?.models?.[0];
                          if (first) setModelName(first);
                        },
                      },
                      h('option', { value: provider }, provider || '选择 provider'),
                      ...providers.filter((x) => x?.provider !== provider).map((x) =>
                        h('option', { key: x.provider, value: x.provider }, x.provider),
                      ),
                    ),
                    h(
                      'select',
                      {
                        className: NS + '-c-input',
                        value: modelName,
                        onChange: (e) => setModelName(e.target.value),
                      },
                      h('option', { value: modelName }, modelName || '选择模型'),
                      ...modelsFor.filter((m) => m !== modelName).map((m) =>
                        h('option', { key: m, value: m }, m),
                      ),
                    ),
                  ),
                ),
                h(
                  'div',
                  { className: NS + '-c-field wide' },
                  h('label', null, '备用模型（可选，运行中主模型抽风时兜底一次）'),
                  h(
                    'div',
                    { style: { display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, alignItems: 'center' } },
                    h('select',
                      { className: NS + '-c-input', value: fallbackProvider, onChange: (e) => {
                        const v = e.target.value; setFallbackProvider(v);
                        const first = providers.find((x) => x?.provider === v)?.models?.[0];
                        setFallbackModel(first || '');
                      } },
                      h('option', { value: '' }, '不设置备用模型'),
                      // 当前已选 provider 必须有自己的 option，否则原生 select 找不到匹配值，
                      // 会回退显示第一项「不设置备用模型」——用户选了 trae 却看不到选中状态。
                      ...(fallbackProvider ? [h('option', { key: '__current_fallback_provider', value: fallbackProvider }, fallbackProvider)] : []),
                      ...providers.filter((x) => x?.provider !== fallbackProvider).map((x) => h('option', { key: x.provider, value: x.provider }, x.provider)),
                    ),
                    h('select',
                      { className: NS + '-c-input', value: fallbackModel, disabled: !fallbackProvider, onChange: (e) => setFallbackModel(e.target.value) },
                      h('option', { value: fallbackModel || '' }, fallbackModel || '选择备用模型'),
                      ...fallbackModelsFor.filter((m) => m !== fallbackModel).map((m) => h('option', { key: m, value: m }, m)),
                    ),
                    h(CBtn, { size: 'sm', onClick: () => { setFallbackProvider(''); setFallbackModel(''); }, disabled: !fallbackProvider && !fallbackModel }, '清除'),
                  ),
                  h('span', { className: NS + '-c-card-count', style: { marginTop: 4 } }, '主模型运行中 INTERNAL / 空输出且同模型重试仍失败后，才换它再试一次；费用按各自模型计。不影响运行前渠道兜底。'),
                ),
                h(
                  'div',
                  { className: NS + '-c-field wide' },
                  h('label', null, '职责'),
                  h('textarea', {
                    className: NS + '-c-input',
                    rows: 2,
                    value: role,
                    onChange: (e) => setRole(e.target.value),
                    placeholder: '一句话，决定他该怎么干活',
                  }),
                ),
                h(
                  'div',
                  { className: NS + '-c-field wide' },
                  h('label', null, '附加说明（会写进系统提示）'),
                  h('textarea', {
                    className: NS + '-c-input',
                    rows: 3,
                    value: note,
                    onChange: (e) => setNote(e.target.value),
                    placeholder: '可选。稳定的事实、数据源、禁做事项。',
                  }),
                ),
                h(
                  'div',
                  { className: NS + '-c-field wide' },
                  h('label', null, '执行周期'),
                  goalIsStanding ? h('div', null,
                  h(
                    'div',
                    { className: NS + '-c-seg' },
                    ...[
                      ['hours', '每 N 小时'],
                      ['daily', '每天'],
                      ['weekly', '每周'],
                      ['none', '不自动跑'],
                    ].map(([m, label]) =>
                      h(
                        'button',
                        {
                          key: m,
                          type: 'button',
                          className: mode === m ? 'on' : '',
                          onClick: () => setMode(m),
                        },
                        label,
                      ),
                    ),
                  ),
                  mode === 'hours'
                    ? h(
                        'div',
                        { style: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 } },
                        h(CBtn, { size: 'sm', onClick: () => setHours(Math.max(1, hours - 1)) }, '−'),
                        h('span', { className: NS + '-c-card-count num', style: { minWidth: 64, textAlign: 'center' } }, '每 ' + hours + ' 小时'),
                        h(CBtn, { size: 'sm', onClick: () => setHours(Math.min(24, hours + 1)) }, '＋'),
                        h('span', { className: NS + '-c-card-count' }, '整点触发'),
                      )
                    : null,
                  mode === 'daily' || mode === 'weekly'
                    ? h(
                        'div',
                        { style: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' } },
                        h('input', {
                          type: 'time',
                          className: NS + '-c-input',
                          style: { width: 110 },
                          value: time,
                          onChange: (e) => setTime(e.target.value || '09:00'),
                        }),
                        mode === 'weekly'
                          ? h(
                              'div',
                              { style: { display: 'flex', gap: 4 } },
                              ...[
                                [1, '一'], [2, '二'], [3, '三'], [4, '四'], [5, '五'], [6, '六'], [0, '日'],
                              ].map(([d, label]) =>
                                h(
                                  'button',
                                  {
                                    key: d,
                                    type: 'button',
                                    className: NS + '-c-btn sm' + (days.includes(d) ? ' primary' : ' ghost'),
                                    onClick: () =>
                                      setDays((prev) =>
                                        prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d],
                                      ),
                                  },
                                  '周' + label,
                                ),
                              ),
                            )
                          : null,
                      )
                    : null,
                  h('span', { className: NS + '-c-card-count', style: { marginTop: 6 } }, '按宿主机时区触发'),
                  ) : h('div', { style: { fontSize: 12, lineHeight: '19px', padding: '9px 11px', borderRadius: 8, background: 'var(--c-layer2, rgba(255,255,255,.03))', border: '0.5px solid var(--c-stroke, rgba(255,255,255,.08))', color: 'var(--c-l2, #a8a9af)' } },
                    h('b', { style: { color: 'var(--c-l1, #ededf0)' } }, detail?.goal ? '一次性目标 · 仅手动执行，不设周期。' : '还没有目标，暂时没有可调的执行周期。'),
                    detail?.goal ? '做到完成就等你确认归档；需要每天/每周自动跑，请先另设「常驻守护」目标。' : '请先设目标；只有常驻守护目标可以设置周期。',
                  ),
                ),
                h(
                  'div',
                  { className: NS + '-c-field' },
                  h('label', null, '每日预算上限（¥）'),
                  h('input', {
                    className: NS + '-c-input',
                    type: 'number',
                    min: 0.01,
                    max: 1000,
                    step: 0.5,
                    value: daily,
                    onChange: (e) => setDaily(e.target.value),
                  }),
                ),
                h(
                  'div',
                  { className: NS + '-c-field' },
                  h('label', null, '每月预算上限（¥）'),
                  h('input', {
                    className: NS + '-c-input',
                    type: 'number',
                    min: 0.01,
                    step: 1,
                    value: monthly,
                    onChange: (e) => setMonthly(e.target.value),
                  }),
                ),
                h(
                  'div',
                  { className: NS + '-c-field' },
                  h('label', null, '超限行为'),
                  h(
                    'select',
                    {
                      className: NS + '-c-input',
                      value: onExceed,
                      onChange: (e) => setOnExceed(e.target.value),
                    },
                    h('option', { value: 'stop' }, '停止运行'),
                    h('option', { value: 'downgrade' }, '降级到更便宜的模型'),
                  ),
                ),
              ),
              err ? h('div', { style: { marginTop: 10, fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, err) : null,
              h(
                'div',
                { className: NS + '-c-form-foot' },
                h(CBtn, { kind: 'ghost', onClick: () => setEditing(false), disabled: busy }, '取消'),
                h(CBtn, { kind: 'primary', onClick: save, disabled: busy }, busy ? '保存中…' : '保存'),
              ),
            ),
          );
        }

        // ---------- 例行流程（只读，0.3.8 降级） ----------
        // YAML 是开发者词汇；创建走对话（routine_save 工具），面板只读 + 删除。
        function BotRoutinesCard({ bot, routines, busy, onChanged }) {
          const [confirmId, setConfirmId] = React.useState('');
          const [err, setErr] = React.useState('');
          const list = routines ?? [];
          if (list.length === 0) return null;

          const remove = async (r) => {
            if (confirmId !== r.id) {
              setConfirmId(r.id);
              return;
            }
            setConfirmId('');
            try {
              const j = await cpost('/routines/remove', { botId: bot.id, routineId: r.id });
              if (!j?.ok) throw new Error(j?.message || '删除失败');
              onChanged?.();
            } catch (e) {
              setErr(String(e?.message ?? e));
            }
          };

          const triggerText = (t) => {
            const tr = t?.triggers?.[0];
            if (!tr) return '手动触发';
            if (tr.type === 'cron') return '定时 · ' + cCadenceText(tr.expression);
            return '手动触发';
          };

          return h(
            CCard,
            null,
            h(CCardHead, {
              title: '例行流程',
              count: String(list.length),
            }),
            h(
              'div',
              { className: NS + '-c-card-body tight' },
              h(
                'div',
                { className: NS + '-c-empty', style: { marginBottom: 8 } },
                h('p', null, '例行流程是「每次都一模一样的固定步骤」（区别于目标的随机应变）。想加一个：直接在对话里对他说，例如「每周一早上整理下载目录，建成流程」。'),
              ),
              list.map((r) =>
                h(
                  'div',
                  { key: r.id, className: NS + '-c-mem', style: { alignItems: 'center' } },
                  h(
                    'div',
                    { style: { flex: 1, minWidth: 0 } },
                    h('p', null, r.name),
                    h('time', null, (r.description ? r.description + ' · ' : '') + triggerText(r) + ' · ' + r.stepCount + ' 步'),
                  ),
                  h(CBtn, {
                    size: 'sm',
                    kind: 'danger',
                    onClick: () => remove(r),
                    disabled: busy,
                  }, confirmId === r.id ? '确认删除？' : '删除'),
                ),
              ),
              err ? h('div', { style: { marginTop: 8, fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, err) : null,
            ),
          );
        }

        // ---------- 快照总览弹窗（P1：查看全部不再只是死按钮） ----------
        function SnapshotsModal({ snapshots, onClose }) {
          const list = Array.isArray(snapshots) ? snapshots : [];
          React.useEffect(() => {
            const onKey = (e) => { if (e.key === 'Escape') onClose(); };
            document.addEventListener('keydown', onKey);
            return () => document.removeEventListener('keydown', onKey);
          }, [onClose]);
          return portal(
            h('div', { className: NS + '-c-mm-back', onClick: (e) => { if (e.target === e.currentTarget) onClose(); } },
              h('div', { className: NS + '-c-mm ' + NS + '-c-scope', style: { ...overlayThemeVars() }, role: 'dialog', 'aria-modal': 'true', 'aria-label': '快照列表' },
                h('div', { className: NS + '-c-mm-head' },
                  h('span', { className: 't' }, '快照'),
                  h('span', { className: 'c num' }, list.length + ' 个 · 保留最近 10 个'),
                  h('button', { className: NS + '-c-mm-x', onClick: onClose, 'aria-label': '关闭（Esc）', title: '关闭（Esc）' }, '✕'),
                ),
                h('div', { className: NS + '-c-mm-tools', style: { display: 'block', lineHeight: '19px', color: 'var(--c-l2)', fontSize: 12 } },
                  '文件数为 0 的快照也是真实记录：只读轮没有改动工作区，没有文件可回滚，但不是失败。快照只覆盖工作区，不覆盖 CUA 外部操作。',
                ),
                h('div', { className: NS + '-c-mm-listwrap' },
                  h('div', { className: NS + '-c-mm-list' },
                    list.length === 0
                      ? h('div', { className: NS + '-c-mm-empty' }, '还没有快照')
                      : list.map((s) => h('div', { key: s.id, style: { padding: '11px 0', borderTop: '1px solid var(--c-l2b)' } },
                          h('div', { style: { display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' } },
                            h('span', { className: 'mono', style: { fontSize: 11, color: 'var(--c-l1)', wordBreak: 'break-all' } }, s.id),
                            h('span', { className: 'num', style: { marginLeft: 'auto', fontSize: 11, color: 'var(--c-l2)' } }, (s.fileCount ?? 0) + ' 个文件 · ' + (s.totalBytes ?? 0) + ' B'),
                          ),
                          h('div', { style: { fontSize: 11, lineHeight: '18px', color: 'var(--c-l3)', marginTop: 4 } },
                            (s.note || (s.runId ? '运行自动快照' : '手动快照')) + ' · ' + new Date(s.createdAt).toLocaleString('zh-CN', { hour12: false }),
                          ),
                          h('div', { style: { fontSize: 11, lineHeight: '18px', color: 'var(--c-l3)' } },
                            s.runId ? '关联运行 ' + s.runId : '未关联运行',
                          ),
                        )),
                  ),
                ),
                h('div', { className: NS + '-c-mm-foot' },
                  h('span', null, '只读列表 · 回滚入口仍在卡片里，仅对非空快照开放'),
                  h('span', { className: 'grow' }),
                  h(CBtn, { size: 'sm', onClick: onClose }, '关闭'),
                ),
              ),
            ),
          );
        }

        // ---------- 快照与危险区 ----------
        // P1：全空快照也是真实记录，不能把整卡藏起来。卡片展示总数+最近几条；
        // 「查看全部」打开 SnapshotsModal；回滚仍只对含文件的快照开放。
        function BotSnapshotsCard({ bot, detail, busy, act }) {
          const [confirmRollback, setConfirmRollback] = React.useState('');
          const [confirmDelete, setConfirmDelete] = React.useState(false);
          const [showAll, setShowAll] = React.useState(false);
          const snaps = detail?.snapshots ?? [];
          const usage = detail?.snapshotUsage;
          const nonEmpty = snaps.filter((s) => (s.fileCount ?? 0) > 0);
          const hasFileSnapshots = nonEmpty.length > 0;
          const dangerZone = h(
            'div',
            { className: NS + '-c-danger' },
            h('span', { className: 'lb' }, '危险操作 · 不可恢复'),
            h(
              CBtn,
              {
                size: 'sm',
                kind: 'danger',
                disabled: busy,
                onClick: () => {
                  if (!confirmDelete) {
                    setConfirmDelete(true);
                    return;
                  }
                  setConfirmDelete(false);
                  act('botDelete', bot);
                },
              },
              confirmDelete ? '确认删除？不可恢复' : '删除这个 Bot',
            ),
          );
          return h(
            CCard,
            null,
            h(CCardHead, {
              title: '快照与回滚',
              count: usage ? usage.count + ' 个快照 · ' + Math.round((usage.bytes || 0) / 1024) + ' KB' : String(snaps.length) + ' 个快照',
              right: snaps.length ? h('div', { style: { display: 'flex', gap: 6 } },
                h(CBtn, { size: 'sm', onClick: () => setShowAll(true) }, '查看全部 ' + snaps.length + ' 个'),
                h(CBtn, { size: 'sm', disabled: busy, onClick: () => act('snapshot', bot) }, '打快照'),
              ) : null,
            }),
            h(
              'div',
              { className: NS + '-c-card-body tight' },
              snaps.length === 0
                ? h('div', { className: NS + '-c-empty' }, h('p', null, '还没有快照。真实执行前会自动打一个；也可以现在手动打一个。'))
                : !hasFileSnapshots
                  ? h('div', null,
                      h('div', { style: { fontSize: 12, lineHeight: '20px', color: 'var(--c-l2)', padding: '2px 0 8px' } },
                        '这 ' + snaps.length + ' 个快照的文件数都是 0。这个 Bot 只调用只读工具（如 http_get），没有改动工作区，所以没有文件可回滚——空快照不是失败。',
                      ),
                      snaps.slice(0, 3).map((s) => h(
                        'div',
                        { key: s.id, className: NS + '-c-run', style: { gridTemplateColumns: '6px minmax(0,1fr) auto' } },
                        h('span', { className: NS + '-c-dot idle' }),
                        h('div', { style: { minWidth: 0 } },
                          h('div', { style: { color: 'var(--c-l1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                            (s.runId ? '运行前自动快照' : '手动快照') + ' · ' + cWhen(s.createdAt),
                          ),
                          h('div', { style: { fontFamily: 'ui-monospace, monospace', fontSize: 10, color: 'var(--c-l3)', overflowWrap: 'anywhere' } }, s.id),
                        ),
                        h('span', { className: 'id' }, (s.fileCount ?? 0) + ' 个文件 · ' + Math.round((s.totalBytes || 0) / 1024) + ' KB'),
                      )),
                      snaps.length > 3 ? h('div', { style: { fontSize: 11, color: 'var(--c-l3)', paddingTop: 6 } }, '卡片只列最近 3 个；上方「查看全部」可看全部 ' + snaps.length + ' 个。') : null,
                    )
                  : nonEmpty.slice(0, 8).map((s) =>
                      h(
                        'div',
                        { key: s.id, className: NS + '-c-run', style: { gridTemplateColumns: '6px minmax(0,1fr) auto auto' } },
                        h('span', { className: NS + '-c-dot ok' }),
                        h('span', { style: { color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                          (s.note || (s.runId ? '运行前自动快照' : '手动快照')) + ' · ' + cWhen(s.createdAt),
                        ),
                        h('span', { className: 'id' }, s.fileCount + ' 个文件 · ' + Math.round((s.totalBytes || 0) / 1024) + ' KB'),
                        h(
                          CBtn,
                          {
                            size: 'sm',
                            kind: confirmRollback === s.id ? 'danger' : undefined,
                            disabled: busy,
                            onClick: () => {
                              if (confirmRollback !== s.id) {
                                setConfirmRollback(s.id);
                                return;
                              }
                              setConfirmRollback('');
                              act('rollback', bot, { snapshotId: s.id });
                            },
                          },
                          confirmRollback === s.id ? '确认回滚？' : '回滚',
                        ),
                      ),
                    ),
              dangerZone,
            ),
            showAll ? h(SnapshotsModal, { snapshots: snaps, onClose: () => setShowAll(false) }) : null,
          );
        }

        // ---------- 详情页 ----------
        function BotDetailPane({ bot, detail, act, busy, onBack, onForm, onSaveConfig, onChanged, onAllRuns, onOpenRun }) {
          const badge = cBotBadge(bot);
          // 列表摘要不含模型 / 预算 / 工作区；配置卡必须吃完整 identity
          const full = detail?.bot ?? bot;
          return h(
            'section',
            { className: NS + '-c-pane' },
            h(
              'header',
              { className: NS + '-c-pane-head' },
              h(
                'div',
                { className: 'row' },
                h('button', { type: 'button', className: NS + '-c-back', onClick: onBack }, '← 概览'),
                h('span', { className: NS + '-c-dname' }, bot.name),
                h(CPill, { tone: badge.tone }, badge.text),
                h(
                  'div',
                  { className: NS + '-c-dactions', style: { marginLeft: 'auto' } },
                  h(
                    CBtn,
                    {
                      kind: 'primary',
                      disabled: busy,
                      icon: h(IconRun, { size: 13 }),
                      onClick: () => act('run', bot),
                    },
                    '执行',
                  ),
                ),
              ),
              h('div', { className: NS + '-c-drole' }, bot.role),
            ),
            h(FirstRunGuide, { bot, detail, act, busy }),
            h(BotSituation, { bot, detail, act, busy, onForm }),
            h(BotGoalCard, { bot, detail, busy, onForm }),
            h(BotRunsCard, { runs: detail?.runs ?? [], preview: false, onAll: onAllRuns, onOpen: onOpenRun, botName: bot.name }),
            h(BotMemoryCard, { semantic: detail?.semantic, memories: detail?.memories, bot: full, onChanged, busy }),
            h(BotRoutinesCard, { bot, routines: detail?.routines ?? [], busy, onChanged }),
            h(CuaCardV04, { bot: full, detail, busy, onChanged }),
            h(BotConfigCard, { bot: full, detail, busy, onSave: onSaveConfig }),
            h(BotNotifyCard, { bot: full, busy, onChanged }),
            h(BotSnapshotsCard, { bot: full, detail, busy, act }),
            h(PackCardV04, { bot: full }),
          );
        }

        // ---------- 运行记录 tab ----------
        function ConsoleRuns({ bots, busy, onOpenRun, day, onClearDay, onDeleted }) {
          const [runs, setRuns] = React.useState(null);
          const [confirmDelId, setConfirmDelId] = React.useState('');
          const [deletingId, setDeletingId] = React.useState('');
          const [delErr, setDelErr] = React.useState('');
          const [health, setHealth] = React.useState(null);
          const [filter, setFilter] = React.useState('all');
          const [page, setPage] = React.useState(1);
          const [totalAll, setTotalAll] = React.useState(0);
          const [pages, setPages] = React.useState(1);
          const [err, setErr] = React.useState('');
          // ⭐ v0.4.0 用户要求：运行历史必须是真正的分页，不再用滚动列表 / 无限加载。
          //    每页 10 条，页码由服务端计算；切页只请求当页。
          const pageSize = 10;

          const load = React.useCallback(async (p) => {
            try {
              const qs = '/runs/aggregate?page=' + p + '&pageSize=' + pageSize + (filter === 'all' ? '' : '&botId=' + encodeURIComponent(filter)) + (day ? '&day=' + encodeURIComponent(day) : '');
              const j = await cget(qs);
              if (!j?.ok) throw new Error(j?.message || '读取失败');
              const list = (j.value?.runs ?? []).slice();
              list.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
              setRuns(list);
              setHealth(j.value?.health ?? null);
              setTotalAll(Number(j.value?.total ?? j.value?.loaded ?? list.length));
              setPages(Number(j.value?.pages ?? Math.max(1, Math.ceil(list.length / pageSize))));
              setErr('');
            } catch (e) {
              setErr(String(e?.message ?? e));
            }
          }, [bots, filter, day]);

          React.useEffect(() => { void load(page); }, [load, page]);
          React.useEffect(() => { setPage(1); }, [day, filter]);

          const list = runs ?? [];
          const safe = Math.min(page, pages);
          const hasMore = safe < pages;

          const pageBtns = [];
          for (let i = 1; i <= pages; i++) {
            if (pages > 7 && i > 2 && i < pages - 1 && Math.abs(i - safe) > 1) {
              if (pageBtns[pageBtns.length - 1] !== '…') pageBtns.push('…');
              continue;
            }
            pageBtns.push(i);
          }

          return h(
            CCard,
            null,
            h(CCardHead, {
              title: '运行记录',
              count: runs ? '共 ' + totalAll + ' 条 · 每页 ' + pageSize + ' 条' : '读取中…',
              right: h(
                'div',
                { style: { display: 'flex', gap: 8, alignItems: 'center' } },
                health
                  ? h('span', { className: NS + '-c-card-count num', title: '近 N 轮成功率' },
                      '成功率 ' + Math.round((health.successRate ?? 0) * 100) + '% · ' + (health.sample ?? 0) + ' 轮')
                  : null,
                h(
                  'select',
                  {
                    className: NS + '-c-input',
                    style: { width: 180 },
                    value: filter,
                    onChange: (e) => {
                      setFilter(e.target.value);
                      setPage(1);
                    },
                  },
                  h('option', { value: 'all' }, '全部 Bot'),
                  ...bots.map((b) => h('option', { key: b.id, value: b.id }, b.name)),
                ),
                day ? h('span', { className: NS + '-c-chip' }, '日期 ' + day, h('button', { type: 'button', onClick: () => onClearDay && onClearDay(), style: { marginLeft: 6, border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer' } }, '×')) : null,
                h(CBtn, {
                  size: 'sm',
                  onClick: () => {
                    const lines = ['# 运行记录 · 第 ' + safe + ' / ' + pages + ' 页', '', ...list.map((r) => '- ' + cWhen(r.startedAt) + ' · ' + statusText(r.status) + ' · ' + r.botName + ' · ' + fmtCost(r.usage) + ' · #' + r.id)];
                    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
                    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'runs-page-' + safe + '.md'; document.body.appendChild(a); a.click();
                    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
                  },
                }, '导出本页 .md'),
                h(CBtn, { size: 'sm', onClick: () => void load(page), disabled: busy }, '刷新'),
              ),
            }),
            h(
              'div',
              { className: NS + '-c-card-body tight' },
              err ? h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, err) : null,
              delErr ? h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, '删除失败：' + delErr + '（记录仍在，可重试）') : null,
              !runs
                ? h('div', { className: NS + '-c-empty' }, h('p', null, '正在读取运行记录…'))
                : list.length === 0
                  ? h('div', { className: NS + '-c-empty' }, h('p', null, '还没有运行记录。'))
                  : list.map((r) =>
                      h(
                        'div',
                        {
                          key: r.id,
                          className: NS + '-c-run',
                          style: { cursor: 'pointer', gridTemplateColumns: '6px 40px minmax(0,1fr) auto auto auto auto 12px' },
                          onClick: () => onOpenRun(r),
                        },
                        h('span', {
                          className:
                            NS + '-c-dot ' +
                            (r.status === 'success' ? 'ok' : r.status === 'failed' ? 'err' : 'warn'),
                        }),
                        h('span', { className: 'st' + (r.status === 'success' ? '' : ' err') }, statusText(r.status)),
                        h('span', { className: 'wh num' }, cWhen(r.startedAt) + ' · ' + cTriggerText(r.trigger)),
                        h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, r.botName),
                        h('span', { className: 'cs num', title: fmtCost(r.usage) }, fmtCostShort(r.usage)),
                        h('span', { className: 'id' }, '#' + String(r.id).slice(0, 8)),
                        h(
                          'span',
                          { className: NS + '-c-rowdel', onClick: (e) => e.stopPropagation() },
                          confirmDelId === r.id
                            ? [
                                h('button', {
                                  key: 'ok', type: 'button', className: NS + '-c-row-btn ' + NS + '-c-row-ok',
                                  disabled: deletingId === r.id,
                                  'aria-label': '确认删除运行记录 #' + r.id,
                                  onClick: async () => {
                                    setDeletingId(r.id); setDelErr('');
                                    try {
                                      const j = await cpost('/runs/delete', { botId: r.botId, runId: r.id, confirm: true });
                                      if (!j?.ok) throw new Error(j?.message || '删除失败');
                                      setConfirmDelId('');
                                      if (j.value?.deleted === false) {
                                        // 已被别处删掉：同样刷新，但不重复提示失败
                                        await load(page);
                                        if (onDeleted) onDeleted(r);
                                        return;
                                      }
                                      const nextPage = list.length - 1 === 0 && safe > 1 ? safe - 1 : safe;
                                      if (nextPage !== page) setPage(nextPage); else await load(page);
                                      if (onDeleted) onDeleted(r);
                                    } catch (e) { setDelErr(String(e?.message ?? e)); }
                                    finally { setDeletingId(''); }
                                  },
                                }, deletingId === r.id ? '删除中…' : '确认删除'),
                                h('button', {
                                  key: 'cancel', type: 'button', className: NS + '-c-row-btn',
                                  disabled: deletingId === r.id,
                                  onClick: () => { setConfirmDelId(''); setDelErr(''); },
                                }, '取消'),
                              ]
                            : h('button', {
                                type: 'button',
                                className: NS + '-c-row-btn ' + NS + '-c-del',
                                title: '删除这条运行记录',
                                'aria-label': '删除运行记录 #' + r.id,
                                onClick: () => { setConfirmDelId(r.id); setDelErr(''); },
                              }, h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
                                  h('path', { d: 'M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }))),
                        ),
                        h('span', { className: 'cv' }, h(IconChevron, { size: 12 })),
                      ),
                    ),
              pages > 1
                ? h(
                    'div',
                    { className: NS + '-c-pager' },
                    h(CBtn, { size: 'sm', disabled: safe <= 1, onClick: () => setPage(safe - 1) }, '上一页'),
                    h(
                      'div',
                      { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } },
                      pageBtns.map((n, i) =>
                        n === '…'
                          ? h('span', { key: 'e' + i, style: { padding: '0 4px', color: 'var(--dsw-alias-label-tertiary)' } }, '…')
                          : h(
                              CBtn,
                              { key: n, size: 'sm', kind: n === safe ? 'primary' : undefined, onClick: () => setPage(n) },
                              String(n),
                            ),
                      ),
                    ),
                    h(CBtn, { size: 'sm', disabled: safe >= pages, onClick: () => setPage(safe + 1) }, '下一页'),
                    h('span', { className: NS + '-c-card-count num' }, '第 ' + safe + ' / ' + pages + ' 页'),
                  )
                : null,
            ),
          );
        }


        // ---------- 开关 / 设置 ----------
        function CSwitch({ value, onChange, disabled }) {
          return h(
            'button',
            {
              type: 'button',
              role: 'switch',
              'aria-checked': value ? 'true' : 'false',
              className: NS + '-c-switch' + (value ? ' on' : ''),
              onClick: () => onChange(!value),
              disabled,
            },
            h('span', { className: 'knob' }),
          );
        }

        function CRow({ label, hint, children }) {
          return h(
            'div',
            { className: NS + '-c-setting' },
            h(
              'div',
              { style: { flex: 1, minWidth: 0 } },
              h('div', { className: NS + '-c-setting-label' }, label),
              hint ? h('div', { className: NS + '-c-setting-hint' }, hint) : null,
            ),
            children,
          );
        }

        function ConsoleSettings({ bots, busy }) {
          const [s, setS] = React.useState(null);
          const [err, setErr] = React.useState('');
          const [notice, setNotice] = React.useState('');
          const [confirmClear, setConfirmClear] = React.useState(false);

          React.useEffect(() => {
            void (async () => {
              try {
                const j = await cget('/settings');
                if (!j?.ok) throw new Error(j?.message || '读取失败');
                setS(j.value?.effective ?? null);
              } catch (e) {
                setErr(String(e?.message ?? e));
              }
            })();
          }, []);

          const patch = async (key, value) => {
            const next = { ...(s ?? {}), [key]: value };
            setS(next);
            const j = await cpost('/settings', { settings: { [key]: value } });
            if (!j?.ok) setErr(j?.message || '保存失败');
          };

          const clearAll = async () => {
            if (!confirmClear) {
              setConfirmClear(true);
              return;
            }
            setConfirmClear(false);
            let removed = 0;
            for (const b of bots) {
              const j = await cpost('/runs/clear', { botId: b.id, confirm: true });
              if (j?.ok) removed += j.value?.removed ?? 0;
            }
            setNotice('已清空 ' + removed + ' 条运行记录');
          };

          if (err) {
            return h(CCard, null, h(CCardHead, { title: '设置' }), h('div', { className: NS + '-c-card-body' }, h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 13 } }, err)));
          }
          if (!s) {
            return h(CCard, null, h(CCardHead, { title: '设置' }), h('div', { className: NS + '-c-card-body' }, h('div', { className: NS + '-c-empty' }, h('p', null, '正在读取设置…'))));
          }

          return h(
            'div',
            null,
            h(
              CCard,
              null,
              h(CCardHead, { title: '通知' }),
              h(
                'div',
                { className: NS + '-c-card-body' },
                h(CRow, {
                  label: '运行完成后系统通知',
                  hint: '轮询新完成的运行；首次需要在系统弹窗里授权通知权限',
                }, h(CSwitch, {
                  value: s.notifySystem !== false,
                  onChange: (v) => patch('notifySystem', v),
                  disabled: busy,
                })),
                h(CRow, {
                  label: '仅异常时打扰',
                  hint: '自动轮次只在失败 / 部分成功时提醒；手动点「执行」始终通知',
                }, h(CSwitch, {
                  value: s.notifyOnlyOnDecision !== false,
                  onChange: (v) => patch('notifyOnlyOnDecision', v),
                  disabled: busy,
                })),
                h(
                  CRow,
                  {
                    label: '免打扰时段',
                    hint: s.quietHours ? s.quietHours.start + ' – ' + s.quietHours.end + '（支持跨午夜）' : '未启用',
                  },
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                    s.quietHours
                      ? h(
                          'div',
                          { style: { display: 'flex', gap: 6 } },
                          h('input', {
                            type: 'time',
                            className: NS + '-c-input',
                            style: { width: 150 },
                            value: s.quietHours.start,
                            onChange: (e) => patch('quietHours', { ...s.quietHours, start: e.target.value || '22:00' }),
                          }),
                          h('input', {
                            type: 'time',
                            className: NS + '-c-input',
                            style: { width: 150 },
                            value: s.quietHours.end,
                            onChange: (e) => patch('quietHours', { ...s.quietHours, end: e.target.value || '08:00' }),
                          }),
                        )
                      : null,
                    h(CSwitch, {
                      value: !!s.quietHours,
                      onChange: (v) => patch('quietHours', v ? { start: '22:00', end: '08:00' } : null),
                      disabled: busy,
                    }),
                  ),
                ),
                h(CRow, {
                  label: '每日简报',
                  hint: s.dailyBrief
                    ? '每天 09:00（本机时间）弹一条昨日报；成功单次不再逐条通知，失败仍通知' + (s.notifySystem === false ? '。注意：系统通知总开关已关闭，不会弹出' : '')
                    : '关闭 · 仍按上面的通知规则逐条提醒；开启后每天 09:00 汇总昨天',
                }, h(CSwitch, {
                  value: s.dailyBrief === true,
                  onChange: (v) => patch('dailyBrief', v),
                  disabled: busy,
                })),
              ),
            ),
            h(
              CCard,
              null,
              h(CCardHead, { title: '界面' }),
              h(
                'div',
                { className: NS + '-c-card-body' },
                h(CRow, {
                  label: '侧边栏图标入口',
                  hint: '在左侧边栏显示 Bot 图标；关闭后仍可从「设置 → 插件 → Bot」进入',
                }, h(CSwitch, {
                  value: s.sidebarEntry !== false,
                  onChange: (v) => {
                    patch('sidebarEntry', v);
                    try {
                      sidebarController.apply(v);
                    } catch {
                      /* 注册失败不影响保存 */
                    }
                  },
                  disabled: busy,
                })),
              ),
            ),
            h(
              CCard,
              null,
              h(CCardHead, { title: '数据' }),
              h(
                'div',
                { className: NS + '-c-card-body' },
                h(CRow, {
                  label: '运行记录',
                  hint: '清空所有 Bot 的运行记录；目标与记忆保留',
                }, h(CBtn, {
                  size: 'sm',
                  kind: 'danger',
                  onClick: clearAll,
                  disabled: busy || !bots.length,
                }, confirmClear ? '确认清空？不可恢复' : '清空记录')),
                notice ? h('div', { style: { marginTop: 8, fontSize: 12, color: 'var(--dsw-alias-state-success-primary)' } }, notice) : null,
              ),
            ),
            h(ConfigAdvancedV04, { busy }),
          );
        }

        // ---------- 诊断 tab ----------
        function ConsoleDoctor() {
          const [report, setReport] = React.useState(null);
          const [err, setErr] = React.useState('');
          const [busy, setBusy] = React.useState(false);
          const [copied, setCopied] = React.useState('');

          const load = React.useCallback(async () => {
            setBusy(true);
            try {
              const j = await cget('/doctor');
              if (!j?.ok) throw new Error(j?.message || '读取失败');
              setReport(j.value);
              setErr('');
            } catch (e) {
              setErr(String(e?.message ?? e));
            } finally {
              setBusy(false);
            }
          }, []);

          React.useEffect(() => {
            void load();
          }, [load]);

          const checks = report?.checks ?? [];
          const okChecks = checks.filter((c) => c.level === 'ok').length;
          const allChecksOk = checks.length > 0 && okChecks === checks.length;
          const tone = (level) =>
            level === 'error'
              ? 'var(--dsw-alias-state-error-primary)'
              : level === 'warn'
                ? 'var(--dsw-alias-state-warn-primary)'
                : 'var(--dsw-alias-state-success-primary)';

          return h(
            CCard,
            null,
            h(CCardHead, {
              title: '诊断',
              count: report ? 'v' + report.version : null,
              right: h(
                'div',
                { style: { display: 'flex', gap: 8, alignItems: 'center' } },
                report ? h(CPill, { tone: allChecksOk ? 'ok' : 'warn' }, okChecks + '/' + checks.length + ' 通过') : null,
                h(CBtn, { size: 'sm', onClick: () => void load(), disabled: busy }, busy ? '读取中…' : '刷新'),
                h(CBtn, {
                  size: 'sm',
                  onClick: async () => {
                    try {
                      await navigator.clipboard.writeText(report?.text ?? '');
                      setCopied('已复制');
                      setTimeout(() => setCopied(''), 1500);
                    } catch {
                      setCopied('复制失败');
                    }
                  },
                }, copied || '复制诊断'),
              ),
            }),
            h(
              'div',
              { className: NS + '-c-card-body' },
              err
                ? h('div', { style: { fontSize: 13, color: 'var(--dsw-alias-state-error-primary)' } }, '诊断不可用：' + err)
                : !report
                  ? h('div', { className: NS + '-c-empty' }, h('p', null, '正在读取诊断…'))
                  : (report.checks ?? []).map((c) =>
                      h(
                        'div',
                        { key: c.id, className: NS + '-c-kv', style: { alignItems: 'flex-start', gridTemplateColumns: '10px minmax(0,1fr)' } },
                        h('span', {
                          style: {
                            width: 8,
                            height: 8,
                            borderRadius: 999,
                            background: tone(c.level),
                            marginTop: 6,
                          },
                        }),
                        h(
                          'div',
                          { style: { minWidth: 0 } },
                          h('div', { style: { fontSize: 14, lineHeight: '22px', fontWeight: 500 } }, c.title),
                          h('div', { style: { fontSize: 13, lineHeight: '20px', color: 'var(--dsw-alias-label-secondary)', wordBreak: 'break-word' } }, c.detail),
                          c.hint ? h('div', { className: NS + '-c-hint', style: { fontSize: 12, lineHeight: '18px', marginTop: 2 } }, '下一步：' + c.hint) : null,
                        ),
                      ),
                    ),
              report && allChecksOk ? h('div', { className: NS + '-c-hint', style: { fontSize: 12, lineHeight: '18px', marginTop: 10 } },
                '下一步：四层都正常，只说明插件加载与可用模型探测没报错；工具副作用登记、价格未知与 CUA Gate 0 在「设置 → 高级」另行核对。',
              ) : null,
              report?.text
                ? h('details', { style: { marginTop: 14 } },
                    h('summary', { style: { cursor: 'pointer', fontSize: 12, fontWeight: 600, color: LABEL_2 } }, '诊断文本（可复制贴 issue）'),
                    h('pre', {
                      style: { margin: '8px 0 0', padding: 10, borderRadius: R_SM, background: BG_L3, fontSize: 11, lineHeight: 1.7, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', maxHeight: 240, overflow: 'auto' },
                    }, report.text),
                  )
                : null,
              report?.env
                ? h('div', { className: NS + '-c-adv-sec', style: { marginTop: 14 } },
                    h('div', { className: NS + '-c-adv-title' }, '运行环境'),
                    h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 8, marginTop: 8 } },
                      ...[
                        ['插件版本', 'v' + report.env.pluginVersion],
                        ['DSH 宿主版本', report.env.dshVersion ? 'v' + report.env.dshVersion : '宿主未提供'],
                        ['加载时间', report.env.loadedAt ? cWhen(report.env.loadedAt) : '—'],
                        ['Node', report.env.nodeVersion ?? '—'],
                        ['工具注册', (report.env.registeredCount ?? '—') + ' / ' + (report.env.expectedTools ?? '—')],
                        ['数据目录', report.env.homeDir],
                        ['时区', Intl.DateTimeFormat().resolvedOptions().timeZone],
                      ].map(([k, v]) => h('div', { key: k, className: NS + '-c-kv' }, h('span', null, k), h('b', { style: { wordBreak: 'break-all' } }, String(v)))),
                    ),
                  )
                : null,
            ),
          );
        }

        // ---------- 控制台外壳 ----------
        // v0.4.0：诊断页顶部先展示首跑漏斗（A5），下面是既有四层自检。
        const ConsoleDoctorWithFunnel = () => h('div', null, h(FunnelCardV04, null), h(CuaGateCardV04, null), h(ConsoleDoctor, null));

        function BotConsole() {
          const [tab, setTab] = React.useState('bots');
          const [detailView, setDetailView] = React.useState(false);
          const [data, setData] = React.useState(null);
          const [sel, setSel] = React.useState(null);
          const [detail, setDetail] = React.useState(null);
          const [busy, setBusy] = React.useState(false);
          const [notice, setNotice] = React.useState('');
          const [err, setErr] = React.useState('');
          const [form, setForm] = React.useState(null);
          const [openRun, setOpenRun] = React.useState(null);
          const [runsTab, setRunsTab] = React.useState('history');
          const [runsDay, setRunsDay] = React.useState('');

          const bots = data?.bots ?? [];
          const selected = bots.find((b) => b.id === sel) || bots[0] || null;

          const refresh = React.useCallback(async () => {
            try {
              const j = await cget('/overview');
              if (!j?.ok) throw new Error(j?.message || '读取失败');
              setData(j.value);
              const list = j.value?.bots ?? [];
              setSel((prev) =>
                prev && list.some((b) => b.id === prev) ? prev : list[0]?.id ?? null,
              );
            } catch (e) {
              setErr(String(e?.message ?? e));
            }
          }, []);

          const loadDetail = React.useCallback(async (botId) => {
            if (!botId) {
              setDetail(null);
              return;
            }
            try {
              const j = await cget('/bot?botId=' + encodeURIComponent(botId));
              if (!j?.ok) throw new Error(j?.message || '读取详情失败');
              setDetail(j.value);
            } catch (e) {
              setErr(String(e?.message ?? e));
            }
          }, []);

          React.useEffect(() => {
            funnelOnce('panel_opened');
            void refresh();
          }, [refresh]);

          React.useEffect(() => {
            void loadDetail(selected?.id);
          }, [selected?.id, loadDetail]);

          React.useEffect(() => {
            if (!busy || !selected?.id) return;
            const t = setInterval(() => {
              void loadDetail(selected.id);
            }, 3000);
            return () => clearInterval(t);
          }, [busy, selected?.id, loadDetail]);

          const act = React.useCallback(
            async (kind, bot, extra) => {
              if (!bot?.id && kind !== 'botCreate') return;
              setBusy(true);
              setErr('');
              setNotice('');
              try {
                const res = await runBotAction(kind, bot, extra);
                if (res.error) setErr(res.error);
                if (res.notice) setNotice(res.notice);
                if (res.deleted) {
                  setSel(null);
                  setDetail(null);
                  setDetailView(false);
                }
                if (kind === 'botCreate') funnelOnce('bot_created');
                if (kind === 'dry') funnelOnce('first_dryrun');
                if (kind === 'run') funnelOnce('first_realrun');
                await refresh();
                if (kind === 'botCreate' && res.value?.id) setSel(res.value.id);
                if (!res.deleted && sel) await loadDetail(sel);
              } catch (e) {
                setErr(String(e?.message ?? e));
              } finally {
                setBusy(false);
              }
            },
            [refresh, loadDetail, sel],
          );

          const saveConfig = React.useCallback(
            async (payload) => {
              if (!selected?.id) return { error: '没有选中的 Bot' };
              setBusy(true);
              setErr('');
              try {
                // v0.3.9 刀 3：资料 / 模型 / 预算 / 节奏 一次提交（服务端按段校验）
                const j = await cpost('/bot/update', { botId: selected.id, ...payload });
                if (!j?.ok) return { error: j?.message || '保存失败' };
                setNotice('已保存');
                await refresh();
                await loadDetail(selected.id);
                return {};
              } catch (e) {
                return { error: String(e?.message ?? e) };
              } finally {
                setBusy(false);
              }
            },
            [selected, refresh, loadDetail],
          );

          const today = data?.stats?.todayCostCny ?? 0;
          const pending = bots.reduce(
            (n, b) => n + (b.pendingConfirmCount || 0) + (b.awaitingReviewCount || 0) + (b.blocked ? 1 : 0),
            0,
          );
          const nextRunIso = bots.map((b) => b.goalNextRunAt).filter(Boolean).sort()[0] || '';
          const waitingBots = bots.filter((b) => b.blocked || b.pendingConfirmCount > 0 || b.awaitingReviewCount > 0).length;
          const hb = data?.heartbeat;
          const hbMin = hb?.lastBeatAt ? Math.max(0, Math.floor((hb.staleMs || 0) / 60_000)) : null;

          const alert =
            err || notice
              ? h(
                  'div',
                  { className: NS + '-c-alert ' + (err ? 'err' : 'ok') },
                  h('span', { style: { flex: 1, minWidth: 0, whiteSpace: 'pre-wrap' } }, err || notice),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: NS + '-c-alert-x',
                      onClick: () => (err ? setErr('') : setNotice('')),
                      title: '关闭',
                    },
                    '×',
                  ),
                )
              : null;

          const stats = h(
            'section',
            { className: NS + '-c-stats' },
            h(CStat, { k: '今日花费', v: cMoney(today), hint: bots.length + ' 个 Bot 合计' }),
            h(CStat, { k: 'Bot 总数', v: String(bots.length), unit: '个', hint: pending ? pending + ' 个在等你' : '暂无待处理' }),
            h(CStat, { k: '待你处理', v: String(pending), unit: '项', hint: pending ? '确认 / 阻塞 / 接续' : '一切都在自动推进' }),
            h(CStat, {
              k: '调度心跳',
              v: hbMin == null ? '—' : String(hbMin),
              unit: hbMin == null ? '' : '分钟前',
              hint: hb?.isStale ? '可能已休眠' : '后台每 30 秒检查一次',
            }),
          );

          // ⭐ v0.4.0 用户 2026-12-17 要求：概览按 Bot 数量自适应——
          //   1 个 Bot 保持单行（单卡占满整行）；2 个及以上自动双列。
          const botsView = bots.length
            ? h(
                'div',
                null,
                h(
                  'div',
                  { className: NS + '-c-overview-head' },
                  h(
                    'div',
                    null,
                    h('h2', { className: NS + '-c-overview-title' }, waitingBots > 0 ? '今天，' + bots.length + ' 个 Bot 里 ' + waitingBots + ' 个在等你' : '今天，' + bots.length + ' 个 Bot 正在自己跑'),
                    h('p', { className: NS + '-c-overview-sub' }, '巡检在跑 · ' + (nextRunIso ? '下次自动执行 ' + cWhen(nextRunIso) : '当前没有自动节奏，可手动执行') + ' · 点任意卡片查看详情 / 执行 / 调目标'),
                  ),
                  h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginLeft: 'auto' } },
                    h(CBtn, { size: 'sm', onClick: () => { setDetailView(false); setTab('runs'); setRunsTab('brief'); } }, '看今天的简报'),
                    h(CBtn, { size: 'sm', kind: 'primary', onClick: () => setForm({ kind: 'createBot' }) }, '＋ 新建 Bot'),
                  ),
                ),
                h(BotGrid, {
                  bots,
                  onOpen: (id) => {
                    setSel(id);
                    setDetailView(true);
                  },
                }),
                h(
                  'div',
                  { className: NS + '-c-overview-note' },
                  '每个 Bot 有独立工作区与快照；真实执行前自动打快照，可在详情页回滚。CUA 打开的是工作区以外的真实应用，快照不能回滚它。',
                ),
              )
            : h(EmptyOverviewV04, {
                onCreate: (prefill) => setForm({ kind: 'createBot', prefill }),
                onCreateBlank: () => setForm({ kind: 'createBot' }),
              });

          const detailPane = selected
            ? h(
                'div',
                { className: NS + '-c-split' },
                h(BotRail, {
                  bots,
                  selectedId: selected.id,
                  onSelect: (id) => {
                    setSel(id);
                    // ⭐ 点「当前已选中的同一个 Bot」时 id 不变，loadDetail 的
                    //    useEffect 依赖数组只有 selected?.id，不会重新触发；
                    //    若这里再 setDetail(null)，详情就永久停在「正在读取」。
                    //    同 id 直接重载，其余情况走 effect。
                    if (id === selected?.id) void loadDetail(id);
                    else setDetail(null);
                  },
                  onCreate: () => setForm({ kind: 'createBot' }),
                  fill: true,
                }),
                h(BotDetailPane, {
                  bot: selected,
                  detail: detail && detail.bot?.id === selected.id ? detail : null,
                  act,
                  busy,
                  onBack: () => setDetailView(false),
                  onForm: setForm,
                  onSaveConfig: saveConfig,
                  onChanged: () => void loadDetail(selected.id),
                  onAllRuns: () => {
                    setDetailView(false);
                    setTab('runs');
                  },
                  onOpenRun: setOpenRun,
                }),
              )
            : null;

          const other =
            tab === 'runs'
              ? h(
                  'div',
                  null,
                  h(
                    'div',
                    { className: NS + '-c-subtabs', role: 'tablist' },
                    h('button', { type: 'button', role: 'tab', 'aria-selected': runsTab === 'history' ? 'true' : 'false', className: NS + '-c-subtab' + (runsTab === 'history' ? ' active' : ''), onClick: () => setRunsTab('history') }, '运行历史'),
                    h('button', { type: 'button', role: 'tab', 'aria-selected': runsTab === 'brief' ? 'true' : 'false', className: NS + '-c-subtab' + (runsTab === 'brief' ? ' active' : ''), onClick: () => setRunsTab('brief') }, '每日简报'),
                  ),
                  runsTab === 'brief'
                    ? h(DailyBrief, { day: runsDay, onViewDay: (d) => { setRunsDay(d); setRunsTab('history'); } })
                    : h(ConsoleRuns, { bots, busy, onOpenRun: setOpenRun, day: runsDay, onClearDay: () => setRunsDay(''), onDeleted: () => { void refresh(); if (sel) void loadDetail(sel); } }),
                )
              : tab === 'settings'
                ? h(ConsoleSettings, { bots, busy })
                : tab === 'doctor'
                  ? h(ConsoleDoctorWithFunnel)
                  : tab === 'feedback'
                    ? h(FeedbackPageV044)
                    : null;

          return h(
            'div',
            { className: NS + '-c' },
            h(
              'div',
              { className: NS + '-c-page' + (detailView ? ' split' : '') },
              h(
                'div',
                { className: NS + '-c-content' },
                h(
                  'header',
                  { className: NS + '-c-head' },
                  h(
                    'div',
                    { className: NS + '-c-head-left' },
                    h('div', { className: NS + '-c-mark' }, h(IconBot, { size: 18 })),
                    h(
                      'div',
                      null,
                      h('h1', { className: NS + '-c-title' }, 'dsh-bot'),
                      h('p', { className: NS + '-c-sub' }, '常驻 AI 队友 · 记得住、守得住、收得回'),
                    ),
                  ),
                  h(
                    'div',
                    { className: NS + '-c-head-actions' },
                    h(
                      CBtn,
                      {
                        kind: 'ghost',
                        icon: h(IconRefresh, { size: 14, spinning: busy }),
                        // 刷新要连详情一起重载：只拉列表时，详情若因任何原因为空
                        // （例如上面那个同 id 点击）用户就没有自救手段。
                        onClick: () => {
                          void refresh();
                          if (selected?.id) void loadDetail(selected.id);
                        },
                        disabled: busy,
                      },
                      '刷新',
                    ),
                    h(PackImportButtonV04, { label: '导入配方' }),
                    h(
                      CBtn,
                      {
                        kind: 'primary',
                        icon: h(
                          'svg',
                          { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none' },
                          h('path', {
                            d: 'M12 5v14M5 12h14',
                            stroke: 'currentColor',
                            strokeWidth: 1.8,
                            strokeLinecap: 'round',
                          }),
                        ),
                        onClick: () => setForm({ kind: 'createBot' }),
                      },
                      '新建 Bot',
                    ),
                  ),
                ),
                h(CTabs, {
                  tab,
                  onTab: (id) => {
                    setTab(id);
                    setDetailView(false);
                  },
                  meta: '共 ' + bots.length + ' 个 Bot · 今日 ' + cMoney(today),
                }),
                !detailView && alert ? h('div', { style: { marginTop: 12 } }, alert) : null,
                !detailView && tab === 'bots' ? stats : null,
                tab === 'bots'
                  ? detailView
                    ? detailPane
                    : botsView
                  : h('div', { style: { marginTop: 16 } }, other),
              ),
            ),
            detailView && alert
              ? h('div', { className: NS + '-c-toast ' + (err ? 'err' : 'ok') }, alert)
              : null,
            form && form.kind === 'createBot'
              ? h(NewBotModalV04, {
                  form,
                  busy,
                  onClose: () => setForm(null),
                  onSubmit: (kind, extra) => {
                    setForm(null);
                    void act(kind, { id: undefined, model: {} }, extra);
                  },
                })
              : form
                ? h(
                    'div',
                    {
                      className: NS + '-c-modal',
                      onMouseDown: (e) => {
                        if (e.target === e.currentTarget) setForm(null);
                      },
                    },
                    h(
                      'div',
                      { className: NS + '-c-modal-card', style: { ...overlayThemeVars() } },
                      h(FormPanel, {
                        form,
                        busy,
                        onClose: () => setForm(null),
                        onSubmit: (kind, extra) => {
                          const target =
                            bots.find((x) => x.id === form.botId) ||
                            { id: form.botId, name: form.botName, model: {} };
                          setForm(null);
                          void act(kind, target, extra);
                        },
                      }),
                    ),
                  )
                : null,
            openRun
              ? h(RunDetailModal, {
                  run: openRun,
                  onClose: () => setOpenRun(null),
                  onDelete: async (run) => {
                    const botId = run?.botId || openRun?.botId || sel;
                    try {
                      const j = await cpost('/runs/delete', { botId, runId: run.id, confirm: true });
                      if (!j?.ok) return { error: j?.message || '删除失败' };
                      if (j.value?.deleted === false) setNotice('该记录已不存在，已刷新');
                      else setNotice('已删除运行记录 #' + run.id);
                      await refresh();
                      if (sel) await loadDetail(sel);
                      return {};
                    } catch (e) { return { error: String(e?.message ?? e) }; }
                  },
                })
              : null,
          );
        }
        /** 主面板页：点侧边栏图标后，右侧显示的内容（设置 + 诊断） */
        function BotPanelPage() {
          try {
            return h(BotConsole, null);
          } catch (e) {
            report('main-panel-render-error', String(e?.message ?? e));
            return null;
          }
        }

        /** 首次运行询问：是否在侧边栏显示入口（只问一次） */
        function SidebarEntryPrompt() {
          const [show, setShow] = React.useState(() => {
            try {
              return !localStorage.getItem('dsh-bot:sidebarPrompted');
            } catch {
              return false;
            }
          });
          if (!show) return null;
          const choose = (enabled) => {
            try {
              localStorage.setItem('dsh-bot:sidebarPrompted', '1');
            } catch {
              /* 忽略 */
            }
            setShow(false);
            try {
              sidebarController.apply(enabled);
            } catch {
              /* 注册失败不影响保存 */
            }
            try {
              void fetch('/_dsh-bot/settings', {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-dsh-bot': '1' },
                body: JSON.stringify({ settings: { sidebarEntry: enabled } }),
              }).catch(() => {});
            } catch {
              /* 忽略 */
            }
          };
          return h(
            'div',
            {
              style: {
                position: 'fixed',
                inset: 0,
                zIndex: 9999,
                background: 'rgba(0, 0, 0, 0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: FONT,
              },
            },
            h(
              'div',
              {
                style: {
                  width: 380,
                  background: BG_L2,
                  border: `1px solid ${BORDER_L1}`,
                  borderRadius: R_LG,
                  padding: '16px 18px',
                  color: LABEL_1,
                  boxShadow: 'var(--dsw-shadow-lv3)',
                },
              },
              h('div', { style: { fontSize: 13, fontWeight: 600, marginBottom: 6 } }, '在侧边栏显示 Bot 入口？'),
              h(
                'div',
                { style: { fontSize: 11, color: LABEL_3, lineHeight: 1.7, marginBottom: 12 } },
                '开启后左侧边栏会出现 dsh-bot 图标，点一下就在右侧打开 Bot 设置页。之后可在「设置 → Bot → 界面」里随时关闭。',
              ),
              h(
                'div',
                { style: { display: 'flex', gap: 8, justifyContent: 'flex-end' } },
                h(Btn, { onClick: () => choose(false) }, '先不显示'),
                h(Btn, { kind: 'primary', onClick: () => choose(true) }, '显示（推荐）'),
              ),
            ),
          );
        }

        function BotSettingsSection() {
          try {


            // 0.3.8：官方设置页的 Bot 分区与主页面共用同一套组件，
            //   消除两套 UI 的行为漂移（旧版「清空记录」只清第一个 Bot，新版清全部）。
            return h(
              'div',
              { className: NS + '-c-vars', style: { padding: '4px 0 16px', fontFamily: FONT, color: LABEL_1, maxWidth: 900 } },
              h(ConsoleSettings, { bots: [], busy: false }),
              h('div', { style: { height: 12 } }),
              h(ConsoleDoctor, null),
            );
          } catch (e) {
            report('settings-section-render-error', String(e?.message ?? e));
            return null;
          }
        }

        // v0.3.9 刀1：快捷条取代旧完整面板；「管理中心」走 ctx.layout.selectPanel
        ctx.slots.inject('conversation.input.dock', () =>
          ctx.slots.register(
            { name: 'conversation.input.dock', id: 'dsh-bot', order: 20 },
            () => h(DockBar, { ctx, onOpenConsole: () => openConsole(ctx) }),
          ),
        );

        // ⭐ 注册到 DSH 官方设置页（settings.section）
        //
        // 之前我判断「DSH 没有通用 settings slot」，那是错的——
        // 官方确实有 `settings.section`，第三方插件（如壁纸引擎）就在用：
        //
        //   ctx.slots.inject("settings.section", () =>
        //     ctx.slots.register(
        //       { name: "settings.section", id: "wallpaper-engine",
        //         order: 500, label: () => "壁纸引擎" },
        //       () => React.createElement(Section),
        //     ))
        //
        // 契约：只收 id / order / label（图标由官方 shell 按 id 硬编码兜底齿轮）。
        //
        // ⚠️ 这一段必须**完全隔离**：
        //   · 老版本宿主没有这个座位 → inject 回调不执行，正常
        //   · 新宿主有但契约不同 → 抛错也不能影响下面的 report
        //   · 组件本身渲染失败 → 已在 BotSettingsSection 内部 try/catch
        // 所以用独立的 try/catch 包住，且不改变任何后续控制流。
        try {
          if (ctx?.slots?.inject) {
            ctx.slots.inject('settings.section', () =>
              ctx.slots.register(
                {
                  name: 'settings.section',
                  id: 'dsh-bot',
                  order: 600,
                  label: () => 'Bot',
                },
                BotSettingsSection,
              ),
            );
            report('ok', 'settings.section registered');
          } else {
            report('settings-section-skip', 'ctx.slots.inject 不可用');
          }
        } catch (e) {
          // 注册失败只影响"设置页里没有 Bot 分区"，
          // 但绝不能让它把 client 的激活状态搞坏
          report('settings-section-error', String(e?.message ?? e));
        }
// ============================================================
// v0.4.0 · 概览网格 / 每日简报 / 高级配置 / CUA（92-console-v04.js）
// 从 90-console 拆出：C1 深度拆分的第一步；仍是同一 IIFE 的组成部分，行为不变。
// ============================================================
        // ============================================================
        // v0.4.0 · 概览网格（用户 2026-12-17 明确要求）
        //   只有 1 个 Bot：保持单行布局（一张卡占满一行）
        //   2 个及以上：自动切成双列
        // ============================================================
        function BotGrid({ bots, onOpen }) {
          const cols = bots.length > 1 ? 2 : 1;
          const fmtMs = (ms) => (typeof ms === 'number' && ms >= 0 ? (ms >= 1000 ? (ms / 1000).toFixed(1) + ' 秒' : Math.round(ms) + ' 毫秒') : '');
          return h(
            'div',
            {
              className: NS + '-c-botgrid',
              style: { display: 'grid', gridTemplateColumns: 'repeat(' + cols + ', minmax(0, 1fr))', gap: 12, marginTop: 16 },
            },
            ...bots.map((b) => {
              const badge = cBotBadge(b);
              // 顶部概览由 /overview 的 BotSummary 驱动：必须读后端明确回传的
              // goalCadence（嵌套的 b.goal 从来不在 BotSummary 里，旧写法会让所有
              // 目标都显示成「不自动执行」）。兼容旧调用仍回退到 b.goal?.cadence。
              const goalType = b.goalType || b.goal?.type;
              const isOneShot = goalType === 'one-shot';
              const cadenceCron = isOneShot ? '' : (b.goalCadence || b.goal?.cadence);
              const cad = isOneShot ? '仅手动执行（一次性）' : cadenceCron ? cCadenceText(cadenceCron) : '不自动执行';
              const nextText = !isOneShot && b.goalNextRunAt ? ' · 下次 ' + cWhen(b.goalNextRunAt) : '';
              const lastParts = [];
              if (b.lastRunAt) {
                lastParts.push(statusText(b.lastRunStatus));
                const dur = fmtMs(b.lastRunDurationMs);
                if (dur) lastParts.push(dur);
                if (b.lastRunCostKind === 'unknown') lastParts.push('费用未知');
                else if (b.lastRunCostKind === 'free') lastParts.push('免费');
                else if (typeof b.lastRunCostCny === 'number') lastParts.push(cMoney(b.lastRunCostCny));
              }
              const lastFacts = b.lastRunAt ? lastParts.join(' · ') : '还没有运行记录';
              const names = Array.isArray(b.lastRunToolNames) ? b.lastRunToolNames : [];
              const toolsFacts = !b.lastRunAt
                ? '—'
                : names.length
                  ? names.join(' / ') + ' · ' + (b.lastRunToolCount ?? 0) + ' 次'
                  : (b.lastRunToolCount ? '工具 ' + b.lastRunToolCount + ' 次' : '无工具调用');
              const snapshotLabel = (b.snapshotCount ?? 0) + ' 个' +
                ((b.snapshotCount ?? 0) > 0 && b.snapshotNonEmptyCount === 0 ? '（全空）' : '');
              const memorySnapshot = '记忆 ' + (b.memoryCount ?? 0) + ' 条 · 快照 ' + snapshotLabel;
              const fact = (k, v) => h('div', { style: { minWidth: 0 } },
                h('div', { style: { fontSize: 11, lineHeight: '17px', color: 'var(--c-l3)' } }, k),
                h('div', { className: 'num', style: { fontSize: 12, lineHeight: '19px', color: 'var(--c-l1)', overflowWrap: 'anywhere' } }, v),
              );
              return h(
                'div',
                {
                  key: b.id,
                  className: NS + '-c-botcard',
                  role: 'button',
                  tabIndex: 0,
                  style: { cursor: 'pointer' },
                  onClick: () => onOpen(b.id),
                  onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(b.id); } },
                },
                h(
                  'div',
                  { className: NS + '-c-botcard-head' },
                  h('span', { className: NS + '-c-dot ' + badge.dot }),
                  h('span', { className: NS + '-c-botcard-name' }, b.name),
                  h(CPill, { tone: badge.tone }, badge.text),
                ),
                h('div', { className: NS + '-c-botcard-role' }, b.role),
                h('div', { className: NS + '-c-botcard-goal' },
                  h('span', { className: NS + '-c-botcard-goal-k' }, '守：'),
                  b.goalDescription || b.goalProgress || '还没有设目标，不会自动跑',
                ),
                h('div', { className: NS + '-c-botcard-meta' },
                  h('span', null, '节奏：' + cad + nextText),
                ),
                h(
                  'div',
                  { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, paddingTop: 9, borderTop: '0.5px solid var(--c-stroke, rgba(255,255,255,.08))' } },
                  fact('最近一轮', lastFacts),
                  fact('本轮工具', toolsFacts),
                  fact('记忆 / 快照', memorySnapshot),
                ),
                h(
                  'div',
                  { className: NS + '-c-botcard-foot' },
                  h('span', { className: 'num' }, (b.runCount ?? 0) + ' 次运行 · 上次 ' + (b.lastRunAt ? cWhen(b.lastRunAt) : '从未')),
                  h('span', { className: 'num', style: { marginLeft: 'auto' } }, '今日 ' + cMoney(b.todayCostCny ?? 0)),
                ),
              );
            }),
          );
        }

        // ============================================================
        // v0.4.0 · 每日简报（A3）
        //   布局要求（用户 2026-12-17）：卡片等高、卡与卡之间留出间距，
        //   不允许出现高矮不齐 / 贴在一起的卡片。
        // ============================================================
        function DailyBrief({ day: outerDay, onViewDay }) {
          const [day, setDay] = React.useState(outerDay || '');
          const [data, setData] = React.useState(null);
          const [err, setErr] = React.useState('');
          React.useEffect(() => {
            if (day) return;
            const d = new Date(Date.now() - 86400000);
            setDay(d.toLocaleDateString('en-CA'));
          }, [day]);
          React.useEffect(() => {
            if (!day) return;
            let alive = true;
            (async () => {
              try {
                const j = await cget('/brief?day=' + encodeURIComponent(day));
                if (!alive) return;
                if (!j?.ok) throw new Error(j?.message || '读取失败');
                setData(j.value);
                setErr('');
              } catch (e) { setErr(String(e?.message ?? e)); }
            })();
            return () => { alive = false; };
          }, [day]);
          const cardStyle = { height: '100%', display: 'flex', flexDirection: 'column', margin: 0 };
          return h(
            'div',
            { style: { display: 'grid', gap: 14 } },
            err ? h('div', { className: NS + '-c-alert err' }, err) : null,
            h(
              CCard,
              { style: cardStyle },
              h(CCardHead, {
                title: '每日简报',
                count: data ? data.day : '读取中…',
                right: h(
                  'div',
                  { style: { display: 'flex', gap: 8, alignItems: 'center' } },
                  h('input', {
                    type: 'date',
                    className: NS + '-c-input',
                    value: day,
                    onChange: (e) => setDay(e.target.value),
                  }),
                  data?.day ? h(CBtn, { size: 'sm', onClick: () => onViewDay && onViewDay(data.day) }, '查看这一天的运行 →') : null,
                  h(CBtn, { size: 'sm', onClick: () => { if (data) { const blob = new Blob([data.markdown], { type: 'text/markdown' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = data.day + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 800); } } }, '导出 .md'),
                ),
              }),
              h(
                'div',
                { className: NS + '-c-card-body' },
                data
                  ? h(
                      'div',
                      { style: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 } },
                      h('div', { className: NS + '-c-brief-stat' }, h('span', null, '运行次数'), h('b', null, data.totals.runs + ' 次'), h('small', null, data.totals.ok + ' 成功 / ' + data.totals.failed + ' 失败')),
                      h('div', { className: NS + '-c-brief-stat' }, h('span', null, '已计价花费'), h('b', null, '¥' + Number(data.totals.costCny).toFixed(4)), h('small', null, data.totals.unknownRuns ? '另 ' + data.totals.unknownRuns + ' 次未知，不计' : '全部有价格')),
                      h('div', { className: NS + '-c-brief-stat' }, h('span', null, '需要你处理'), h('b', null, data.totals.needHuman + ' 条'), h('small', null, '巡检没有停')),
                      h('div', { className: NS + '-c-brief-stat' }, h('span', null, '归档'), h('b', { style: { fontSize: 12, fontWeight: 500, wordBreak: 'break-all' } }, data.archivePath || '—'), h('small', null, '本地 Markdown')),
                    )
                  : h('div', { className: NS + '-c-empty' }, h('p', null, '正在生成本地简报…')),
              ),
            ),
            data
              ? h(
                  'div',
                  { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 14, alignItems: 'stretch' } },
                  h(
                    CCard,
                    { style: cardStyle },
                    h(CCardHead, { title: '需要你处理', count: data.items.length + ' 条' }),
                    h(
                      'div',
                      { className: NS + '-c-card-body', style: { flex: 1 } },
                      data.items.length
                        ? data.items.map((it) =>
                            h('div', { key: it.runId, className: NS + '-c-brief-item' },
                              h('b', null, it.botName),
                              h('span', null, it.message),
                            ),
                          )
                        : h('div', { className: NS + '-c-empty', style: { height: '100%', minHeight: 96 } }, h('p', null, '这一天没有需要你处理的事。'), h('p', { style: { fontSize: 11 } }, '没有异常也保留各 Bot 的一句话结论。')),
                    ),
                  ),
                  h(
                    CCard,
                    { style: cardStyle },
                    h(CCardHead, { title: '各 Bot 一句话', count: data.bots.length + ' 个' }),
                    h(
                      'div',
                      { className: NS + '-c-card-body', style: { flex: 1 } },
                      data.bots.length
                        ? data.bots.map((b) =>
                            h('div', { key: b.botId, className: NS + '-c-brief-line' },
                              h('div', { className: NS + '-c-brief-bot' }, b.bot, h('span', { className: 'num' }, b.runs + ' 次 · ¥' + Number(b.costCny).toFixed(4))),
                              h('div', { className: NS + '-c-brief-say' }, b.summary || '本轮没有产出摘要。'),
                            ),
                          )
                        : h('div', { className: NS + '-c-empty' }, h('p', null, '这一天没有 Bot 运行。')),
                    ),
                  ),
                )
              : null,
            data?.recent?.length
              ? h(CCard, { style: cardStyle },
                  h(CCardHead, { title: '归档', count: '最近 ' + data.recent.length + ' 天 · 本地 Markdown' }),
                  h('div', { className: NS + '-c-card-body tight' },
                    h('div', { className: NS + '-c-note ok', style: { marginBottom: 8 } }, '归档路径：' + (data.archivePath || '~/.dsh/bot/reports/YYYY-MM/YYYY-MM-DD.md') + '。每一天一份 Markdown，按需导出。'),
                    ...data.recent.map((d) => h('button', {
                      key: d.day,
                      type: 'button',
                      className: NS + '-c-rule',
                      style: { width: '100%', border: 'none', background: d.day === data.day ? 'color-mix(in srgb, ' + BRAND + ' 8%, transparent)' : 'transparent', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' },
                      onClick: () => setDay(d.day),
                    },
                      h('span', null, d.day + (d.day === data.day ? ' · 当前' : '')),
                      h('span', { className: 'num' }, d.runs + ' 次 · ' + (d.needHuman ? d.needHuman + ' 待办' : '无待办') + ' · ¥' + Number(d.costCny).toFixed(4)),
                    )),
                  ),
                )
              : null,
          );
        }


        // ============================================================
        // v0.4.0 · D2 CUA 受控接入卡（默认关闭；仅手动；快照不回滚外部操作）
        // ============================================================
        // ============================================================
        // v0.4.1 实验性手动 CUA：宿主受管可见会话 + Client openSession 握手 + 停止
        // ============================================================
        function CuaCardV04({ bot, detail, busy, onChanged }) {
          const [status, setStatus] = React.useState(null);
          const [confirmOn, setConfirmOn] = React.useState(false);
          const [confirmRun, setConfirmRun] = React.useState(false);
          const [task, setTask] = React.useState('');
          const [err, setErr] = React.useState('');
          const [localBusy, setLocalBusy] = React.useState(false);
          const load = React.useCallback(async () => {
            try { const j = await cget('/cua/status?botId=' + encodeURIComponent(bot.id)); if (j?.ok && j.value) setStatus(j.value); } catch { /* keep previous */ }
          }, [bot.id]);
          React.useEffect(() => {
            void load();
            const timer = setInterval(() => { void load(); }, 2000);
            return () => clearInterval(timer);
          }, [load]);
          const allowed = Array.isArray(bot.capabilities?.allowedTools) ? bot.capabilities.allowedTools : [];
          const enabled = !!status?.enabled;
          const active = status?.active || null;
          const terminal = ['completed', 'denied', 'timed_out', 'stopped', 'failed'].includes(String(active?.stage || ''));
          const running = !!active && !terminal;
          const stageText = { waiting_session: '等待打开可见会话', starting: '正在准备宿主会话', waiting_approval: '正在等你在会话中授权', running: '正在操作电脑', stopping: '正在停止', completed: '已完成', denied: '已拒绝 · 未执行', timed_out: '授权超时 · 未执行', stopped: '已停止', failed: '失败' }[String(active?.stage || '')] || '';
          const ui = (() => { try { return ctx?.get?.('uiWorkspace') ?? ctx?.uiWorkspace; } catch { return null; } })();
          const openOnly = async (sessionId) => {
            if (!ui?.openSession) throw new Error('当前界面不能自动打开会话，请在左侧会话列表点击新会话。');
            await Promise.resolve(ui.openSession(sessionId));
          };
          const tryFocusAndStart = async (runId, sessionId) => {
            setErr(''); setLocalBusy(true);
            try {
              if (!ui?.openSession) throw new Error('当前界面不能自动打开会话；请在左侧打开新会话后点「打开会话并继续」。');
              let opened = false;
              for (let i = 0; i < 12; i++) { try { await openOnly(sessionId); opened = true; break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
              if (!opened) throw new Error('新会话还没有出现在界面列表，请稍候点「打开会话并继续」。');
              const j = await cpost('/cua/ready', { runId, sessionId, confirm: true });
              if (!j?.ok) throw new Error(j?.message || '启动电脑操作失败');
              await load();
            } catch (e) { setErr(String(e?.message ?? e)); } finally { setLocalBusy(false); }
          };
          const startRun = async () => {
            setErr(''); setLocalBusy(true);
            try {
              const j = await cpost('/cua/run', { botId: bot.id, confirm: true, dryRun: false, ...(task.trim() ? { task: task.trim() } : {}) });
              if (!j?.ok) throw new Error(j?.message || '启动电脑操作失败');
              setConfirmRun(false);
              await tryFocusAndStart(j.value.runId, j.value.sessionId);
            } catch (e) { setErr(String(e?.message ?? e)); } finally { setLocalBusy(false); }
          };
          const stopRun = async () => {
            if (!active?.runId) return; setErr(''); setLocalBusy(true);
            try { const j = await cpost('/cua/stop', { runId: active.runId, confirm: true }); if (!j?.ok) throw new Error(j?.message || '停止失败'); await load(); }
            catch (e) { setErr(String(e?.message ?? e)); } finally { setLocalBusy(false); }
          };
          const setCua = async (next) => {
            setErr('');
            const base = allowed.length ? allowed.slice() : ['read', 'glob', 'grep', 'web_fetch', 'web_search', 'http_get'];
            const tools = next ? (base.includes('cua') ? base : [...base, 'cua']) : base.filter((x) => x !== 'cua');
            const j = await cpost('/bot/update', { botId: bot.id, allowComputerUse: !!next, allowedTools: tools });
            if (!j?.ok) { setErr(j?.message || '保存失败'); return; }
            setConfirmOn(false); if (onChanged) onChanged(); await load();
          };
          const tone = running ? 'warn' : terminal ? (active.stage === 'completed' ? 'ok' : 'muted') : status?.available ? 'ok' : (!status?.hostReady ? 'err' : 'muted');
          const pill = running ? stageText : terminal ? stageText : status?.available ? '可用（仅手动）' : (status?.code === 'HOST_UNAVAILABLE' ? '当前不可用' : enabled ? '已开启 · 等待使用' : '默认关闭');
          const actionBtn = (text, fn, kind, disabled) => h(CBtn, { size: 'sm', kind, disabled: disabled || localBusy || busy, onClick: fn }, text);
          const body = [];
          if (!status) body.push(h('div', { key: 'load', style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' } }, '正在检查电脑操作环境…'));
          else {
            body.push(h('div', { key: 'head', style: { display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' } },
              h('div', { style: { flex: '1 1 320px', minWidth: 0 } },
                h('div', { style: { fontSize: 13, fontWeight: 600, color: tone === 'err' ? 'var(--dsw-alias-state-error-primary)' : tone === 'ok' ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-label-primary)' } }, running || terminal ? stageText : status.title),
                h('div', { style: { fontSize: 12, lineHeight: '19px', color: 'var(--dsw-alias-label-secondary)', marginTop: 3 } }, active?.note || status.detail),
              ),
              running ? actionBtn('停止', () => void stopRun(), 'danger') : null,
            ));
            if (running && active) {
              body.push(h('div', { key: 'active', className: NS + '-c-note ' + (active.stage === 'waiting_approval' ? 'warn' : 'ok'), style: { marginTop: 8 } },
                h('b', null, '本机电脑操作会话：'), ' ', active.sessionId,
                active.stage === 'waiting_approval' ? '　授权卡应在已打开的 DSH 会话里，请在那里允许或拒绝。' : '',
                h('div', { style: { display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' } },
                  active.stage === 'waiting_session'
                    ? actionBtn('打开会话并继续', () => void tryFocusAndStart(active.runId, active.sessionId), 'primary')
                    : actionBtn('打开会话', async () => { try { await openOnly(active.sessionId); } catch (e) { setErr(String(e?.message ?? e)); } }, 'ghost'),
                ),
              ));
            }
            if (running) {
              body.push(h('div', { key: 'limits', style: { fontSize: 11, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)', marginTop: 8 } },
                '仅用户在场手动运行：没有定时/后台 CUA；拒绝、超时、停止后不会自动重试。真实桌面操作不能被工作区快照回滚；长期只保存脱敏状态与 token 估算，不保存原始截图或键盘输入。',
              ));
            } else if (status.code === 'HOST_UNAVAILABLE') {
              body.push(h('div', { key: 'host', className: NS + '-c-note warn', style: { marginTop: 8 } }, '缺少受管会话能力。请确认 DSH 为 0.3.0-rc.4 或更新版本并重载 dsh-bot；本插件不会退回无 Agent 调用或宽权限 standard/ptc 会话。'));
              if (enabled) body.push(h('div', { key: 'revoke', style: { marginTop: 8 } }, actionBtn('撤销 CUA 授权', () => void setCua(false), 'ghost')));
            } else if (!enabled) {
              if (confirmOn) body.push(h('div', { key: 'enable-confirm', className: NS + '-c-note err', style: { marginTop: 8 } },
                h('div', null, '电脑操作会真实操作桌面应用，工作区快照无法回滚；启用后仍只在你手动发起、且宿主会话弹出应用/系统输入授权并由你允许后才执行。'),
                h('div', { style: { display: 'flex', gap: 8, marginTop: 8 } }, actionBtn('我已知晓，开启（仅手动）', () => void setCua(true), 'primary'), actionBtn('取消', () => setConfirmOn(false), 'ghost')),
              ));
              else body.push(h('div', { key: 'enable', style: { marginTop: 8 } }, actionBtn('开启电脑操作（仅手动）…', () => setConfirmOn(true), 'ghost', false)));
            } else if (confirmRun) {
              body.push(h('div', { key: 'run-confirm', className: NS + '-c-note err', style: { marginTop: 8 } },
                h('div', null, '即将真实操作本机桌面，不是演习。开始后会打开一个可见 DSH 会话；应用/系统输入授权卡由你本人在该会话中处理。可随时停止；不会自动重试；不能快照回滚。'),
                h('div', { style: { marginTop: 8, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, '补充这次任务（可选；留空则按当前职责与目标执行）：'),
                h('textarea', { rows: 2, value: task, onChange: (e) => setTask(e.target.value), placeholder: '例如：打开记事本，写一句测试文字，然后停手让我检查。', style: { width: '100%', boxSizing: 'border-box', marginTop: 4, fontFamily: 'inherit', fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8, padding: '6px 8px' } }),
                h('div', { style: { display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' } }, actionBtn(localBusy ? '正在准备…' : '确认并打开会话', () => void startRun(), 'primary'), actionBtn('取消', () => setConfirmRun(false), 'ghost')),
              ));
            } else {
              body.push(h('div', { key: 'ready', style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' } },
                actionBtn('用电脑操作执行…', () => { setErr(''); setConfirmRun(true); }, 'primary'),
                h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' } }, '仅手动真实运行 · 可见会话内授权 · 可停止'),
              ));
            }
            if (terminal && active) {
              body.push(h('div', { key: 'last', style: { fontSize: 11, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)', marginTop: 8 } }, '上一轮已结束：', stageText, '；会话 ', active.sessionId, ' 仍可在左侧打开查看。'));
            }
            if (enabled && !confirmOn && !running && !confirmRun) body.push(h('div', { key: 'revoke2', style: { marginTop: 6 } }, actionBtn('撤销 CUA 授权', () => void setCua(false), 'ghost')));
          }
          if (err) body.push(h('div', { key: 'err', className: NS + '-c-note err', style: { marginTop: 8 } }, err));
          return h(CCard, null,
            h(CCardHead, { title: '电脑操作', right: h(CPill, { tone }, pill) }),
            h('div', { className: NS + '-c-card-body' }, ...body),
          );
        }

        // ============================================================
        // v0.4.0 · 高级配置（B1 trustedHosts / B2 副作用 / B3 价格 / D2 CUA Gate）
        // ============================================================
        const SUGGEST_EFFECT = {
          read: 'none', glob: 'none', grep: 'none', web_fetch: 'none', web_search: 'none',
          http_get: 'none', write: 'local', edit: 'local', bash: 'local', pwsh: 'local',
        };
        function suggestEffect(name) { return SUGGEST_EFFECT[name] ?? 'external'; }

        const TOOL_HINTS = {
          load_workspace_dependencies: '读取工作区依赖与运行时环境信息',
          timeline_tree: '查看或建立任务计划树',
          timeline_tasks: '批量更新时间线任务',
          timeline_pull: '领取下一个应做任务',
          timeline_read: '读取计划、任务或讨论',
          timeline_reply: '回复任务讨论',
          team_task_create: '创建团队任务',
          team_task_list: '列出团队任务',
          team_task_get: '读取团队任务详情',
          team_task_update: '更新团队任务',
        };
        function toolHint(name) {
          if (TOOL_HINTS[name]) return TOOL_HINTS[name];
          const e = SUGGEST_EFFECT[name];
          return e === 'none' ? '只读 / 查询类工具' : e === 'local' ? '可能修改工作区或执行命令，需确认' : '用途未单独登记——默认按 external（对外）拦截';
        }

        function ConfigAdvancedV04({ busy }) {
          const [cfg, setCfg] = React.useState(null);
          const [open, setOpen] = React.useState(false);
          const [showAllTools, setShowAllTools] = React.useState(false);
          const [host, setHost] = React.useState('');
          const [pendingHost, setPendingHost] = React.useState('');
          const [err, setErr] = React.useState('');
          const [notice, setNotice] = React.useState('');
          const [priceKey, setPriceKey] = React.useState('');
          const [price, setPrice] = React.useState({ inHit: '', inMiss: '', out: '' });
          const [freeInput, setFreeInput] = React.useState('');
          const load = React.useCallback(async () => {
            try {
              const j = await cget('/config');
              if (j?.ok && j.value) {
                setCfg(j.value);
                setFreeInput((Array.isArray(j.value.freeModels) ? j.value.freeModels : []).join(', '));
              } else setErr(j?.message || '读取失败');
            } catch (e) { setErr(String(e?.message ?? e)); }
          }, []);
          React.useEffect(() => { void load(); }, [load]);
          const save = async (patch) => {
            setErr(''); setNotice('');
            const j = await cpost('/config', { confirm: true, ...patch });
            if (!j?.ok) { setErr(j?.message || '保存失败'); return false; }
            setNotice('已保存到 ~/.dsh/bot/plugin-config.json');
            await load();
            return true;
          };
          const addHost = async () => {
            const v = host.trim().toLowerCase();
            if (!v) return;
            if (pendingHost !== v) { setPendingHost(v); return; }
            const next = [...new Set([...(cfg?.trustedHosts ?? []), v])];
            if (await save({ trustedHosts: next })) { setHost(''); setPendingHost(''); }
          };
          const removeHost = async (v) => {
            const next = (cfg?.trustedHosts ?? []).filter((x) => x !== v);
            await save({ trustedHosts: next });
          };
          const setEffect = async (name, effect) => {
            await save({ toolSideEffects: { [name]: effect } });
          };
          const savePrice = async () => {
            const nums = [price.inHit, price.inMiss, price.out].map(Number);
            if (!priceKey.trim() || nums.some((n) => !Number.isFinite(n) || n < 0)) { setErr('价格需要 key 与三个非负数字'); return; }
            const key = priceKey.trim();
            if (await save({ pricing: { [key]: { inHit: nums[0], inMiss: nums[1], out: nums[2] } } })) { setPriceKey(''); setPrice({ inHit: '', inMiss: '', out: '' }); }
          };
          const saveFree = async () => {
            const list = freeInput.split(/[,\n]+/).map((x) => x.trim()).filter(Boolean);
            await save({ freeModels: list });
          };
          const tools = cfg?.hostTools ?? [];
          const unreg = tools.filter((t) => !t.registered && !['cua', 'cua_run_code'].includes(t.name));
          const shownTools = showAllTools ? tools : unreg;
          const unknownPrices = Array.isArray(cfg?.unknownPrices) ? cfg.unknownPrices : [];
          const configuredPricing = cfg?.pricing ?? {};
          const gateBox = (tag, title, desc, tone) => h('div', {
            style: { border: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.1))', borderRadius: 8, padding: '10px 12px', background: 'var(--dsw-alias-bg-layer-2, transparent)', minWidth: 0 },
          },
            h('div', { style: { fontSize: 10, color: 'var(--dsw-alias-label-tertiary)', marginBottom: 2 } }, tag),
            h('div', { style: { fontSize: 12, fontWeight: 600, color: tone === 'warn' ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-label-primary)', lineHeight: '18px' } }, title),
            h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)', lineHeight: '17px', marginTop: 2 } }, desc),
          );
          const head = h(CCardHead, {
            title: '高级',
            count: '配置频率极低 · 可能放开权限，默认收起',
            right: h(CBtn, { size: 'sm', onClick: () => setOpen((v) => !v), 'aria-expanded': open ? 'true' : 'false' }, open ? '收起高级' : '展开高级'),
          });
          if (!open) {
            return h(CCard, null, head,
              h('div', { className: NS + '-c-card-body', style: { paddingTop: 8 } },
                h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', lineHeight: '19px' } },
                  '面板远程可用 · 工具副作用 · 模型价格与免费名单 · 电脑操作（实验性）',
                ),
                h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', marginTop: 4 } },
                  '写入本地覆盖层 ~/.dsh/bot/plugin-config.json，不改宿主的 cordis.patch.yml。' +
                  (unreg.length ? ' 当前 ' + unreg.length + ' 个工具待登记。' : ''),
                ),
              ),
            );
          }
          return h(
            CCard,
            null,
            head,
            h(
              'div',
              { className: NS + '-c-card-body' },
              err ? h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)', marginBottom: 8 } }, err) : null,
              notice ? h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-state-success-primary)', marginBottom: 8 } }, notice) : null,
              !cfg ? h('div', { className: NS + '-c-empty' }, h('p', null, '正在读取高级配置…')) : [
              // B1
              h('div', { className: NS + '-c-adv-sec' },
                h('div', { className: NS + '-c-adv-title' }, '面板远程可用（trustedHosts）'),
                h('div', { className: NS + '-c-note ok' }, '当前：', (cfg?.trustedHosts ?? []).length ? (cfg.trustedHosts.join(', ')) : '仅本机 localhost / 127.0.0.1 / [::1]；反代域名访问面板会 403（安全默认）'),
                (cfg?.trustedHosts ?? []).length
                  ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 } },
                      ...cfg.trustedHosts.map((v) => h('span', { key: v, className: NS + '-c-chip' }, v, h('button', { type: 'button', onClick: () => void removeHost(v), style: { marginLeft: 6, border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer' } }, '×'))),
                    )
                  : null,
                h('div', { style: { display: 'flex', gap: 8, marginTop: 8 } },
                  h('input', { className: NS + '-c-input', style: { width: 220 }, placeholder: '面板域名，例如 bot.example.com', value: host, onChange: (e) => setHost(e.target.value) }),
                  h(CBtn, { size: 'sm', kind: pendingHost === host.trim().toLowerCase() && host.trim() ? 'primary' : undefined, disabled: busy || !host.trim(), onClick: () => void addHost() }, pendingHost === host.trim().toLowerCase() && host.trim() ? '确认放开写权限？' : '添加域名'),
                ),
                h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', marginTop: 6 } }, '需点两次确认；打开后要求同源，写操作必须带 X-DSH-Bot: 1。'),
              ),
              // B2
              h('div', { className: NS + '-c-adv-sec' },
                h('div', { className: NS + '-c-adv-title' }, '工具副作用（演习是否拦截）'),
                h('div', { className: NS + '-c-note' }, '内置登记 25 个插件工具与宿主只读工具；未登记的工具一律按 external 拦截。CUA 固定 external，不能在这里降级。'),
                h('div', { className: NS + '-c-note ok' }, '宿主当前暴露 ' + tools.length + ' 个工具；已登记 ' + (cfg?.registeredCount ?? 0) + ' 个，待登记 ' + (cfg?.unregisteredCount ?? 0) + ' 个。'),
                h('div', { style: { display: 'flex', gap: 8, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' } },
                  unreg.length ? h(CBtn, { size: 'sm', disabled: busy, onClick: () => void save({ toolSideEffects: Object.fromEntries(unreg.map((t) => [t.name, suggestEffect(t.name)])) }) }, '一键登记 ' + unreg.length + ' 个（按建议值）') : null,
                  h(CBtn, { size: 'sm', disabled: busy || !tools.length, onClick: () => setShowAllTools((v) => !v) }, showAllTools ? '只看待登记 ' + unreg.length + ' 个' : '显示全部 ' + tools.length + ' 个'),
                  h('span', { className: NS + '-c-note', style: { marginTop: 0, flex: 1 } }, showAllTools ? '全部工具（含已登记）；当前的含义按高亮标注。' : '默认只列待登记工具；只读工具标 none 放行，写/命令标 local，对外仍拦截。'),
                ),
                shownTools.length
                  ? h('div', { style: { marginTop: 6 } }, shownTools.map((t) => {
                      const isCua = t.name === 'cua' || t.name === 'cua_run_code';
                      const current = isCua ? 'external' : ((cfg.toolSideEffects ?? {})[t.name] ?? (t.registered ? t.effect : undefined));
                      return h('div', { key: t.name, style: { display: 'flex', gap: 10, alignItems: 'flex-start', padding: '7px 0', borderTop: '0.5px solid var(--dsw-alias-border-l1, rgba(255,255,255,.08))' } },
                        h('div', { style: { flex: 1, minWidth: 160 } },
                          h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                            h('span', { className: 'mono', style: { fontFamily: 'ui-monospace, monospace', fontSize: 12, color: 'var(--dsw-alias-label-primary)' } }, t.name),
                            h(CPill, { tone: t.registered ? 'ok' : 'warn' }, isCua ? '固定 external' : t.registered ? '已登记 · ' + t.effect : '待登记 · 未登记全拦'),
                          ),
                          h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', lineHeight: '17px', marginTop: 2 } }, toolHint(t.name)),
                        ),
                        h('span', { style: { display: 'flex', gap: 4, flex: 'none' } },
                          ...['none', 'local', 'external'].map((v) => h('button', {
                            key: v, type: 'button', disabled: busy || isCua,
                            className: NS + '-c-seg' + (current === v ? ' on' : ''),
                            title: v === 'none' ? '只读：演习放行' : v === 'local' ? '本地写：演习先预览' : '对外：演习拦截',
                            onClick: () => void setEffect(t.name, v),
                          }, v === 'none' ? '只读' : v === 'local' ? '本地' : '对外')),
                        ),
                      );
                    }))
                  : h('div', { className: NS + '-c-note ok', style: { marginTop: 6 } }, '全部已登记。'),
              ),
              // B3
              h('div', { className: NS + '-c-adv-sec' },
                h('div', { className: NS + '-c-adv-title' }, '模型价格与免费名单'),
                h('div', { className: NS + '-c-note' }, '未知价格默认「告警不熔断」：面板持续标注「费用未知，限额不生效」，绝不显示成 ¥0。'),
                h('div', { style: { display: 'flex', gap: 6, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' } },
                  h(CBtn, { size: 'sm', kind: (cfg?.unknownPricePolicy ?? 'warn') === 'warn' ? 'primary' : undefined, disabled: busy, onClick: () => void save({ unknownPricePolicy: 'warn' }) }, '策略 Y · 告警（不熔断）'),
                  h(CBtn, { size: 'sm', kind: cfg?.unknownPricePolicy === 'estimate' ? 'primary' : undefined, disabled: busy, onClick: () => void save({ unknownPricePolicy: 'estimate' }) }, '策略 X · 保守（估算后熔断）'),
                  h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', marginLeft: 'auto' } }, '当前：' + ((cfg?.unknownPricePolicy ?? 'warn') === 'warn' ? 'Y · 告警' : 'X · 保守')),
                ),
                h('div', { style: { marginTop: 8, fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, '近 500 次运行里未匹配到价格的模型（' + unknownPrices.length + ' 个）'),
                unknownPrices.length
                  ? h('div', { style: { marginTop: 4 } }, unknownPrices.map((u) => h('div', { key: u.key, style: { display: 'flex', gap: 8, alignItems: 'center', padding: '7px 0', borderTop: '0.5px solid var(--dsw-alias-border-l1, rgba(255,255,255,.08))', flexWrap: 'wrap' } },
                      h('span', { className: 'mono', style: { flex: '1 1 200px', minWidth: 0, fontFamily: 'ui-monospace, monospace', fontSize: 12, color: 'var(--dsw-alias-label-primary)', overflowWrap: 'anywhere' } }, u.key),
                      h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, u.seen + ' 次' + (u.lastSeen ? ' · 最近 ' + cWhen(u.lastSeen) : '')),
                      h(CPill, { tone: configuredPricing[u.key] ? 'ok' : 'warn' }, configuredPricing[u.key] ? '已配置价格' : '费用未知 · 限额不生效'),
                      h(CBtn, { size: 'sm', disabled: busy, onClick: () => { setPriceKey(u.key); const p = configuredPricing[u.key]; setPrice(p ? { inHit: String(p.inHit), inMiss: String(p.inMiss), out: String(p.out) } : { inHit: '', inMiss: '', out: '' }); } }, configuredPricing[u.key] ? '修改价格' : '填价格'),
                    )))
                  : h('div', { className: NS + '-c-note', style: { marginTop: 4 } }, '没有未匹配价格的运行。'),
                h('div', { style: { display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' } },
                  h('input', { className: NS + '-c-input', style: { width: 200 }, placeholder: 'provider/model', value: priceKey, onChange: (e) => setPriceKey(e.target.value) }),
                  h('input', { className: NS + '-c-input', style: { width: 92 }, placeholder: '命中/百万', value: price.inHit, onChange: (e) => setPrice({ ...price, inHit: e.target.value }) }),
                  h('input', { className: NS + '-c-input', style: { width: 92 }, placeholder: '未命中/百万', value: price.inMiss, onChange: (e) => setPrice({ ...price, inMiss: e.target.value }) }),
                  h('input', { className: NS + '-c-input', style: { width: 92 }, placeholder: '输出/百万', value: price.out, onChange: (e) => setPrice({ ...price, out: e.target.value }) }),
                  h(CBtn, { size: 'sm', disabled: busy, onClick: () => void savePrice() }, '保存价格'),
                ),
                Object.keys(configuredPricing).length
                  ? h('div', { className: NS + '-c-note ok', style: { marginTop: 6 } }, '已配置自定义价格：', Object.keys(configuredPricing).map((k) => k + '（命中 ' + configuredPricing[k].inHit + ' / 未命中 ' + configuredPricing[k].inMiss + ' / 输出 ' + configuredPricing[k].out + '，¥/百万 token）').join('；'))
                  : null,
                h('div', { style: { display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' } },
                  h('input', { className: NS + '-c-input', style: { flex: '1 1 260px', minWidth: 180 }, placeholder: '免费模型通配符，逗号分隔，例如 acme/*, local/free', value: freeInput, onChange: (e) => setFreeInput(e.target.value) }),
                  h(CBtn, { size: 'sm', disabled: busy, onClick: () => void saveFree() }, '保存免费名单'),
                ),
                h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', marginTop: 4 } }, '免费名单支持 provider/model 与 * 通配（如 acme/*）；免费模型计为 ¥0 但不占用限额。留空保存即清空。'),
              ),
              // D2
              h('div', { className: NS + '-c-adv-sec' },
                h('div', { className: NS + '-c-adv-title' }, '电脑操作 · 实验性（仅手动）'),
                h('div', { className: NS + '-c-note warn' }, 'v0.4.1 的手动电脑操作走 dsh-bot 注册的受限宿主会话（只含 cua_run_code）；下面仅保留旧的 getAll 可见性诊断，不代表新通道。Bot 详情里的「电脑操作」卡会实时显示当前是否可用。'),
                h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8, marginTop: 8 } },
                  gateBox('工具白名单', '专用预设仅暴露宿主电脑操作', 'dsh-bot 运行时注册 dsh-bot-cua-v1，只允许 cua_run_code；不授予 shell/文件/网络等其他模型工具。', 'ok'),
                  gateBox('运行边界', '仅手动、可停止、一次一桌', '从 Bot 详情确认后启动；停止会取消宿主会话并等待空闲；跨 Bot/实例用桌面锁互斥；定时/Routine/目标轮仍禁止 CUA。', 'ok'),
                  gateBox('结果与费用', '脱敏摘要 + token 估算', '仅保存状态、会话 ID 与 token 估算；不落盘原始截图/键盘输入；工作区快照不能回滚桌面操作。', 'ok'),
                ),
                h('div', { style: { fontSize: 11, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)', marginTop: 8 } },
                  '三项通过前不开放 CUA。v0.4 v1 范围：只接原始 cua、仅手动真实运行、用户在场；不接 cua_run_code；不做定时 CUA；dry-run 永不调用；授权拒绝 / 超时 / 停止后不自动重试。',
                ),
              ),
              ],
            ),
          );
        }

        // ============================================================
        // v0.4.1 · 诊断页「电脑操作」状态（普通中文；不写入四层自检）
        // ============================================================
        function CuaGateCardV04() {
          const [st, setSt] = React.useState(null);
          const [err, setErr] = React.useState('');
          React.useEffect(() => { let alive = true; (async () => { try { const j = await cget('/cua/status'); if (alive && j?.ok) setSt(j.value); else if (alive) setErr(j?.message || '读取失败'); } catch (e) { if (alive) setErr(String(e?.message ?? e)); } })(); return () => { alive = false; }; }, []);
          const tone = !st ? 'muted' : st.available ? 'ok' : st.hostReady ? 'muted' : 'warn';
          const text = !st ? (err ? '读取失败：' + err : '正在检查…') : st.hostReady ? '专用受限会话通道已就绪（实验性）' : '当前不可用';
          const item = (title, desc, color) => h('div', { style: { border: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.1))', borderRadius: 8, padding: '10px 12px', background: 'var(--dsw-alias-bg-layer-2, transparent)', minWidth: 0 } },
            h('div', { style: { fontSize: 12, fontWeight: 600, lineHeight: '18px', color } }, title),
            h('div', { style: { fontSize: 11, lineHeight: '17px', color: 'var(--dsw-alias-label-secondary)', marginTop: 2 } }, desc),
          );
          const okColor = 'var(--dsw-alias-label-primary)';
          return h(CCard, null,
            h(CCardHead, { title: '电脑操作（实验性 · 仅手动）', count: '不写入四层自检', right: h(CPill, { tone }, text) }),
            h('div', { className: NS + '-c-card-body' },
              h('div', { style: { fontSize: 12, lineHeight: '20px', color: 'var(--dsw-alias-label-secondary)', marginBottom: 8 } },
                st ? (st.title + '：' + st.detail) : (err || '正在检查电脑操作通道…'),
              ),
              h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 } },
                item('只开放电脑操作', '运行时由 dsh-bot 注册专用受限 preset dsh-bot-cua-v1，只允许宿主 cua_run_code；不向模型提供 shell、文件、网络等工具。', okColor),
                item('授权在你眼前', '开始前需确认；真实任务只在会话列表可见的 DSH 会话中运行，应用/系统输入授权由宿主卡片呈现，用户拒绝/超时/停止后不自动重试。', okColor),
                item('边界要看清', '仅用户在场面部手动触发，不做定时/后台 CUA；cua_run_code 的 Node runtime 仍受 OS 沙箱而非强隔离；只保存脱敏状态与 token 估算，快照不能回滚桌面。', 'var(--dsw-alias-state-warn-primary)'),
              ),
            ),
          );
        }

        // ============================================================
        // v0.4.0 · A5 首跑漏斗（本地 JSONL）
        // ============================================================
        function FunnelCardV04() {
          const [events, setEvents] = React.useState(null);
          React.useEffect(() => {
            (async () => { try { const j = await cget('/funnel'); setEvents(j?.ok ? j.value.events : []); } catch { setEvents([]); } })();
          }, []);
          const order = [['panel_opened', '打开面板'], ['template_selected', '选择模板'], ['bot_created', '创建 Bot'], ['first_dryrun', '第一次演习'], ['first_realrun', '第一次真实执行']];
          const first = (ev) => (events ?? []).find((x) => x.ev === ev);
          const done = (events ?? []).length > 0;
          const start = first('panel_opened');
          const dry = first('first_dryrun');
          const over = !!(start && dry && Date.parse(dry.at) - Date.parse(start.at) > 60000);
          return h(
            CCard,
            null,
            h(CCardHead, { title: '首跑漏斗', count: '~/.dsh/bot/diagnostics/funnel.jsonl' }),
            h(
              'div',
              { className: NS + '-c-card-body' },
              done
                ? h('div', null,
                    h('div', { style: { display: 'grid', gap: 6 } },
                      ...order.map(([ev, label]) => h('div', { key: ev, className: NS + '-c-rule' },
                        h('span', null, label),
                        h('span', { className: 'num' }, first(ev) ? cWhen(first(ev).at) : '未发生'),
                      )),
                    ),
                    h('div', { className: NS + '-c-note ' + (over ? 'warn' : 'ok'), style: { marginTop: 8 } },
                      start && dry ? '打开面板 → 第一次演习：' + ((Date.parse(dry.at) - Date.parse(start.at)) / 1000).toFixed(1) + ' 秒 · 验收线 60 秒' + (over ? '（未达标）' : '（达标）') : '还缺首跑事件；完成一次演习后这里会出现耗时。'),
                  )
                : h('div', { className: NS + '-c-empty' },
                    h('p', null, '尚无首跑事件。'),
                    h('p', { style: { fontSize: 11 } }, '这是 v0.4.0 的本地诊断能力：不上传、不联网、不收集内容；当前构建尚未产生该文件，属正常空态。'),
                  ),
            ),
          );
        }

        // ============================================================
        // v0.4.0 · A4 配方包（导入预览 / 导出下载）
        // ============================================================
        function usePackActions({ onDone }) {
          const [preview, setPreview] = React.useState(null);
          const [yaml, setYaml] = React.useState('');
          const [err, setErr] = React.useState('');
          const exportPack = async (bot) => {
            setErr('');
            try {
              const j = await cget('/pack/export?botId=' + encodeURIComponent(bot.id));
              if (!j?.ok) throw new Error(j?.message || '导出失败');
              const blob = new Blob([j.value.yaml], { type: 'text/yaml;charset=utf-8' });
              const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = j.value.fileName || 'bot.botpack.yaml'; a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 800);
            } catch (e) { setErr(String(e?.message ?? e)); }
          };
          const previewImport = async (text) => {
            setErr(''); setYaml(text);
            try {
              const j = await cpost('/pack/import', { yaml: text });
              if (!j?.ok) throw new Error(j?.message || '导入校验失败');
              setPreview(j.value.preview);
            } catch (e) { setErr(String(e?.message ?? e)); }
          };
          const confirmImport = async () => {
            try {
              const j = await cpost('/pack/import', { yaml, confirm: true });
              if (!j?.ok) throw new Error(j?.message || '导入失败');
              setPreview(null); setYaml('');
              if (onDone) onDone(j.value);
            } catch (e) { setErr(String(e?.message ?? e)); }
          };
          return { preview, setPreview, err, exportPack, previewImport, confirmImport };
        }

        // 首跑漏斗事件（每个浏览器会话只记一次；本地 JSONL，不上传）
        const funnelOnce = (ev) => {
          try {
            const k = 'dshbot.funnel.' + ev;
            if (sessionStorage.getItem(k)) return;
            sessionStorage.setItem(k, '1');
          } catch { /* 隐私模式没有 sessionStorage 时仍记录一次 */ }
          void cpost('/funnel', { event: ev });
        };

        // ============================================================
        // v0.4.0 · A4 配方包：导出与融合导入窗（P2 修复：先弹窗，再选文件）
        // ============================================================
        const PACK_SAMPLE_YAML = [
          'kind: dsh-bot-pack',
          'version: 1',
          'bot:',
          '  name: "示例 · 每日情报员"',
          '  role: "每天早上整理一组公开信息并给出不超过 5 条要点"',
          '  goal: "每天 08:00 汇总前一天关注主题的变化，列出需要我看的事项"',
          '  cadence: "0 8 * * *"',
          '  goalType: "standing"',
          '  budget:',
          '    dailyCny: 1',
          '    monthlyCny: 10',
          '    onExceed: "stop"',
          '  model:',
          '    provider: "deepseek-account"',
          '    model: "deepseek-flash"',
          '    reasoningEffort: "high"',
          '  systemPromptExtra: "只汇总可验证的公开来源；不确定的内容明确标注。"',
          '# 以下注入字段用于验证白名单会被清理：',
          'botId: "bot_should_not_be_imported"',
          'runs:',
          '  - fake',
          'memory: []',
          'owner: "someone"',
        ].join('\n');

        function PackImportButtonV04({ label, style }) {
          const pack = usePackActions({ onDone: () => { window.location.reload(); } });
          const [open, setOpen] = React.useState(false);
          const [localErr, setLocalErr] = React.useState('');
          const [reading, setReading] = React.useState(false);
          const fileRef = React.useRef(null);
          const close = () => {
            if (reading) return;
            setOpen(false); setLocalErr(''); pack.setPreview(null);
          };
          const openDialog = () => {
            setOpen(true); setLocalErr(''); pack.setPreview(null);
          };
          const handleFiles = async (files) => {
            const f = files && files[0];
            if (!f) return;
            setLocalErr('');
            if (f.size > 400000) { setLocalErr('文件超过 400KB，未读取。请缩小配方后再试。'); return; }
            setReading(true);
            try {
              const text = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(new Error('文件读取失败'));
                reader.readAsText(f);
              });
              if (text.length > 400000) { setLocalErr('文件超过 400KB，未读取。请缩小配方后再试。'); return; }
              await pack.previewImport(text);
            } catch (e) {
              setLocalErr(String(e?.message ?? e));
            } finally {
              setReading(false);
            }
          };
          const chooseFile = () => {
            setLocalErr('');
            if (pack.preview) pack.setPreview(null);
            if (fileRef.current) fileRef.current.click();
          };
          const useSample = async () => {
            setLocalErr('');
            setReading(true);
            try { await pack.previewImport(PACK_SAMPLE_YAML); }
            finally { setReading(false); }
          };
          const errText = localErr || pack.err;
          const preview = pack.preview;
          const xBtn = (fn) => h('button', {
            type: 'button', onClick: fn, disabled: reading, title: '关闭（Esc）', 'aria-label': '关闭导入配方',
            style: { marginLeft: 'auto', border: 0, background: 'transparent', color: 'var(--c-l3)', fontSize: 22, lineHeight: 1, cursor: 'pointer', padding: '2px 4px' },
          }, '✕');
          const footBtn = (kind, onClick, text, disabled) => h(CBtn, { size: 'sm', kind, onClick, disabled }, text);
          const modal = open ? h('div', {
            className: NS + '-c-modal',
            onMouseDown: (e) => { if (e.target === e.currentTarget) close(); },
          },
            h('div', {
              role: 'dialog', 'aria-modal': 'true', 'aria-label': '导入配方',
              style: { ...overlayThemeVars(), width: 'min(820px, 94vw)', maxHeight: '88vh', overflow: 'auto', background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--c-stroke)', borderRadius: 'var(--c-r-lg)', boxShadow: 'var(--dsw-shadow-lv3, none)', color: 'var(--c-l1)', fontFamily: 'var(--dsw-font-family)' },
            },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, padding: '18px 22px 14px', borderBottom: '1px solid var(--c-stroke)' } },
                h('span', { style: { fontSize: 19, fontWeight: 600, lineHeight: '26px' } }, '导入配方'),
                h(CPill, { tone: 'brand' }, 'A4 · v0.4.0'),
                xBtn(close),
              ),
              h('div', { style: { padding: '18px 22px 8px' } },
                h('div', { style: { fontSize: 12, color: 'var(--c-l3)', marginBottom: 10 } }, preview ? '① 选择文件 → ' : '① 选择文件 → ② 预览字段 → ③ 创建'),
                h('input', {
                  ref: fileRef, type: 'file', accept: '.yaml,.yml,.botpack', style: { display: 'none' },
                  onChange: (e) => { void handleFiles(e.target.files); e.target.value = ''; },
                }),
                !preview ? h('div', null,
                  h('div', {
                    role: 'button', tabIndex: 0,
                    onClick: chooseFile,
                    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); chooseFile(); } },
                    onDragOver: (e) => { e.preventDefault(); },
                    onDrop: (e) => { e.preventDefault(); void handleFiles(e.dataTransfer && e.dataTransfer.files); },
                    style: { display: 'flex', alignItems: 'center', gap: 12, padding: '16px 18px', border: '1px solid var(--c-l2b)', borderRadius: 10, background: 'var(--c-layer1, transparent)', color: 'var(--c-l2)', fontSize: 14, lineHeight: '21px', cursor: 'pointer' },
                  },
                    h('span', { style: { fontSize: 22, lineHeight: 1, flex: 'none' } }, '⇧'),
                    h('span', null, '拖入或选择一个 .botpack.yaml。文件是外部输入，只导入白名单字段。'),
                  ),
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: 16, marginTop: 14, flexWrap: 'wrap' } },
                    h(CBtn, { size: 'sm', kind: 'primary', onClick: chooseFile, disabled: reading, style: { height: 36, padding: '0 16px', fontSize: 14 } }, reading ? '正在读取…' : '选择文件…'),
                    h('button', { type: 'button', onClick: () => void useSample(), disabled: reading, style: { border: 0, background: 'transparent', color: 'var(--c-l1)', fontSize: 14, cursor: reading ? 'default' : 'pointer', padding: '4px 0', fontFamily: 'inherit' } }, '用示例 .botpack.yaml'),
                  ),
                  h('div', { style: { fontSize: 12, lineHeight: '19px', color: 'var(--c-l3)', marginTop: 10 } }, '示例文件来自真机定义，并故意夹带 botId / runs / memory / owner，用来验证它们会被丢掉。'),
                  errText ? h('div', { className: NS + '-c-note err', style: { marginTop: 10 } }, '导入失败：' + errText) : null,
                  h('div', { style: { marginTop: 14, border: '1px solid color-mix(in srgb, var(--c-warn) 38%, transparent)', background: 'color-mix(in srgb, var(--c-warn) 8%, transparent)', borderRadius: 10, padding: '12px 16px', fontSize: 14, lineHeight: '21px', color: 'var(--c-l1)' } },
                    h('span', { style: { color: 'var(--c-warn)', marginRight: 6 } }, '⚠'),
                    '超限 budget 会被拒绝；导入后默认 ', h('b', null, 'dry-run: true'), '。确认创建才会写入真实 Bot；预览不会创建，也不会触发运行。',
                  ),
                ) : h('div', null,
                  h('div', { className: NS + '-c-note ok', style: { marginTop: 0 } }, h('b', null, '预览通过 · 尚未创建'), '　请核对下面字段；白名单外的字段不会进入新 Bot。'),
                  h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px', marginTop: 12 } },
                    ...[['名称', preview.name], ['节奏', preview.cadence || '不自动运行'], ['职责', preview.role], ['目标类型', preview.goalType === 'standing' ? '常驻守护' : '一次性'], ['目标', preview.goal || '（无）'], ['预算', '¥' + String(preview.budget.dailyCny) + ' / 日 · ¥' + String(preview.budget.monthlyCny) + ' / 月 · ' + (preview.budget.onExceed === 'downgrade' ? '超限降级' : '超限停止')], ['允许工具', (preview.allowedTools || []).length ? preview.allowedTools.join(', ') : '未限制'], ['CUA 授权', '恒为关闭（不随配方导入）']].map(([k, v], i) => h('div', { key: k + i, style: { gridColumn: (k === '职责' || k === '目标') ? '1 / -1' : undefined, minWidth: 0 } },
                      h('div', { style: { fontSize: 11, color: 'var(--c-l3)', marginBottom: 2 } }, k),
                      h('div', { style: { fontSize: 13, lineHeight: '20px', color: 'var(--c-l1)', overflowWrap: 'anywhere' } }, String(v)),
                    )),
                  ),
                  (preview.ignoredKeys || []).length ? h('div', { className: NS + '-c-note warn', style: { marginTop: 12 } }, '已忽略字段：' + preview.ignoredKeys.join(', ') + '（含 CUA 授权，一律不导入）') : null,
                  errText ? h('div', { className: NS + '-c-note err', style: { marginTop: 10 } }, '导入失败：' + errText) : null,
                  h('div', { style: { marginTop: 12 } }, h(CBtn, { size: 'sm', onClick: chooseFile, disabled: reading }, '重新选择文件…')),
                ),
              ),
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '14px 22px 18px', borderTop: '1px solid var(--c-stroke)', marginTop: 8 } },
                h('span', { style: { fontSize: 12, color: 'var(--c-l3)' } }, preview ? '步骤 2 / 3 · 等待确认' : '步骤 1 / 3'),
                h('span', { style: { flex: 1 } }),
                footBtn('ghost', close, '取消', reading),
                preview ? footBtn('primary', () => void pack.confirmImport(), '确认创建', reading) : null,
              ),
            ),
          ) : null;
          return h('span', { style: { display: 'inline-flex', alignItems: 'center' } },
            h(CBtn, { size: 'sm', onClick: openDialog, style }, label || '导入配方'),
            modal,
          );
        }

        // ============================================================
        // v0.4.0 · A4 配方包（当前 Bot 导出 / 导入）
        // ============================================================
        function PackCardV04({ bot }) {
          const pack = usePackActions({ onDone: () => { window.location.reload(); } });
          return h(
            CCard,
            null,
            h(CCardHead, { title: '配方包（导入 / 导出）', count: '单文件 .botpack.yaml' }),
            h(
              'div',
              { className: NS + '-c-card-body' },
              h(CRow, { label: '导出这个 Bot', hint: '目标 / 节奏 / 预算 / 模型可分享；不包含运行历史、记忆、快照与 CUA 授权' },
                h(CBtn, { size: 'sm', onClick: () => void pack.exportPack(bot) }, '导出配方'),
              ),
              h(CRow, { label: '导入配方', hint: '先打开融合导入窗，选择或拖入外部 .botpack.yaml → 预览字段 → 确认创建；CUA 授权恒为关闭' },
                h(PackImportButtonV04, { label: '导入配方' }),
              ),
            ),
          );
        }

        // ============================================================
        // v0.4.0 · A1 新建 Bot（融合宽弹窗；真实创建：模型/职责/目标/节奏/预算）
        // ============================================================
        function nextCadenceHintV04(mode, hours, time, days) {
          if (mode === 'none' || mode === 'custom') return '';
          const now = new Date();
          const pad = (n) => String(n).padStart(2, '0');
          const dayWord = (date) => {
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
            const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
            if (diff === 0) return '今天';
            if (diff === 1) return '明天';
            return (date.getMonth() + 1) + '-' + date.getDate() + ' 周' + ['日', '一', '二', '三', '四', '五', '六'][date.getDay()];
          };
          if (mode === 'hours') {
            const n = Math.min(24, Math.max(1, Number(hours) || 1));
            for (let i = 1; i <= 48; i++) {
              const d = new Date(now.getTime() + i * 3600000);
              d.setMinutes(0, 0, 0);
              if (d.getHours() % n === 0) return dayWord(d) + ' ' + pad(d.getHours()) + ':00';
            }
            return '';
          }
          const parts = String(time || '09:00').split(':');
          const hh = Math.min(23, Math.max(0, Number(parts[0]) || 0));
          const mm = Math.min(59, Math.max(0, Number(parts[1]) || 0));
          const wanted = Array.isArray(days) && days.length ? days : [1];
          for (let i = 0; i <= 7; i++) {
            const d = new Date(now);
            d.setDate(now.getDate() + i);
            d.setHours(hh, mm, 0, 0);
            if (d <= now) continue;
            if (mode === 'daily' || wanted.includes(d.getDay())) return dayWord(d) + ' ' + pad(hh) + ':' + pad(mm);
          }
          return '';
        }

        function NewBotModalV04({ form, onClose, onSubmit, busy }) {
          const prefill = form.prefill ?? {};
          const initCad = parseCadence(prefill.cadence || '0 9 * * *');
          const [name, setName] = React.useState(prefill.name ?? '');
          const [role, setRole] = React.useState(prefill.role ?? '');
          const [goal, setGoal] = React.useState(prefill.goal ?? '');
          const [goalType, setGoalType] = React.useState(prefill.goalType ?? 'standing');
          const [cadMode, setCadMode] = React.useState(initCad.mode);
          const [hours, setHours] = React.useState(initCad.hours);
          const [time, setTime] = React.useState(initCad.time);
          const [days, setDays] = React.useState(initCad.days);
          const [customCron, setCustomCron] = React.useState(initCad.custom);
          const [budget, setBudget] = React.useState('1.00');
          const [modelOptions, setModelOptions] = React.useState([]);
          const [modelKey, setModelKey] = React.useState('');
          const [modelsLoading, setModelsLoading] = React.useState(true);
          const recipeTools = Array.isArray(prefill.tools) ? prefill.tools : [];

          React.useEffect(() => {
            let alive = true;
            (async () => {
              try {
                const j = await cget('/models');
                if (!alive || !j?.ok) return;
                const avail = Array.isArray(j.value?.available) ? j.value.available : [];
                const options = [];
                for (const p of avail) {
                  for (const m of (p.models ?? [])) {
                    const nm = typeof m === 'string' ? m : (m && m.model);
                    if (nm) options.push({ provider: String(p.provider ?? ''), model: String(nm) });
                  }
                }
                const cur = j.value?.current;
                if (cur && cur.provider && cur.model) {
                  if (!options.some((o) => o.provider === cur.provider && o.model === cur.model)) options.unshift({ provider: String(cur.provider), model: String(cur.model) });
                  if (alive) setModelKey(String(cur.provider) + '|' + String(cur.model));
                } else if (options.length) {
                  if (alive) setModelKey(options[0].provider + '|' + options[0].model);
                }
                if (alive) setModelOptions(options);
              } catch { /* 拿不到可用模型时保持跟随会话默认 */ }
              finally { if (alive) setModelsLoading(false); }
            })();
            return () => { alive = false; };
          }, []);

          const selectedModel = modelOptions.find((o) => (o.provider + '|' + o.model) === modelKey) || null;
          // 目标类型决定时间形态：只有常驻守护能拥有周期节奏；一次性永远只手动，不读/不发送周期。
          const isStanding = goalType === 'standing';
          const rawCron = cadMode === 'custom' ? String(customCron || '').trim() : buildCadence(cadMode, hours, time, days);
          const cron = isStanding ? rawCron : '';
          const cadenceOk = !isStanding || cadMode !== 'custom' || /^\S+(\s+\S+){4}$/.test(rawCron);
          const human = isStanding ? describeCadence(cadMode, hours, time, days, customCron) : '';
          const nextHint = isStanding ? nextCadenceHintV04(cadMode, hours, time, days) : '';
          const budgetNum = Number(budget);
          const budgetOk = Number.isFinite(budgetNum) && budgetNum > 0 && budgetNum <= 1000;
          const tokens = [...new Set((String(goal).match(/\{[^{}]+\}/g) || []))];
          const valid = !!name.trim() && !!role.trim() && !!goal.trim() && tokens.length === 0 && cadenceOk && budgetOk && !busy;
          let hint = '所有字段已就绪，可以创建';
          if (!name.trim()) hint = '先给它起个名字';
          else if (!role.trim()) hint = '再写一句职责，概览卡会显示它';
          else if (!goal.trim()) hint = '先写一句目标，它才知道要守什么';
          else if (tokens.length) hint = '还有 ' + tokens.length + ' 个占位符没填：' + tokens.join('、') + ' —— 创建已禁用';
          else if (!cadenceOk) hint = '自定义 cron 需要 5 段（分 时 日 月 周）';
          else if (!budgetOk) hint = '每日预算需在 0–1000 元之间';

          const submit = () => {
            if (!valid) return;
            onSubmit('botCreate', {
              name: name.trim(), role: role.trim(), goal: goal.trim(), goalType,
              cadence: isStanding ? (cron || undefined) : undefined,
              budget: { dailyCny: budgetNum, monthlyCny: Math.max(100, budgetNum) },
              ...(selectedModel ? { model: { provider: selectedModel.provider, model: selectedModel.model, reasoningEffort: 'high' } } : {}),
            });
          };
          const inputStyle = {
            width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 13, lineHeight: '20px',
            color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)',
            border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8, padding: '8px 10px', outline: 'none',
          };
          const fieldStyle = (wide) => ({ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0, ...(wide ? { gridColumn: '1 / -1' } : {}) });
          const labelStyle = { fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)', display: 'flex', alignItems: 'center', gap: 6 };
          const field = (label, content, opts) => h('div', { style: fieldStyle(opts && opts.wide) },
            h('label', { style: labelStyle }, label, opts && opts.hint ? h('span', { style: { color: 'var(--dsw-alias-label-tertiary)', fontSize: 11 } }, opts.hint) : null),
            content,
          );
          const modes = [['hours', '每 N 小时'], ['daily', '每天'], ['weekly', '每周'], ['none', '不自动跑']];
          const modeHintText = (m) => '按宿主机时区触发' + (m === 'weekly' ? ' · 星期可多选' : '');
          const modeBtn = (v, label, last) => h('button', {
            key: v, type: 'button', 'aria-pressed': cadMode === v ? 'true' : 'false', onClick: () => setCadMode(v),
            style: { border: 0, borderRight: last ? 0 : '1px solid var(--dsw-alias-border-l1)', padding: '6px 12px', fontFamily: 'inherit', fontSize: 12, lineHeight: '18px', cursor: 'pointer', background: cadMode === v ? 'var(--dsw-alias-brand-primary)' : 'transparent', color: cadMode === v ? 'var(--dsw-alias-label-primary-foreground, #1d1714)' : 'var(--dsw-alias-label-secondary)', fontWeight: cadMode === v ? 600 : 400 },
          }, label);
          const stepBtn = (label, aria, onClick) => h('button', { type: 'button', 'aria-label': aria, onClick, style: { width: 28, height: 28, borderRadius: 7, border: '1px solid var(--dsw-alias-border-l2)', background: 'transparent', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', fontSize: 15, lineHeight: '24px', padding: 0 } }, label);
          const cadenceRows = [];
          if (cadMode === 'hours') {
            cadenceRows.push(h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 7, flexWrap: 'wrap' } },
              stepBtn('−', '减少一小时', () => setHours((v) => Math.max(1, (Number(v) || 1) - 1))),
              h('span', { className: 'num', style: { minWidth: 72, textAlign: 'center', fontSize: 13, color: 'var(--dsw-alias-label-primary)' } }, '每 ' + hours + ' 小时'),
              stepBtn('＋', '增加一小时', () => setHours((v) => Math.min(24, (Number(v) || 1) + 1))),
              h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' } }, '整点触发'),
            ));
          } else if (cadMode === 'daily' || cadMode === 'weekly') {
            cadenceRows.push(h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 7, flexWrap: 'wrap' } },
              h('input', { type: 'time', 'aria-label': '执行时间', value: time, onChange: (e) => setTime(e.target.value), style: { ...inputStyle, width: 148, minWidth: 148, flex: 'none', padding: '5px 8px' } }),
              cadMode === 'weekly' ? h('div', { role: 'group', 'aria-label': '执行星期（可多选）', style: { display: 'flex', gap: 4, flexWrap: 'wrap' } },
                ...[[1, '一'], [2, '二'], [3, '三'], [4, '四'], [5, '五'], [6, '六'], [0, '日']].map((x) => {
                  const on = days.includes(x[0]);
                  return h('button', {
                    key: x[0], type: 'button', 'aria-label': '周' + x[1], 'aria-pressed': on ? 'true' : 'false',
                    onClick: () => setDays((prev) => prev.includes(x[0]) ? (prev.length > 1 ? prev.filter((d) => d !== x[0]) : prev) : [...prev, x[0]]),
                    style: { width: 28, height: 28, borderRadius: 7, padding: 0, border: '1px solid ' + (on ? 'transparent' : 'var(--dsw-alias-border-l2)'), background: on ? 'var(--dsw-alias-brand-primary)' : 'transparent', color: on ? 'var(--dsw-alias-label-primary-foreground, #1d1714)' : 'var(--dsw-alias-label-tertiary)', fontSize: 12, cursor: 'pointer' },
                  }, x[1]);
                }),
              ) : null,
            ));
          } else if (cadMode === 'custom') {
            cadenceRows.push(h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 7 } },
              h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' } }, '自定义 cron'),
              h('input', { style: { ...inputStyle, flex: 1, padding: '5px 8px' }, value: customCron, placeholder: '分 时 日 月 周', onChange: (e) => setCustomCron(e.target.value) }),
            ));
          }

          return h('div', {
            className: NS + '-c-modal',
            onMouseDown: (e) => { if (e.target === e.currentTarget && !busy) onClose(); },
          },
            h('div', {
              role: 'dialog', 'aria-modal': 'true', 'aria-label': prefill.name ? '用配方新建 Bot' : '新建 Bot',
              style: { ...overlayThemeVars(), width: 'min(780px, 96vw)', maxHeight: 'min(86vh, 820px)', display: 'flex', flexDirection: 'column', background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 14, boxShadow: 'var(--dsw-shadow-lv3, none)', overflow: 'hidden', color: 'var(--dsw-alias-label-primary)', fontFamily: 'var(--dsw-font-family)', textAlign: 'left' },
            },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '14px 18px', borderBottom: '1px solid var(--dsw-alias-border-l1)', flex: 'none' } },
                h('span', { style: { fontSize: 16, lineHeight: '23px', fontWeight: 600 } }, prefill.name ? '用「' + prefill.name + '」开始' : '新建 Bot'),
                prefill.name ? h(CPill, { tone: 'brand' }, '配方预填') : null,
                h('button', { type: 'button', onClick: onClose, disabled: busy, 'aria-label': '关闭新建 Bot', style: { marginLeft: 'auto', border: 0, background: 'transparent', color: 'var(--dsw-alias-label-tertiary)', fontSize: 22, lineHeight: 1, cursor: busy ? 'default' : 'pointer', padding: '0 2px' } }, '✕'),
              ),
              h('div', { style: { padding: '16px 18px', overflow: 'auto', flex: '1 1 auto', minHeight: 0 } },
                prefill.name ? h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', marginBottom: 10 } }, '① 选模板 → ② 填空 → ③ 保存') : null,
                h('div', { className: NS + '-c-newbot-grid', style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 14px' } },
                  field('名称', h('input', { style: inputStyle, value: name, placeholder: '例如：服务监控', disabled: busy, onChange: (e) => setName(e.target.value) })),
                  field('模型', h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                    modelOptions.length ? h('select', { 'aria-label': '模型', value: modelKey, disabled: busy || modelsLoading, onChange: (e) => setModelKey(e.target.value), style: { ...inputStyle, appearance: 'none', cursor: 'pointer', flex: 1, minWidth: 0 } },
                      ...modelOptions.map((o) => h('option', { key: o.provider + '|' + o.model, value: o.provider + '|' + o.model }, o.model)),
                    ) : h('div', { style: { ...inputStyle, flex: 1, color: 'var(--dsw-alias-label-secondary)' } }, modelsLoading ? '正在读取可用模型…' : '跟随当前会话默认模型'),
                    selectedModel ? h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap' } }, selectedModel.provider + ' · high') : null,
                  )),
                  field('职责', h('input', { style: inputStyle, value: role, placeholder: '一句话说清它替你做什么', disabled: busy, onChange: (e) => setRole(e.target.value) }), { wide: true }),
                  field('目标', h('div', null,
                    h('textarea', { rows: 3, style: { ...inputStyle, minHeight: 76, resize: 'vertical', padding: '7px 10px' }, value: goal, placeholder: '例如：每天 00:00 汇总……', disabled: busy, onChange: (e) => setGoal(e.target.value) }),
                    h('div', { style: { fontSize: 11, lineHeight: '17px', marginTop: 4, color: valid ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-warn-primary)' } }, hint),
                  ), { wide: true, hint: prefill.name ? '整段可改；占位符仍需真实填写' : '一句话说清它该守什么' }),
                  h('div', { style: { gridColumn: '1 / -1', minWidth: 0 } },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 7 } },
                      h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, '目标类型'),
                      ... [['standing', '常驻守护（一直守着）'], ['one-shot', '一次性（做完就归档）']].map(([v, label]) => h('button', { key: v, type: 'button', 'aria-pressed': goalType === v ? 'true' : 'false', onClick: () => setGoalType(v), style: { border: '1px solid ' + (goalType === v ? 'var(--c-brand)' : 'var(--dsw-alias-border-l2)'), background: goalType === v ? 'color-mix(in srgb, var(--c-brand) 14%, transparent)' : 'transparent', color: goalType === v ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-tertiary)', borderRadius: 999, padding: '2px 10px', fontSize: 11, lineHeight: '18px', cursor: 'pointer', fontFamily: 'inherit' } }, label)),
                    ),
                    isStanding ? h('div', null,
                      h('div', { style: { ...labelStyle, marginBottom: 5 } }, '执行周期', h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' } }, '常驻守护 · 按周期反复执行')),
                      h('div', { style: { padding: '2px 0 1px' } },
                        h('div', { role: 'group', 'aria-label': '执行周期模式', style: { display: 'inline-flex', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8, overflow: 'hidden', background: 'var(--dsw-alias-bg-layer-1)', maxWidth: '100%' } }, ...modes.map((m, i) => modeBtn(m[0], m[1], i === modes.length - 1))),
                        ...cadenceRows,
                        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 12, lineHeight: '18px' } },
                          cron ? h('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontWeight: 500 } }, human + (nextHint ? ' · 下次 ' + nextHint : '')) : h('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontWeight: 500 } }, '常驻守护 · 不自动跑，只手动触发'),
                          cron ? h('span', { className: 'mono', style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', background: 'var(--dsw-alias-bg-layer-2)', padding: '1px 6px', borderRadius: 5 } }, cron) : null,
                          h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' } }, modeHintText(cadMode)),
                        ),
                      ),
                    ) : h('div', null,
                      h('div', { style: { ...labelStyle, marginBottom: 5 } }, '执行方式'),
                      h('div', { style: { display: 'flex', gap: 9, alignItems: 'flex-start', padding: '9px 12px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 8, background: 'var(--dsw-alias-bg-layer-1)', fontSize: 12, lineHeight: '19px', color: 'var(--dsw-alias-label-secondary)' } },
                        h('span', { style: { flex: 'none', color: 'var(--c-brand)' } }, '◆'),
                        h('div', null,
                          h('b', { style: { color: 'var(--dsw-alias-label-primary)' } }, '一次性 · 仅手动执行，不设周期。'),
                          '做到完成就等你确认归档，不会每天/每周重复跑。需要定时巡检，请切回「常驻守护」。',
                        ),
                      ),
                    ),
                  ),
                  field('每日预算上限（¥）', h('input', { style: { ...inputStyle, fontVariantNumeric: 'tabular-nums' }, inputMode: 'decimal', value: budget, disabled: busy, onChange: (e) => setBudget(e.target.value) })),
                  field('所需工具', h('div', { style: { ...inputStyle, display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center', minHeight: 38, cursor: 'default' } },
                    recipeTools.length ? recipeTools.map((t) => h(CPill, { key: t, tone: 'muted' }, t)) : h('span', { style: { color: 'var(--dsw-alias-label-tertiary)' } }, '未限制'),
                  ), { hint: recipeTools.length ? '配方声明' : '可在创建后调整白名单' }),
                ),
                h('div', { style: { display: 'flex', gap: 9, alignItems: 'flex-start', padding: '9px 12px', marginTop: 12, border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 10, background: 'var(--dsw-alias-bg-layer-1)', fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' } },
                  h('span', { style: { flex: 'none', color: 'var(--dsw-alias-brand-text)', marginTop: 1 } }, '🧪'),
                  h('div', null, '保存后默认 ', h('b', null, 'dry-run'), '：先看它会做什么，再决定是否放行。模型调用在演习时仍会计费，工具副作用会被拦。'),
                ),
                h('div', { style: { fontSize: 11, lineHeight: '18px', marginTop: 8, color: 'var(--dsw-alias-label-tertiary)' } },
                  '确认创建会写入真实的 ~/.dsh/bot，不触发运行；CUA 授权保持关闭，电脑操作需后续在 Bot 详情单独受控开启。',
                ),
              ),
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderTop: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', flex: 'none' } },
                h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' } }, prefill.name ? '配方是预填，不是黑盒' : '所有字段都在你手里'),
                h('span', { style: { flex: 1 } }),
                h(CBtn, { size: 'sm', onClick: onClose, disabled: busy }, '取消'),
                h(CBtn, { size: 'sm', kind: 'primary', onClick: submit, disabled: !valid }, busy ? '创建中…' : '创建'),
              ),
            ),
          );
        }

        // ============================================================
        // v0.4.0 · A1 模板配方（空态 4 张卡 → 预填新建表单）
        // ============================================================
        const V04_RECIPES = [
          { id: 'monitor', icon: '🌐', name: '服务监控', tools: ['http_get'], desc: '每 4 小时看一次站点是否还活着；不通时带状态码和耗时回来。',
            prefill: { name: '服务监控', role: '定时检查站点可用性并报告状态码与耗时', goal: '每轮检查 {URL} 是否可访问；不可访问时说明状态码与耗时，不要重试。', goalType: 'standing', cadence: '0 */4 * * *' } },
          { id: 'digest', icon: '📰', name: '每日摘要', tools: ['http_get', 'web_search'], desc: '每天早上把一处信息源压成不超过 5 条要点。',
            prefill: { name: '每日摘要', role: '每天早上汇总指定信息源，输出不超过 5 条要点', goal: '汇总过去 24 小时的 {来源}，写成不超过 5 条的要点。', goalType: 'standing', cadence: '0 9 * * *' } },
          { id: 'github', icon: '🐙', name: 'GitHub 摘要', tools: ['http_get'], desc: '工作日早上清点一遍仓库里等你处理的活。',
            prefill: { name: 'GitHub 摘要', role: '工作日清点仓库中等待处理的 PR 与 issue', goal: '查看 {repo} 的未合并 PR 与未关闭 issue，列出需要我处理的。', goalType: 'standing', cadence: '0 9 * * 1,2,3,4,5' } },
          { id: 'tidy', icon: '🗂', name: '目录整理', tools: ['read', 'glob', 'grep'], desc: '每周日晚找出可以清的大文件，但绝不替你删。',
            prefill: { name: '目录整理', role: '每周检查目录中的大文件与陈旧文件，只列候选不删除', goal: '检查 {dir} 中超过 30 天未修改且大于 10MB 的文件，列出候选，不要删除。', goalType: 'standing', cadence: '0 20 * * 0' } },
        ];

        function RecipeGridV04({ onCreate }) {
          return h(
            'div',
            { className: NS + '-c-recipes' },
            ...V04_RECIPES.map((r) =>
              h(
                'button',
                {
                  key: r.id,
                  type: 'button',
                  className: NS + '-c-recipe',
                  onClick: () => {
                    funnelOnce('template_selected');
                    onCreate(r.prefill);
                  },
                },
                h('span', { className: NS + '-c-recipe-icon' }, r.icon),
                h('span', { className: NS + '-c-recipe-name' }, r.name),
                h('span', { className: NS + '-c-recipe-desc' }, r.desc),
                h('span', { className: NS + '-c-recipe-go' }, '用它开始 →'),
              ),
            ),
          );
        }

        function EmptyOverviewV04({ onCreate, onCreateBlank }) {
          return h(
            'div',
            null,
            h(
              'div',
              { className: NS + '-c-overview-head' },
              h('div', null,
                h('h2', { className: NS + '-c-overview-title' }, '60 秒内看见这只 Bot 能替你做什么'),
                h('p', { className: NS + '-c-overview-sub' }, '选一个模板 → 预填目标与节奏 → 先演习，确认后再真跑。也可以从空白开始。'),
              ),
              h(CBtn, { size: 'sm', onClick: onCreateBlank }, '跳过，我自己写'),
            ),
            h(RecipeGridV04, { onCreate }),
            h('div', { className: NS + '-c-overview-note' },
              '模板只是预填，不是黑盒：{URL} / {来源} / {repo} / {dir} 这类占位符需要你改成自己的。真实执行前会自动打快照；演习会调用模型并计费，但不会执行写操作。'),
          );
        }

        // ============================================================
        // v0.4.0 · A1 首跑引导条（详情页顶部三步）
        // ============================================================
        function FirstRunGuide({ bot, detail, act, busy }) {
          const [dismissed, setDismissed] = React.useState(() => {
            try { return localStorage.getItem('dshbot.onboarded') === '1'; } catch { return false; }
          });
          const hasRuns = (detail?.runs ?? []).length > 0;
          if (dismissed || hasRuns || !detail?.goal) return null;
          const close = () => { try { localStorage.setItem('dshbot.onboarded', '1'); } catch {} setDismissed(true); };
          const step = (n, text) => h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: LABEL_2 } },
            h('b', { style: { display: 'inline-grid', placeItems: 'center', width: 16, height: 16, borderRadius: 999, background: BRAND, color: LABEL_FG, fontSize: 9, fontWeight: 600 } }, String(n)), text);
          return h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 12px', marginBottom: 12, borderRadius: R_SM, border: `1px dashed ${BRAND}`, background: BG_L2 } },
            h('span', { style: { fontSize: 11, fontWeight: 600, color: BRAND, flexShrink: 0 } }, '首跑引导'),
            step(1, '建好了'),
            h('span', { style: { color: LABEL_3, fontSize: 11 } }, '→'),
            step(2, '点「演习」看看它会做什么（模型照常计费，工具副作用被拦）'),
            h('span', { style: { color: LABEL_3, fontSize: 11 } }, '→'),
            step(3, '确认无误再真跑，每次真跑前自动打快照'),
            h('span', { style: { flex: 1 } }),
            h(CBtn, { size: 'sm', disabled: busy, onClick: () => act('dry', bot) }, '先演习一次'),
            h('button', {
              type: 'button', onClick: close,
              style: { border: 'none', background: 'transparent', color: LABEL_3, fontSize: 11, cursor: 'pointer', fontFamily: FONT },
            }, '知道了'),
          );
        }
        // ============================================================
        // v0.4.4 · 反馈与支持（Tab 5）
        // 本地生成 Markdown + 打开 GitHub 模板；无遥测、无 OAuth、不自动提交。
        // ============================================================
        const FEEDBACK_REPO = 'https://github.com/HAN102300/dsh-bot';
        const FEEDBACK_LINKS = [
          { id: 'repo', title: 'GitHub 仓库', desc: '查看源码，也欢迎顺手点个 Star', url: FEEDBACK_REPO },
          { id: 'issues', title: '已有问题 / 提 Issue', desc: '先搜索是否已有人反馈同样的问题', url: FEEDBACK_REPO + '/issues' },
          { id: 'discussions', title: 'Discussions / 使用求助', desc: '安装、配置、用法交流，不只是 Bug 才来问', url: FEEDBACK_REPO + '/discussions' },
          { id: 'releases', title: 'Releases / 更新日志', desc: '查看每个版本新增、修复了什么', url: FEEDBACK_REPO + '/releases' },
          { id: 'security', title: '安全漏洞 · 私密报告', desc: '请勿公开贴出利用细节，使用 GitHub 安全通告', url: FEEDBACK_REPO + '/security/advisories/new', tone: 'warn' },
        ];
        const FEEDBACK_TYPES = [
          { id: 'bug', label: '报告问题', hint: '可复现的故障、报错或界面异常；会打开 Bug Issue 模板。' },
          { id: 'feature', label: '功能建议', hint: '希望 dsh-bot 增加或改进的能力；会打开 Feature Request 模板。' },
          { id: 'question', label: '使用求助', hint: '安装、配置或用法疑问；会带你到 GitHub Discussions，不占用 Issue。' },
        ];
        const FEEDBACK_AREAS = ['界面体验', '模型与渠道', 'CUA 电脑操作', '预算与统计', '安装与兼容', '其他'];

        /** 仅允许固定仓库的 https 链接，防止任意跳转/伪协议。 */
        function fbAllowedUrl(raw) {
          try {
            const u = new URL(String(raw || ''));
            if (u.protocol !== 'https:' || u.hostname !== 'github.com' || u.port) return '';
            if (u.username || u.password) return '';
            if (u.pathname !== '/HAN102300/dsh-bot' && !u.pathname.startsWith('/HAN102300/dsh-bot/')) return '';
            return u.toString();
          } catch { return ''; }
        }

        /** 生成 GitHub 模板地址。长正文不放 URL，只复制到剪贴板。 */
        function fbTargetUrl(type, title) {
          const cleanTitle = String(title || '').trim().slice(0, 120);
          if (type === 'feature') {
            const q = new URLSearchParams({ template: 'feature_request.yml' });
            if (cleanTitle) q.set('title', '[Feature] ' + cleanTitle);
            return FEEDBACK_REPO + '/issues/new?' + q.toString();
          }
          if (type === 'question') return FEEDBACK_REPO + '/discussions/new/choose';
          if (type === 'security') return FEEDBACK_REPO + '/security/advisories/new';
          const q = new URLSearchParams({ template: 'bug_report.yml' });
          if (cleanTitle) q.set('title', '[Bug] ' + cleanTitle);
          return FEEDBACK_REPO + '/issues/new?' + q.toString();
        }

        /**
         * 反馈专用诊断摘要：只从 /doctor 结果里取白名单字段，绝不使用 report.text 或 homeDir。
         * 返回字符串供用户预览/编辑；不包含用户名、路径、token、Bot 数据或运行正文。
         */
        function fbSafeDiagnostics(report) {
          const env = (report && report.env) || {};
          const checks = Array.isArray(report && report.checks) ? report.checks : [];
          const byId = {};
          for (const c of checks) if (c && c.id) byId[c.id] = c;
          const levelText = (level) => level === 'ok' ? '正常' : level === 'warn' ? '注意' : level === 'error' ? '错误' : '未探测';
          const clean = (value, max) => String(value == null ? '' : value).replace(/[^\w.\-+:/\\ ]/g, '').slice(0, max || 40) || '未知';
          const pluginRaw = env.pluginVersion || (report && report.version) || BOT_BUILD || '未知';
          const plugin = clean(pluginRaw, 40);
          const nodeRaw = env.nodeVersion ? clean(env.nodeVersion, 48) : '';
          let platformRaw = '';
          let timezone = '';
          try {
            platformRaw = (typeof navigator !== 'undefined' && ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform)) || '';
            timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
          } catch { /* ignore */ }
          const platform = clean(platformRaw, 48);
          const dshRaw = env.dshVersion ? clean(env.dshVersion, 40) : '';
          const dsh = dshRaw || '宿主未提供版本';
          const out = ['【dsh-bot 诊断摘要】（由诊断页同源 /doctor 生成；仅白名单字段，可编辑）'];
          if (report && report.checkedAt) {
            const t = new Date(report.checkedAt);
            if (Number.isFinite(t.getTime())) out.push('- 采集时间：' + t.toLocaleString('zh-CN', { hour12: false }));
          }
          out.push('- 插件版本：v' + plugin);
          out.push('- 宿主版本：' + dsh);
          out.push('- 运行环境：' + platform + (nodeRaw ? ' · Node ' + nodeRaw : '') + (timezone ? ' · ' + clean(timezone, 48) : ''));
          const host = byId.host;
          let hostLine = '- 宿主注册：' + (host ? levelText(host.level) : '未探测');
          const reg = env.registeredCount != null ? env.registeredCount : null;
          const exp = env.expectedTools != null ? env.expectedTools : null;
          const hostDetail = host && typeof host.detail === 'string' ? host.detail : '';
          const flags = [];
          if (reg != null || exp != null) flags.push('工具 ' + (reg != null ? reg : '—') + '/' + (exp != null ? exp : '—'));
          const llm = /llmReady\s*=\s*(true|false)/i.exec(hostDetail);
          if (llm) flags.push('llmReady=' + llm[1].toLowerCase());
          const routes = /路由\s*(\d+)/.exec(hostDetail);
          if (routes) flags.push('路由 ' + routes[1]);
          if (flags.length) hostLine += '（' + flags.join(' · ') + '）';
          out.push(hostLine);
          if (env.cuaPresetMode) {
            out.push('- CUA 预设：' + clean(env.cuaPresetVersion || 'v1', 16) + ' · ' + clean(env.cuaPresetMode, 24) +
              (typeof env.toolCuaDetected === 'boolean' ? ' · tool-cua ' + (env.toolCuaDetected ? '已探测' : '未探测') : ''));
          }
          const client = byId.client;
          out.push('- 客户端面板：' + (client ? levelText(client.level) : '未探测'));
          const crash = byId.crash;
          out.push('- 启动崩溃：' + (crash ? (crash.level === 'ok' ? '正常（没有崩溃记录）' : levelText(crash.level) + '（详情请到诊断页查看，不自动附带）') : '未探测'));
          const model = byId.model;
          let modelLine = '- 模型可用性：' + (model ? levelText(model.level) : '未探测');
          if (model && typeof model.detail === 'string') {
            const idx = model.detail.search(/provider/i);
            if (idx >= 0) {
              const tail = model.detail.slice(idx).replace(/^[^:：]*[:：]?\s*/, '');
              const count = tail.split(/[,，]/).map((x) => x.trim()).filter(Boolean).length;
              if (count > 0) modelLine += '（可用 provider ' + count + ' 个）';
            }
          }
          out.push(modelLine);
          if (checks.length) {
            const okCount = checks.filter((c) => c && c.level === 'ok').length;
            out.push('- 诊断结论：' + okCount + '/' + checks.length + ' 项正常' + (okCount === checks.length ? '（四层均正常）' : '（有需要注意的项，详情请到诊断页查看）'));
          } else {
            out.push('- 诊断结论：未取得检查结果（请先在诊断页确认）');
          }
          return out.join('\n');
        }

        function fbValidate(form) {
          const errors = {};
          const title = String(form.title || '').trim();
          if (!title) errors.title = '请填写标题（最多 120 字）';
          if (form.type === 'bug') {
            if (!String(form.whatHappened || '').trim()) errors.whatHappened = '请描述发生了什么';
            if (!String(form.steps || '').trim()) errors.steps = '请填写复现步骤';
          } else if (form.type === 'feature') {
            if (!String(form.problem || '').trim()) errors.problem = '请描述你遇到的问题或想完成什么';
            if (!String(form.solution || '').trim()) errors.solution = '请描述你希望怎么解决';
          } else if (form.type === 'question') {
            if (!String(form.question || '').trim()) errors.question = '请描述你的问题';
          }
          return errors;
        }

        /** 纯函数：把表单/已编辑预览/诊断摘要生成 Markdown 草稿。 */
        function fbBuildMarkdown(form, diagText) {
          const type = form.type === 'feature' ? 'feature' : form.type === 'question' ? 'question' : 'bug';
          const title = String(form.title || '').trim().slice(0, 120) || '（未填写标题）';
          const prefix = type === 'bug' ? '[Bug] ' : type === 'feature' ? '[Feature] ' : '[Question] ';
          const out = ['# ' + prefix + title, ''];
          const push = (s) => { if (String(s || '').trim()) out.push(String(s).trim(), ''); };
          if (type === 'bug') {
            out.push('### 发生了什么'); out.push(''); push(form.whatHappened);
            out.push('### 复现步骤'); out.push(''); push(form.steps);
            if (String(form.expected || '').trim()) { out.push('### 期望结果'); out.push(''); push(form.expected); }
          } else if (type === 'feature') {
            out.push('### 我遇到什么问题 / 想完成什么'); out.push(''); push(form.problem);
            out.push('### 我希望怎么解决'); out.push(''); push(form.solution);
            if (String(form.alternatives || '').trim()) { out.push('### 考虑过的替代方案'); out.push(''); push(form.alternatives); }
            out.push('### 影响范围'); out.push(''); push(form.area || '未选择');
          } else {
            out.push('### 我的问题'); out.push(''); push(form.question);
            if (String(form.tried || '').trim()) { out.push('### 已尝试过什么'); out.push(''); push(form.tried); }
          }
          const diag = String(diagText || '').trim();
          if (diag) {
            // 诊断摘要为用户可编辑文本：去掉反引号，避免破坏 Markdown 围栏。
            const safe = diag.split(String.fromCharCode(96)).join("'");
            out.push('### 环境与诊断摘要（用户提供）'); out.push(''); out.push('~~~~text'); out.push(safe); out.push('~~~~'); out.push('');
          }
          return out.join('\n').replace(/\n+$/, '\n');
        }

        async function fbCopyText(text) {
          if (typeof navigator === 'undefined' || !navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
            throw new Error('clipboard unavailable');
          }
          await navigator.clipboard.writeText(text);
        }

        function fbOpenExternal(url) {
          const safe = fbAllowedUrl(url);
          if (!safe) return false;
          try {
            if (typeof window === 'undefined' || typeof window.open !== 'function') return false;
            window.open(safe, '_blank', 'noopener,noreferrer');
            return true;
          } catch { return false; }
        }

        function FbExternalIcon() {
          return h('svg', { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
            h('path', { d: 'M14 4h6v6M20 4l-9 9M10 6H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }));
        }
        function FbStarIcon() {
          return h('svg', { width: 23, height: 23, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
            h('path', { d: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.2 1 5.9L12 17l-5.2 2.8 1-5.9-4.3-4.2 5.9-.9L12 3.5z', fill: 'currentColor' }));
        }

        function FeedbackPageV044() {
          const [form, setForm] = React.useState({ type: 'bug', title: '', whatHappened: '', steps: '', expected: '', problem: '', solution: '', alternatives: '', area: '', question: '', tried: '' });
          const [includeDiag, setIncludeDiag] = React.useState(false);
          const [diagText, setDiagText] = React.useState('');
          const [diagBusy, setDiagBusy] = React.useState(false);
          const [showPreview, setShowPreview] = React.useState(false);
          const [preview, setPreview] = React.useState('');
          const [errors, setErrors] = React.useState({});
          const [notice, setNotice] = React.useState('');
          const [err, setErr] = React.useState('');
          const [fallbackUrl, setFallbackUrl] = React.useState('');
          const [confirmClear, setConfirmClear] = React.useState(false);

          React.useEffect(() => {
            if (showPreview) setPreview(fbBuildMarkdown(form, includeDiag ? diagText : ''));
          }, [form, includeDiag, diagText, showPreview]);

          const setField = (key, value) => {
            setForm((prev) => ({ ...prev, [key]: value }));
            setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
            setNotice('');
          };
          const typeMeta = FEEDBACK_TYPES.find((t) => t.id === form.type) || FEEDBACK_TYPES[0];
          const changeType = (id) => {
            setForm((prev) => ({ ...prev, type: id }));
            setErrors({}); setNotice(''); setErr(''); setFallbackUrl('');
          };
          const openLink = (url) => {
            setNotice(''); setErr(''); setFallbackUrl('');
            if (fbOpenExternal(url)) setNotice('已在系统浏览器打开 GitHub。');
            else setFallbackUrl(url);
          };
          const copyPlain = async (text, okMsg) => {
            try { await fbCopyText(text); setNotice(okMsg); setErr(''); }
            catch { setErr('自动复制失败，请手动选择链接或草稿文本复制。'); }
          };
          const generateDiag = async () => {
            setDiagBusy(true); setErr('');
            try {
              const j = await cget('/doctor');
              if (!j?.ok) throw new Error(j?.message || '读取诊断失败');
              setDiagText(fbSafeDiagnostics(j.value));
              setIncludeDiag(true);
              setNotice('诊断摘要已生成，请检查并删改后再决定是否附带。');
            } catch (e) { setErr('未能读取环境信息：' + String(e?.message ?? e)); }
            finally { setDiagBusy(false); }
          };
          const currentDraft = () => fbBuildMarkdown(form, includeDiag ? diagText : '');
          const doFeedback = async (kind) => {
            setNotice(''); setErr(''); setFallbackUrl('');
            const nextErrors = fbValidate(form);
            setErrors(nextErrors);
            if (Object.values(nextErrors).some(Boolean)) return;
            const draft = showPreview ? preview : currentDraft();
            let copied = false;
            try { await fbCopyText(draft); copied = true; }
            catch { setShowPreview(true); setPreview(draft); setErr('自动复制失败；已展开 Markdown，请手动全选复制。'); }
            if (kind === 'copy') { if (copied) setNotice('Markdown 草稿已复制。'); return; }
            const target = fbTargetUrl(form.type, form.title);
            if (!fbOpenExternal(target)) {
              setFallbackUrl(target);
              if (copied) setNotice('Markdown 已复制；未能自动打开浏览器，请手动复制下面的链接。');
              else setErr('未能自动打开浏览器，请手动复制链接或草稿。');
              return;
            }
            if (copied) setNotice(form.type === 'question' ? '已复制并打开 GitHub Discussions；请在 GitHub 上检查并发布。' : '已复制并打开 GitHub；请在 GitHub 上检查并提交，最终提交由你完成。');
            else setFallbackUrl(target);
          };
          const resetForm = () => {
            setForm({ type: 'bug', title: '', whatHappened: '', steps: '', expected: '', problem: '', solution: '', alternatives: '', area: '', question: '', tried: '' });
            setIncludeDiag(false); setDiagText(''); setShowPreview(false); setPreview(''); setErrors({}); setNotice(''); setErr(''); setFallbackUrl(''); setConfirmClear(false);
          };
          const hasContent = !!(form.title || form.whatHappened || form.steps || form.expected || form.problem || form.solution || form.alternatives || form.question || form.tried);
          const fieldId = (k) => 'dsh-bot-fb-' + k;
          const field = (key, label, required, placeholder, rows = 3, hint = '') => {
            const isArea = rows > 1;
            const common = {
              id: fieldId(key), name: key, className: NS + '-c-input',
              value: form[key] || '', placeholder,
              'aria-required': required ? 'true' : undefined,
              'aria-invalid': errors[key] ? 'true' : undefined,
              'aria-describedby': errors[key] ? fieldId(key) + '-err' : undefined,
              ...(isArea ? { rows } : { maxLength: 120 }),
              onChange: (e) => setField(key, e.target.value),
            };
            return h('div', { key, className: NS + '-c-field' },
              h('label', { htmlFor: fieldId(key) }, label, required ? h('span', { style: { color: ERR, marginLeft: 3 } }, '*') : null),
              isArea ? h('textarea', common) : h('input', { ...common, type: 'text' }),
              hint ? h('div', { style: { fontSize: 11, lineHeight: '17px', color: 'var(--c-l3)' } }, hint) : null,
              errors[key] ? h('div', { id: fieldId(key) + '-err', role: 'alert', style: { fontSize: 11, lineHeight: '17px', color: ERR } }, errors[key]) : null,
            );
          };

          const starCard = h(CCard, { className: NS + '-fb-star' },
            h('div', { className: NS + '-fb-star-row' },
              h('div', { className: NS + '-fb-star-ic' }, h(FbStarIcon)),
              h('div', { style: { minWidth: 0, flex: '1 1 240px' } },
                h('div', { className: NS + '-fb-star-title' }, '用顺手了？帮项目点个 Star'),
                h('div', { className: NS + '-fb-star-desc' }, 'Star 能让更多 DSH 用户发现 dsh-bot，也是继续维护最直接的鼓励。'),
              ),
            ),
            h('div', { className: NS + '-fb-star-actions' },
              h(CBtn, { kind: 'primary', onClick: () => openLink(FEEDBACK_REPO), title: '在系统浏览器打开 GitHub 仓库' }, '去 GitHub 点个 Star'),
              h('span', { className: NS + '-fb-ext' }, h(FbExternalIcon)),
              h(CBtn, { size: 'sm', onClick: () => void copyPlain(FEEDBACK_REPO, '仓库链接已复制。') }, '复制仓库链接'),
            ),
          );

          const composer = h(CCard, null,
            h(CCardHead, { title: '提交反馈', count: '本地生成草稿 · 由你在 GitHub 提交' }),
            h('div', { className: NS + '-c-card-body' },
              h('div', { style: { fontSize: 12, lineHeight: '19px', color: 'var(--c-l2)', marginBottom: 8 } }, '选择反馈类型，填好后可预览 Markdown；插件只复制草稿并打开 GitHub 对应模板，不会代你登录或自动提交。'),
              h('div', { className: NS + '-fb-seg', role: 'tablist', 'aria-label': '反馈类型' },
                ...FEEDBACK_TYPES.map((t) => h('button', {
                  key: t.id, type: 'button', role: 'tab', 'aria-selected': form.type === t.id ? 'true' : 'false',
                  className: NS + '-fb-seg-btn' + (form.type === t.id ? ' on' : ''), onClick: () => changeType(t.id),
                }, t.label)),
              ),
              h('div', { style: { fontSize: 12, lineHeight: '18px', color: 'var(--c-l3)', marginTop: 6 } }, typeMeta.hint),
              h('div', { className: NS + '-c-form', style: { gridTemplateColumns: 'minmax(0,1fr)', marginTop: 12 } },
                field('title', '标题', true, '一句话说明问题/建议，最多 120 字', 1),
                form.type === 'bug' ? [
                  field('whatHappened', '发生了什么', true, '你看到的现象、错误提示或界面表现…', 3),
                  field('steps', '复现步骤', true, '1. 打开…\n2. 点击…\n3. 看到…', 4),
                  field('expected', '期望结果（可选）', false, '你原本期望发生什么？', 2),
                ] : null,
                form.type === 'feature' ? [
                  field('problem', '你遇到什么问题 / 想完成什么', true, '尽量写真实使用场景，而不是只写抽象功能名…', 3),
                  field('solution', '你希望怎么解决', true, '理想的使用方式、交互或命令…', 3),
                  field('alternatives', '考虑过的替代方案（可选）', false, '例如：临时脚本、其他工具、其他交互…', 2),
                  h('div', { key: 'area', className: NS + '-c-field' },
                    h('label', { htmlFor: fieldId('area') }, '影响范围（可选）'),
                    h('select', { id: fieldId('area'), className: NS + '-c-input', value: form.area || '', onChange: (e) => setField('area', e.target.value) },
                      h('option', { value: '' }, '不选择'),
                      ...FEEDBACK_AREAS.map((a) => h('option', { key: a, value: a }, a)),
                    ),
                  ),
                ] : null,
                form.type === 'question' ? [
                  field('question', '你的问题', true, '你想完成什么？卡在哪一步？看到什么提示？', 3),
                  field('tried', '已尝试过什么（可选）', false, '查过哪些文档、试过哪些操作…', 2),
                ] : null,
              ),
              h('div', { className: NS + '-fb-diag' },
                h('label', { htmlFor: 'dsh-bot-fb-diag-check', style: { display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', color: 'var(--c-l1)', fontSize: 13, fontWeight: 500 } },
                  h('input', { id: 'dsh-bot-fb-diag-check', type: 'checkbox', checked: includeDiag, style: { marginTop: 3 }, onChange: (e) => { setIncludeDiag(e.target.checked); setNotice(''); } }),
                  h('span', null, '附带环境与诊断摘要（可选）', h('span', { style: { fontWeight: 400, color: 'var(--c-l3)', fontSize: 12, marginLeft: 6 } }, '默认不附带')),
                ),
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8 } },
                  h(CBtn, { size: 'sm', disabled: diagBusy, onClick: () => void generateDiag() }, diagBusy ? '读取中…' : '生成 / 刷新诊断摘要'),
                  h('span', { style: { fontSize: 11, lineHeight: '17px', color: 'var(--c-l3)' } }, '包含诊断页四层检查摘要、插件/DSH 宿主版本、平台、时区与完整 Node 版本；不含路径、用户名、token、Bot 或运行内容。'),
                ),
                includeDiag ? h('div', { style: { marginTop: 8 } },
                  h('textarea', {
                    className: NS + '-c-input', rows: 4, value: diagText, 'aria-label': '可编辑的诊断摘要',
                    placeholder: '点击「生成 / 刷新诊断摘要」，然后检查并删改；留空则不会进入草稿。',
                    onChange: (e) => { setDiagText(e.target.value); setNotice(''); },
                    style: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 11, lineHeight: '18px' },
                  }),
                ) : null,
              ),
              h('div', { className: NS + '-fb-actions' },
                h(CBtn, { kind: 'primary', onClick: () => void doFeedback('open') }, form.type === 'question' ? '复制并前往 Discussions' : '复制并前往 GitHub'),
                h('span', { className: NS + '-fb-ext' }, h(FbExternalIcon)),
                h(CBtn, { size: 'sm', onClick: () => { if (showPreview) setShowPreview(false); else { setPreview(currentDraft()); setShowPreview(true); } } }, showPreview ? '收起预览' : '预览 / 编辑 Markdown'),
                h(CBtn, { size: 'sm', onClick: () => void doFeedback('copy') }, '仅复制 Markdown'),
                hasContent ? (confirmClear
                  ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 'auto' } },
                      h('span', { style: { fontSize: 11, color: ERR } }, '清空已填写内容？'),
                      h(CBtn, { size: 'sm', onClick: resetForm }, '清空'),
                      h(CBtn, { size: 'sm', kind: 'ghost', onClick: () => setConfirmClear(false) }, '取消'),
                    )
                  : h(CBtn, { size: 'sm', kind: 'ghost', onClick: () => setConfirmClear(true), style: { marginLeft: 'auto' } }, '清空')) : null,
              ),
              h('div', { className: NS + '-fb-privacy' },
                '反馈内容只有在你点击后才会复制并打开 GitHub；dsh-bot 不会后台上传，也不保存你的草稿到服务器。',
              ),
              notice ? h('div', { className: NS + '-c-note ok', role: 'status', 'aria-live': 'polite', style: { marginTop: 10 } }, notice) : null,
              err ? h('div', { className: NS + '-c-note err', role: 'alert', style: { marginTop: 10 } }, err) : null,
              fallbackUrl ? h('div', { className: NS + '-c-note warn', style: { marginTop: 10 } },
                h('div', { style: { marginBottom: 6, fontWeight: 500 } }, '浏览器未能自动打开，请手动复制这个链接：'),
                h('input', { className: NS + '-c-input', readOnly: true, value: fallbackUrl, 'aria-label': '可手动复制的链接', onFocus: (e) => { try { e.target.select(); } catch { /* ignore */ } }, style: { fontSize: 11, height: 30 } }),
                h('div', { style: { marginTop: 6 } }, h(CBtn, { size: 'sm', onClick: () => void copyPlain(fallbackUrl, '链接已复制。') }, '复制链接')),
              ) : null,
              showPreview ? h('div', { style: { marginTop: 12 } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 } },
                  h('div', { style: { fontSize: 12, fontWeight: 600, color: 'var(--c-l1)' } }, 'Markdown 草稿预览（可编辑）'),
                  h('span', { style: { fontSize: 11, color: 'var(--c-l3)' } }, '修改会保留在预览中；改动上方表单会重新生成。'),
                ),
                h('textarea', { className: NS + '-c-input', rows: 10, value: preview, 'aria-label': 'Markdown 草稿预览', onChange: (e) => setPreview(e.target.value), style: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 11, lineHeight: '18px' } }),
              ) : null,
            ),
          );

          const linksCard = h(CCard, null,
            h(CCardHead, { title: '快速链接', count: '在系统浏览器打开 GitHub' }),
            h('div', { className: NS + '-c-card-body tight' },
              ...FEEDBACK_LINKS.map((l) => h('button', {
                key: l.id, type: 'button', className: NS + '-fb-link' + (l.tone === 'warn' ? ' warn' : ''),
                onClick: () => openLink(l.url), title: '打开：' + l.url,
                'aria-label': '在 GitHub 打开：' + l.title,
              },
                h('span', { className: NS + '-fb-link-body' },
                  h('span', { className: NS + '-fb-link-title' }, l.title),
                  h('span', { className: NS + '-fb-link-desc' }, l.desc),
                ),
                h('span', { className: NS + '-fb-link-arrow' }, h(FbExternalIcon)),
              )),
            ),
          );

          const aboutCard = h(CCard, null,
            h(CCardHead, { title: '关于 dsh-bot' }),
            h('div', { className: NS + '-c-card-body' },
              h('div', { className: NS + '-fb-about-grid' },
                h('div', { className: NS + '-c-kv' }, h('span', null, '插件版本'), h('b', null, 'v' + BOT_BUILD)),
                h('div', { className: NS + '-c-kv' }, h('span', null, '许可'), h('b', null, 'MIT')),
              ),
              h('div', { style: { fontSize: 12, lineHeight: '19px', color: 'var(--c-l3)', marginTop: 10 } }, 'dsh-bot 是开源的本地常驻 AI 队友。你的问题、建议和 Star 都会帮助它继续变好。'),
              h('div', { style: { marginTop: 8 } }, h(CLink, { onClick: () => openLink(FEEDBACK_REPO + '/blob/main/LICENSE') }, '查看 MIT 许可证 ↗')),
            ),
          );

          return h('div', { className: NS + '-fb' },
            h('div', { className: NS + '-fb-intro' },
              h('div', null,
                h('h2', { className: NS + '-fb-heading' }, '反馈与支持'),
                h('p', { className: NS + '-fb-sub' }, 'dsh-bot 是开源的本地常驻插件。遇到问题、想到改进，或者只是想支持一下，都可以从这里开始。'),
              ),
              h(CPill, { tone: 'brand' }, 'v' + BOT_BUILD),
            ),
            h('div', { className: NS + '-fb-grid' },
              h('div', { className: NS + '-fb-col' }, starCard, composer),
              h('div', { className: NS + '-fb-col' }, linksCard, aboutCard),
            ),
          );
        }

        try {
          if (typeof window !== 'undefined' && window.__DSH_BOT_FEEDBACK_TEST__) {
            window.__dshBotFeedback = { FEEDBACK_REPO, FEEDBACK_LINKS, FEEDBACK_TYPES, FEEDBACK_AREAS, fbAllowedUrl, fbTargetUrl, fbSafeDiagnostics, fbValidate, fbBuildMarkdown, fbCopyText, fbOpenExternal };
          }
        } catch { /* test hook only */ }
        // ---------- 主面板 + 侧边栏入口（v0.3.7） ----------
        // 侧边栏入口可开关：注册/注销都走 slots 的 disposer，切换立即生效。
        let sidebarDisposer = null;
        const applySidebarEntry = (enabled) => {
          try {
            if (enabled && !sidebarDisposer && ctx?.slots?.inject) {
              sidebarDisposer = ctx.slots.inject('sidebar.panellist', () =>
                ctx.slots.register(
                  {
                    name: 'sidebar.panellist',
                    id: 'dsh-bot',
                    order: 40,
                    label: () => 'dsh-bot',
                  },
                  BotSidebarIcon,
                ),
              );
              report('ok', 'sidebar.panellist registered');
            } else if (!enabled && sidebarDisposer) {
              sidebarDisposer();
              sidebarDisposer = null;
              report('ok', 'sidebar.panellist removed');
            }
          } catch (e) {
            report('sidebar-entry-error', String(e?.message ?? e));
          }
        };
        sidebarController.apply = applySidebarEntry;

        // 主面板：点侧边栏图标后右侧渲染的页面
        try {
          if (ctx?.slots?.inject) {
            ctx.slots.inject('main', () =>
              ctx.slots.register({ name: 'main', key: 'dsh-bot' }, BotPanelPage),
            );
            report('ok', 'main panel registered');
          }
        } catch (e) {
          report('main-panel-error', String(e?.message ?? e));
        }

        // 先按默认显示，再按已保存的设置纠正
        applySidebarEntry(true);
        (async () => {
          try {
            const r = await fetch('/_dsh-bot/settings', { headers: { accept: 'application/json' } });
            const j = await r.json();
            const v = j?.value?.effective;
            if (v && v.sidebarEntry === false) applySidebarEntry(false);
          } catch {
            /* 读不到就用默认 */
          }
        })();

        // ---------- 运行完成通知（全局轮询器） ----------
        //
        // 为什么是轮询而不是推送：宿主没有给插件暴露「向会话投递消息」
        // 或系统通知的 API（app.asar 里 Notification 只用于更新提醒，
        // ctx 上没有 notification 服务）。client bundle 活在 GUI 页面里、
        // 面板收起也照常运行，轮询是最稳的通道。
        //
        // 规则（与 settings 对齐）：
        //   · notifySystem=false → 完全静默
        //   · notifyOnlyOnDecision=true → 只在失败/部分成功/需要人拍板时响
        //   · quietHours 免打扰时段内不响
        //   · lastSeenRun 存 localStorage：只对「新完成的运行」响一次
        try {
          const NOTIFY_POLL_MS = 60_000;
          const lastSeenKey = 'dsh-bot:lastSeenRunAt';
          const lastBriefKey = 'dsh-bot:lastBriefDay';
          /** 简报日界与 /brief 一致（Asia/Shanghai）；通知时刻按本机钟面（09:00）。 */
          const briefDayKey = (d) => {
            try { return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' }); } catch { return d.toISOString().slice(0, 10); }
          };
          const readLastSeen = () => {
            try {
              return Number(localStorage.getItem(lastSeenKey)) || 0;
            } catch {
              return 0;
            }
          };
          const inQuietHours = (q, now = new Date()) => {
            if (!q || !q.start || !q.end) return false;
            const toMin = (s) => {
              const [h, m] = String(s).split(':').map(Number);
              return (h || 0) * 60 + (m || 0);
            };
            const cur = now.getHours() * 60 + now.getMinutes();
            const start = toMin(q.start);
            const end = toMin(q.end);
            if (start === end) return false;
            if (start < end) return cur >= start && cur < end;
            return cur >= start || cur < end; // 跨午夜
          };

          const showSystemNotification = (title, body, tag) => {
            try {
              if (typeof Notification === 'undefined') return false;
              if (Notification.permission !== 'granted') return false;
              const n = new Notification(title, { body, tag, silent: false });
              n.onclick = () => {
                try { window.focus(); } catch {}
              };
              return true;
            } catch {
              return false;
            }
          };

          const fireNotification = (botName, run) => {
            const retried = Array.isArray(run.steps)
              ? run.steps.some((s) => s.name === 'retry')
              : false;
            const title =
              run.status === 'success'
                ? `✅ ${botName}：运行完成${retried ? '（已自动重试）' : ''}`
                : run.status === 'partial'
                  ? `🟡 ${botName}：部分成功`
                  : run.status === 'budget_exceeded'
                    ? `🛑 ${botName}：预算熔断`
                    : `❌ ${botName}：运行失败${retried ? '（重试后仍失败）' : '（下轮定时将自动重试）'}`;
            const cost = run.usage
              ? run.usage.costKind === 'free'
                ? '免费'
                : Number.isFinite(run.usage.costCny)
                  ? `¥${run.usage.costCny.toFixed(4)}`
                  : '费用未知'
              : '—';
            // runId 前 8 位：用户报问题时可对齐具体轮次（v0.3.1 R2）
            const body = `${new Date(run.startedAt).toLocaleTimeString('zh-CN')} · ${cost} · #${String(run.id).slice(0, 8)}` +
              (run.error?.message ? ` · ${String(run.error.message).slice(0, 80)}` : '') +
              (run.outputPreview ? `\n${run.outputPreview.slice(0, 100)}` : '');
            /* 通知失败不影响主流程 */
            return showSystemNotification(title, body, run.id);
          };

          let notifying = false;

          /** 取某个 Bot 的生效设置；失败时回退全局。 */
          const policyOf = async (botId) => {
            try {
              const r = await fetch(
                `/_dsh-bot/settings?botId=${encodeURIComponent(botId)}`,
                { headers: { accept: 'application/json' } },
              );
              const j = await r.json();
              if (j?.ok && j.value?.effective) return j.value.effective;
            } catch {
              /* 回退全局 */
            }
            return null;
          };

          const notifyTick = async () => {
            /** 每日简报：09:00（本机时间）之后弹一次昨天（Asia/Shanghai 日界）的汇总；每天只一次。 */
            const maybeDailyBrief = async (globalSettings) => {
              if (!globalSettings?.notifySystem || globalSettings.dailyBrief !== true) return;
              if (inQuietHours(globalSettings.quietHours)) return;
              const now = new Date();
              if (now.getHours() < 9) return;
              const day = briefDayKey(new Date(now.getTime() - 86400000));
              try { if (localStorage.getItem(lastBriefKey) === day) return; } catch { /* 无 localStorage 时仍可通知 */ }
              let bJson = null;
              try {
                const bRes = await fetch('/_dsh-bot/brief?day=' + encodeURIComponent(day) + '&archive=0', { headers: { accept: 'application/json' } });
                bJson = await bRes.json();
              } catch { return; }
              if (!bJson?.ok) return;
              const totals = bJson.value?.totals ?? {};
              const delivered = totals.runs > 0
                ? showSystemNotification(
                    'dsh-bot 每日简报 · ' + day,
                    totals.ok + ' 成功 / ' + totals.failed + ' 失败 · ¥' + Number(totals.costCny ?? 0).toFixed(4) +
                      (totals.unknownRuns ? ' · 另 ' + totals.unknownRuns + ' 次费用未知' : '') +
                      (totals.needHuman ? ' · ' + totals.needHuman + ' 条需要你处理' : ''),
                    'dsh-bot-brief-' + day,
                  )
                : true;
              if (delivered) { try { localStorage.setItem(lastBriefKey, day); } catch { /* 已展示过，本会话内不再重复 */ } }
            };
            if (notifying) return;
            notifying = true;
            try {
              const sRes = await fetch('/_dsh-bot/settings', { headers: { accept: 'application/json' } });
              const sJson = await sRes.json();
              const globalSettings = sJson?.ok ? sJson.value?.effective : null;
              await maybeDailyBrief(globalSettings);

              const oRes = await fetch('/_dsh-bot/overview', { headers: { accept: 'application/json' } });
              const oJson = await oRes.json();
              if (!oJson?.ok) return;
              const bots = oJson.value?.bots ?? [];
              if (!bots.length) return;

              const lastSeen = readLastSeen();
              let newest = lastSeen;
              // 每个新完成运行都要看；为控制请求量只拉每 Bot 最近 5 条
              for (const b of bots) {
                // ⭐ 单 Bot 设置要覆盖全局：0.3.5 及之前这里只看全局 settings，
                //    导致「某个 Bot 关闭仅异常打扰」永远不生效（0.3.6 修复）。
                const settings = (await policyOf(b.id)) ?? globalSettings;
                if (!settings?.notifySystem) continue;
                if (inQuietHours(settings.quietHours)) continue;
                const rRes = await fetch(`/_dsh-bot/runs/list?botId=${encodeURIComponent(b.id)}&limit=5`, {
                  headers: { accept: 'application/json' },
                });
                const rJson = await rRes.json();
                if (!rJson?.ok) continue;
                for (const run of rJson.value?.runs ?? []) {
                  const ended = Date.parse(run.endedAt || run.startedAt);
                  if (!Number.isFinite(ended) || ended <= lastSeen) continue;
                  if (ended > newest) newest = ended;
                  const attention =
                    run.status !== 'success' ||
                    (run.goalAssessment?.needsHuman === true);
                  // v0.3.1 体验修正：手动触发（用户点了「执行」在等结果）→ 成功也响；
                  // 只有自动轮（goal/schedule）才按「仅异常时打扰」静默成功。
                  const manualRun = run.trigger === 'manual';
                  // 每日简报开启：成功的单次运行交给第二天 09:00 的一份汇总；
                  // 失败 / 部分成功 / 需要你拍板（attention）以及普通模式仍按原规则逐条通知。
                  const briefMode = settings.dailyBrief === true;
                  const shouldNotify = briefMode
                    ? attention
                    : settings.notifyOnlyOnDecision !== true || attention || manualRun;
                  if (shouldNotify) {
                    fireNotification(b.name, run);
                  }
                }
              }
              if (newest > lastSeen) {
                try { localStorage.setItem(lastSeenKey, String(newest)); } catch {}
              }
            } catch {
              /* 网络失败下轮再试 */
            } finally {
              notifying = false;
            }
          };
          // 首次运行先校准 lastSeen（避免升级后把历史全响一遍），再挂定时
          setTimeout(() => {
            if (readLastSeen() === 0) {
              // 第一次：只记水位不响
              void (async () => {
                try {
                  const oRes = await fetch('/_dsh-bot/overview', { headers: { accept: 'application/json' } });
                  const oJson = await oRes.json();
                  let newest = Date.now();
                  for (const b of oJson?.value?.bots ?? []) {
                    const rRes = await fetch(`/_dsh-bot/runs/list?botId=${encodeURIComponent(b.id)}&limit=1`, {
                      headers: { accept: 'application/json' },
                    });
                    const rJson = await rRes.json();
                    const ended = Date.parse(rJson?.value?.runs?.[0]?.endedAt || '');
                    if (Number.isFinite(ended) && ended > newest) newest = ended;
                  }
                  try { localStorage.setItem(lastSeenKey, String(newest)); } catch {}
                } catch {}
              })();
            }
            void notifyTick();
            setInterval(() => void notifyTick(), NOTIFY_POLL_MS);
          }, 15_000);
          report('ok', 'notify poller armed');
          // 通知能力自证：没有它，「收不到通知」只能靠猜
          try {
            if (typeof Notification === 'undefined') {
              report('notify-unavailable', 'Notification API 不存在');
            } else {
              report('notify-capability', `permission=${Notification.permission}`);
              if (Notification.permission === 'default') {
                try { void Notification.requestPermission?.(); } catch {}
              }
            }
          } catch {
            /* 能力探测失败不影响轮询 */
          }
        } catch (e) {
          report('notify-poller-error', String(e?.message ?? e));
        }

        report('ok', 'v2 activated, slot=conversation.input.dock');
      } catch (e) {
        report('error', (e?.stack ?? String(e)).slice(0, 900));
      }
    }

    return { name: 'dsh-bot-client', inject, apply };
  },
});

})();



