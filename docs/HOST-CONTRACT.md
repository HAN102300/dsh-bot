# HOST-CONTRACT — 宿主契约与真机教训

> 这份是**宿主怎么工作**的知识，不是计划；旧路线图已清理，当前路线见 [ROADMAP.md](./ROADMAP.md)。
> 与 [LESSONS.md](./LESSONS.md) 的分工：LESSONS 是「我们该守的工程原则」，本文件是「宿主实际长什么样」。
>
> 适用宿主记录：`@deepseek-ai/dsh-desktop-runtime` **0.2.1-rc.x / 0.2.2-rc.x 与 0.3.0-rc.1 / rc.2 / rc.3** 已有审计；**0.3.0-rc.4** 的 CUA 真机结论见「v0.4.1 CUA 真机结论（2026-12-21）」，安装面观察见 2026-12-20 记录；**0.4.0-alpha.1** 为静态契约核对（2026-12-26）；**0.4.0-rc.1** 已做静态契约核对 + 真机加载/任务实测，见下方「0.4.0-rc.1 契约核对与真机记录（2026-12-27）」。
> **0.4.0-alpha.1 核对结论（2026-12-26）**：`engines.dsh` 与 `peerDependencies.@deepseek-ai/dsh-tools` 放宽到 `>=0.2.0-0 <0.5.0-0`。0.4.0-alpha.1 的 12 条升级变更均不触及 dsh-bot 的使用面，所依赖的 7 个宿主接口签名未变。**这是静态核对，不是真机审计**；首次在 0.4.x 上运行后按 A1 回归并补记。注意 0.4 要求 Node `^24.22.3 || >=26.13.1`。
> **rc.5 审计结论（2026-11-19）**：无破坏性变更——`defineTool` 实现逐字一致、`inject` 契约（tools/webServer/llm）与四个客户端插槽（sidebar.panellist / main.keyed / conversation.input.dock / settings.section）语义不变、`__ModuleLoader__.load` 加载形态不变、WebRoute 形状不变（`{kind:'exact'|'prefix', path, handler}`）。hostProtocolVersion 仍为 4。
> **0.3.0-rc.1 审计结论（2026-12-13）**：见下方「0.3.0-rc.1 审计」一节。核心两条：`engines.dsh` 必须放宽到接受 0.3 预发布；`ctx.tools.schemas()` 已移除，改用 `getAll()`。
> **0.3.0-rc.3 审计结论（2026-12-17）**：见下方「0.3.0-rc.3 审计」与「工具权限策略边界」。dsh-bot 0.3.15 在 rc.3 上加载、注册和自检正常；无阻断性接口变更。两项使用面变化：Chat 只保留网页工具；CUA 默认开启。另有一处**必须同版修复的策略边界**：Routine 的显式 `tool` 步骤没有经过 `allowedTools` / `toolPolicyDenyReason`。
> **rc.5 新增可用能力**：`ctx.layout.selectPanel(panelId)`（SERVICE_API 正式契约；需在 `inject` 声明 `'layout'`）——dock 快捷条的「管理中心」按钮用它直达主面板，旧宿主缺失时 try/catch 降级。
> **每个宿主版本升级后，按 RELEASES.md 的 A1 回归一次。**

## 0.4.0-alpha.1 契约核对（2026-12-26，静态）

**核对基线**：npm 官方源 `@deepseek-ai/dsh@0.4.0-alpha.1`（发布于 2026-12-23；dist-tag `alpha`，`next` 仍为 `0.3.0-rc.5`），tarball 经 sha-512 完整性校验后解包。同版本取 `dsh-tools`、`dsh-llm`、`dsh-scope`、`dsh-host-webserver` 的 `0.4.0-alpha.1` 包核对其 `.d.ts`。**没有在 0.4.0-alpha.1 的宿主上加载或运行 dsh-bot。**

### 版本门禁

- 旧范围 `>=0.2.0-0 <0.4.0-0` 会**拒绝** `0.4.0-alpha.1`（宿主判定为 `semver.satisfies(runtime, range, { includePrerelease: true })`，已用宿主依赖树内的 semver 实测）。也就是说不放宽范围，用户升到 0.4 后插件会被判 `incompatible-version`，重演 0.3.0-rc.1 的「装上但完全不可用」。
- 新范围 `>=0.2.0-0 <0.5.0-0`：0.2.x / 0.3.x 各版本的判定与旧范围**逐项一致**；仅新增接受 `0.4.0-alpha.*`、`0.4.0-rc.*`、`0.4.x`；`0.5.0-alpha.1` 起仍被拒绝。上界继续遵守 §9 的 `<X.0.0-0` 写法。
- **门禁只看 `engines.dsh`**：`dsh-app-boot` 的 `unmetRequirements` 在清单声明了 `engines.dsh` 时**直接以其判定为准并返回**，不再检查 `peerDependencies`；只有缺少 `engines.dsh` 时才逐条检查 `peerDependencies` 里的 `@deepseek-ai/dsh` 与 `@deepseek-ai/dsh-*`。所有范围判定都带 `includePrerelease: true`。因此 `peerDependencies.@deepseek-ai/dsh-tools` 的范围对宿主门禁没有独立作用，与 `engines.dsh` 保持同步只是为了自洽。
- **`@deepseek-ai/cordis` 的 peer 范围**：0.4.0-alpha.1 随附的 Cordis 是预发布版 `~4.2.2-alpha.3`，而本插件声明 `^4.0.5`——npm semver 在**不带** `includePrerelease` 时不把 `4.2.2-alpha.3` 算进 `^4.0.5`（已实测）。这**不影响宿主门禁**（上一条：有 `engines.dsh` 时不查 peer，且 Cordis 不在门禁的包名前缀内），只可能在包管理器安装时表现为一条 peer 告警。0.4 仍是 alpha，Cordis 正式版号未定，暂不为此放宽；待 0.4.0 正式版发布、随附 Cordis 版本稳定后再定。

### 升级指南逐条核对

0.4.0-alpha.1 随包的升级指南（`docs/upgrade-guide/README.md` 的 `v0.4.0-alpha.1` 一节）共 12 条，对照 dsh-bot 的使用面：

| 变更 | 涉及的宿主面 | dsh-bot 是否使用 |
| --- | --- | --- |
| `agentCarrier(agent)` → `scopeTarget(agent, agent)` | `@deepseek-ai/dsh-agent` / `dsh-scope` 的事件分发 | 否 |
| 辅助请求迁到 `auxiliary-model` | 标题 / 时间线 / 翻译的配置项 | 否（不配置这些条目） |
| Cordis 关联服务键 `.` → `:` | `inject` / `ctx.get()` / `isolate` 里的 `remote.x`、`connection.authentication`、`uiSession.x` | 否（`inject` 只有 `tools` / `webServer` / `llm`） |
| `ctx.on()` 第三个参数改为 `EventOptions` | 事件监听的 `prepend` 简写 | 否（宿主端不注册任何监听器） |
| 实现 `JobRegistry.detach()` 并处理 `'detached'` | `@deepseek-ai/dsh-jobs` 的使用方 | 否 |
| `newFilePreview` 不再生效 | `ui-sidebar-documentpreview` 配置 | 否 |
| pi-ai 1.11.0 模型目录变更 | 宿主模型目录 | 否（按 provider/model 动态读取，不写死模型清单） |
| `parentAgentOptionsForDelegation` 移除 | `@deepseek-ai/dsh-subagent` | 否 |
| Workspace follow 流与 UI 携带 environment | `workspace/follow`、`IWorkspaces` | 否 |
| Workspace 拥有 environment 而非目录（存储域 v3） | `Workspace.path` / `Workspace.status()` | 否（dsh-bot 的「工作区」是自己管理的目录，不是宿主 Workspace） |
| 定时任务与 webhook 按 `workspaceId` 指定工作区 | `schedule` 存储域 | 否（dsh-bot 的调度器自有 cron，不走宿主 schedule） |

### 依赖接口的签名核对

| 接口 | 0.4.0-alpha.1 中的签名 | 与 dsh-bot 用法 |
| --- | --- | --- |
| `defineTool` | 仍由 `@deepseek-ai/dsh-tools` 导出 | 一致 |
| `ctx.tools.register` | `(tool: ToolDefinition) => () => void` | 一致（接收 disposer） |
| `ctx.tools.execute` | `(input: ToolBatchInput) => Promise<ToolBatchResult>`；`calls[].arguments` 为 JSON 字符串 | 一致（`bridge.ts` 的批量分支） |
| `ctx.tools.get` / `getAll` | `(name, scope?)` / `(scope?)` | 一致 |
| `ctx.llm.stream` | `(options: GenerateOptions) => AsyncIterable<StreamChunk>` | 一致 |
| `StreamChunk.type` | `block-start` / `text-delta` / `reasoning-delta` / `block-end` / `tool-call` / `usage` / `finish` | 一致（`bridge.ts` 的分支全覆盖） |
| `ctx.llm.listProviders` / `listModels` | `() => LlmProviderInfo[]` / `(provider) => Promise<LlmModelInfo[]>` | 一致 |
| `ctx.webServer.register` | `(route: WebRoute \| WebResourceRoute) => () => void`；`WebRoute { kind, path, handler, auth? }` | 一致 |

`ctx.webServer` 在 0.4.0-alpha.1 的能力表里仍为 `core` 服务（`host-webserver`，「普通的 node:http 载体」），定位与 rc.5 相同。

### 编译级核对

把 `@deepseek-ai/cordis@4.2.2-alpha.3`、`dsh-tools`、`dsh-llm`、`dsh-scope`、`dsh-agent`、`dsh-session` 等替换为 0.4.0-alpha.1 的真实包（均按 registry 元数据的 `dist.tarball` 下载并通过完整性校验），用仓库自带的 `tsc` 与 CI 相同的 `tsconfig.json` 对 dsh-bot 源码做类型检查：

| 条件 | 宿主接口相关的类型错误 |
| --- | --- |
| 现有类型树（对照） | 0 |
| 0.4.0-alpha.1 类型树 | 0 |
| 0.4 类型树 + 故意破坏两处宿主调用（阳性对照） | +2 |

阳性对照里 `tsc` 报的是 `Property 'registerTypo' does not exist on type 'ToolsService'` 与 `execute` 返回值误用，说明检查确实落在 0.4 的 `ToolsService` 契约上。**dsh-bot 源码对宿主接口的全部调用点与 0.4.0-alpha.1 的类型定义吻合。**（类型检查通过不等于运行时行为一致，运行时仍属下方未验证项。）

### 需要留意但未构成阻断的变化

- **`register` 改为按调用作用域注册**：`ToolsService.register` 的注释写明工具「到达该作用域选中的根及其后代作用域选中的根」。dsh-bot 在插件自身的 `apply` 里注册（非 Agent 作用域），属于全局层；`bot_doctor` 的根 `getAll()` 探测口径不变，但 0.4.x 上应真机确认工具在各个 Agent 预设里可见。
- **Cordis 关联服务键的 `.` → `:`**：运行时仍静默兼容旧写法，但「将在后续破坏性发布中移除」。dsh-bot 目前没有用到关联服务键，无需动作；日后若要 `inject` `remote.x` 之类，直接用 `:` 写法。
- **宿主 Node 运行时**：`@deepseek-ai/dsh@0.4.0-alpha.1` 的 `engines.node` 为 `^24.22.3 || >=26.13.1`，不再支持 Node 22。这只约束宿主，不约束插件；但 dsh-bot 的开发工具链（vitest 5、tsdown 0.23）同样要求 Node ≥ 22.12/22.18，建议开发环境直接用 Node 24。

### 客户端插槽

- 0.4.0-alpha.1 的升级指南**没有**任何针对 `sidebar.panellist`、`main`、`conversation.input.dock`、`settings.section` 的变更条目（已对全部 12 份指南全文检索；同一检索在旧指南里能命中已被移除的 `conversation.session.panel.indicator`，说明不是漏检）。
- 已在 0.4.0-alpha.1 的发布包里确认仍存在：`sidebar.panellist`（`dsh-client-ui-sidebar`）、`settings.section`（`dsh-client-ui-settings`）。
- **未逐一核对**：`main` 与 `conversation.input.dock` 的声明包在 0.4.0-alpha.1 中的源码（这两个插槽由上层组合包声明，本次未取到对应包）。

### 未验证项

- 没有在 0.4.0-alpha.1 上加载插件，**版本门禁放行、工具注册、HTTP 路由、客户端面板均未真机确认**。
- 没有执行模型驱动的 Bot 任务，LLM 分片协议的运行时行为未在 0.4 上观察。
- `main` / `conversation.input.dock` 两个客户端插槽在 0.4.0-alpha.1 包内的声明未核对（见上）。

## 0.4.0-rc.1 契约核对与真机记录（2026-12-27）

**核对基线**：用户本机运行的 DeepSeek Harness 桌面端 `0.4.0-rc.1`（`@deepseek-ai/dsh/package.json` version = 0.4.0-rc.1，宿主 Node v24.22.3；npm dist-tag：`next=0.4.0-rc.1`、`latest=0.3.0-rc.5`、`alpha=0.4.0-alpha.3`）。**本轮有真机记录**，不再是纯静态核对。

### 升级指南增量（alpha.1 → rc.1）

0.4.0-rc.1 随包的 `docs/upgrade-guide/README.md` 中，`v0.4.0-alpha.1` 12 条、`v0.4.0-alpha.2` 15 条、`v0.4.0-alpha.3` 1 条，共 28 条（0.4.0 系列全部条目）。alpha.1 的 12 条结论见上一节，未受后续版本影响；新增的 alpha.2/alpha.3 条目逐条对照 dsh-bot 使用面，**均不构成阻断**：

| alpha.2 / alpha.3 变更 | 是否触及 dsh-bot | 结论 |
| --- | --- | --- |
| `ctx.agentLoop.create()` → `ctx.agents.create()` | 否（CUA 协调器只调 `agents.get(id)`；rc.1 的 `agents.get` 仍返回裸 `Agent`，带 `session` / `cancel(cause,{keepInbox})` / `whenIdle()`） | 不影响 |
| Timer 服务键迁到 `std:timer` | 否（dsh-bot 用原生 `setInterval`，不注入 `timer`） | 不影响 |
| transcript 内容不再继承两个 content-width 变量 | 否（dsh-bot 只用 `--dsh-composer-card-max-width`，位于 composer/dock，指南明确不受影响） | 不影响 |
| `session/searchStream` 取代 `session/search` | 否（dsh-bot 不调用宿主会话搜索） | 不影响 |
| 输入触发服务/菜单、Forge 服务域、Node PTC 运行时收敛、Workspace Files 的 WorkspaceLocation、CUA helper 预构建、会话搜索迁移、本地 fork、团队模式、多 Session 停止、LLM map 类型声明 | 否（dsh-bot 均未使用这些宿主面） | 不影响 |

### 依赖接口核对（rc.1）

| 接口 | rc.1 中的现状 | 与 dsh-bot 用法 |
| --- | --- | --- |
| `ctx.tools.register` / `getAll` / `execute` | 仍在；`execute(input: ToolBatchInput): Promise<ToolBatchResult>` | 一致（`bridge.ts` 批量优先 + 旧签名回退） |
| `ctx.tools.schemas()` | **已不存在**（0.3.0-rc.1 起移除） | `bridge.ts` 已先试 `getAll`；**v0.4.3 修复**：诊断字段 `visibleToolNames` 原先只调 `schemas()` 导致恒为空，现改为 `getAll()` 优先、`schemas()` 回退 |
| `ctx.llm.stream` / `listProviders` / `listModels` | 仍在；签名未变 | 一致（rc.1 上真实任务调用模型成功） |
| `ctx.webServer.register` | 仍在；`WebRoute.auth?` 默认 `required`（0.2.2-rc.2 起） | dsh-bot 41 条路由未显式声明 auth；rc.1 上不带会话凭证直接 HTTP 访问返回 **401**，桌面端浏览器经 `dsh-app://app` 协议由桌面主进程注入会话 cookie，面板与轮询正常 |
| `ctx.agentPresets.register/resolve`、`ctx.sessionController.create/prompt/wait/cancel`、`ctx.agents.get`、`ctx.sessionProjections.getProjections` | 均在 rc.1 存在；`sessionController` 由 `dsh-api-session-controller` 提供；`SessionCreateRequest { cwd?, agentPreset?, ... }`、`SessionPromptRequest { sessionId, requestId, mode, content }` 与 dsh-bot CUA 调用一致 | 一致；CUA 专用 preset 依赖的 `dsh-persona` / `dsh-latest-reminder` / `dsh-tool-registry-native` / `dsh-compaction-basic` / `dsh-command-compact` 在 rc.1 均存在 |
| `@deepseek-ai/cordis` | rc.1 随附 **4.3.0**（正式版） | 满足 dsh-bot 的 `^4.0.5`；alpha.1 时担心的 `4.2.2-alpha.3` peer 预发布告警在 rc.1 上已不存在 |
| 客户端插槽 | `sidebar.panellist`（dsh-client-ui-sidebar）、`settings.section`（dsh-client-ui-settings）、`conversation.input.dock`（dsh-client-ui-conversation）、`main`（dsh-client-ui-layout，keyed root）均在 rc.1 声明 | 一致；rc.1 真机四个插槽全部注册成功 |

### rc.1 真机记录（2026-12-27，Windows 桌面端）

**环境**：用户本机 DeepSeek Harness 桌面端 0.4.0-rc.1；profile 以 `link:D:/dsh-working/dsh-bot` 链接到工作区 main（dsh-bot 0.4.2 + 已放宽 `engines.dsh` 至 `>=0.2.0-0 <0.5.0-0` 的源码构建；此范围当时尚未发布到 npm，见 `docs/releases/v0.4.3.md`）。

- **版本门禁**：宿主 `semver.satisfies('0.4.0-rc.1', '>=0.2.0-0 <0.4.0-0', {includePrerelease:true}) === false`，旧范围被拒；`>=0.2.0-0 <0.5.0-0` 通过。市场（dshmarket `deriveHostCompatibility`）对旧范围判 `incompatible`、对新范围判 `compatible`。
- **加载**：`.plugin-loaded.json` 显示 pluginVersion 0.4.2、registeredCount 25、registerErrors []、llmReady true、apiRoutes 41、effectStarted true。
- **客户端**：`.client-status.json` 在 rc.1 启动后记录 sidebar.panellist / main panel / settings.section / conversation.input.dock 全部注册成功，20 条历史 0 异常。
- **普通任务**：`run_2e1b07a4`（dryRun，manual）在 rc.1 更新后执行，status success、5 步、2 次 http_get 工具调用、模型调用正常；调度器心跳持续（missedBeats 0）。
- **手动 CUA 实测**：通过 dsh-bot 面板「电脑操作 → 用电脑操作执行…」对 Bot `bot_4a2d2a9a` 发起手动真实运行 `run_0977b303`（session `session-7af9524b-efba-4e72-b46a-8b9c801ecd38`）。宿主会话按预期打开（受限 preset `dsh-bot-cua-v1`），模型经 `cua_run_code` 调用 CUA：`cua.getApp('Chrome')` → 定位地址栏（UIA Edit「地址和搜索栏」）→ `setValue` 写入 `http://www.guozhivip.com/` → `pressKey('Enter')` → 页面加载为「果汁导航 - 上网从这里开始！」。Chrome 历史数据库确认该 URL 于 2026-12-27T11:37:14Z 被访问、标题为「果汁导航 - 上网从这里开始！」、visit_count=1。**输入与导航均成功**。
- **实测发现的 bug（v0.4.3 已修）**：`run_0977b303` 的 RunRecord 被记为 `failed / CUA_DENIED`，而模型最终文本是 `CUA_RESULT: DONE`。根因：旧 `statusFromOutput` 对整段 records 做 `JSON.stringify` 后宽泛匹配 `拒绝|超时|cancelled` 等词，而模型 reasoning 中引用了系统提示词里的「不要绕过用户拒绝」即误命中。v0.4.3 改为只采信工具结果（tool/result）里的宿主结构化错误码与最终 assistant 文本里的 `CUA_RESULT` 标记，不扫描 reasoning；见 `src/cua/coordinator.ts` 与 `test/unit/cua-coordinator.test.ts` 的 v0.4.3 回归用例。
- **其他观察**：CUA 运行结束后 cua-active.json 与 cua-desktop.lock 均已清理；模型报告实际完成了导航，但因「当前目标」仍是旧的 Windows 设置任务与「职责」不一致，模型在推理里花了额外步骤消歧（属 Bot 配置数据问题，不是插件 bug）。

### 仍属未验证

- 没有在 0.4.0-alpha.1/alpha.2/alpha.3 上单独运行（只核对了指南与接口定义）。
- 没有在 rc.1 上验证 CUA 的拒绝 / 授权超时 / 停止释放矩阵；键鼠写入只验证到地址栏 setValue + Enter，未验证其他应用输入。
- 没有执行模型驱动的多轮 Routine / 真实写操作（rc.1 上只跑了 dry-run 与一次 CUA 导航）。

## 0.3.0-rc.4 安装面观察（2026-12-20，只读）

- 工作面安装包 `@deepseek-ai/dsh/package.json` version = **0.3.0-rc.4**；运行元数据 .plugin-loaded 显示插件 v0.4.0 / 25 工具 / llmReady=true（这是加载状态，不等于完整业务回归）。本轮文档/调研未升级或替换宿主。
- 安装目录 @deepseek-ai/ 下存在与后续 CUA 相关的公开包：**dsh-cua、dsh-cua-windows、dsh-computer-use、dsh-user-questions、dsh-subagent、dsh-tool-subagent、dsh-api-session-controller、dsh-agent** 等。
- 读取安装包 README 的事实（未修改宿主）：
  - **dsh-cua**：标准/创造/极简等普通 Agent preset 默认得到的是 **cua_run_code**（自动给 cua 对象）；原始 cua 取决于 preset；agentPreset:false 才全局注册原始 cua。应用访问/系统输入授权由宿主 User Questions 固定卡管理；带 UI 配置支持倒计时（approvalTimeoutMs 默认 30000ms），拒绝/超时/取消不重试不重放输入；会话许可按对话+应用身份持久化。委派子 Agent 沿用根会话许可，根未批准某应用时会 APP_APPROVAL_UNAVAILABLE 并需根会话请求。截图需附件服务/模型支持图像，否则 MODEL_DOES_NOT_SUPPORT_IMAGES。
  - **dsh-computer-use**：只注册提供方选择，不协调并发 Session；共享桌面需要调用方协调。即 dsh-bot 想真做 CUA，必须自己实现跨 Bot/跨实例桌面锁与停止/释放。
- 对 dsh-bot 的含义：v0.4.0 的根 getAll 可见性探测与「仅 raw cua、忽略 cua_run_code」口径在 rc.4 可能直接把真实可用通道排除。v0.4.1 先 Host Spike 选择宿主公开的可见受管会话方案，再改用户文案/状态/停止/脱敏；详见 [PLAN-v0.4.1.md](./PLAN-v0.4.1.md) §4。rc.3 审计以下内容保留为历史事实，不覆盖 rc.4 新差异。

## 0.3.0-rc.1 审计（2026-12-13）

- **版本门禁**：dsh-bot 0.3.14 的 `engines.dsh` 是 `>=0.2.0-0 <0.3.0-0`，宿主 0.3.0-rc.1 直接判 `incompatible-version`（bundle `error.incompatible[0].runtimeVersion = 0.3.0-rc.1`，`rows: []`）。这是「装上但完全不可用」的直接原因。
- **工具清单**：`ToolsService` 公开面为 `register / include / get / getAll / setRoot / execute`，**`schemas()` 已删除**。`createToolInvoker().list()` 与 `listToolNames()` 必须支持 `getAll()`，否则工具清单静默为空，Bot 退化成「只能说不能做」。
- **不变**：`defineTool` 仍导出；`ToolDefinition.output.{schema,render}`、`execute(args, exec)`、`ctx.tools.execute({ calls, signal })` 与 `ToolBatchResult{ results:[{callId,result}] }` 形状不变；`ctx.llm.stream` 的 `GenerateOptions` / `StreamChunk` 不变；`ctx.webServer.register({kind,path,handler})` 未变；四个客户端插槽名与 `__ModuleLoader__.load({id,factory})` 未变。
- **客户端**：0.3 跑 React 19。dsh-bot 客户端只用 hooks / `createElement` / `createPortal`，无已移除 API；仍需真机确认面板无 React 警告。
- **待观察**：0.3 的 `WebRoute.auth` 默认「必须已认证」，dsh-bot 路由未显式声明 auth；若面板 API 出现 401/403 再补声明。

## v0.4.1 CUA 真机结论（2026-12-21）

**实测环境**：DSH `0.3.0-rc.4` 桌面端（Windows）+ dsh-bot `0.4.1`（实验性手动 CUA）。

### 走的链路

- 插件通过公开 `ctx.agentPresets.register()` 注册专用 preset `dsh-bot-cua-v1`，其中 native root 只 `allow: ['cua_run_code']`；
- `ctx.sessionController.create({ cwd, agentPreset: 'dsh-bot-cua-v1' })` 创建**会话列表可见**的普通 root Session；
- Client 打开该会话并回报 ready 后，Host 才 `prompt`；应用 / 系统输入授权卡由宿主会话里的 userQuestions 呈现；
- 运行结果用 `sessionController.wait()` 观察；停止走 `sessionController.cancel` + `agents.get(sessionId).cancel({ keepInbox: false })`。

### 真机结果

- 2026-12-21 14:06，用户在宿主的应用授权卡点「允许」后，Bot 通过 CUA 读取 Windows 设置窗口标题与界面摘要并正常结束；
- RunRecord `run_43589372`：`status=success`、`cua.status=completed`、`redacted=true`，费用估算 exact ≈ ¥0.04221792；
- DSH 的 `cua_permissions_*.json` 在同一次运行中更新，证明 fresh 应用授权真实落盘；桌面锁已释放。

### 之前「点允许后 DSH 卡死」的真正根因

不是宿主 `getApp` / 权限库 bug，也不是 UWP/Notepad 特例。dsh-bot 的协调器在 `sessionController.wait()` 返回 `input-required` 时立即 `continue`，形成每秒成千上万次的重试，饿死宿主事件循环，导致授权点击、权限落盘和 native 调用都无法推进。修复：`input-required` 后 750ms 可中止退避；新增回归测试（220ms 内 `wait()` 调用不超过 2 次）。

### 边界（未验证项）

- 真机只完成一次**只读**操作；键鼠写入、真实拒绝、授权超时、停止后 held inputs 释放尚未全部真机复测（自动化状态机测试覆盖允许 / 停止 / 未完成 / 超时 / 未开启路径）；
- `cua_run_code` 的 Node runtime 受 OS 沙箱约束，不是独立强安全沙箱；工具白名单只限制模型可见工具；
- 仅用户在场手动；不做定时 / 无人值守 / 多 Bot 并行；工作区快照不能回滚桌面操作；
- 宿主更旧版本应显示不可用，不退回 agentless 调用或伪造授权。

## 0.3.0-rc.3 审计（2026-12-17）

**实测基线**：DSH `0.3.0-rc.3` 桌面端（Windows）；dsh-bot `0.3.15`（本地 `link:D:\dsh-working\dsh-bot`，bundle 与插件行均 active）；Node `v24.22.3`。

### 版本与加载

- **版本门禁通过**：dsh-bot 的 `engines.dsh = >=0.2.0-0 <0.4.0-0`、`peerDependencies.@deepseek-ai/dsh-tools = >=0.2.0-0 <0.4.0-0` 都接受 rc.3；`@deepseek-ai/cordis: ^4.0.5` 接受 rc.3 随附的 Cordis `4.2.1`。bundle 状态为 enabled + active，没有 `incompatible-version`。
- **真机四层自检**：2026-12-17 18:27（Asia/Singapore）调用 `bot_doctor` 返回「四层都正常」：宿主注册 25/25 工具、`llmReady=true`、路由 32、加载于 2026-12-17 17:27:51；客户端面板最近上报 `ok`（版本 0.3.15）；没有崩溃记录；模型层可用 provider 已列出。
- **工具清单探针**：`~/.dsh/bot/.plugin-loaded.json` 中 `hostTools.probeMethod = "getAll"`、`hostTools.count = 10`（插件加载时作用域内样本，非宿主工具总数）、`registeredCount = 25`、`registerErrors = []`、`apiRoutes = 32`。证明 v0.3.15 的 `getAll()` 双路径在 rc.3 上真实生效。
- **验证范围**：以上覆盖加载、注册、客户端上报和只读诊断；**没有**在本次审计中触发一整轮模型驱动的 Bot 任务，也没有执行真实 CUA 操作。不能把本节的结论扩大成「所有业务路径已经端到端验收」。

### 接口变化与影响面

- rc.3 相对 rc.2 共 98 个提交。按发布分支源码树核对，功能改动集中在 CUA、内置 Chat 预设、`working-directory-context`、`user-questions` 期限与相关客户端；dsh-bot 实际使用的 `dsh-tools`（`register / get / getAll / execute`）、`dsh-llm`、`webServer.register` 及 `sidebar.panellist / main / conversation.input.dock / settings.section` 没有需要迁移的功能性变更。
- dsh-bot 0.3.15 源码及构建产物均未引用 `userQuestions`、`cua`、`cua_run_code` 或 `preset-chat`；`user-questions` 的阻塞期限改造不触及它当前的调用路径。dsh-bot 也不调用 CUA——所以「能加载」不等于「已支持 CUA」。
- **内置 Chat 模式只允许 `web_search` / `web_fetch`**：在 Chat 会话里调用 `bot_*`、`routine_*`、`http_get` 会得到 `UNKNOWN_TOOL`。这是预设范围收窄，不是插件被禁用；需要模型操作 Bot 时用 Standard 模式。dsh-bot 自己的调度器和内部执行器直接走 `ctx.llm` / `ctx.tools`，不经过 Chat 预设。
- **CUA 默认开启（Web / Desktop，rc.3），但 dsh-bot 不能直接调用**：未显式写 `ui-cua.enabled` 的配置会加载原生 provider、`computer-use` skill 与 `cua` / `cua_run_code`。CUA 应用授权、系统输入授权与首次使用说明由宿主管理；有 `ui-cua` Client 时 `approvalTimeoutMs` 默认 30000（超时返回 `APP_ACCESS_TIMED_OUT` / `SYSTEM_INPUT_APPROVAL_TIMED_OUT`，不缓存拒绝，不自动重放输入）；**没有 `ui-cua` 时超时是 `undefined`，可能无限等待**。
- **CUA 只注册在 Agent 作用域**：rc.3 的 `@deepseek-ai/dsh-cua` `agentPreset` 默认 `'ptc'`，`tool-registration.ts:116-139` 对匹配 preset 的 Agent 注册原始 `cua`，对其他 Agent（标准 / 创造 / 极简 / 无 preset）提供专属 `cua_run_code`，`agentPreset:false` 才全局注册 `cua`；根 `ctx.tools.getAll()` / `get()` 看不到 per-Agent 工具。`dsh-tools/src/index.ts:556-575` 的 `execute(input)` 按 `input.agent` 选 root；`dsh-cua/src/index.ts:116-118` 要求 `execution.agent`，缺失即 `ToolContextUnavailableError`。当前 `llm/bridge.ts` 只传 `calls + signal`，且 `bot_run` 不是 DSH Agent turn，没有宿主授权卡的回答通道。**因此 D2 要以宿主托管 Agent/Session 桥为 Gate 0；不能把 `getAll()` 或现有无 Agent 调用来当作 CUA 支持。**

## 背景

用户需求「每过 4 小时报告一次服务状态」（Uptime Kuma）。从「Bot 无工具」到「端到端出报告」共修四层，每层都过了单测但只有真机能暴露下一层。

**核心教训：模拟环境测不出宿主契约。330 个单测全绿时，下面这些问题全部存在。**

## 七条契约

### 1. 工具挂载：插件作用域的门面不给可调用对象

宿主给插件的 `sandboxTools` 只暴露注册/查询方法，**故意不提供可调用对象**（防绕过 `ToolRuntime` 策略管线，源码注释明说）。
0.2.2 及更早是 `register / schemas / get`；**0.3.0-rc.1 起 `schemas()` 被删除，只剩 `register / get / getAll`**（见 §8）。

→ Bot 可用的工具 = **插件自注册进全局注册表**的工具。这也是当初新增通用只读工具 `http_get` 的原因（防 SSRF、超时、20k 截断、`pick` 路径提取，并登记副作用表 `http_get: 'none'`）。

→ 宿主 schema 校验要求对象参数显式写 `additionalProperties: true/false`，裸写会被拒。

### 2. 调用签名：0.2.1 单对象、0.2.2 批量（会变！）

```ts
// 0.2.1-rc.x：单次执行
execute({ name, arguments, signal })                  // ✅
execute(name, args, opts)                             // ❌ 位置参数

// 0.2.2-rc.x 起：整批执行
execute({
  calls: [{ type: 'tool-call', id, name, arguments }], // arguments 是 JSON 字符串
  signal,
})                                                    // → { results: [{ callId, result }] }
```

三条必须记住的点：

- `arguments` 在批量形态里是**字符串**（模型原样的 JSON），不是对象；传对象会在入参校验处被拒。
- 返回是 `ToolBatchResult`，真实结果在 `results[0].result`；`value` / `content` 在这一层之下。
- `signal` 依旧必填（`createExecution` 无条件读 `exec.signal.aborted`）。
- **0.3.0-rc.1 至 rc.3 沿用批量签名**（`ToolBatchInput{ calls, signal }` → `ToolBatchResult{ results:[{callId,result}] }`），这一节无需改动。

→ 桥接层 `call()` 采用「批量优先、单次回退」：先试 `execute({ calls, signal })`，仅当抛出入参校验类错误时回退 `execute({ name, arguments, signal })`。**业务错误必须原样抛出，不能被回退掩盖。**
### 3. `signal` 必填

`createExecution` 无条件读 `exec.signal.aborted`，不传直接 `TypeError: reading 'aborted'`。没有 signal 时必须给 `new AbortController().signal`。

### 4. 多轮回喂：三段式历史会让 thinking 模型返回空

文本协议第二轮若按 `[user 任务][assistant 调用文本][user 结果]` 回喂，deepseek-account（thinking 模型）**稳定返回空完成（无 usage）**。

→ 已改为**合并单条 user 消息**（任务 + 工具结果一起回喂）：信息无损（assistant 的 tool 块本是可再生提示）且省 token。

→ **每个新 provider 接入必须跑完整两轮验证**，只测第一轮会漏。

### 5. 模型绑定会被宿主重启重置

重启后 Bot 模型可能被重置为 profile 默认（如 zcode），而 Bot 桥未必有该 provider 适配器 → 必败一轮（"no adapter registered for provider"）。

→ `resolveRunnableModel` 运行时兜底：运行前校验 provider 可用性，不可用则切到插件默认并在运行记录写明兜底原因；**不写回 identity**（用户显式绑定优先于自动猜测）。

### 6. 模型行为治理靠提示词 + 数据压缩

大响应截断会让模型自作主张去抓 badge SVG 补数据（8 轮循环烧完上限）。

→ 双管齐下：`pick` 把 49KB 压到 527 字符（治本）+ systemPromptExtra 写死「恰好 2 次调用、禁止抓 badge」（治标）。

→ **给长输出接口配 `pick` 比调大截断阈值正确。**

### 7. 包名即身份

改 `package.json` 的 `name` 会打断 client graph 对账 → 面板整体消失（10-25 事故，详见 LESSONS #20）。

→ 改包名必须同步：`cordis.patch.yml` 的 `name`（模块 import 用）、client graph 的注册标识、市场条目。0.3.3 的挂载缺陷就是这条没同步导致的。

### 7.5 Client 座位：侧边栏入口与主面板（0.2.2-rc.x 起；0.3.0-rc.1 同）

- 侧边栏入口：`ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name:'sidebar.panellist', id, order, label }, IconComponent))`；
  图标组件只画字形，点行由侧边栏触发 `ctx.layout.selectPanel(id)`。
- 主面板：`ctx.slots.inject('main', () => ctx.slots.register({ name:'main', key:id }, PageComponent))`，
  `key` 必须与侧边栏的 `id` 一致；页面自己负责取数与滚动（外层不给滚动容器）。
- 两者都用 disposer 控制启停，切换不需要重启。

### 8. 工具注册表重构（0.2.3-alpha.2 起，0.3.0-rc.1 定型）

0.2.3-alpha.2 把 native / PTC 执行器改为**根工具注册表**（`dsh-tool-registry-native` / `-ptc`）：`setExecutor()`、`resolve()`、`register(tool, { when })`、`executable()`、`definitions()`、`schemas()` 全部移除。

→ 插件侧只要仍用 `ctx.tools.register(defineTool({ ... }))` 就不受影响；**不要再读 `ctx.tools.schemas()`**，查询工具用 `ctx.tools.getAll()`（返回 `ToolDefinition[]`，含 name/description/parameters），单条用 `get(name)`。
→ 仍然**不要假设工具在每一步都可见**——提示词与调用要能容忍「本步没被准入」。

### 9. engines 与预发布版本

宿主判定兼容性用 `semver.satisfies(runtime, range, { includePrerelease: true })`（`dsh-app-boot` 的 `evaluatePluginCompatibility`）。普通 semver **不会**把 `0.2.2-rc.1` 算进 `>=0.2.1-rc.1 <0.3.0-0`；同理，`0.3.0-rc.1` 不满足 `>=0.2.0-0 <0.3.0-0`。

→ 0.3.15 起 `engines.dsh` 写 `>=0.2.0-0 <0.4.0-0`：一次覆盖 0.2.x 的 alpha/rc 与 0.3.0-rc.1 至 rc.3，同时仍挡住 0.4。
→ **2026-12-26 起**写 `>=0.2.0-0 <0.5.0-0`：新增覆盖 0.4.0 的 alpha/rc 与正式版（依据见「0.4.0-alpha.1 契约核对」与「0.4.0-rc.1 契约核对与真机记录」），仍挡住 0.5。
→ 上界必须用 `<X.0.0-0` 的形式；写 `<0.3.0-0` 会把 0.3 的 pre-release 全挡掉（`-0` 小于 `-rc.1`）。只写 `>=0.2.x-rc.1` 会在 npm/pnpm 的严格 engine 校验下失效。

### 10. 设计令牌与页面安全区（0.2.2 既有，0.3.8 才用全）

官方设置页的卡片不是「自己画的圆角块」，而是宿主令牌：

```css
border: .5px solid var(--dsw-alias-settings-card-stroke);
background: var(--dsw-alias-settings-card-fill);
border-radius: var(--dsw-radius-lg);
```

同源插件（`dsh-codearts@1.4.1`）即用这套。0.3.8 起本插件的主页面/详情页也切到它，
并补用 `--dsw-alias-button-primary-fill/hover`、`label-primary-foreground`、
`switch-thumb`、`brand-text`、`border-l3`、`label-dimmed`。

**页面安全区**：主面板顶部要加 `--dsh-frame-top-clearance`（运行时注入，必须带 `0px` 兜底）：

```css
padding: calc(28px + var(--dsh-frame-top-clearance, 0px)) clamp(16px, 2vw, 24px) 48px;
```

没吃这个变量，标题会和窗口顶栏贴在一起；但它只影响观感，不会崩。

**滚动归属**：`main` 座位的外层不给滚动容器，页面自己负责。单页视图用 `overflow-y:auto`；
双栏详情页则要让页面本身 `overflow:hidden`，两个子栏各自 `overflow-y:auto` + `min-height:0`，
否则会出现「左栏跟着整页滚走」或「内容撑开不滚」。

## 11. 工具权限策略边界（0.3.0-rc.3，2026-12-17）

**这是 dsh-bot 自己的边界，不是 rc.3 新造的 bug；rc.3 默认开启 CUA 后风险变高。**

### 两条工具路径

1. **模型工具循环**：`selectToolSchemas()` 先按 `toolPolicyDenyReason(bot, name)` 过滤，`dispatchToolUse()` 再判一次同样策略，然后才进 dry-run 与 `ctx.tools.call()`（`src/routine/runner.ts:1343-1358`、`1367-1406`）。
2. **Routine 显式 `tool` 步骤**：`execStep()` 只检查 dry-run 拦截与工具是否存在，然后直接 `ctx.tools.call()`；**没有调用 `toolPolicyDenyReason()`，也没有读取 `allowedTools`**（`src/routine/runner.ts:758-793`）。

### 当前语义

- `allowedTools` 未配置：只读 / 本地写工具可用；`bot_*` 与 `routine_*` 自管理工具默认拒绝；未登记副作用或 `external` 工具默认拒绝。
- `allowedTools` 已配置：只允许精确匹配或 `前缀*` 通配的条目；显式列入的工具可以越过自管理 / 外部副作用默认拒绝。
- `allowedTools` 表达「Bot 可以用哪些」，**不等于**「工具有没有副作用」；dry-run 继续由 `TOOL_SIDE_EFFECTS` / `sideEffectOf()` 单独决定。
- 因模型路径先经过策略门，Bot 在普通任务中不会自动获得未授权的 CUA；但 Routine 的显式工具步骤可以绕过 `allowedTools`，调用**根作用域可见的**宿主工具。真实执行（`dryRun=false`）时，只要该工具在根作用域可见，步骤就能到达宿主。rc.3 的 CUA 只在 Agent 作用域，当前 agentless Bot 看不到它，**不能把 CUA 当成「已证实的 Routine 绕过对象」**；D2 引入托管 Agent 后，CUA 会出现在同一工具路径，必须先有 D1。宿主自己的 CUA 应用授权 / 系统输入授权走 `userQuestions`，是**第二道门**，不能替代 Bot 自己的第一道门。
- 未登记的 CUA 工具目前按 `external` 兜底，所以 dry-run 会拦。**不要把「dry-run 能拦」误当成「真实执行有白名单」**。

### v0.4.0 D1 要达到的契约

- Routine 显式工具步骤与模型工具循环必须调用**同一个**权限判定。deny 时不得调用宿主工具；记录可审计的 blocked / error 原因。
- 真跑时策略拒绝应使该步骤失败（未标 `optional` 则中止本轮），使用稳定错误码 `TOOL_NOT_ALLOWED`，并把它加入 runner 的 `NON_RETRYABLE`（否则 onError.retry 会重复尝试注定被拒的步骤）；dry-run 仍记录 blocked 与明确的 policyBlocked 步骤结果。模型路径继续把拒绝返回给模型，由模型调整。
- CUA 工具固定 `external`，禁止被 `toolSideEffects` 用户配置降级为 `none` / `local`；Bot 级 CUA 授权默认关闭，导入配方永不携带开启状态。
- **v0.4 CUA v1 仅手动真实运行 + 原始 `cua`**：要求 `allowComputerUse=true` 且 `allowedTools` 为显式数组、精确包含 `cua`（未配置或仅 `cua*` 不足以授权）；`cua_run_code` 与定时 / 自动触发 CUA 不在本版。只有用户可见的宿主托管 Agent/Session 才能承载授权卡；不能通过 `agentPreset:false` 全局放宽或私有服务绕路。
- CUA 只能经匹配 preset 的 Agent 作用域调用（`ctx.tools.execute` 必须带该 Agent）；根 `getAll()` 不算能力探测，不能以 `agentPreset: false` 全局放宽绕过。Bot run 当前没有 per-run AbortController，D2 必须先补可取消运行，不能给 CUA 永不中止的 signal。
- 宿主 CUA 的拒绝 / 过期 / 无授权不得自动重试；`APP_ACCESS_DENIED`、`APP_ACCESS_TIMED_OUT`、`SYSTEM_INPUT_APPROVAL_TIMED_OUT`、`APP_APPROVAL_UNAVAILABLE`、`MODEL_DOES_NOT_SUPPORT_IMAGES` 等要转成可读的下一步。
- CUA 操作发生在 dsh-bot 工作区之外，**工作区快照不能回滚它**；UI / 运行记录必须明确这一点。
- dsh-bot 当前把工具结果统一转成文本再回喂（`dispatchToolUse` 的 `JSON.stringify` 与 `role:'tool'` 的纯 text 块，`src/routine/runner.ts:1094-1105`、`1397-1406`）。CUA 截图是宿主图片 / 附件块，D2 必须先验证并适配多模态回传；不能把 base64 当普通文本塞给模型或落盘。**审计默认只记 `cua` 方法 / 应用 / 耗时 / 结果码；输入 / 粘贴文本可能含密钥，不进入普通运行记录。**

D1/D2 的原始施工计划随 v0.4.0 发布已从 worktree 清理（历史见 git）；后续改造与验收见 [PLAN-v0.4.1.md](./PLAN-v0.4.1.md)。

### 实现状态（2026-12-17，v0.4.0）

- **D1 已实现**：`execStep()` 的 tool 分支先查工具存在性，再过 `toolPolicyDenyReason()`（再 dry-run），真实执行拒绝返回 `TOOL_NOT_ALLOWED` 并加入 `NON_RETRYABLE`；`types.ts:48` 注释已改正。测试覆盖「未授权 → 宿主 0 调用」「CUA 默认拒绝」「定时 CUA 拒绝」「重试不重复尝试」。
- **D2 只实现了策略与 UI（v0.4.0，2026-12-19 已发布）**：`allowComputerUse` 默认 false；必须 `allowedTools` 精确含 `cua`；CUA 固定 external；仅手动真实运行（`cuaTriggerDeny`）；导入配方剥离 CUA；面板有 CUA 状态卡与设置段。**宿主受管会话/审批链路未接通，用户实际不能使用电脑操作；UI 的 Gate 0 A/B/C 被用户反馈看不懂。这是 v0.4.1 的 P0，不可把 v0.4.0 记成 CUA 可用。**
- **2026-12-20 更新**：安装面已升至 rc.4（见顶部观察）；v0.4.1 按公开 API 的可见受管会话实现，已完成一次真机只读成功并去掉用户面 Gate 0 术语。**CUA 仍是实验性手动能力**，写操作/拒绝/超时/停止真机矩阵未全部复测，不能宣称完整可用。

## 原生工具调用的消息契约（issue #8，2026-12-09）

> 结论先行：**只把 `tools` 传进 `ctx.llm.stream` 是不够的。** 第二轮的 assistant/tool 历史
> 必须符合宿主的 durable message 形状，否则适配器会在读 `source.replayState` 时直接抛错，
> 或者把工具调用降级成纯文本历史。
>
> 权威定义在 `vendor/dsh-llm/lib/types/message.js` 与 `typert.host.js`。

### 传 schema

```ts
await ctx.llm.stream({
  provider, model, system, messages,
  tools: [{ name, description, parameters }], // description / parameters 必填
})
```

`parameters` 必须是对象；缺失时给 `{ type: 'object', properties: {}, additionalProperties: false }`。

### assistant 消息

```ts
{
  role: 'assistant',
  content: [
    { type: 'text', text: '我先查一下' },            // 可选
    { type: 'tool-call', id, name, arguments: '{"path":"a.txt"}' }, // arguments 是 JSON 字符串
  ],
  source: { kind: 'model', provider, model },        // ⚠️ 必须有
}
```

- `arguments` 是**字符串**，不是对象。
- `source` 缺了 → 适配器读 `source.replayState` 直接 TypeError；有 `source` 无 `replayState`
  → 宿主降级为 provider-neutral 历史（工具调用仍保留，但丢 provider 私有签名）。

### 工具结果消息

```ts
{
  role: 'tool',
  source: { kind: 'tool', callId: id },
  toolCallId: id,
  content: [{ type: 'text', text: '文件内容…' }],
  isError: false,
}
```

- **不要**再塞回 `role:'user'` 的 `tool_result` 块 / `tool_use_id` 字段——那是另一套私有格式，
  宿主认不出来。
- 一次调用一条消息；多个结果就是多条 `role:'tool'`。

### 降级与完成判定

- 适配器可能不认 `tools`。桥接层只在「首轮无产出 + 错误明确指向工具能力」时摘掉 tools 重试一次；
  **普通 400 / 鉴权错误必须原样抛出**，不能被降级掩盖。
- 文本协议（```tool 块）仍保留为回退，两轨并存：native 优先，解析不出时走文本。
- 完成判定不能只看「有没有文本」：纯确认语与未识别的工具 XML 都必须判失败
  （`PLACEHOLDER_OUTPUT` / `UNPARSED_TOOL_CALL`），否则会写出「成功但没做事」的假象。

## 使用方式

- 新增 provider / 升级宿主 / 改插件清单 → 先读本文件对应条目，再跑 A1 + A2。
- **工具执行签名一变（0.2.1 → 0.2.2 就是一次），bridge 的双路径必须先回归**，再谈其他功能。
- 发现新的宿主契约差异 → 追加到此文件，并在 LESSONS.md 记一条工程原则。

## v0.4.2 CUA 异常退出恢复与玻璃主题色岛（2026-12-25）

**实测/实现环境**：DSH `0.3.0-rc.4` 桌面端（Windows）+ dsh-bot `0.4.2`（2026-12-25 发布）。

- **CUA 活跃标记**：协调器在 `start()` 写 `~/.dsh/bot/cua-active.json`（`pid/runId/botId/sessionId/stage/startedAt/heartbeatAt`），阶段变化与 5s 心跳更新；正常 `finalize()` 删除。
- **恢复时机**：`status()` 与 `start()` 首次调用时各扫描一次（`recoveryDone` 防重复）。判定陈旧：`pid !== process.pid` 或进程不存在（`process.kill(pid, 0)` 抛错）或心跳超 120s。`start()` 必须在 `acquireLock` / `writeActive` 之前恢复，否则新标记会覆盖旧 run 的线索。
- **恢复语义**：若该 `runId` 尚无终态记录，写入 `status=failed`、`error.code=CUA_INTERRUPTED`、`cua.redacted=true`、费用 `costKind=unknown` 的脱敏 RunRecord，文案明确「不会自动重试」；只清理活跃标记，不恢复宿主会话、不重跑。若已有终态记录（崩溃前已落盘）只清理标记，不覆盖。
- **边界**：`cua-desktop.lock` 是跨实例桌面锁，与 `cua-active.json` 各司其职；后者只用于补记中断 run，不作为锁。工作区快照不能回滚 CUA 外部操作。
- **浮层主题色岛**：dsh-bot 的 portal 浮层（运行详情 `role="dialog"`、记忆/快照 `c-mm`、通用确认、导入配方、新建 Bot）由 `overlayThemeVars()` 内联挂一套不透明色板；CSS 色岛覆盖 toast 与无角色浮层。玻璃皮肤（如 Wallpaper Engine glass）在 `body` 重声明 `--dsw-alias-bg-layer-*` 时不再影响这些浮层；不修改宿主令牌与壁纸插件。
- **单条运行记录删除**：`POST /_dsh-bot/runs/delete` 要求 `{botId, runId, confirm:true}`，runId 只允许 `[A-Za-z0-9_-]{1,120}`；响应 `{deleted, runId}`；沿用同源/CSRF 守卫。


## v0.4.4 反馈诊断与宿主版本探测（2026-12-29）

- 反馈摘要复用诊断页同一 /doctor 数据源；只取白名单字段：采集时间、插件版本、宿主版本、平台、完整 Node 版本、时区、四项检查状态与摘要（工具注册数/llmReady/路由数、客户端状态、崩溃状态、模型可用 provider 数量）、诊断结论。不复制 report.text、homeDir、路径、用户名、token、provider 名称/账号标识、Bot 数据或运行正文。
- DSH 宿主版本从启动当前进程的 @deepseek-ai 宿主入口包 manifest 读取：优先 process.argv 中 node_modules/@deepseek-ai/dsh-* 入口所属 package.json，随后 createRequire 回退解析 @deepseek-ai/dsh、dsh-base、dsh-web-app、dsh-desktop-host 的 package.json；只读 version，不联网不读用户数据。独立测试/CLI 无宿主包时省略并在诊断文本标记“DSH 版本未知”，不伪造。
- 2026-12-29 在 DSH 0.4.0-rc.1 桌面端验证：.plugin-loaded.json hostVersion=0.4.0-rc.1；bot_doctor 首行“dsh-bot 诊断 · 插件 v0.4.4 · DSH v0.4.0-rc.1”。

## v0.4.6 CUA 判定与执行可信（2027-01-02 整理，DSH 0.4.0-rc.2 实测）

- **`sessionController.wait().output.records` 的形状**：公开类型 `SessionWaitOutput = { records: readonly SessionHistoryRecord[]; truncated: boolean }`，其中 `SessionHistoryRecord = { type:'event', event: SessionWireEvent }`；`assistantOutput()` 只筛 `assistant/message` 且 append surface 事件，用 `entryFor(event)` 包一层，**最新在前**（`for index = throughSeq; index > afterSeq; index--`），`maxMessages` 只计 assistant/message。`records` 里**没有** `tool/result`。2027-01-01 真机 `run_124fd27b`（session-db5ff83d…）证明：按裸事件读取会让最终 `CUA_RESULT: DONE` 永远看不到，成功被记 `failed/CUA_FAILED`。
- **判定规则**：先解包 `{type:'event', event}`（兼容旧裸形状）；只取**最终一条含非空 text 块的 assistant/message**（按 `seq` 最大，无 seq 时按输入顺序最后一条）的 `content[].type==='text'`，排除 reasoning/tool-call；最终 text 含 `CUA_RESULT: NOT_DONE` → failed，含 `CUA_RESULT: DONE` → completed，都没有 → fail-closed failed。`tool/result` 的结构化错误（`APP_ACCESS_DENIED`、`APP_ACCESS_TIMEOUT…`、`ASK_CANCELLED` 等）从 `agents.get(sessionId).session.snapshotEvents()` 补充，取不到就降级为通用 failed，不从 reasoning/助手口述猜。
- **通用 runner 工具视图**：`ctx.tools.getAll()` 在插件根（无会话作用域）返回 13 个查询类宿主工具（`advanced_search` / `extra_search` / `timeline_*` / `team_task_*`），**不含 `cua` / `cua_run_code`**；只授权 CUA 的 Bot 被白名单过滤后 `toolSchemas=0`。v0.4.6 起 `toolSchemas=0` 记 `failed/NO_USABLE_TOOLS`，CUA-only Bot 的 `/run`、`/dry-run` 返回 409 `CUA_REQUIRES_MANUAL` 指路「电脑操作」卡片。
- **DSH 0.4.1+ 预设**：自定义 preset 需显式挂 `@deepseek-ai/dsh-tool-cua`（`exposedTool:'cua_run_code'`），`hostVersion >= 0.4.1-alpha.1` 且探测到 `cuaTools`/`tool-cua` 才追加；旧宿主不追加未知行；新宿主缺组件时 `HOST_UNAVAILABLE` 明确文案。诊断 `.plugin-loaded.json` / doctor env 新增 `cuaPresetMode`（`legacy-auto` / `tool-cua`）、`cuaPresetVersion`、`toolCuaDetected`。
- **模型切换审计**：`/run` 执行前自检自动换模型并回写绑定时，除响应 `notice` 外写入 `RunRecord.modelSwitch {from,to,reason,note,at}` 与首步 `args.modelSwitch`；详情弹窗可见。
- **触发来源**：`buildPanelTask` 显式标注 `trigger=manual/goal/schedule` 与是否 dry-run；手动重跑不再被模型误判为定时巡检。
- **未真机验证**：新宿主 DSH 0.4.1-alpha.1 的 tool-cua 挂载/授权卡/完成判定仅有纯函数与 fake host 测试；旧宿主 0.4.0-rc.2 回归与 `verify:all` 通过。后续在隔离环境补验后再更新本段。
