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
