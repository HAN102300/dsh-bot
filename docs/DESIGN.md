# DESIGN — dsh-bot v0.4.3 现状架构（2026-12-27 同步）

> 本文替换 0.1 历史设计稿（原文件已过期：它仍称 23 工具/初版数据模型/旧 Routine DSL）。现在以仓内代码与已发布 v0.4.3 为准；篇幅保持可核对，不再复制大段类型定义（以 src/types.ts 和自动生成的 [TOOLS.md](./TOOLS.md) 为准）。
>
> CUA 的手动链路在 v0.4.1 落地、v0.4.2 补异常恢复；历史施工见 [PLAN-v0.4.1.md](./PLAN-v0.4.1.md) / [PLAN-v0.4.2.md](./PLAN-v0.4.2.md)，本文只描述**当前已存在**的实现。

## 1. 一句话与支柱
dsh-bot 是 DeepSeek Harness 的本地常驻 AI 队友插件：在 DSH 中提供 Bot 身份、目标/记忆/预算/工作区/调度/运行审计；默认 dry-run、每次真实运行前后快照、可回滚**工作区**，用人民币预算上限控制花费。三支柱：记得住（情景+语义）、守得住（目标状态机+调度）、收得回（dry-run/快照/审计）。CUA 是对真实桌面的 external 工具：v0.4.1 起为**实验性、仅用户在场手动发起**的受管会话能力，v0.4.2 增加异常退出恢复；**不可回滚**，不得用三支柱里的工作区回滚覆盖它。

## 2. 运行时结构（src/）
| 模块 | 职责 |
|---|---|
| index.ts | DSH 插件入口：注册 25 个工具、面板 API、client 注入、doctor/模型探测/宿主适配 |
| types.ts | BotIdentity、GoalState、MemoryEntry、RunRecord、工具副作用表、错误码等核心类型；目标类型 one-shot/standing |
| service.ts | 文件持久化：Bot 身份/工作区/目标/记忆/归档/运行/Routine/快照；list() 给面板摘要并算 goalNextRunAt 等 |
| goal/state.ts | 目标状态机：Bot 只能报 pending_confirmation/blocked/awaiting_review，人确认才 achieved；standing 永不 achieved；**cadence 只属于 standing**，one-shot 仅手动 |
| goal/succession.ts | 目标归档后的接续候选（LLM/规则，proposed 等人接受） |
| scheduler/scheduler.ts + cron.ts + peak.ts | cron 解析/下次时间/匹配；周期读 Routine 与 standing 目标；错峰省钱，pending 队列跨重启；同分钟去重；不调度一次性目标 |
| routine/runner.ts | 一次执行：构造上下文/系统提示、选工具、模型调用、策略门、dry-run 分级、记录 steps/usage、目标评估；普通 LLM/工具循环不提供 CUA 桥 |
| cua/coordinator.ts | v0.4.1 实验性手动 CUA 协调器：注册受限 preset `dsh-bot-cua-v1`、跨 Bot/跨实例桌面锁、停止与脱敏审计；v0.4.2 增加 `cua-active.json` 活跃标记与 5s 心跳，`status()`/`start()` 对陈旧标记补记 `failed(CUA_INTERRUPTED)`；v0.4.3 修复 `statusFromOutput()` 只采信工具结果的结构化错误码与最终文本的 `CUA_RESULT` 标记，不再扫描 reasoning，不自动重试、不覆盖已有终态记录 |
| routine/schema.ts | Routine YAML 校验/元数据 |
| routine/snapshot.ts | 工作区快照/保留策略/回滚；不覆盖工作区外真实桌面 |
| llm/bridge.ts | 宿主 LLM 调用/流式、原生 tools 与文本协议、费用价格表、usage 合并、运行前模型可用性兜底、运行中 modelFallback（issue #9，主备分别计费后合并） |
| settings.ts | 全局/单 Bot 设置（通知、预算默认、快照保留、quietHours、dailyBrief 等）与 sanitize |
| config-store.ts | 本地高级配置覆盖层 ~/.dsh/bot/plugin-config.json：trustedHosts、toolSideEffects、pricing、freeModels、unknownPricePolicy；CUA 副作用保护不可降级 |
| doctor.ts | 四层自检（宿主/插件/客户端/模型可用性）可复制诊断 |
| tools/*.ts | 25 个模型可见工具，主要：bot_adopt/create/update/list/show/runs/recall；bot_goal/goal set/progress/confirm 等；routine_*；bot_snapshot/rollback；http_get/web search 等；工具清单见 TOOLS.md |
| api/routes.ts | 面板 API：总览/Bot 详情/更新/创建/删除、运行历史与聚合分页/详情、单条运行删除（`POST /runs/delete` 强制 `confirm:true` + runId 格式校验）、目标/取消确认/接续、Routine、快照回滚、设置、高级配置、简报/漏斗、配方导入导出、doctor、run、CUA status/run/stop/ready 等；默认仅本机+同源/CSRF |

## 3. 数据与文件布局（本地，默认 ~/.dsh/bot）
- bots/<botId>/identity.json：名称、职责、模型、预算、工作区路径、capabilities（allowComputerUse 默认 false 等）、systemPromptExtra。
- bots/<botId>/goal.json（及归档/候选）：当前目标状态机记录；type、status、progress、nextStep、cadence/timezone、cycleCount、lastFiredAt。cadence 与 standing 绑定；旧脏数据也不会被调度/显示有效下次时间。
- bots/<botId>/semantic.json 与 memory.jsonl：人工可维护的语义事实/偏好 + 只读情景记录；详情卡分两层、保留来源/编辑/删除语境（保留 raw 定位）。
- bots/<botId>/workspace/：独立工作区；写文件/编辑/命令前快照；回滚针对这里。
- bots/<botId>/routines/：Routine 定义；runs/YYYY/MM/run_*.json 月度归档；snapshots/...；reports/YYYY-MM/YYYY-MM-DD.md 每日简报归档。
- plugin-config.json（高级覆盖层）、settings 文件（全局/单 Bot 覆盖）、.plugin-loaded.json、.client-status.json、diagnostics/funnel.jsonl 等诊断/本地状态；不向插件外部上传。
- cua-active.json（v0.4.2）：CUA 活跃标记（pid/runId/botId/sessionId/stage/startedAt/heartbeatAt），5s 心跳更新；正常结束或恢复后删除。cua-desktop.lock 为跨实例桌面锁。
- 发布产物只含 lib/index.js、lib/client.js、manifest、locale/icons/assets 当前市场图与 README 用图（含 docs/social-preview.png 首图；4 张历史原图 assets/screenshot-v040-*.png 只留仓库，不随 npm 包发布）、README/LICENSE；设计稿/调研/内部计划不随 npm 包发布。

## 4. 一次运行与安全边界
1. 手动/定时/Routine 触发 → Runner 构建上下文：角色、目标（progress/nextStep）、记忆、工具白名单/副作用、预算；dry-run 默认。
2. 工具调用统一过策略门：allowedTools 白名单优先；bot_*/routine_* 自管理默认防递归；external 默认拦截；CUA 固定 external、需 allowComputerUse 且 allowedTools 含 cua，仅用户在场手动真实运行；真正执行走 v0.4.1 起的宿主受管可见会话（受限 preset `dsh-bot-cua-v1`，只暴露 `cua_run_code`），定时/Routine/无人值守/dry-run 永不触发。D1 使 Routine 显式步骤与模型工具循环共用同一策略门。
3. dry-run 不执行真实工具：无副作用只读可跑；write/edit 生成 diff 预览；bounce/external 拦截；bash/pwsh 不假装效果；CUA 永不调用。
4. 真实运行：工作区前后快照、预算熔断（运行前+运行中增量）、运行后 usage/cost 三态（exact/free/unknown；unknown 不显示 ¥0）。
5. 目标评估：模型结构化评估 achieved/hasNewSituation/needsHuman/note/nextStep；standing 只增轮次；提醒类 awaiting_review 不阻塞巡检；真 blocked 暂停。confirmed 后归档并生成接续候选。
6. 可观察：全量 RunRecord、运行详情（参数/结果预览、目标评估、fallback/演习预览等）、通知策略（系统通知/仅异常/quietHours/每日简报 09:00 客户端轮询一次）。通知依赖 GUI 轮询与本地调度，桌面关闭/休眠会停或错过；不是云 SLA。
7. CUA 现状（重要）：普通 runner/定时/dry-run 一律拒绝；手动 CUA 由 `CuaCoordinator` 通过宿主公开的 `agentPresets` / `sessionController` 创建可见受管会话，审批卡由宿主会话弹出，用户允许后才操作桌面；专用 preset 只暴露 `cua_run_code`。v0.4.2 起进程异常退出后由活跃标记补记 `failed(CUA_INTERRUPTED)`，不恢复会话、不重试。运行记录只存脱敏摘要（不存截图/键盘输入/密码），工作区快照不能回滚真实桌面操作。
8. 运行记录删除（v0.4.2）：`POST /_dsh-bot/runs/delete` 要求 `{botId, runId, confirm:true}`，只删该 Bot 对应历史记录文件；不删快照/记忆/目标/Routine；已记录花费与简报统计随记录自然重算（供应商账单不变）。

## 5. 客户端（src/client/parts/ 拼接为 bundle.js，再构建 lib/client.js）
- 00-head、10-tokens（宿主设计令牌）、20-icons、30-style（控制台样式，KPI 独立圆角卡等）、40-report（状态上报）、50-entry（挂载/入口）。
- 60-forms（通用目标/驳回等表单；一次性目标不显示周期）、70-runmodal（运行详情、工具 args/结果预览、演习 diff、fallback 标记）、80-sidebar-icon、85-dockbar（输入框快捷条）。
- 90-console（概览/Bot 详情/记忆/快照/运行历史/每日简报/设置/诊断/新建或导入模态调用；运行记录行尾删除入口与行内确认；v0.4.2）、92-console-v04（新建 Bot 融合窗、导入配方三步窗、高级配置、CUA 状态卡等）、95-register（侧边栏/设置页注册、通知轮询、dailyBrief）。
- 构建 dev/concat-parts.mjs → src/client/bundle.js → tsdown/lib/client.js；verify-client 钉住 IIFE 幂等/重复注册/令牌/旧 dock 不回归/关键能力标记；verify-v04ui 假 React 树断言（含 v0.4.2 删除入口/确认态/单 chevron 断言）；e2e 脚本 demo-goal-cycle/cadence/model-binding。
- **v0.4.2 浮层主题色岛**：`overlayThemeVars()`（70-runmodal.js）按 `body[data-ds-dark-theme]` 选深浅两套不透明色板，以内联 CSS 变量挂在运行详情/记忆/快照/通用确认/导入配方/新建 Bot 等 `role="dialog"` 内层，穿透 Wallpaper Engine 玻璃皮肤对 body 令牌的重声明；30-style.js 同名 CSS 色岛作为 toast/无角色浮层兜底；两者由 `test/unit/glass-theme.test.ts` 逐键校验一致与对比度。主面板普通卡片不整体换肤。
- **运行记录删除 UI（v0.4.2）**：详情弹窗页脚「删除这条记录」→ 页脚内两行确认区（`role="alertdialog"`，默认焦点取消，Esc 先取消确认再关闭，危险按钮用 `--dsh-bot-danger-bg/fg` 实色高对比）；列表行尾垃圾桶 `.c-row-btn.c-del`（28px 独立命中区、hover/focus 强调）→ 行内「确认删除/取消」；成功后刷新列表/总数/费用，末页最后一条自动回退，`deleted:false` 视为已不存在。

## 6. 当前关键限制与设计原则
- 本地优先：DSH 关闭/休眠停调度/通知；单实例共享 home 未强锁；不提供云托管或公共云电脑。
- CUA：工作区快照不能回滚外部应用；默认关、仅手动；不能把宿主授权绕过；不做定时/无人值守/多 Bot 并行；异常退出只补记失败、不重试。
- 可靠性：模型抽风同模型重试一次；运行前兜底仅渠道不可用；运行中 modelFallback（issue #9）在 INTERNAL/EMPTY_OUTPUT 同模型重试失败后只切备用模型一次，主备分别计费后合并。
- 文档及发布：面向用户用「怎么开始/为什么不行/怎么停」，实现细节放工程文档；竞品事实带核验日与来源，过期 mock/旧计划不进工作树/安装包。

## 7. 相关文档
[ROADMAP](./ROADMAP.md) · [BACKLOG](./BACKLOG.md) · [RELEASES](./RELEASES.md) · [PLAN v0.4.2](./PLAN-v0.4.2.md) · [PLAN v0.4.1](./PLAN-v0.4.1.md) · [市场调研 2026-12-20](./research/2026-12-20-automation-agent-landscape.md) · [POSITIONING](./POSITIONING.md) · [HOST-CONTRACT](./HOST-CONTRACT.md) · [TOOLS](./TOOLS.md) · [LESSONS](./LESSONS.md)
