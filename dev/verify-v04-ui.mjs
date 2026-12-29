#!/usr/bin/env node
/**
 * v0.4.0 三处用户布局要求的渲染断言（假 React + 真实组件树）：
 *   1) 单 Bot 一行；2+ Bot 双列；
 *   2) 运行历史是真分页（页码 + 上一页/下一页），不再出现「加载更早的记录」；
 *   3) 每日简报两块卡等高、栅格有间距（alignItems:stretch + gap），不是贴在一起。
 *
 * 只做组件树与内联样式断言，不需要浏览器；真实视觉仍需真机截图。
 */
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const lib = path.join(__dirname, '..', 'lib', 'client.js');
if (!fs.existsSync(lib)) { console.error('❌ 先 npm run build'); process.exit(1); }
const code = fs.readFileSync(lib, 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

const registrations = [];
const fbOpened = [];
const fbCopied = [];
const sandbox = {
  window: { __ModuleLoader__: { load: (def) => registrations.push(def) }, __DSH_BOT_FEEDBACK_TEST__: true, open: (u, target, features) => { fbOpened.push({ u, target, features }); } },
  console, URLSearchParams, URL, navigator: { platform: 'Win32', clipboard: { writeText: async (text) => { fbCopied.push(text); } } },
  document: { createElement: () => ({ setAttribute() {}, textContent: '', style: {} }), head: { appendChild() {} } },
  fetch: async () => ({ ok: true, json: async () => ({ ok: true, value: {} }) }),
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'client.js' });
if (!registrations.length) { console.error('❌ 没有注册'); process.exit(1); }

function makeReact(queue = []) {
  let qi = 0;
  return {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (init) => { const i = qi++; return [i < queue.length ? queue[i] : init, () => {}]; },

    useEffect: () => {},
    useCallback: (f) => f,
    useMemo: (f) => f(),
    useRef: (v) => ({ current: v }),
  };
}
function flatten(node, out = []) {
  if (node == null || node === false) return out;
  if (Array.isArray(node)) { for (const c of node) flatten(c, out); return out; }
  if (typeof node === 'object') {
    out.push(node);
    if (typeof node.type === 'function') {
      const kids = node.children.length === 1 ? node.children[0] : (node.children.length ? node.children : undefined);
      flatten(node.type({ ...(node.props ?? {}), ...(kids !== undefined ? { children: kids } : {}) }), out);
    } else if (Array.isArray(node.children)) for (const c of node.children) flatten(c, out);
  }
  return out;
}
function renderMain(queue, bot, detail) {
  const reg = [];
  const mod = registrations[0].factory((name) => {
    if (name === 'react') return makeReact(queue);
    throw new Error('unexpected require: ' + name);
  });
  mod.apply({ slots: { inject: (_n, f) => f(), register: (o, c) => reg.push({ o, c }) } });
  const main = reg.find((r) => r.o?.name === 'main');
  if (!main) throw new Error('没有注册 main 面板');
  return flatten(main.c());
}
function textOf(flat) { return JSON.stringify(flat.map((n) => n.children)); }
function hasClass(flat, cls) { return flat.filter((n) => typeof n.props?.className === 'string' && n.props.className.includes(cls)); }
function exactClass(flat, cls) { return flat.filter((n) => typeof n.props?.className === 'string' && n.props.className.split(/\s+/).includes(cls)); }

let failures = 0;
const check = (cond, msg) => { if (cond) console.log('  ✅ ' + msg); else { failures++; console.error('  ❌ ' + msg); } };

const now = new Date().toISOString();
function mkBot(id, name) {
  return {
    id, name, role: '抓下载量与 stars', createdAt: now, runCount: 15, todayCostCny: 0.0136,
    lastRunAt: now, lastRunStatus: 'success', goalDescription: '每天 00:00 查一次',
    goalStatus: 'active', goalType: 'standing', pendingConfirmCount: 0, proposedCount: 0,
    blocked: false, memoryCount: 12, snapshotCount: 3,
  };
}
const one = mkBot('bot_a', '单行哨兵');
const two = mkBot('bot_b', '第二只');
const dataOf = (bots) => ({ bots, stats: { botCount: bots.length, todayCostCny: 0.0136, runTotal: 15 }, heartbeat: { lastBeatAt: now, staleMs: 0, isStale: false } });
// PackImportButtonV04 在头部消耗 6 个 useState：usePackActions(preview/yaml/err) + open/localErr/reading。
// 之后才是 ConsoleRuns / DailyBrief 的额外 state；占位让队列仍对齐真实组件顺序。
const baseQueue = (tab, bots, sel, runsTab = 'history', extra = []) => [tab, false, dataOf(bots), sel, null, false, '', '', null, null, runsTab, '', null, '', '', false, '', false, ...extra];

console.log('① 概览栅格：单 Bot 一行 / 多 Bot 双列');
{
  const flat1 = renderMain(baseQueue('bots', [one], 'bot_a'));
  const grid1 = hasClass(flat1, '-c-botgrid')[0];
  check(!!grid1, '单 Bot 概览出现 botgrid');
  check(String(grid1?.props?.style?.gridTemplateColumns ?? '').startsWith('repeat(1'), '单 Bot 栅格是 1 列（一行布局）');
  check(exactClass(flat1, 'dsh-bot-c-botcard').length === 1, '单 Bot 只渲染一张卡');
  const flat2 = renderMain(baseQueue('bots', [one, two], 'bot_a'));
  const grid2 = hasClass(flat2, '-c-botgrid')[0];
  check(String(grid2?.props?.style?.gridTemplateColumns ?? '').startsWith('repeat(2'), '两个 Bot 自动切双列');
  check(exactClass(flat2, 'dsh-bot-c-botcard').length === 2, '两个 Bot 渲染两张卡');
  check(!!hasClass(flat2, '-c-overview-head')[0], '概览头部存在（今天 N 个 Bot 正在自己跑）');
  const textOne = textOf(flat1);
  check(textOne.includes('看今天的简报'), '实机 Hero 恢复「看今天的简报」快捷入口');
  check(flat1.some((n) => n.props?.style?.marginLeft === 'auto' && n.props?.style?.display === 'flex'), 'Hero 操作组右对齐（marginLeft:auto）');
}

console.log('①-b 概览卡必须读真实 cadence 与快照数（P0 · F1/F2）');
{
  // 实拍 bug：BotGrid 读不存在的 b.goal.cadence 显示「不自动执行」；读不存在的
  // b.snapshotCount 显示「快照 0」。回归：/overview 的 BotSummary 明确带这两字段。
  const b = { ...one, goalCadence: '0 0 * * 2,4,6', snapshotCount: 10, snapshotNonEmptyCount: 0 };
  const flat = renderMain(baseQueue('bots', [b], 'bot_a'));
  const text = textOf(flat);
  check(text.includes('节奏：每 周二、周四、周六 的 00:00 执行'), '概览卡显示真实执行节奏，而不是「不自动执行」');
  check(text.includes('记忆 12 条 · 快照 10 个（全空）'), '概览卡显示真实快照总数（含全空快照）');
  check(!text.includes('节奏：不自动执行'), '有真实 goalCadence 时不再出现旧误报');
  const noGoal = { ...one, snapshotCount: 0 };
  const fallback = textOf(renderMain(baseQueue('bots', [noGoal], 'bot_a')));
  check(fallback.includes('节奏：不自动执行'), '无目标/无节奏时才回退「不自动执行」');
  check(fallback.includes('记忆 12 条 · 快照 0 个'), '没有快照时才显示 0');
}

console.log('② 运行历史：真分页，无「加载更早」');
{
  const runs = Array.from({ length: 10 }, (_, i) => ({
    id: 'run_' + i, botId: 'bot_a', botName: one.name, status: i === 3 ? 'failed' : 'success',
    trigger: 'goal', startedAt: now, endedAt: now, dryRun: false,
    usage: { costCny: 0.0069, costKind: 'exact' },
  }));
  // v0.4.2：ConsoleRuns 新增 confirmDelId/deletingId/delErr 三个 state，占位对齐。
  const queue = baseQueue('runs', [one], 'bot_a', 'history', [runs, '', '', '', { successRate: 0.9, sample: 9 }, 'all', 1, 25, 3, '']);
  const flat = renderMain(queue);
  const text = textOf(flat);
  check(!!hasClass(flat, '-c-pager')[0], '出现分页器（-c-pager）');
  check(text.includes('上一页') && text.includes('下一页'), '有上一页 / 下一页');
  check(text.includes('第 1 / 3 页'), '页码状态显示 1 / 3');
  check(!text.includes('加载更早'), '不再出现「加载更早的记录」');
  check(exactClass(flat, 'dsh-bot-c-run').length === 10, '当前页只渲染 10 条');
  check(text.includes('共 25 条'), '显示服务端真实总数 25');
  check(flat.some((n) => typeof n.props?.['aria-label'] === 'string' && n.props['aria-label'].startsWith('删除运行记录 #')), 'v0.4.2：运行记录每行有删除入口（aria-label）');
  // v0.4.2 审查补强：每行只能有一个 chevron，删除按钮必须带 .c-row-btn 基类（否则退化成浏览器默认灰方块）
  check(exactClass(flat, 'dsh-bot-c-run').every((row) => {
    const kids = Array.isArray(row.children) ? row.children.flat(Infinity).filter((x) => x && typeof x === 'object') : [];
    return kids.filter((x) => x.props?.className === 'cv').length === 1;
  }), 'v0.4.2：每行恰好一个 chevron（不再出现孤立的第二行箭头）');
  const delBtn = flat.find((n) => n.type === 'button' && typeof n.props?.['aria-label'] === 'string' && n.props['aria-label'].startsWith('删除运行记录 #'));
  check(!!delBtn && String(delBtn.props?.className ?? '').includes('dsh-bot-c-row-btn') && String(delBtn.props?.className ?? '').includes('dsh-bot-c-del'), 'v0.4.2：行尾删除按钮带 c-row-btn + c-del 样式类');
  check(flat.some((n) => n.type === 'span' && String(n.props?.className ?? '').includes('dsh-bot-c-rowdel')), 'v0.4.2：删除按钮包裹在独立命中区 c-rowdel 内');
  // 行内确认态：确认删除是带高对比危险类的按钮，不是纯文本
  const qConfirm = baseQueue('runs', [one], 'bot_a', 'history', [runs, 'run_0', '', '', { successRate: 0.9, sample: 9 }, 'all', 1, 25, 3, '']);
  const confirmFlat = renderMain(qConfirm);
  const okBtn = confirmFlat.find((n) => n.type === 'button' && n.props?.['aria-label'] === '确认删除运行记录 #run_0');
  const cancelBtn = confirmFlat.find((n) => n.type === 'button' && JSON.stringify(n.children) === '["取消"]');
  check(!!okBtn && String(okBtn.props?.className ?? '').includes('dsh-bot-c-row-ok') && JSON.stringify(okBtn.children).includes('确认删除'), 'v0.4.2：行内确认态渲染「确认删除」按钮并带 c-row-ok 危险类');
  check(!!cancelBtn, 'v0.4.2：行内确认态有「取消」按钮');
  check(!confirmFlat.some((n) => n.type === 'button' && typeof n.props?.['aria-label'] === 'string' && n.props['aria-label'] === '删除运行记录 #run_0'), 'v0.4.2：确认态隐藏普通垃圾桶入口，避免重复');
}

console.log('③ 每日简报：两块卡等高、有间距');
{
  const brief = {
    day: '2026-12-17',
    totals: { runs: 2, ok: 1, failed: 1, costCny: 0.0067, unknownRuns: 1, needHuman: 1 },
    items: [{ botId: 'bot_a', botName: one.name, runId: 'run_1', status: 'failed', message: '一次失败，需要你看一下' }],
    bots: [{ botId: 'bot_a', bot: one.name, runs: 2, costCny: 0.0067, summary: '数据截至 12-16：npm 近 7 天 1072' }],
    archivePath: 'C:/Users/x/.dsh/bot/reports/2026-12/2026-12-17.md',
    markdown: '# 简报',
  };
  const queue = baseQueue('runs', [one], 'bot_a', 'brief', ['2026-12-17', brief, '']);
  const flat = renderMain(queue);
  const text = textOf(flat);
  check(text.includes('需要你处理'), '渲染「需要你处理」卡');
  check(text.includes('各 Bot 一句话'), '渲染「各 Bot 一句话」卡');
  const grid = flat.find((n) => n.props?.style?.gridTemplateColumns === 'minmax(0, 1fr) minmax(0, 1fr)' && n.props?.style?.gap === 14);
  check(!!grid, '两块卡使用同一栅格 + 14px 间距');
  check(grid?.props?.style?.alignItems === 'stretch', '栅格 alignItems:stretch（等高）');
  const cards = flat.filter((n) => n.props?.style?.height === '100%');
  check(cards.length >= 2, '两张卡都声明 height:100%（等高）');
}

console.log('④ P1 运行详情：工具展开含参数与结果预览，演习预览可渲染');
{
  const dryRun = {
    id: 'run_dry_fixture', botName: '验证Bot', status: 'success', trigger: 'manual', dryRun: true,
    startedAt: '2026-12-18T01:00:00.000Z', endedAt: '2026-12-18T01:00:03.000Z',
    usage: { inputTokens: 12, outputTokens: 8, cacheHitTokens: 0, cacheMissTokens: 12, reasoningTokens: 0, costCny: 0.001, costKind: 'exact' },
    snapshotId: 'snap_before', goalAssessment: { achieved: false, needsHuman: false, note: '演习未改动目标', nextStep: '确认后再真跑' },
    steps: [
      { index: 0, kind: 'llm', name: 'task', durationMs: 10, args: { modelFallbackUsed: true, modelFallbackFrom: 'deepseek/deepseek-flash', modelFallbackTo: 'deepseek/deepseek-v4-pro', modelFallbackReason: 'INTERNAL' }, result: { output: '将会写一份示例文件' } },
      { index: 1, kind: 'tool', name: 'write', durationMs: 12, blocked: { reason: 'dry-run 拦截写文件' }, args: { path: 'notes/example.txt', content: 'hello world' }, resultPreview: '(未执行，无真实输出)', resultLength: 12 },
    ],
    dryRunPreviews: [{ tool: 'write', effect: 'local', target: 'notes/example.txt', diff: '+ hello world' }],
  };
  const q = baseQueue('bots', [one], 'bot_a');
  q[9] = dryRun;
  const flat = renderMain(q);
  const text = textOf(flat);
  check(text.includes('演习预览'), '演习弹窗有「演习预览」区块');
  check(text.includes('1 项被拦截的副作用'), '显示被拦截副作用数量');
  check(text.includes('notes/example.txt') && text.includes('+ hello world'), '显示 diff 与目标文件');
  check(text.includes('调用参数') && text.includes('hello world'), '工具步骤展开含调用参数');
  check(text.includes('结果预览') && text.includes('未执行，无真实输出'), '工具步骤展开含结果预览');
  check(text.includes('备用模型接管') && text.includes('已由备用模型接管一次'), 'issue #9：运行详情显示备用模型接管标记');
  check(text.includes('删除这条记录'), 'v0.4.2：运行详情页脚有单条删除入口');
  // v0.4.2 审查补强：详情确认态采用两行页脚 + 高对比实色危险按钮，Esc/取消/确认齐全
  const qd = baseQueue('bots', [one], 'bot_a');
  qd[9] = dryRun;
  qd.push(true, false, ''); // RunDetailModal 的 confirmDel/deleting/delErr
  const confirmDetail = renderMain(qd);
  const cdText = textOf(confirmDetail);
  check(cdText.includes('删除这条运行记录？') && cdText.includes('只删除历史记录，不可恢复'), 'v0.4.2：详情确认态有标题与完整不可恢复说明');
  check(cdText.includes('供应商账单不变'), 'v0.4.2：详情确认说明提到供应商账单不变');
  const cdOk = confirmDetail.find((n) => n.type === 'button' && n.props?.['aria-label'] === '确认删除这条运行记录');
  const cdCancel = confirmDetail.find((n) => n.type === 'button' && JSON.stringify(n.children) === '["取消"]');
  check(!!cdOk && String(cdOk.props?.style?.background ?? '').includes('--dsh-bot-danger-bg'), 'v0.4.2：详情「确认删除」使用色岛里的实色危险底（不再用浅粉底白字）');
  check(!!cdCancel, 'v0.4.2：详情确认态有「取消」按钮');
  check(confirmDetail.some((n) => n.props?.role === 'alertdialog' && n.props?.['aria-label'] === '确认删除运行记录'), 'v0.4.2：详情确认区有 alertdialog 语义');
  check(!confirmDetail.some((n) => n.type === 'button' && typeof n.props?.['aria-label'] === 'string' && n.props['aria-label'] === '删除这条运行记录'), 'v0.4.2：详情确认态隐藏普通删除入口');
}

console.log('⑤ 导入配方：先打开融合三步窗，不再直接弹 file picker');
{
  const qPick = baseQueue('bots', [one], 'bot_a');
  qPick[15] = true; // PackImportButtonV04.open（12 个主 state + 3 个 pack state 之后）
  const pickFlat = renderMain(qPick);
  const pickText = textOf(pickFlat);
  check(pickText.includes('① 选择文件 → ② 预览字段 → ③ 创建'), '初始导入窗显示三步提示');
  check(pickText.includes('拖入或选择一个 .botpack.yaml。文件是外部输入，只导入白名单字段。'), '初始导入窗有拖放/选择说明');
  check(pickText.includes('用示例 .botpack.yaml') && pickText.includes('步骤 1 / 3'), '初始导入窗有示例入口与步骤 1/3');
  check(pickText.includes('超限 budget 会被拒绝；导入后默认 '), '初始导入窗有预算/演习提示');
  check(!pickFlat.some((n) => n.type === 'button' && JSON.stringify(n.children).includes('确认创建')), '选择文件前没有「确认创建」按钮');
  check(pickFlat.some((n) => n.type === 'input' && n.props?.type === 'file' && n.props?.style?.display === 'none'), 'file input 只在融合弹窗内隐藏存在');

  const preview = {
    name: '示例 · 每日情报员', role: '每天整理要点', goal: '每天 08:00 汇总', cadence: '0 8 * * *', goalType: 'standing',
    budget: { dailyCny: 1, monthlyCny: 10, onExceed: 'stop' }, allowedTools: [], ignoredKeys: ['botId', 'runs', 'memory', 'owner', 'capabilities.allowComputerUse'], allowComputerUse: false,
  };
  const qPrev = baseQueue('bots', [one], 'bot_a');
  qPrev[12] = preview; qPrev[13] = 'kind: dsh-bot-pack'; qPrev[15] = true;
  const prevText = textOf(renderMain(qPrev));
  check(prevText.includes('预览通过 · 尚未创建') && prevText.includes('步骤 2 / 3 · 等待确认'), '预览态显示未创建提示与步骤 2/3');
  check(prevText.includes('已忽略字段：botId, runs, memory, owner, capabilities.allowComputerUse'), '预览显示被忽略的非白名单字段');
  check(prevText.includes('确认创建') && prevText.includes('重新选择文件…'), '预览态有确认创建与重新选择');
}

console.log('⑥ 新建 Bot：使用融合宽弹窗（不是旧 FormPanel）');
{
  const q = baseQueue('bots', [one], 'bot_a');
  q[8] = { kind: 'createBot' };
  const flat = renderMain(q);
  const text = textOf(flat);
  check(hasClass(flat, '-c-newbot-grid').length === 1, '新建 Bot 使用 -c-newbot-grid 融合表单');
  for (const label of ['名称', '模型', '职责', '目标', '目标类型', '执行周期', '每日预算上限（¥）', '所需工具']) {
    check(text.includes(label), '新窗字段存在：' + label);
  }
  check(text.includes('例如：服务监控') && text.includes('一句话说清它替你做什么'), '名称/职责占位文案为融合稿内容');
  const cadGroup = flat.find((n) => n.props?.role === 'group' && n.props?.['aria-label'] === '执行周期模式');
  check(!!cadGroup && ['每 N 小时', '每天', '每周', '不自动跑'].every((x) => JSON.stringify(cadGroup.children).includes(x)), '周期为四档融合分段控件');
  check(text.includes('0 9 * * *') && text.includes('每天 09:00 执行一次'), '默认每天 09:00 并显示人话与 cron');
  check(text.includes('先给它起个名字'), '缺名称时显示可行动提示');
  check(flat.some((n) => n.type === 'button' && n.props?.disabled === true && JSON.stringify(n.children).includes('创建')), '未填完时创建按钮禁用');
  check(text.includes('save') === false && text.includes('保存后默认') && text.includes('dry-run'), '显示 dry-run 提示');
  check(text.includes('CUA 授权保持关闭'), '如实说明 CUA 保持关闭');

  const rec = { name: '服务监控', role: '定时检查站点可用性并报告状态码与耗时', goal: '每轮检查 {URL} 是否可访问；不可访问时说明状态码与耗时，不要重试。', goalType: 'standing', cadence: '0 */4 * * *', tools: ['http_get'] };
  const qr = baseQueue('bots', [one], 'bot_a');
  qr[8] = { kind: 'createBot', prefill: rec };
  qr.push(rec.name, rec.role, rec.goal, rec.goalType, 'hours', 4, '09:00', [1], '', '1.00');
  const rf = renderMain(qr);
  const rt = textOf(rf);
  check(rt.includes('用「服务监控」开始') && rt.includes('配方预填'), '配方预填显示标题与配方预填 pill');
  check(rt.includes('http_get') && rt.includes('配方声明'), '配方所需工具以只读 chip 显示');
  check(rt.includes('还有 1 个占位符没填：{URL}'), '占位符未填时阻止创建并明确提示');
  check(rf.some((n) => n.type === 'button' && n.props?.disabled === true && JSON.stringify(n.children).includes('创建')), '配方未填空时创建按钮禁用');

  // 用户指出：常驻守护与一次性不能共用固定周期控件。一次性不渲染周期模式/下次/cron。
  check(!!cadGroup && text.includes('常驻守护 · 按周期反复执行'), '常驻守护才显示周期控件与身份说明');
  // 概览卡同样按类型：历史 one-shot 残留 cadence 也不能显示为有周期
  const legacyOs = { ...one, goalType: 'one-shot', goalCadence: '0 9 * * *' };
  const osText = textOf(renderMain(baseQueue('bots', [legacyOs], 'bot_a')));
  check(osText.includes('节奏：仅手动执行（一次性）') && !osText.includes('节奏：每天'), '概览卡一次性目标显示仅手动，即使历史数据残留 cadence');
  const oneShotPrefill = { name: '一次性整理', role: '只整理一次文件', goal: '把下载目录整理成一份清单', goalType: 'one-shot', cadence: '0 9 * * *' };
  const qo = baseQueue('bots', [one], 'bot_a');
  qo[8] = { kind: 'createBot', prefill: oneShotPrefill };
  const of = renderMain(qo);
  const ot = textOf(of);
  check(!of.some((n) => n.props?.role === 'group' && n.props?.['aria-label'] === '执行周期模式'), '一次性目标不渲染周期分段控件');
  const directText = of.flatMap((n) => Array.isArray(n.children) ? n.children : [n.children]).filter((x) => typeof x === 'string').join('|');
  check(!directText.includes('每 N 小时') && !directText.includes('0 9 * * *') && !directText.includes('下次 '), '一次性目标不渲染周期/下次时间/cron（即使预填残留 cadence）');
  check(ot.includes('一次性 · 仅手动执行，不设周期。') && ot.includes('不会每天/每周重复跑'), '一次性目标改为仅手动执行说明');
  check(!of.some((n) => n.type === 'button' && n.props?.disabled === true && JSON.stringify(n.children).includes('创建')), '一次性字段完整时可创建（不会被隐藏的周期校验阻挡）');
}

console.log('⑦ v0.4.4 反馈页签：Star/直达链接、三类型草稿、隐私白名单');
{
  const fbFlat = renderMain(baseQueue('feedback', [one], 'bot_a'));
  const fbText = textOf(fbFlat);
  check(fbText.includes('反馈与支持') && fbText.includes('用顺手了？帮项目点个 Star'), '渲染反馈页：标题与 Star 支持卡');
  check(fbText.includes('去 GitHub 点个 Star') && fbText.includes('复制仓库链接'), 'Star 卡有直达仓库与复制链接按钮');
  check(fbText.includes('快速链接') && fbText.includes('已有问题 / 提 Issue') && fbText.includes('Discussions / 使用求助') && fbText.includes('安全漏洞 · 私密报告'), '快速链接含仓库/issues/discussions/安全私密入口');
  check(fbText.includes('报告问题') && fbText.includes('功能建议') && fbText.includes('使用求助'), '反馈类型含问题/建议/求助三类');
  check(fbText.includes('附带环境与诊断摘要（可选）') && fbText.includes('默认不附带') && fbText.includes('不会后台上传'), '诊断摘要默认不附带 + 无后台上传提示');
  check(fbText.includes('预览 / 编辑 Markdown') && fbText.includes('仅复制 Markdown') && fbText.includes('复制并前往 GitHub'), '本地草稿预览/复制/前往 GitHub 操作齐全');
  const activeTab = fbFlat.find((n) => n.type === 'button' && n.props?.className?.includes('dsh-bot-c-tab') && JSON.stringify(n.children).includes('反馈'));
  check(activeTab && activeTab.props.className.includes(' on'), '第五个页签「反馈」在顶部且激活态正确');
  const linkBtns = fbFlat.filter((n) => typeof n.props?.['aria-label'] === 'string' && n.props['aria-label'].startsWith('在 GitHub 打开：'));
  check(linkBtns.length === 5, '五个可访问的外部直链按钮');
  check(!fbFlat.some((n) => n.type === 'a' && /guozhivip|wallpaper/i.test(String(n.props?.href))), '反馈页没有无关硬编码乱链');

  const fb = sandbox.window.__dshBotFeedback;
  check(!!fb && !!fb.fbBuildMarkdown, '反馈纯函数测试钩子存在');
  const repo = fb.FEEDBACK_REPO;
  check(fb.fbAllowedUrl(repo + '/issues') === repo + '/issues', '允许固定仓库 https 链接');
  check(fb.fbAllowedUrl('http://github.com/HAN102300/dsh-bot') === '', '拒绝非 https');
  check(fb.fbAllowedUrl('https://evil.example/HAN102300/dsh-bot') === '', '拒绝非 GitHub 域名');
  check(fb.fbAllowedUrl('https://github.com/HAN102300/dsh-bot-evil') === '', '拒绝同前缀伪造仓库');
  check(fb.fbAllowedUrl('https://user:pass@github.com/HAN102300/dsh-bot') === '', '拒绝带凭据 URL');
  const bugUrl = fb.fbTargetUrl('bug', '界面 卡住 & 报错');
  check(bugUrl.startsWith(repo + '/issues/new?') && bugUrl.includes('template=bug_report.yml') && bugUrl.includes('title='), 'Bug 目标指向 bug_report 模板并编码标题');
  check(fb.fbTargetUrl('feature', '反馈页').includes('template=feature_request.yml'), 'Feature 目标指向 feature_request 模板');
  check(fb.fbTargetUrl('question', '怎么装').endsWith('/discussions/new/choose'), '使用求助去 Discussions 而非 Bug Issue');
  check(fb.fbTargetUrl('security', 'x').endsWith('/security/advisories/new'), '安全报告去私密安全通告');
  const diag = fb.fbSafeDiagnostics({
    version: '0.4.4', checkedAt: '2026-12-29T06:00:31.706Z', text: 'secret C:\\Users\\alice token=abc',
    env: { pluginVersion: '0.4.4', nodeVersion: 'v24.22.3', dshVersion: '0.4.0-rc.1', homeDir: 'C:\\Users\\alice\\.dsh\\bot', token: 'abc', registeredCount: 25, expectedTools: 25 },
    checks: [
      { id: 'host', level: 'ok', title: '宿主注册', detail: '25/25 个工具 · llmReady=true · 路由 41 · C:\\Users\\alice\\secret' },
      { id: 'client', level: 'ok', title: '客户端面板', detail: '最近上报：ok · 版本 0.4.4' },
      { id: 'crash', level: 'ok', title: '启动崩溃', detail: '没有崩溃记录。' },
      { id: 'model', level: 'ok', title: '模型', detail: '可用 provider：deepseek-official, workbuddy, zcode-start-plan-acct-secret' },
    ],
  });
  check(diag.includes('- 插件版本：v0.4.4') && diag.includes('- 宿主版本：0.4.0-rc.1') && diag.includes('Win32') && diag.includes('Node v24.22.3'), '诊断摘要含插件/宿主/平台/完整 Node 版本');
  check(diag.includes('宿主注册：正常（工具 25/25 · llmReady=true · 路由 41）'), '诊断摘要包含与诊断页同源的宿主注册摘要');
  check(diag.includes('客户端面板：正常') && diag.includes('启动崩溃：正常（没有崩溃记录）') && diag.includes('模型可用性：正常（可用 provider 3 个）'), '诊断摘要包含客户端/崩溃/模型三项检查');
  check(diag.includes('诊断结论：4/4 项正常（四层均正常）'), '诊断摘要给出四项检查结论');
  check(!/alice|C:\\|token|secret|homeDir|abc|zcode-start-plan-acct|deepseek-official/.test(diag), '诊断摘要不含用户名/路径/token/诊断原文/provider 账号标识');
  const warnDiag = fb.fbSafeDiagnostics({ version: '0.4.4', env: { pluginVersion: '0.4.4', registeredCount: 24, expectedTools: 25 }, checks: [{ id: 'host', level: 'warn', detail: '24/25' }, { id: 'client', level: 'ok' }, { id: 'crash', level: 'ok' }, { id: 'model', level: 'warn', detail: '可用 provider：a, b' }] });
  check(warnDiag.includes('宿主注册：注意（工具 24/25）') && warnDiag.includes('模型可用性：注意（可用 provider 2 个）') && warnDiag.includes('诊断结论：2/4 项正常（有需要注意的项'), '非正常项如实显示注意/结论，不伪装全正常');
  const formBase = { type: 'bug', title: '允许后卡住', whatHappened: '界面不动', steps: '1. 点反馈 2. 点允许', expected: '正常继续', problem: '', solution: '', alternatives: '', area: '', question: '', tried: '' };
  const plainDraft = fb.fbBuildMarkdown(formBase, '');
  check(plainDraft.startsWith('# [Bug] 允许后卡住') && plainDraft.includes('### 发生了什么') && plainDraft.includes('### 复现步骤') && plainDraft.includes('### 期望结果'), 'Bug Markdown 含标题/现象/步骤/期望');
  check(!plainDraft.includes('环境与诊断摘要'), '不勾诊断时草稿不带环境摘要');
  const bt = String.fromCharCode(96);
  const withDiag = fb.fbBuildMarkdown(formBase, diag + ' ' + bt + bt + bt + ' evil');
  check(withDiag.includes('### 环境与诊断摘要（用户提供）') && withDiag.includes('插件版本：v0.4.4') && !withDiag.includes(bt + bt + bt), '勾选诊断时进入草稿且反引号被清理防破坏围栏');
  const featureDraft = fb.fbBuildMarkdown({ ...formBase, type: 'feature', title: '反馈页', problem: '找不到入口', solution: '加反馈标签', alternatives: '看 README', area: '界面体验' }, '');
  check(featureDraft.startsWith('# [Feature] 反馈页') && featureDraft.includes('### 我希望怎么解决') && featureDraft.includes('影响范围') && featureDraft.includes('界面体验'), 'Feature Markdown 字段齐全');
  const questionDraft = fb.fbBuildMarkdown({ ...formBase, type: 'question', title: '安装问题', question: '怎么安装', tried: '重读 README' }, '');
  check(questionDraft.startsWith('# [Question] 安装问题') && questionDraft.includes('### 我的问题') && questionDraft.includes('### 已尝试过什么'), 'Question Markdown 字段齐全');
  const errs = fb.fbValidate({ type: 'bug', title: '', whatHappened: '', steps: '', problem: '', solution: '', question: '' });
  check(errs.title && errs.whatHappened && errs.steps, 'Bug 必填校验：标题/现象/步骤');
  check(!fb.fbValidate({ ...formBase }).title, '填写完整时校验通过');
  const beforeOpen = fbOpened.length;
  check(fb.fbOpenExternal(repo) === true && fbOpened.length === beforeOpen + 1, '允许的外链调用 window.open');
  const lastOpen = fbOpened[fbOpened.length - 1];
  check(lastOpen.u === repo && lastOpen.target === '_blank' && String(lastOpen.features).includes('noopener') && String(lastOpen.features).includes('noreferrer'), '外链使用 _blank + noopener + noreferrer');
  const beforeBad = fbOpened.length;
  check(fb.fbOpenExternal('https://evil.example/phish') === false && fbOpened.length === beforeBad, '非法外链绝不调用 window.open');
  await fb.fbCopyText(plainDraft);
  check(fbCopied[fbCopied.length - 1] === plainDraft, '草稿通过剪贴板复制且内容一致');
  const allLinkBtn = fbFlat.filter((n) => n.type === 'button' && typeof n.props?.onClick === 'function');
  check(allLinkBtn.length >= 6, '反馈页交互按钮可点击（Star/复制/类型/预览/复制草稿）');
  const segBtns = fbFlat.filter((n) => n.type === 'button' && n.props?.role === 'tab' && ['报告问题', '功能建议', '使用求助'].includes(String(n.children)));
  check(segBtns.length === 3 && segBtns[0].props['aria-selected'] === 'true', '三类型分段控件有 tab 语义且默认报告问题');
  check(fbFlat.some((n) => typeof n.props?.className === 'string' && n.props.className.split(/\s+/).includes('dsh-bot-fb-seg')), '反馈类型使用专用分段容器（不复用紧凑 c-seg）');
  check(segBtns.every((n) => n.props.className.includes('dsh-bot-fb-seg-btn')) && segBtns[0].props.className.includes(' on') && !segBtns[1].props.className.includes(' on'), '专用分段按钮有独立激活态 on');
}

console.log('');
if (failures) { console.error('FAIL ' + failures); process.exitCode = 1; }
else console.log('PASS（v0.4 布局断言）');
