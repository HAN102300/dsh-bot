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
