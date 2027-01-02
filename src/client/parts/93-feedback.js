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
