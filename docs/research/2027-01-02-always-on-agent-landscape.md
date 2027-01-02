# 常驻 Agent / 个人 Bot 市场调研（截至 2027-01-02）

> 调研日：2027-01-02（Asia/Singapore）。基线：[2026-12-20 调研](./2026-12-20-automation-agent-landscape.md)（保留历史时点结论）。
> 范围：欧美 Anthropic / OpenAI / xAI，以及国产 TRAE 轻量版（原扣子）、腾讯 Marvis / WorkBuddy / 元宝 / ima、阿里千问 App / 千问Go / 无影 AgentBay、Kimi Work / Kimi Claw、智谱 AutoClaw / AutoGLM、MiniMax Code（原 Mavis）、百度 DuMate / 秒哒 / 文心智能体平台、讯飞星帆 WinWork、华为小艺 Work / 小艺帮帮忙。
> 方法：免费搜索引擎 + 官方 changelog / 帮助中心 / 官方文档 / 官方新闻稿 / 应用商店为主；媒体、社区与搜索摘要逐条标注。**这是产品能力快照，不是实测或跑分；厂商自述不等于本产品复现。** Google、Microsoft、Manus 本轮未取到可核验官方证据。

## 1. 一页结论

1. **头部已从「定时任务」升级为「主动常驻」**：Claude Duet 主动查邮件/日历；OpenAI dot 在对话间隙持续推进并可主动更新；Grok check-ins + standing instructions 定时主动汇报；国产 Marvis、千问Go、Kimi Claw 均以 7×24 在线为卖点。dsh-bot 仍以 cron 为主，是下一步最明确的能力差距。
2. **入口在合并，交互在去模式化**：Anthropic 把 Chat 与 Cowork 合并成一个 Claude 入口；OpenAI 12-14 取消 Chat/Work 标签页。用户不再关心「模式」，只关心「把我的事办完」。dsh-bot 的五页签控制台应保持「目标—运行—待处理」为主路径，不增加模式切换。
3. **多端在场成为标配**：Anthropic web/desktop/mobile/Apple Watch；OpenAI web/desktop/iOS/Android/Apple Watch + 独立邮箱 + 短信/邮件触发（部分灰度）；Grok 桌面/菜单栏/手机/手表/Slack/Teams/X；国产 Marvis 五端、千问鸿蒙电脑、小艺 Work 手表、Kimi Work 新增 HarmonyOS。dsh-bot 只有桌面 GUI，短期可做 DSH 内状态条与聚合通知，移动端需先等宿主安全通道。
4. **电脑操作继续分层放权**：Claude computer use 逐应用授权；OpenAI dot 自有云电脑 + 可选本机访问（默认关）；Grok 共享云电脑 + Auto Review + 接管；国产 MiniMax Code 四档授权、不可逆默认确认、敏感账号本人操作；WorkBuddy 仅授权目录。**dsh-bot 的差异化不是「也能操作电脑」，而是手动、可见、审批可达、可停止、诚实声明不可回滚。**
5. **技能与记忆走向可复用、可版本化、可审批**：Grok 12-18 skill 可带文件并回滚、个人 Bot 自学习保存 skills；Kimi Work 30+ 办公插件；ima 共享知识库/广场；WinWork Memory Hub + 人机确认；MiniMax Bunny 派发子任务后核查再汇报。dsh-bot 已有 .botpack 配方包，可升级为「带版本/校验/脱敏/回滚的可分享技能包」。
6. **国产厂商的竞争点是生态与入口，不是单点能力**：办公/IM 插件化、授权目录读写、多端续作、积分/配额提醒、账号权益打通（扣子→TRAE 关联后积分合并）。跨生态统一编排与细粒度可回滚在国产证据里仍稀缺，是 dsh-bot 的本地优先与可审计机会。
7. **名称/存续继续洗牌**：扣子已升级为 TRAE 轻量版；文心智能体平台自 2026-12-31 0 点停运（能力并入百度一镜）；MiniMax 现名 MiniMax Code；智谱 AutoGLM 官网现定位「超级报告助手」。对外文案必须带核验日期，不沿用旧名。

## 2. 欧美三家（2026-12-20 → 2027-01-02 增量）

### 2.1 Anthropic — Claude（原 Cowork）/ Claude Code / Claude Duet

- **入口合并**：官方帮助中心（12-18）确认 Chat 与 Cowork 合并为一个 Claude 入口，Pro/Max/Ultra 灰度，Team/Enterprise 需开启 unified，不可切回。云任务关笔记本继续；用到本机文件/应用/浏览器需 Desktop 开着；手机可看进度、答问、改方向。
- **Dispatch 退役**：12-11 结束；12-10 帮助页说明 ≥30 天内可复制到 project 或下载清单。手机入口转为 Projects（beta）与云 Cowork。
- **Claude Duet**：12-10 转出研究预览（Pro/Max/Ultra/Team），主动查邮件/日历、不等提问即接任务——主动 agent 的明确信号。
- **调度三分法**（Claude Code docs，12-28 更新）：① 云 scheduled tasks（原 routines；研究预览，Enterprise 开 unified 后 GA；支持 schedule / API 调用 / GitHub 事件，最小 1 小时）；② Desktop scheduled tasks（本机需开机，最小 1 分钟，表单 1 小时）；③ session-scoped scheduled tasks = `/loop`（会话开着、最小 1 分钟、`--resume` 恢复）。另有 Channels（MCP 把 CI/聊天/监控事件推入运行中会话，研究预览，12-29）与 `/goal`（条件驱动续跑，12-22）。
- **权限**：Auto 自动安全检查逐步成为 Pro/Max/Ultra/Team 默认，Enterprise 默认 Manual；computer use 仍按应用授权；企业可关。
- 来源：https://claude.com/changelog ｜ https://support.claude.com/en/articles/16761823-claude-cowork-and-chat-are-one-claude ｜ https://support.claude.com/en/articles/13947068-what-happened-to-dispatch-in-claude-cowork ｜ https://support.claude.com/en/articles/13854387-schedule-recurring-tasks-in-claude-cowork ｜ https://support.claude.com/en/articles/17631495-get-started-with-claude-duet ｜ https://code.claude.com/docs/en/routines ｜ /scheduled-tasks ｜ /desktop-scheduled-tasks ｜ /channels ｜ /goal（均官方，访问 01-02）

### 2.2 OpenAI — ChatGPT Work / Scheduled tasks / dots

- **12-14 Chat 与 Work 合并**：取消 Chat/Work 标签页；中档以上推理可云端创建/编辑文件并用内置浏览器操作网页；ChatGPT 与 Codex 共享用量额度；先推 Plus/Pro/Business。
- **12-02 dots 上 Plus 并全球**：Plus 全球 18+、Pro 扩 EEA/UK/瑞士、Business、Enterprise 默认启用；新增 Activity 视图；1Password 登录支持 Work 与 dots。
- **12-08 起 dot 独立邮箱 + 12-15 Email your dot 上 Plus（灰度）**：从账户邮箱发任务，可回信/主动更新；部分计划可代发起新邮件线程并读回复；auto-review 校验授权与收件人。
- **12-17 dot on Apple Watch**：iPhone 登录后手表可独立经 Wi-Fi/蜂窝收发、听写、语音呼叫；普通 ChatGPT 对话不可用。
- **12-22 dot 会议跟随**：经所有人同意用电脑音频转写会议（不参会），会中可私聊提问、承诺事项主动跟进草稿，会后给纪要与行动项；先向 Business/Enterprise macOS 灰度，企业管理员启用；默认处理后删除音频、保留逐字稿。
- **本机访问（帮助页 ≈12-31）**：可选、默认关，经桌面 App 授权 Allow access；dot 可从消息渠道访问本机文件/任务、创建 Work/Codex 任务、用本地 skills、云浏览器被挡时用本地浏览器；本地任务另列侧栏、可 Revoke。记忆从 ChatGPT memory 起步，并从已连 App 主动形成。
- **计费**：Enterprise dot 免费至 2027-01-13，01-14 起计费；委派 Work/Codex 另计；与 Codex 共享额度。
- **未核实**：媒体 MacRumors 12-18 报道的「Mac 菜单栏入口、iPhone 专属 App 连接」未在官方发布说明/帮助页确认，标未核实；「dot 会议转写」来自官方 release notes 摘要，建议以官方页面原文复核。
- 来源：https://openai.com/products/release-notes ｜ https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/ ｜ https://help.openai.com/en/articles/20001530-getting-started-with-your-dot ｜ 媒体 https://www.macrumors.com/2026/12/18/chatgpt-dots-new-iphone-mac-apple-watch-features/

### 2.3 xAI — Grok Bot / routines / skills / Auto Review

官方 changelog（grok.com/product/bot/changelog，页面 Updated 2026-12-29；01-02 访问无 2027-01 条目）：
- **12-20 Slack 深度化**：任意线程 @Bot、每人专属 Bot、Bot 间读上下文并转派、感知语音片段与编辑消息。
- **12-18 skill 可带文件并回滚**：从聊天保存 skills/notes 进 Library；Teams 频道；云 agent 可跑 Windows/macOS。
- **12-15 Apple Watch App + routines 进入 Code Mode**（工具调用代码化，更快更省 token）。
- **12-14 Outlook 邮件到达触发 routine、OneNote、发布 Web Apps、个人 Bot 自学习/保存 skills、X Premium 含 Bot 电脑+routine 周额度、新 Bot 首周工作时段每小时 check-in、站点拦截后指数退避再暂停并通知**。
- **12-11 Mac 菜单栏/快捷键 Point and Chat、购买 auto-approve 可对话开关、Auto Review 减少普通工作区文件写入审批、审计日志记录 guardrail/hook 拦截**。
- **12-10 check-ins 的 standing instructions**（报什么、跳过什么、频率、语气）；Team Bots 可分享给同组织其他 team 或全组织；后台 helper 进度更新。
- 既有基线（12-20）：共享持久云电脑、routine 定时/应用事件（Slack、GitHub、Outlook、Webhook 等）、Auto Review 第二模型 + Allow once/Always + 后台审批卡 30 分钟过期、Teach 演示录制（≤10 分钟）生成技能草稿。
- **2027-01 仅媒体（未核实）**：XCorpHub、techissuestoday 01-01 报道 Grok Bot 逐步下放至 X Plus（$8/月）。
- 来源：https://grok.com/product/bot/changelog ｜ https://docs.grok.com/grok-bot/overview ｜ 媒体 https://xcorphub.com/en/xai/grok-bot-x-plus-8-dollar-plan-rollout ｜ https://techissuestoday.com/daily-x-digest-grok-bot-plus-plan-grok-5-demos-timeline-previews

## 3. 国产厂商（2026-12-20 → 2027-01-02）

| 产品 | 最新动态（2027-01-02 核验） | 自动化/权限/边界 | 证据 |
|---|---|---|---|
| **字节 TRAE 轻量版（原扣子）** | 2026-12-11 起扣子升级为 TRAE 轻量版，网页/客户端/App 同步改名，数据与权益不变；可选关联 TRAE 账号，积分合并、套餐互通；12-20 后新功能未核实 | 原扣子能力（日程 cron、Heartbeat 周期自检，见 12-20 基线）延续；本地 Agent 授权访问文件/终端；手机可遥控本地电脑 | 官方 docs.coze.cn/coze-brand-upgrade-for-personal、/trae-lite-account-linking（+企业版公告） |
| **腾讯 Marvis** | 10-15 鸿蒙版上线，覆盖鸿蒙/安卓/iOS/Win/macOS，支持自然语言操控电脑与跨端远控电脑；12-29 上架 deepin 应用商店；隐私政策 12-09 生效（同账号多设备查看与续作、本地/效率模式） | 24 小时在线、自动拆解任务、调用系统能力；权限/审批细节未核实 | 媒体科技日报 10-15；deepin 社区；官方 privacy.qq.com |
| **腾讯 WorkBuddy** | v5.14.2（12-29，灰度）：桌面 Buddy 快捷输入与桌宠、联网/网页读取提速、直接操作本地表格并导出 JSON/CSV；12-18 社区实操可授权接入 ima 知识库并回传产物；企业版 | 自主规划、授权目录内本地文件读写、多任务并行；文档/表格/PPT/数据分析交付 | 官方 workbuddy.cn/docs/workbuddy/Overview 与 Changelog；社区 developer.cloud.tencent.com/article/2814498 |
| **腾讯元宝** | 12-25/12-29 媒体：「小元」个人助手上架 App Store 与小米/华为/vivo，支持一句话点外卖、叫车、订餐厅；12-24 搜索 Skill 开源 | 原 Agent（Office 文件交付）基线；权限/额度细节未核实 | 媒体 IT之家 12-29；腾讯新闻 12-24 |
| **腾讯 ima** | 12-21 媒体：录音纪要升级「AI 速记」；Google Play 12-18 描述：记忆偏好 copilot、个人知识库、共享知识库、知识库广场、2 小时录音纪要 | 知识库为核心的 AI 知识管家；无遥测/外发细节未核实 | 媒体 CNMO 12-21；Google Play 商店页 |
| **阿里千问 App / 千问Go** | 10-13 千问Go Personal Agent 申请体验（办航班理赔、保养预约、场馆预订、淘宝价保）；11-03 实测 7×24 在线、逛淘宝盯大麦；**12-29 鸿蒙电脑端千问GO 首次接入本地电脑办公，碰一碰导入手机文件** | 云手机/云电脑+本地电脑；支付需明确确认（12-20 基线）；正式全量范围/定价未核实 | 媒体新京报 10-13、智东西 11-03、中国日报转新派网 12-29 |
| **阿里云 无影 AgentBay** | 企业/开发者 Agent 云沙箱执行平台（知识/技能装配、安全可观测、智能调度）；计费调整公告 2026-05-18 生效；ModelScope 托管 MCP Server 12-14；12-20 后新功能未核实 | 沙箱隔离、网络/进程白名单、按资源/credits 计费；非个人桌面 Bot | 官方 aliyun.com/activity/wuying/aiagent；ModelScope |
| **月之暗面 Kimi Work** | **3.2.36（12-30）新增 HarmonyOS 支持**、插件选择器置顶推荐；30+ 办公插件（12-09 发布、12-30 更新：飞书/钉钉/企业微信/腾讯会议/WPS/网盘/Notion/邮箱等）；Kimi K3.2 Flash 12-25 | 官方基线：后台定时、读写本地文件、跑命令、浏览器扩展、Goal 模式、三档权限（默认敏感前问/全问/全自动）；本地定时需应用开启，错过的触发不补跑 | 官方 kimi.com/help/kimi-work/release-notes、/academy/kimi-work-office-plugin-update、/news/kimi-k3-2-flash |
| **月之暗面 Kimi Claw** | 12-30 官方更新介绍：数秒云端部署 OpenClaw，7×24 在线、40GB、5,000+ 技能；帮助中心：可由桌面客户端一键部署到本机管理本地文件，或部署到闲置安卓设备自动操作 App | 云/本机/闲置安卓三形态；OpenClaw 记忆；12-20 后专属更新未核实 | 官方 kimi.com/resources/kimi-claw-introduction、/help/kimi-claw/overview |
| **智谱 AutoClaw** | **v2.8.1（12-14）**：任务多选批量移动/置顶/归档/删除；积分不足中断后「继续生成」续跑；设置搜索；「积分消耗提醒」开关；右侧栏多页签；12-03 起接入 GLM-5.4（看图、截图复刻页面、报表转 Excel） | 基线：默认/自动审核/完全访问三档；独立定时；多 Agent 独立人设/工作区/记忆；手机扫码看进度并处理确认（12-20 基线，官方待复核） | 官方 autoclaw.z.ai/cn/changelog、官方博客 12-03/12-04 |
| **智谱 AutoGLM** | 2.0「云手机」路线（界面新闻）；官网现定位「超级报告助手」、Windows 客户端、Ctrl+J AI 助手、Web Agent；定时任务 2025-08 预告上线，2026 末是否上线未核实 | 云手机/云电脑；审批/额度未核实 | 官方 autoglm.zhipuai.cn；媒体界面 |
| **MiniMax Code（原 Mavis）** | **Bunny AI 管家**（官方页 12-22）：同一主对话并行推进多事项、派发独立子任务、先检查再带结论与文件汇报；changelog：Bunny 灵动岛（桌面悬浮看待处理审批/未读消息并快捷回复）、关联 SSH 开发机目录远程派单；全局「主动询问」时自动切「智能授权」；第三方 12-30 称手机处理审批、最多并行 20 任务（未核实） | **4 档授权**（跟随全局/主动询问/智能授权/始终授权），覆盖主对话与派发任务；外部影响/不可逆默认先同意；敏感账号本人操作；资料与对话默认本机；远程控制可手机看进度/发指令/处理权限确认/看产物 | 官方 code.minimax.cn/docs/bunny/overview、/security-and-faq、/docs/code/automation/schedules、/remote-control；媒体 ai.codigital.co.jp、agentriot.com（未核实） |
| **百度 文心智能体平台 / DuMate / 秒哒** | 文心智能体平台 **2026-12-31 0 点起停运**（智能体/插件/工作流/知识库不可用），能力并入百度一镜（已停服，未见后续变更）；DuMate 企业版 v1.0.105（12-26：新对话默认模型、提示词增强），企业 Skill 管理（12-12）；12-23 发布企业级主动服务助理「小搭」与搭子×秒哒联合版（媒体，70+场景/7000+企业）；千帆 Agent 开发服务 2027-01-31 起调整（细节未核实） | 小搭「主动服务」定位；审批规则未见于官方文档（社区称协议未写入，未核实）；DuMate 定时机制未核实 | 官方 agents.baidu.com 停服公告、cloud.baidu.com/doc/Dumate/*；媒体 IT之家 12-16、大众新闻 12-23 |
| **讯飞星帆 WinWork** | **V1.1.38（12-22）**；V1.1.36（12-15）：本地 Agent 浏览器操控、Word 云文档闭环、知识库多人实时协同、会议专家接腾讯会议；V1.1.35（12-08）：数字工厂、模板建员、可选模型、消息自动分流；Memory Hub（Beta，基于 mem0 多租户长期记忆） | 人机协同：真人与数字员工同群共享上下文，关键操作与重要交付物由真人确认；Skills 扩展机制；定时任务机制未核实 | 官方 winwork.iflytek.com/docs/support/release-notes.html、/docs/digital-employees、/docs/developers/memory |
| **华为 小艺 Work / 小艺帮帮忙** | 小艺 Work 官网：AI 办公助手，自主拆解/调用工具/交付，Windows 客户端+鸿蒙版预约；媒体 11-28 云端+本地双执行环境；**12-21/12-30 媒体：小艺 Work Beta 上鸿蒙手表，抬腕派活、任务实时推送、跨端接力**；小艺帮帮忙官方帮助：发指令、隐藏/中断任务、看圖/联网/手把手教学「小艺学技能」 | 定时与审批细则未核实；小艺帮帮忙不再向 HarmonyOS 7.0 新机型提供（12-20 基线） | 官方 xiaoyi.huawei.com/work、consumer.huawei.com 帮助页；媒体 IT之家 12-21/12-30 |

注：国产产品的详细来源 URL 见本节各表「证据」列与上一版调研 §6；「媒体」来源未经官方原文核对，「未核实」不等于「没有」。

## 4. 横向对比：2027-01 的能力轴

| 能力轴 | 市场现状（2027-01-02） | dsh-bot 现状 | 判断与机会 |
|---|---|---|---|
| 常驻/主动性 | Duet 主动查邮件/日历；dot 后台推进/主动更新/邮件；Grok check-ins + standing instructions；国产 7×24 卖点 | cron + 手动 + 每日简报 | **差距最大**：做「只读主动巡检 → 草稿/待办」，默认关、复用 dry-run/预算/静默时段；不直接对外写入 |
| 调度与事件触发 | Claude 云/桌面/会话三层 + Channels（MCP 事件）；OpenAI 定时 + Gmail/Slack/GitHub/MCP 事件 + dot 邮箱；Grok routine 定时/应用事件（Outlook 等） | 仅 cron + 手动 | 先幂等/去重/限流/预算，再做本地事件（文件变化、Git 轮询、入站 webhook）；邮件/IM 事件后置 |
| 多端在场 | web/desktop/mobile/watch/菜单栏/邮箱/SMS/Slack/Teams/手表 | 仅 DSH 桌面 GUI | v0.4.x 做 DSH 内状态条/聚合通知；移动只读/审批/停止需宿主安全通道，另评 |
| 电脑/浏览器 | Claude 云电脑/computer use 逐应用授权；OpenAI 自有云电脑+可选本机访问；Grok 共享云电脑+Auto Review；国产云手机/本地电脑/闲置安卓/浏览器操控 | 手动 CUA（实验性）、宿主授权卡、单任务锁、可停止 | 保持手动与诚实边界；不追无人值守全桌面；快照着重点做「可回滚/审批/审计」 |
| 记忆/学习 | ChatGPT memory 起步 + 已连 App 主动形成；Grok skills/notes + 编辑历史；ima 个人/共享知识库；WinWork Memory Hub；AutoClaw 多 Agent 独立记忆 | 情景+语义记忆、人工编辑、按 Bot 隔离 | 做「记忆提案 + 来源 + 审批写入 + 导出/删除」（可解释、可审计）；不自动自进化 |
| 技能/教学 | Grok Teach 演示生成技能草稿、skill 带文件/回滚；Claude Skills/Plugins；Kimi 30+ 办公插件；WinWork Skills/模板；小艺学技能 | .botpack 配方包导出/导入 | 做「教学 → Routine/Skill 草稿 → dry-run 验证 → 确认启用」+ botpack 2.0（版本/文件/脱敏/回滚） |
| 长任务/中断恢复 | AutoClaw 积分不足后「继续生成」；MiniMax Bunny 派发/并行/核查；Claude /goal 条件续跑 | 单次运行记录；失败不自动续跑 | **高价值**：步骤断点续跑（幂等、不重复副作用、显式继续）；统一任务收件箱 |
| 审批/安全 | Claude Auto 默认+企业可关；Grok Auto Review 第二模型+30 分钟过期+审计日志；OpenAI auto-review+敏感步骤必须本人；MiniMax 4 档+不可逆默认确认 | 宿主 CUA 审批卡/超时/拒绝、dry-run、CI 快照 | 做「风险分级 → 自动允许/询问/拒绝」本地策略（不绕过宿主 CUA）；不可逆操作不进无人值守 |
| 计费/配额 | OpenAI Enterprise dot 01-14 起计费、委派另计、与 Codex 共享；Grok 与 X 订阅周池；AutoClaw 积分提醒/中断续跑；TRAE 积分合并 | CNY 预算熔断、逐轮费用、dry-run 计费 | 做「CFO 级透明」：预算节奏/预计耗尽/按目标与技能归因/费用异常提醒 |
| 团队/分享 | Grok Team Bots 跨团队/全组织+审计；WinWork 同群协作；WorkBuddy/ima 共享知识库；OpenAI/Slack 团队入口 | 单机多 Bot，无团队 | 后置；先做 Botpack 分享与记忆导出，团队协作留 v0.7+/v1.0 |

## 5. 2027 趋势与对 dsh-bot 的路线含义

- **趋势 1：界面去模式化、任务中心化**（Chat+Work、Chat+Cowork 合并；Claude tasks、OpenAI Activity）。启示：控制台主线是「目标 → 待处理 → 运行 → 结果」，不新增各种模式与术语；把「等谁/为什么停/下一步」变成统一状态。
- **趋势 2：从定时到主动**（Duet、dot、check-ins/standing instructions）。启示：v0.5.x 做「只读主动巡检 + 草稿/待办」；默认关、预算封顶、静默时段、只读工具白名单。
- **趋势 3：调度分层 + 事件触发**（云/桌面/会话内；Channels/邮件/Slack/GitHub 事件）。启示：dsh-bot 本地 cron 已对；下一步是可靠的本地事件源与幂等队列，不先追云事件生态。
- **趋势 4：技能/记忆可版本化、可教学、可审批**。启示：Teach 模式、Botpack v2（文件/版本/回滚/脱敏/签名）、Memory Review（来源+审批+导出）。
- **趋势 5：长任务可中断续跑、多任务派发**（AutoClaw 续跑、Bunny 派发/并行、WinWork 专家团、Grok Team Bots）。启示：单 Bot 断点续跑与收件箱优先；多 Bot 协作作为 v0.7/v1.0 大版本主题。
- **趋势 6：分层审批与第二模型审查**（Auto/Manual、Auto Review、4 档授权、不可逆默认确认、审计日志）。启示：本地策略引擎 + 可选审查模型 + 审计记录；但 CUA 必须仍走宿主审批，不绕过。
- **趋势 7：成本透明与配额化**（Enterprise dot 计费、AutoClaw 积分提醒、共享额度）。启示：强化 dsh-bot 的 CNY 硬上限、预算预警、按目标/技能归因、未知费用永不算 0。
- **dsh-bot 的独特定位**（不要动摇）：「**本地优先、可回滚、预算透明、审批可停、审计可导出的 DSH 原生常驻队友**」。竞品大多把数据、电脑与身份放云端；dsh-bot 在用户机器内运行，可用工作区双快照回滚，费用以人民币硬上限约束，且不索取云端账号。
- **不要照抄**：公共云电脑/云手机、手机全远控、订阅账号生态绑定、默认无人值守桌面代操、自动自进化记忆写入、无审核自动更新、遥测默认开启。

## 6. 来源索引

- Anthropic：claude.com/changelog；support.claude.com/en/articles/16761823（合并）、13947068（Dispatch 退役）、13854387（Cowork 定时）、17631495（Duet）；code.claude.com/docs/en/changelog、/routines、/scheduled-tasks、/desktop-scheduled-tasks、/channels、/goal（访问 2027-01-02）。
- OpenAI：openai.com/products/release-notes；openai.com/index/bringing-dots-to-more-people-in-chatgpt/（2026-12-02）；help.openai.com/en/articles/20001530（dot 入门）；MacRumors 2026-12-18（媒体，未核实部分）。
- xAI：grok.com/product/bot/changelog（Updated 2026-12-29）；docs.grok.com/grok-bot/overview、/routine-triggers、/skills-routines-and-automations、/approvals-security-and-privacy（12-20 基线）；XCorpHub/techissuestoday 2027-01-01（媒体，未核实）。
- 国产：详见 §3 各表「证据」列与 2026-12-20 调研 §6；关键官方 URL：docs.coze.cn/coze-brand-upgrade-for-personal、kimi.com/help/kimi-work/release-notes、kimi.com/academy/kimi-work-office-plugin-update、autoclaw.z.ai/cn/changelog、code.minimax.cn/docs/bunny/overview、agents.baidu.com 停服公告、cloud.baidu.com/doc/Dumate/*、winwork.iflytek.com/docs/support/release-notes.html、xiaoyi.huawei.com/work、consumer.huawei.com 帮助页。

## 7. 不确定性与维护

- 不是实物横评：未付费试用、未测成功率、未审计各厂商私有日志/数据留存、未逐项比价。
- 本轮检索预算有限：Google（Gemini/Antigravity）、Microsoft（Copilot Agents/Studio）、Manus 未取得可核验官方证据；国产产品部分「定时/事件触发/审批」细节未核实，已在表中标注。
- 二手来源（媒体/社区/应用商店）与搜索摘要只作为线索，不等于官方事实；「未核实」不等于不存在。
- 下次更新：每个 minor 发布前重跑；只改本文件与日期，保留旧文件作为历史时点。
