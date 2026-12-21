# 自动化 Agent / 常驻 Bot 市场调研（截至 2026-12-20）

> 调研与证据采集：2026-12-20（Asia/Singapore）。范围：Anthropic Claude、OpenAI ChatGPT、xAI Grok 与主要国产厂商中与「常驻/后台、定时任务、电脑或浏览器执行、记忆、审批」相关的产品。
>
> 方法：以官方帮助中心、官方产品文档、官方新闻稿为主；少量仅从搜索索引可见的 JS 页明确标注。**这是产品能力快照，不是独立实测或跑分；厂商自述不等于经我们复现。** 价格、套餐额度、地区灰度变化很快，未逐项核实的不写成定论。

## 1. 一页结论

1. **「常驻/定时 + 会操作电脑或浏览器」已经是 2026 年主流厂商的正式产品面，不再是空概念。** Claude Cowork 有多种调度与云端会话；OpenAI 有 ChatGPT Work 的 Scheduled tasks 与独立 always-on 的 dot；Grok Bot 有 routine（时间/事件）、共享云电脑与 Auto Review；国内 TRAE 轻量版、千问、Marvis/WorkBuddy、Kimi Work、AutoClaw、MiniMax Code、小艺 Work 等都覆盖其中若干项。
2. **欧美头部普遍走云端常驻**：Claude Cowork 新任务在 Pro/Max/Ultra 上默认云端，Grok Bot 直接在持久云电脑，OpenAI dot 有自己的云电脑。它们能做到「合上笔记本继续跑」；代价是登录态、文件与凭据在云端的边界。dsh-bot 的本地数据、人民币成本上限、工作区可回滚仍是差异化，但不能自称唯一「会自己干活」的产品。
3. **安全正从「每步都问」走向分层**：Grok 的 Auto Review（第二模型先筛）是默认；AutoClaw 也有默认/自动审核/完全访问三档；Kimi Work 三档；Claude 用逐应用授权与会话期限；MiniMax Code 把电脑操控限制在本地交互对话并要求遇到登录/验证码接管。**dsh-bot v0.4.1 必须把「用户看得懂的状态 + 可见会话 + 可停止 + 审批卡可达」做出来，Gate 0 这个词只适合内部工程记录。**
4. **本地常驻的诚实边界是行业共同难题**：Kimi Work、腾讯 WorkBuddy、MiniMax Code 的官方文档都写明本地定时依赖电脑开机/不休眠/客户端运行；Kimi FAQ 明确错过的触发不补跑。dsh-bot 已有「桌面休眠/错过只补最后一次」的限制说明，不应弱化，反而要把它做成可见状态。
5. **产品名字和存续波动很大**：2026 年内扣子→TRAE 轻量版、MiniMax Agent→Mavis→MiniMax Code、百度文心智能体平台已公告 2026-12-31 停服、小艺帮帮忙不再向 HarmonyOS 7.0 新机型提供。任何对外竞品文案必须写核验日期，不沿用旧名字。
6. **对 dsh-bot 的路线含义**：v0.4.1 先把「手动 CUA 真正跑通」并补 issue #9 模型运行中兜底；v0.5.x 再做渠道/触发器/移动审批等。不要在 CUA 还跑不通时追加大而全的云端能力或宣称「全自动操作任意 App」。

## 2. 欧美三家

### 2.1 Anthropic — Claude Cowork / Claude Code / Claude in Chrome

| 维度 | 截至 2026-12-20 的官方口径 |
|---|---|
| 产品形态 | Claude Cowork 在 Desktop（macOS/Windows/Linux beta）、Web、Mobile、Claude in Chrome 侧栏可用；2026 年新体验逐步把 Chat 与 Cowork 合并。付费计划 Pro/Max/Ultra/Team/Enterprise；部分 Web/Mobile/Team/Enterprise 有灰度或管理员开关。另有 **Claude Code 云 Scheduled tasks（原 Routines）**，Pro/Max/Ultra/Team/Enterprise 可用，2026-12-16 文档仍标研究预览，可按计划、API 调用或 GitHub 事件运行，合笔记本仍继续。 |
| 定时/后台 | Scheduled tasks 对所有付费计划可用；可按小时、天、周、工作日或手动。每个任务作为独立 Cowork session，结果在 Scheduled 里回看。官方文档明确：**定时任务远程运行，即使电脑睡眠或桌面 App 关闭也按节奏跑**；Pro/Max/Ultra 和开启云端 Cowork 的组织，桌面创建的计划任务自动迁到云端。 |
| 本地 vs 云端 | 2026-10-06 起 Pro/Max/Ultra 的新 Cowork 任务在云端；移除了「Only on your computer」选项。需要只在本机的任务，官方指向 Claude Code desktop。桌面连接文件夹的安全边界：云端会话只在桌面 App 打开时通过桌面访问本地文件夹。 |
| 电脑/浏览器 | Cowork 可用连接器、内置浏览器或 Chrome、Computer use。Computer use 在 Desktop（macOS/Windows）的 Cowork 与 Claude Code 对 Pro/Max/Ultra 可用；Team/Enterprise beta 需管理员启用。策略是优先 Connectors，其次 Browser，最后才屏幕操作。 |
| 权限/停止 | 首次用某应用要批准；同一会话可继续用，授权结束后（2 小时无使用或最多 24 小时）失效；可随时 Stop。默认部分浏览器/交易类只能看不能点击，终端/编辑器可点击滚动但不能输入；某些应用默认禁止。官方明确：**计算机操作不受已连接文件夹限制，Cowork 的删除保护不覆盖 computer use。** |
| 对本项目启示 | ①「能停止+按应用授权」是成熟产品的明确要求；②它承认云端与本地能力不同，dsh-bot 的本地优先是合理定位；③其审批卡与可视会话值得学习，而不是自造 Gate 0 术语。 |

官方来源（均访问 2026-12-20）：
- [Use Claude Cowork on web, desktop, and mobile](https://support.claude.com/en/articles/15520349)（页面标注 Updated over a week ago）
- [Automate work with scheduled tasks（Claude Code 云，原 Routines）](https://code.claude.com/docs/en/routines)（dateModified 2026-12-16；研究预览；计划/API/GitHub 触发）
- [Schedule recurring tasks in Claude Cowork](https://support.claude.com/en/articles/13854387-schedule-recurring-tasks-in-claude-cowork)（Updated this week；2026-10-06 云端迁移、远程运行、每任务独立 session、审批工具可能等待）
- [Let Claude use your computer in Cowork](https://support.claude.com/en/articles/14128542)（Updated this week；逐应用授权、会话最长 24h、删除保护不覆盖）

### 2.2 OpenAI — ChatGPT Work（含 Scheduled tasks）与 dot

| 产品/能力 | 截至 2026-12-20 的官方口径 |
|---|---|
| ChatGPT Work | OpenAI 2026-07-08/09 产品文章：跨应用与文件采取行动的 agent，必要时持续项目数小时；与普通对话不同，可把目标变成可用成果。官方帮助的 Scheduled 页面称 ChatGPT 可运行一次性/重复任务、监控变化并响应受支持事件。 |
| 定时与事件 | 定时任务由 Scheduled 管理；事件触发可在 Work 响应 Gmail 新消息/发件人/主题、Slack 新频道消息（需在某频道 @ChatGPT）、GitHub 支持的 PR 动态。事件触发对 Plus/Pro/Business/Enterprise/Edu 等符合条件用户开放，Free/Go 不可创建；管理员可关闭。任务上限随计划不同（官方页面写明 Free/Go 3、Plus 5、Business/Edu 10、Pro/Enterprise 15）；免费用户只能一次性或每天最多一次，付费计划可每小时级、指定时间可能前后浮动几分钟。 |
| 审批/控制 | 帮助页明确：需要批准的动作可能暂停任务；任务不响应时到 Scheduled 查 paused/pending approval 与连接是否有效。连接器用已批准工具与工作区连接，在云端按计划/触发器运行。Scheduled 任务使用计划额度或工作区 credits，即使不产出更新也会在后台消耗模型用量。 |
| dot | OpenAI 2026-09-29 发布、2026-12-20 帮助页仍更新的 always-on agent：在 ChatGPT 中给目标、分享背景，它在对话间隙继续推进；有**自己的云电脑、浏览器和已连接应用**，用户可随时打开云电脑检查；主动研究（proactive research）只用只读工具，不能发消息、改应用、控制浏览器/电脑；从 ChatGPT memory 获取背景，并逐渐学习工作方式；可在活动视图看后台工作并调整方向；发布时先向合资格市场 Pro、Business Premium、Enterprise 推送，Pro/Business Premium 含首个 dot；当前帮助页（2026-12-20 访问）列 Pro、Plus、合资格 Business/Enterprise/Edu/Healthcare，每位成员一个个人 dot，仍逐步 rollout。 |
| 其他相邻线 | Workspace Agents（2026-04-21，Enterprise/Edu 等）由云端 Codex 驱动，有专属工作区、文件/代码/工具/记忆，可按计划或部署在 Slack 处理请求；与面向个人的 dot、ChatGPT Work 是不同产品线，不应混称。 |
| 对本项目启示 | ①触发器从 cron 扩到事件是明确趋势；②审批会让自动任务暂停，需要清楚的待处理入口；③即使产出很少，后台调度也计费，dsh-bot 预算/费用说明方向正确；④dot 证明「主动研究必须只读」是可解释的边界设计。 |

官方来源（访问 2026-12-20）：
- [ChatGPT 现已成为你攻坚克难的得力伙伴（ChatGPT Work）](https://openai.com/zh-Hans-CN/index/chatgpt-for-your-most-ambitious-work/)（OpenAI 2026-07-09 产品文章）
- [Scheduled tasks in ChatGPT](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt)（帮助页 Updated 8 days ago；事件触发、审批暂停、计划额度、任务上限）
- [Creating and managing team tasks in ChatGPT](https://help.openai.com/en/articles/20001540-creating-and-managing-team-tasks-in-chatgpt)（Updated 13 days ago；云端、已批准连接）
- [Introducing dots](https://openai.com/index/introducing-dots/)（2026-09-29）
- [Getting started with your dot](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)（帮助页近期更新）
- [Introducing workspace agents in ChatGPT](https://openai.com/index/introducing-workspace-agents-in-chatgpt)（2026-04-21）
- [Agentic tools in ChatGPT](https://help.openai.com/en/articles/11752874-chatgpt-agent)（Updated 19 hours ago；明确 ChatGPT agent mode is no longer available，当前由 ChatGPT Work 承接）
- [dots privacy, security, and safety FAQs](https://help.openai.com/en/articles/20001529-dots-privacy-security-and-safety-faqs)（Updated 3 days ago；敏感操作接管、审批边界）

**口径注意**：旧资料里「Operator 独立产品 → ChatGPT agent」已是历史，官方当前帮助明确 **agent mode no longer available**，当前写 **ChatGPT Work**；OpenAI 个人常驻线应写 **dot**（产品文章标题用复数 dots，正文与帮助中心称 dot）；ChatGPT Work 是 agent 工作产品线，不要与 dot 或 Workspace Agents 合并成同一功能。

### 2.3 xAI — Grok Bot（云电脑常驻 + skills / routines + Auto Review）

| 维度 | 截至 2026-12-20 的官方文档 |
|---|---|
| 发布与形态 | xAI 2026-08-11 官方发布 Introducing Grok Bot（部分索引标 08-10 UTC）；当前文档称其为 proactive AI teammate。桌面应用 macOS/Windows/Linux，另有移动、Slack、Microsoft Teams、X 等入口。发布时在优先市场逐步 beta；当前文档未标 GA 切换日。 |
| 云电脑 | 每账号的 Bots 共享一台持久云电脑：浏览器、命令行、文件系统；work continues while laptop closed；cookie/登录/文件/CLI 凭据共享；每个 Bot 有自己的屏幕，可多个 Bot 并行用浏览器/桌面工具，但**一个 Bot 同一时间只做一个 computer-use task**；屏幕不是安全隔离边界。 |
| 计划/触发 | Routine 告诉一个 Bot 何时运行 workflow：按计划或应用事件。官方 Skills and routines 页面：routines 在云端运行即使 laptop closed；支持时区设置、自动检测本机时区；新 routine 到下一个计划时间才跑（不立即触发），Test 是真实工作。事件触发覆盖 Slack、GitHub、Teams、Linear、Sentry、PagerDuty、Bot 邮箱、Gmail、Webhook POST、监视应用/网页等。 |
| 学习/复用 | Skills 是可复用指令；可 Teach a task 演示一次浏览器工作流，最多录制 10 分钟可见交互、不录麦克风，生成的是草稿需要测试；routines+skills 可共享给团队（有权限限制）。 |
| 审批/安全 | Auto Review 默认开启，是独立第二模型，在 shell 命令、connector、computer use、修改 routines、启动子代理前检查：自动放行/请用户批准/拒绝。审批卡展示动作与输入，Allow once/Always allow/Deny；Ask first/Allow automatically 自定义规则，最多各 20 条。后台工作（routine、来信等）的卡 **30 分钟后过期**；审批只控制尚未执行的动作，**不会撤销已完成工作**。默认本地电脑执行需要批准（每次/总是/从不），管理员可禁止。 |
| 权限/凭据 | 云电脑内可持久网页登录；更高安全使用 Vault/Secure Form；验证码/SSO/Passkey/设备审批时让用户接管该步。文档也提醒：不要放不能给其他 Bot 用的凭据，因为同账号 Bots 共享电脑。 |
| 限额与计费 | 官方 Routine triggers 文档：每 Bot 50 routines、每 routine 保留最近 20 条运行记录、定时最小间隔 5 分钟、每 routine 最多 8 triggers、全账号所有 routine 合计 300 runs/小时、单 routine 200/小时；超限失败且不重试。发布时称 Bot usage 独立，当前文档为与 Grok/Grok Build 共用 X Subscription 的每周池；精确迁移日未核实。 |
| 对本项目启示 | ①竞品已把「第二模型自动审核 + 人工卡 + 过期 + 不撤销提示」做成产品；dsh-bot 的「收得回」需明确仅工作区快照，不能把 CUA 说成可回滚。②多 Bot 同桌面/同账号凭据是安全问题，dsh-bot 手动一次只允许一个 CUA、显示锁持有者与接管/停止是正确方向。③Grok 的「按计划或事件」和技能演示值得后续借鉴，但 v0.4.1 不要同时扩到事件/手机远控。 |

官方来源（访问 2026-12-20）：
- [Grok Bot — overview](https://docs.grok.com/grok-bot/overview)
- [Get started](https://docs.grok.com/grok-bot/get-started)（安装、计划/分享、订阅口径）
- [Grok Bot 发布稿（grok.com，2026-08-11）](https://grok.com/news/introducing-grok-bot)（搜索索引摘要）
- [Routine triggers](https://docs.grok.com/grok-bot/routine-triggers.md)（触发范围与限额）
- [Use the computer and apps](https://docs.grok.com/grok-bot/computer-and-apps.md)（共享云电脑、并行/单 Bot 限制、接管、Apps）
- [Skills and routines](https://docs.grok.com/grok-bot/skills-routines-and-automations)（索引日期 2026-11-30；云运行、schedule/event、Teach、Test）
- [Approvals, security, and privacy](https://docs.grok.com/grok-bot/approvals-security-and-privacy)（索引日期 2026-12-14；Auto Review、允许/拒绝、30 分钟过期）
- [Automations in Grok（xAI 新闻 2026-07-16）](https://x.ai/news/grok-automations)（搜索索引摘要；Grok Build/开发者自动化与 Grok Bot routine 是不同产品线，不混称）

## 3. 国产厂商与产品（2026-12-20 名称校正版）

> 中国产品更名/停服频繁。下表以 12-20 官方/官方商店可见为准；「官方自述」不当作独立实测。详细原文与日期见 §6 来源。

| 厂商 / 当前名称 | 自动化与执行 | 记忆/权限/关键边界 |
|---|---|---|
| **字节跳动｜TRAE 轻量版**（原扣子/扣子空间；2026-12-11 品牌升级） | 官方日程含定时任务（类似 cron）与 **Heartbeat 周期自检**；云电脑托管 Agent 不依赖本地在线；本地 Agent 可授权访问本地文件/终端等；手机可遥控本地电脑。 | 只有「扣子 Agent」支持在线可视化日程；日程任务也耗 Token/积分，可暂停/终止；企业有访问控制；不同 Agent 授权能力不同。原 coze.cn→lite.trae.cn 过渡到 2027-01-07。 |
| **百度** | **文心智能体平台已公告 2026-12-31 0 点停止运营**（截至 12-20 尚未到期），旧智能体/插件/工作流/知识库需备份迁移；媒体称能力并入数字人平台百度一镜，但迁移细则未核实。**秒哒**仍活跃：生成应用可配定时任务（日/周/月，2026-07-15 V3.5 起），属应用生成平台不是桌面 Agent。**DuMate** 官方文档（2026-10 更新）是桌面级办公 Agent，有定时任务列表及执行结果，可选云端或连接桌面工作区执行（本地任务需电脑在线）。心响本次未核实，不列能力。 | 不要把将停服的文心平台当现行核心能力；一镜迁移保留哪些自动化未知。DuMate 为官方产品文档但审批/记忆细节本次未展开。 |
| **阿里｜千问 App（Qwen App）/ 千问Go；阿里云无影 AgentBay** | 千问 App 2026-01-15 官方新闻稿：Agent 能力中国公测，打通淘宝/闪购/支付宝/飞猪/高德，对话内完成任务，任务助理邀测；2026-12 官方投放页（索引快照）宣称本地文件、跨应用协同、定时任务到点交付、Qwen4。**千问Go** 2026-11 第三方实测有云手机/云电脑/本地电脑，云端可实时接管，属灰度资格。**AgentBay** 对企业/开发者提供云电脑/云手机/浏览器/代码空间 Session（SDK/MCP），有沙箱隔离与网络/进程白名单，按资源/Credits 计费。 | 千问官方称支付需用户明确确认；千问Go实测云电脑部分 App 仍需重新扫码，体验并非全自动无感。千问官方广告效果、正式全量范围与价格未独立确认。AgentBay 是基础设施不是个人桌面 Bot。 |
| **腾讯｜Marvis（马维斯）/ WorkBuddy / 元宝/ima** | Marvis 为官方 App Store 在架桌面/手机常驻个人 Agent（索引更新 2026-11-30）：PM 派发给文件/系统运维/应用操作/网络搜索子 Agent；手机远程看电脑屏幕、取文件、关残留程序；云电脑；内置定时任务（每日资讯、周报）。**WorkBuddy** 官方《自动化》文档：单次/每天/周/两周/月/年/每 N 小时；可配工作空间、提示词、模型技能、专家/连接器、有效期、权限；本地自动化需开机未休眠且客户端运行；测试运行真实执行。 | Marvis 权限矩阵/价格细节未核实（App Store 自述与媒体口径）。WorkBuddy 默认权限部分操作等待确认、完全访问可能不逐步确认；使用外部服务需先连接授权。元宝已上线 Agent（官方 2026-07 称可交付 Office 文件；当时称全部免费，当前额度未核实）。 |
| **月之暗面｜Kimi Work（桌面）/ Kimi Claw** | Kimi Work macOS/Windows：官方介绍（2026-12 更新）可后台定时（每天/周/月/一次）、读写本地文件、运行命令、配合 Kimi 浏览器扩展点击滚动提取，挂载文件夹写回，Goal 模式。Kimi Claw 为云端 OpenClaw（帮助/综述：跨会话持久记忆、可手机/IM 在线）。 | Kimi Work 三档权限：默认敏感前问、手动允许全问、全部全自动（官方警告误删/损坏/系统配置风险）；本地定时要求应用开启，休眠/关机/关应用错过不补跑。Kimi Claw 细节来自帮助/综述未压测。 |
| **智谱｜AutoClaw（澳龙）/ AutoGLM** | AutoClaw 官方文档：本地 OpenClaw 桌面应用，接入飞书等 IM、50+ 预制 Skills、Goal 模式多轮循环、多 Agent 独立人设/工作区/记忆；三种运行方式（默认、自动审核、完全访问）；独立定时任务；手机扫码远程看进度并处理确认。AutoGLM App 仍上架免费（云手机/云电脑），但 2026-07 后活跃度不确定。 | AutoClaw 官方博客（2026-12-07）：自动审核由审核模型判断高危，拿不准再问人；完全访问仅灾难级阻断。更细审计/数据留存未核实；价格/积分未核实。「首个」等是厂商措辞。 |
| **MiniMax｜MiniMax Code**（原 MiniMax Agent → Mavis，官方提交确认现名 Code） | 桌面端 macOS/Windows；Coding/Work 双模式、内置浏览器+Chrome 扩展、电脑操控（鼠标点击输入读屏）、定时任务按计划回写会话、远程控制/IM 手机看进度补要求批权限。 | 官方文档：**电脑操控默认只对本地交互对话启用，不作用于定时任务/子任务/IM/SSH/云对话**；后台桌面依赖 Windows 远程桌面且家庭版不支持；macOS 需屏幕录制+辅助功能；遇登录/扫码/验证码/密码停下来人工接管；同一时刻仅一个会话控制电脑；停止条可终止并释放控制。定时任务依赖桌面运行环境、休眠/未运行可能不执行。 |
| **科大讯飞｜讯飞星帆 WinWork** | 2026-10-22 发布企业数字员工平台；内部版文档（最新 2026-12-17）见：定时任务适配专家团、本地 Agent 浏览器操控、AI Connection 录屏带教、流程人工审核节点、企业知识库、7×24 流程专家团群。 | **文档站是「讯飞内部版」需公司域账号**，不能等同对外商用版能力/价格；新华网发布稿强调关键判断与授权由人工确认。 |
| **华为｜小艺 Work / 小艺帮帮忙** | 小艺 Work 官方页（索引快照）：自主拆解、进度可见、关键节点审核、云电脑+本地电脑、手机远程下发/查看/验收、持续运行并同步结果，支持连多台电脑；官方笔记本页称需 HarmonyOS 7+。小艺帮帮忙是探索性应用操控 Agent（购物/订票/下载等，可教学专属技能、默认后台）；官方支持页明确**不再向 HarmonyOS 7.0 新机型提供**，老设备继续、升级后个人技能与定时计划仍保留；计划任务不支持锁屏自动执行，部分 App 因平台政策无法自动化。 | 小艺 Work 属付费/积分生态（媒体/官方会员页），具体耗点与覆盖未完全核实；小艺官方提醒关键节点审核；「小艺帮帮忙」不能写成全量可用或小艺整体下线。 |

其他提及但不作主结论：元宝/ima 同属腾讯生态，官方 2026-07-06 称元宝上线 Agent、可交付 Office，当时称全部免费，当前额度未核实；小艺自动任务支持时间/地点/系统事件触发，偏 OS 自动化规则；千问Go为灰度实测，官方广告效果不等于独立验证。

## 4. 横向对比：哪些成标配，哪些仍在分化

| 能力轴 | 市场现状（2026-12-20） | dsh-bot v0.4.0 现状 | 判断 |
|---|---|---|---|
| **常驻/周期调度** | Claude Cowork/Claude Code 云、ChatGPT Scheduled、Grok routines、TRAE 日程、Marvis/WorkBuddy/Kimi Work/AutoClaw/MiniMax/千问等均有 | 已有 cron 目标/流程/错峰/心跳；本地休眠边界已文档化 | 不稀缺；下一版不追加复杂触发，先补可靠性 |
| **可用电脑/浏览器操作** | Cowork computer use、Grok 云电脑+屏幕预览、dot 自有云电脑、TRAE 云设备、千问Go、Marvis 远程、Kimi Work 浏览器、AutoClaw/MiniMax Code 本地操控；但每家有边界/暂停点 | **仅策略与 UI，Gate 0 未通，用户实际不能用** | **v0.4.1 P0 必须转成真实手动可用**，否则会被当作空承诺 |
| **审批与接管** | Grok Auto Review+审批卡+后台30分钟过期；Claude 每应用授权/有效期/Stop；AutoClaw 自动审核+手机批；Kimi/Code 多档；MiniMax 遇验证码接管；WorkBuddy 默认问 | 有「不可回滚」提示与 allowComputerUse 纯本地开关；没有真实审批/停止链路 | 用宿主审批卡+可见会话+停止按钮+普通语言；不要自造不工作的授权层 |
| **记忆** | Cowork memory 开关、Grok preferences/files、dot 从 ChatGPT memory 起步、AutoClaw 每 Agent 隔离、dsh-bot 已有语义/情景 | 语义+情景只读浏览，人工可编辑；工具有 bot_memory_add | 保持本地且可审计；未来做「学到了什么/为何记住」；不盲追自动自进化 |
| **触发器** | ChatGPT 事件触发（Gmail/Slack/GitHub）、Grok routines 多种事件、TRAE heartbeat、华为自动任务 | 仅 cron+手动（routine 以 cron/manual 为主） | v0.5+ 再评估文件/邮件/webhook；先有队列/去重/预算，不在 0.4.1 扩 |
| **云端 vs 本地** | 欧美多为云端常驻；国产既有云手机/电脑也有本地桌面；本地产品承认休眠/离线/权限问题 | 本地 DSH，数据不出机；休眠/通知依赖 GUI 的边界已知 | 本地优先+CNY+可回滚是差异化，不跟风做公共云电脑；把本地限制改成可操作提示 |
| **移动/跨端** | Grok mobile/Slack/Teams/X；dot/Work/Cowork mobile；Marvis 手机远控；AutoClaw 手机扫码；MiniMax remote/IM；小艺Work 手机 | 无独立手机/IM 入口，通知依赖桌面 GUI | 重要但非 v0.4.1 范围；v0.5.x 可研究「只读状态/审批/停止」安全入口，不先做远程全控制 |
| **成本与配额** | ChatGPT 活跃任务上限/计划额度、TRAE 积分、Claude 付费订阅、Grok/X 订阅计划、AgentBay 按 credits、小艺积分 | 人民币预算上限、dry-run 也计费提示、未知价三态 | 已有特色；v0.4.1 模型兜底时须保持成本合并准确，不把 fallback 隐藏成免费 |
| **分享/技能复用** | Grok skills+Teach（演示录制）、Claude Skills/Plugins、TRAE 模板、dsh-bot .botpack 配方 | A4 配方导入导出/预填；不含 CUA 授权 | 方向正确；以后可做导入版本字段，不在 v0.4.1 扩 |

## 5. 对 dsh-bot 后续版本的直接建议

### v0.4.1（必须现在做）
- **把 CUA 从「Gate 0 名词」变成用户旅程**：可用状态用普通中文；按真实缺项给一个动作；手动点「用电脑操作执行」→ 预检 → 用户确认 → 打开可见的宿主受管会话 → 在会话里出现宿主审批卡（应用授权/系统输入）→ 可停止 → 记录脱敏结果。不可用时绝不让用户点进死路。
- **不要重复造审批 UI**：宿主 DSH 0.3.0-rc.4 的 dsh-cua 文档已有应用/系统输入审批、超时、逐应用会话许可；插件应把宿主会话/审批卡带到用户面前并正确映射拒绝/超时/取消，而不是在本地设置里再放一个无效开关。实施前先做 Host Spike 验证插件能拿到真实会话（见 PLAN-v0.4.1）。
- **保持安全边界**：默认关闭；只有手动真实运行；dry-run 永不调；目标轮/定时/Routine 自动轮仍拒绝；快照不能回滚 CUA；不自动重试授权拒绝/超时/停止；一次只允许一个 CUA 桌面任务。
- **把 issue #9 纳入同版可靠性线**：运行前兜底只能处理渠道不可用；INTERNAL/EMPTY_OUTPUT 同模型重试后换备用模型一次并标注；未配置完全向后兼容。对用户说「主渠道抽风时备用模型接着跑」而不是只写错误码。

### v0.5.0（完成 v0.4.1 真机证据后）
- 主题建议从单纯「渠道自由」升级为 **「可靠值守」**：多渠道矩阵/模型选择器/模型绑定持久化 + 失败恢复可见排练；在 issue #9 的单备用路由之后，再评估按任务/错误类型的多级路由。
- 参考竞品：为每个任务/会话提供「正在等谁/为什么停/下一步」统一状态；考虑把失败/待审批入口放得更显眼；通知仍受宿主能力限制，不先承诺手机推送。
- 可评估「只读主动研究 + 草稿」：像 dot/Grok 一样在空闲先只读巡检、产出草稿不直接执行；复用 dry-run/预算，不新增无审计权限。

### v0.5.x / v0.6.x（候选，未承诺）
- 触发器扩展（文件变化、webhook、邮件到达）须先有幂等、去重、限流、预算；不要为追竞品加事件后让用户被重复通知。
- 自动审核/审批分级可做研究项（第二模型先筛高危），但 dsh-bot 没有宿主级策略引擎，先做「每步问/会话内白名单」透明规则，不夸称自动审核已实现。
- 记忆可解释/可导出、渠道能力矩阵、成本预算与本地运行限制可见性优先于「多 Bot 团队协作」。
- 明确不做（当前）：公共云电脑/跨账号共享电脑、无人值守全桌面代操（尤其支付/银行/微信等敏感 App 自动点击）、自建手机远控客户端、全套聊天前端。微信类自动化先解决手动、可见、审批、停止与平台规则，再另议定时。

## 6. 国产主证据索引（便于复核）

| 编号 | 来源与日期 | URL |
|---|---|---|
| CN-1 | 扣子官方《扣子品牌升级为 TRAE 轻量版》，生效 2026-12-11，访问 12-20 | https://docs.coze.cn/coze-brand-upgrade-for-personal |
| CN-2 | TRAE 轻量版官方 FAQ（载 3.0/品牌；访问 12-20） | https://docs.coze.cn/cozespace_coze_app_faq.md |
| CN-3 | TRAE 轻量版官方《日程》（cron+Heartbeat；访问 12-20） | https://docs.coze.cn/cozespace_job.md |
| CN-4 | 百度 agents 官网《文心智能体平台停服公告》；腾讯新闻转消费日报 2026-12-17 | https://agents.baidu.com/center ｜ https://news.qq.com/rain/a/20261217A08RAS00 |
| CN-5 | 阿里巴巴集团官方 2026-01-15 Qwen App 新闻稿 | https://www.alibabagroup.com/en-US/document-1948497434959151104 |
| CN-6 | 千问官方投放页（索引快照 2026-12-12） | https://b.qianwen.com/apps/qkhomepage_twofoufeb/routes/l5Utxkrh6 |
| CN-7 | 智东西实测千问Go（网易转载，2026-11-03） | https://www.163.com/dy/article/LAR0DTE7051180F7.html |
| CN-8 | 阿里云帮助中心《什么是无影AgentBay》索引更新 2026-11-15 | https://help.aliyun.com/zh/agentbay/product-overview/what-is-eds-agentbay |
| CN-9 | 腾讯 Marvis App Store 中国区官方商品页（索引更新 2026-11-30） | https://apps.apple.com/cn/app/id6776078618 |
| CN-10 | 腾讯 WorkBuddy 官方文档《自动化》（访问 12-20） | https://www.workbuddy.ai/docs/zh/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Automation |
| CN-11 | Kimi 官方资源《Kimi Work：你的桌面本地 AI agent》（dateModified 2026-12-09） | https://www.kimi.com/zh-cn/resources/kimi-work-introduction |
| CN-12 | Kimi Work 官方 FAQ（索引更新 2026-11-12） | https://www.kimi.com/help/kimi-work/kimi-work-faq |
| CN-13 | 智谱 AutoClaw 官方《什么是 AutoClaw？》（访问 12-20） | https://autoclaw.zhipuai.cn/docs/getting-started/what-is-autoclaw/ |
| CN-14 | AutoClaw 官方博客 2026-12-07《GLM-5.4 长任务指南》 | https://autoclaw.zhipuai.cn/blog/news/glm-5-4-long-tasks-autoclaw/ |
| CN-15 | MiniMax 官方 Hugging Face 更名提交（索引 2026-10-26）；官方博客 2026-05-27 | https://huggingface.co/MiniMaxAI/MiniMax-M3.1-Flash/commit/17ef0100b0f07f9659865faa4a54196b2c27da3e ｜ https://www.minimax.cn/blog/minimax-agent-team-long-running-1779893521 |
| CN-16 | MiniMax Code 官方文档 welcome/computer-use/schedules/permissions（索引更新 2026-12-16；更新日志至 12-11） | https://code.minimax.cn/docs/code/welcome.md ｜ https://code.minimax.cn/docs/code/desktop/computer-use.md ｜ https://code.minimax.cn/docs/code/automation/schedules.md ｜ https://code.minimax.cn/docs/code/workflows/permissions.md |
| CN-17 | 讯飞 WinWork 官方文档中心（站内标内部版；最新 V1.1.37 2026-12-17） | https://winwork.iflytek.com/docs/support/release-notes.html |
| CN-18 | 新华网 2026-10-23《科大讯飞发布讯飞星帆WinWork》 | https://www.news.cn/info/20261023/4412204c3c1845949157614f11af93ff/c.html |
| CN-19 | 华为小艺 Work 官方页（索引快照，访问 12-20） | https://xiaoyi.huawei.com/work |
| CN-20 | 华为官方支持《小艺帮帮忙服务功能介绍》（索引更新 2026-11-16） | https://consumer.huawei.com/cn/support/content/zh-cn16073021/ |
| CN-S3 | 百度智能云秒哒更新日志（页面更新 2026-10-08） | https://cloud.baidu.com/doc/MIAODA/s/Zmm32qp8x |
| CN-S4 | 华为小艺AI会员介绍（索引更新 2026-11-16） | https://consumer.huawei.com/cn/support/content/zh-cn16124803/ |
| CN-S5 | 华为自动任务功能介绍（索引更新 2026-11-16） | https://consumer.huawei.com/cn/support/content/zh-cn16071005/ |
| CN-S6 | Kimi Help Center Introducing Kimi Agent（索引更新 2026-12-01） | https://www.kimi.com/en/help/agent/agent-overview |
| CN-S7 | 科技日报 2026-10-15 腾讯 Marvis 鸿蒙版/跨端远控 | https://www.stdaily.com/web/gdxw/2026-10/15/content_596849.html |
| CN-S8 | AutoClaw 官方公众号 2026-04-17 自进化（记忆写入需批准） | https://mp.weixin.qq.com/s/Ny_TEIIzryV16DbrUQzp8g |
| CN-S9 | C114 2026-09-24 小艺Work（媒体口径安全细节） | https://www.c114.com.cn/other/241/a1318403.html |
| CN-DuMate | 百度智能云 DuMate 官方《快速开始》更新 2026-10-19 /《使用自动化》更新 2026-10-26 | https://cloud.baidu.com/doc/Dumate/s/xmmyddwfy ｜ https://cloud.baidu.cn/doc/Dumate/s/Hmvi3am8p |

## 7. 不确定性与维护规则

- **不是实物横评**：未逐产品付费试用、未测成功率、未审计私有日志/数据留存、未比价。官方页面也可能随时更新；表中「未核实」不能写成「没有」。
- **名称要复核**：TRAE 轻量版、MiniMax Code、小艺 Work 等是 2026-12 名称；心响、AutoGLM 新功能、百度一镜迁移细节本次证据不足，不纳入硬结论。WinWork 文档为内部版不等同商用版。
- **厂商营销措辞**：如「全部免费」「无人值守」「自主完成」不等于无限额度/永不失败；以帮助文档的限制条款与实测为准。Claude Code 云任务仍是研究预览，不按 GA 承诺；Cowork 并非停用，而是并入统一 Claude 体验；OpenAI agent mode 已不再可用，当前为 ChatGPT Work；Grok Bot 与 Grok Build Automations/Workflows 是不同产品线。
- **下次更新**：建议每个 minor 发布前重跑本调研；有改名/停服/重要功能发布时更新本文件并改日期，不覆盖历史时点结论。
