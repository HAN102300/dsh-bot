<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.webp">
  <img src="assets/hero-light.webp" alt="dsh-bot：把重复交给它，把掌控留给你。DeepSeek Harness 常驻 AI 队友" width="100%">
</picture>

### 记得住 · 守得住 · 收得回

**DeepSeek Harness 里的常驻 AI 队友。** 把「每过 4 小时查一下服务」「每天早上汇总 Git 提交」这类重复工作，交给一个**有记忆、有预算、可回滚**的 AI 队友：按节奏自动执行，每次动作前先演习，你点头后才真正落地，出了问题一键回到执行前。

<p>
  <a href="https://github.com/HAN102300/dsh-bot/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/HAN102300/dsh-bot/ci.yml?branch=main&style=flat-square&label=CI&labelColor=2B3245" alt="CI"></a>
  <a href="https://www.npmjs.com/package/@zifeng1023/dsh-bot"><img src="https://img.shields.io/npm/v/@zifeng1023/dsh-bot?style=flat-square&labelColor=2B3245&color=4D6BFE&logo=npm" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/@zifeng1023/dsh-bot"><img src="https://img.shields.io/npm/dm/@zifeng1023/dsh-bot?style=flat-square&labelColor=2B3245&color=4D6BFE&logo=npm" alt="npm downloads"></a>
  <a href="https://github.com/HAN102300/dsh-bot/releases/latest"><img src="https://img.shields.io/github/v/release/HAN102300/dsh-bot?style=flat-square&labelColor=2B3245&color=4D6BFE&logo=github" alt="GitHub release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4D6BFE?style=flat-square&labelColor=2B3245" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/DSH-0.2.x%20–%200.4.x-4D6BFE?style=flat-square&labelColor=2B3245" alt="DSH 0.2.x – 0.4.x">
  <img src="https://img.shields.io/badge/status-v0.4.5-0E9F7E?style=flat-square&labelColor=2B3245" alt="v0.4.5">
</p>

<p>
  <a href="#三分钟上手"><strong>🚀 三分钟上手</strong></a> ·
  <a href="#界面一览"><strong>🖥️ 看真实界面</strong></a> ·
  <a href="#它是怎么工作的"><strong>🏗️ 架构图</strong></a> ·
  <a href="#安装"><strong>📦 安装</strong></a> ·
  <a href="#常见问题"><strong>❓ FAQ</strong></a>
</p>

</div>

> [!IMPORTANT]
> **包名请认准 `@zifeng1023/dsh-bot`。** npm 上的裸名 `dsh-bot` 是另一位维护者的独立包（最新 v0.1.1），与本项目无关。命令行安装请使用带作用域的完整包名。

---

## ✨ 为什么是 dsh-bot

大多数 AI 对话止于「聊完这一轮」。dsh-bot 想解决的是**下一轮、下一天、下一个目标**：它有自己的身份、工作区、记忆、预算和运行记录，像一个真正能托付的队友那样持续值守——而不是一个定时发消息的脚本。

<div align="center">
  <img src="assets/pillars.svg" alt="dsh-bot 的三根支柱：记得住、守得住、收得回" width="100%">
</div>

| 常见风险 | dsh-bot 的做法 |
|---|---|
| 「演习」其实偷偷真执行了 | **默认 dry-run，工具执行前拦截**：只读工具可跑，写操作先出 diff 预览，外部副作用直接拦住 |
| 停止 ≠ 撤销已完成的操作 | **执行前后双快照，一键整单回滚**工作区（快照只覆盖文件，不覆盖真实桌面操作） |
| 跑着跑着成本失控 | **人民币日 / 月预算熔断 + 逐轮费用透明**；未知价目标明「无价目」，不伪装成 ¥0 |
| 审计只剩最近几条 | **全量运行记录**，每次工具调用、参数、结果、目标评估都可追溯，单条运行可导出 Markdown |
| 模型自己说「做完了」 | **「做完了」永远由你拍板**：Bot 只能报告进展或标记卡住，确认后目标才归档 |

---

## 🧩 核心能力

<div align="center">
  <img src="assets/features.svg" alt="dsh-bot 核心能力：定时值守、持续守护、可逆执行、成本可控、长期记忆、可分享配方" width="100%">
</div>

| 能力 | 说明 |
|---|---|
| **Bot 管理** | 创建、编辑、删除；独立工作区、角色、模型、预算与目标 |
| **目标与节奏** | 一次性 / 常驻守护；每 N 小时、每天、每周或自定义 cron（cadence 只属于常驻守护） |
| **记忆** | 情景记忆 + 语义事实 / 偏好；支持人工新增、编辑、检索 |
| **演习与回滚** | dry-run 预演、影响 diff、执行前快照、运行后回滚 |
| **运行记录** | 分页、按 Bot 筛选、逐轮费用；单条运行可导出 Markdown |
| **每日简报** | 汇总昨日运行、花费与待处理项，归档到本地 `reports/` |
| **配方包** | Bot 配置导出 / 导入为单文件 `.botpack.yaml`，可分享、可备份 |
| **通知** | 运行完成 / 失败通知；仅异常打扰、免打扰时段、每日简报开关 |
| **诊断** | 宿主注册、客户端、模型、崩溃四层自检，一键复制诊断文本 |

25 个内置工具的完整清单见 [docs/TOOLS.md](./docs/TOOLS.md)。

---

## 🚀 三分钟上手

**1. 安装插件** — 在 DSH 插件市场搜索 `dsh-bot`，或命令行安装（见下方 [安装](#安装)），重启 DeepSeek Harness。

**2. 说出需求** — 在聊天框里带上「每过 N 小时 / 每天 / 持续盯着」这类节奏词：

> 「每过 4 小时报告一次我的服务运行状态」
> 「每天早上 9 点汇总一下 Git 提交」
> 「持续盯着这个目录，有新文件就整理归档」

**3. 确认接手** — Bot 会复述理解的【目标 + 类型 + 节奏 + 预算】，你确认后它先跑一次**演习**（dry-run，无真实副作用）。

**4. 放行真跑** — 演习没问题后说「真实执行吧」，之后到点自动运行；每次真实执行前后自动打快照。

**5. 看结果** — 侧边栏 **dsh-bot → 运行记录** 查看每轮状态、花费、工具调用与完整报告；待确认的目标在概览里等你拍板。

---

## 🖥️ 界面一览

> 以下为 **v0.4.5 的真实运行截图**：概览与反馈页签为当前界面（反馈页签自 v0.4.4 起提供）；运行记录 / 设置 / 诊断沿用同一套界面的旧图。顶部宣传图与宣传图里的浮层是概念示意图，方便一眼看懂卖点。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="assets/panel-overview.webp" alt="dsh-bot 概览：五个页签（Bot / 运行记录 / 设置 / 诊断 / 反馈）、今日花费、Bot 总数、待处理、调度心跳与运行中的 Bot 卡片" width="100%">
      <br><sub><b>概览</b> — 花费、待处理、调度心跳一眼看清（五个页签：Bot / 运行记录 / 设置 / 诊断 / 反馈）</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/panel-feedback.webp" alt="dsh-bot 反馈页：Star 支持卡、GitHub 快速链接与报告问题 / 功能建议 / 使用求助本地草稿表单" width="100%">
      <br><sub><b>反馈</b> — 本地起草问题 / 建议 / 求助，复制后由你亲自前往 GitHub 提交</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="assets/panel-runs.webp" alt="dsh-bot 运行记录：分页列表、成功率、逐轮费用与导出 Markdown" width="100%">
      <br><sub><b>运行记录</b> — 每轮状态、费用与完整审计，可导出 Markdown</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/panel-settings.webp" alt="dsh-bot 设置：通知、仅异常打扰、免打扰时段、每日简报、侧边栏入口与数据" width="100%">
      <br><sub><b>设置</b> — 通知策略、每日简报、界面入口与数据管理</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="assets/panel-doctor.webp" alt="dsh-bot 诊断：首跑漏斗与诊断自检" width="100%">
      <br><sub><b>诊断</b> — 四层自检与首跑漏斗，一键复制诊断文本</sub>
    </td>
    <td width="50%"></td>
  </tr>
</table>

---

## 🏗️ 它是怎么工作的

<div align="center">
  <img src="assets/architecture.svg" alt="dsh-bot 运行架构：DSH 用户 → 进程内插件（调度器、目标状态机、Routine Runner、策略门、记忆与工具、面板 API）→ 本地存储、独立工作区、模型渠道与实验性电脑操作" width="100%">
</div>

- **本地优先**：数据落在 `~/.dsh/bot` 与各 Bot 独立工作区，不依赖云端托管；DSH 关闭或休眠时调度停转。
- **进程内插件**：调度、目标状态机、Routine Runner、策略门都运行在 DSH Host 进程内，模型调用经宿主 LLM 服务。
- **默认先演习**：策略门在工具执行前拦截——只读可跑、写操作出 diff 预览、外部副作用拦截；只有你显式放行才真实执行。
- **可回滚的是工作区**：快照只覆盖 Bot 工作区里的文件，不覆盖真实桌面 / 外部应用操作。

想深入实现细节，可读 [技术设计](./docs/DESIGN.md) 与 [宿主契约](./docs/HOST-CONTRACT.md)。

---

## 🆕 v0.4.5 新特性（安全与供应链加固）

- **修复高危依赖漏洞**：通过 pnpm override 把传递依赖 zod 从 4.4.3 升级到 4.6.7，修复 GHSA-mrhx-c7xc-m3w5 / CVE-2023-54404（超大数组校验内存耗尽，CVSS 7.5）。
- **消除 9 条 CodeQL 告警**：构建脚本改用 execFileSync 不再拼 shell；生成 Markdown 时先转义反斜杠再转义竖线；删除恒等替换；Routine 插值/断言、自然语言 cadence、trustedHosts 校验改为线性扫描/无歧义规则，避免多项式 ReDoS。
- **回归**：新增安全加固单测（合法/非法 host、超长对抗空白/模板/表达式、数组下标和引号字面量），原有 491 项行为测试保持通过。

完整说明见 [v0.4.5 更新说明](./docs/releases/v0.4.5.md)。

## 🆕 v0.4.4 新特性（听见用户 · 反馈页签）

- **顶部第五个页签「反馈」**：在控制台「诊断」之后新增反馈与支持页面，沿用现有界面与玻璃主题可读性。
- **支持与直达链接**：Star 卡一键打开 GitHub 仓库（由你亲手点 Star）；快速入口覆盖仓库、已有 Issues、Discussions 使用求助、Releases 更新日志与私密安全报告。
- **本地生成 Issue 草稿**：报告问题 / 功能建议 / 使用求助三类动态表单；本地校验、预览编辑 Markdown、复制并打开仓库现有 Issue/Discussions 模板。插件不代登录、不自动提交、不虚报「已提交」。
- **隐私优先**：不收集遥测、不后台上传；可选诊断摘要默认不附带，只含插件版本/宿主版本（若可用）/平台/Node 主版本，可编辑预览，不含用户名、路径、token、Bot 或运行内容。

完整说明见 [v0.4.4 更新说明](./docs/releases/v0.4.4.md)。

### 🖱️ 电脑操作（实验性，仅手动，v0.4.1 引入）

Bot 详情新增「电脑操作」卡：开启授权、手动发起、查看状态、随时停止。插件通过宿主可见的受管会话执行，应用与系统输入授权由宿主弹卡，你允许后才操作桌面。

- 专用受限预设 `dsh-bot-cua-v1`，只暴露 `cua_run_code`；
- 跨 Bot / 跨 DSH 实例的本地桌面锁；
- 运行记录只保存脱敏摘要，不保存截图、键盘输入或密码；
- **工作区快照不能回滚真实桌面操作**。

> **边界**：实验性手动能力，只支持用户在场发起；不接定时 / 无人值守 / 多 Bot 并行。真机已验证一次只读操作成功；键鼠写入、拒绝、超时、停止四态矩阵仍在补充真机验收。

### 🔁 运行中模型兜底

可给 Bot 配置可选的备用模型 `modelFallback`。主模型运行中报 `INTERNAL` / `EMPTY_OUTPUT` 且同模型重试失败后，才会用备用模型再试一次；主备分别按各自模型计费，不配置时完全保持旧行为。

### 🛡️ 更稳的客户端

修复 4 处客户端 POST 漏带 CSRF 头导致的 403；修复备用模型选择器选中服务商后不回显的问题。

完整说明见 [v0.4.1 更新说明](./docs/releases/v0.4.1.md)。

---

## 📦 安装

**从插件市场（推荐）**：DSH 设置 → 插件市场 → 搜索 `dsh-bot` → 安装，重启 DeepSeek Harness。

**从 npm（命令行）**：

```bash
# 把 web 换成你实际使用的 profile 名（如 desktop）
dsh plugin --profile web add @zifeng1023/dsh-bot
```

**从 GitHub Release 的离线包**：

```bash
# 下载 Releases 里的 dsh-bot.tgz 后
dsh plugin --profile web add ./dsh-bot.tgz
```

**本地开发**：

```bash
dsh plugin --profile web add link:D:/path/to/dsh-bot
```

> [!NOTE]
> **宿主要求**：`engines.dsh` 声明为 `>=0.2.0-0 <0.5.0-0`（接受 0.2.x、0.3.x 与 0.4.x，仍拒绝 0.5.0 起）。基础加载在 `0.2.1-rc.x`、`0.2.2-rc.x`、`0.3.0-rc.3` 验证；v0.4.1 的电脑操作在 `0.3.0-rc.4` 真机验证（一次只读成功）。**DSH 0.4.0-rc.1 已做静态契约核对 + 真机验证**（加载、四个客户端插槽、普通任务与一次手动 CUA 导航均通过），详见 [HOST-CONTRACT.md](docs/HOST-CONTRACT.md) 的「0.4.0-rc.1 契约核对与真机记录」；0.4 要求宿主 Node `^24.22.3 || >=26.13.1`。更旧的 DSH 版本会把电脑操作显示为不可用。

---

## 🧠 模型渠道建议

| 渠道 | 状态 | 说明 |
|---|---|---|
| **deepseek-official / deepseek-account** | ✅ 推荐 | 验证最充分：原生工具、双轮回喂、流稳定性都打磨过 |
| deepseek-web | ✅ 可用 | 免费网页渠道 |
| 其他渠道（our-free-model / zcode / qoder / trae…） | ⚠️ 逐步优化 | 可能出现空回复或流中断；版本说明会注明优化了哪个渠道 |

> 遇到「模型返回了空内容」？九成是渠道兼容性问题，先换 DeepSeek 系渠道试试。

---

## ⚠️ 诚实边界

- **演习也计费**：dry-run 拦截的是工具执行，模型调用仍会真实计费。
- **桌面休眠**：DSH 关闭 / 休眠时调度器停转，错过的轮次只补最后一次；不是 24/7 云服务。
- **单实例假设**：两个 DSH 实例共用同一个 `~/.dsh/bot` 会互相干扰。
- **通知依赖 GUI**：系统通知由 Web GUI 页面轮询驱动，页面完全关闭时不会响。
- **未知成本模型**：价格表未覆盖的模型显示「无价目」而不是 ¥0。
- **电脑操作不可回滚**：工作区快照只覆盖文件，不覆盖真实桌面操作。

---

## ❓ 常见问题

<details>
<summary><b>dsh-bot 会在我关机后继续运行吗？</b></summary>
<br>不会。调度器运行在本地 DSH 进程内，DSH 关闭或桌面休眠时停转；它不是一个云端托管服务。
</details>

<details>
<summary><b>dry-run 演习会产生费用吗？</b></summary>
<br>会。演习拦截的是工具执行（写操作只出 diff、外部副作用拦截），但模型调用真实发生，仍按模型计费。
</details>

<details>
<summary><b>回滚能撤销电脑操作吗？</b></summary>
<br>不能。快照与回滚只针对 Bot 的工作区文件，不覆盖真实桌面、外部应用或账号操作。
</details>

<details>
<summary><b>为什么面板里某个 Bot 的电脑操作不可用？</b></summary>
<br>电脑操作需要 DSH 0.3.0-rc.4+ 的受管会话、在 Bot 详情手动开启授权、模型支持截图，且同一时间只有一个 Bot 占用桌面。条件不满足时会显示原因与下一步，不会出现死按钮。
</details>

<details>
<summary><b>面板打不开 / 版本不对怎么办？</b></summary>
<br>打开 DSH 设置 → Bot → 诊断，点「复制诊断」贴到 <a href="https://github.com/HAN102300/dsh-bot/issues">GitHub Issues</a>。常见结论：「client 版本 ≠ 当前版本」→ 重装插件；「registeredCount &lt; 期望」→ 看 <code>registerErrors</code>；「llmReady=false」→ 检查模型渠道配置。桌面端起不来时，用崩溃对话框的第三个按钮「禁用第三方插件、备份 profile patch 并重启」，进来后按诊断里的「下一步」处理。
</details>

---

## 📚 文档导航

| 目标 | 入口 |
|---|---|
| 第一次使用 | 本页 [三分钟上手](#三分钟上手) |
| 查有哪些工具 | [工具清单](./docs/TOOLS.md)（自动生成） |
| 了解它如何工作 | [技术设计](./docs/DESIGN.md) · [宿主契约](./docs/HOST-CONTRACT.md) |
| 了解为什么这样设计 | [立意与竞品](./docs/POSITIONING.md) · [经验教训](./docs/LESSONS.md) |
| 查看版本变化 | [v0.4.5](./docs/releases/v0.4.5.md) · [v0.4.4](./docs/releases/v0.4.4.md) · [v0.4.3](./docs/releases/v0.4.3.md) · [v0.4.2](./docs/releases/v0.4.2.md) · [v0.4.1](./docs/releases/v0.4.1.md) · [全部 Releases](https://github.com/HAN102300/dsh-bot/releases) |
| 参与开发 | [CONTRIBUTING](./CONTRIBUTING.md) · [行为准则](./CODE_OF_CONDUCT.md) |
| 安全问题 | [SECURITY](./SECURITY.md)（请勿公开贴利用细节） |
| 获得支持 | [SUPPORT](./SUPPORT.md) · [Discussions](https://github.com/HAN102300/dsh-bot/discussions) · [Issues](https://github.com/HAN102300/dsh-bot/issues) |

---

## 🤝 参与贡献

欢迎 Issue、讨论与 PR。开发环境为 Node.js 24.22.3+、pnpm 10，`pnpm run verify:all` 需全绿；一个 PR 只做一件事，行为变更请附带测试。详见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

---

## 📄 License

[MIT](./LICENSE) © dsh-bot contributors

<p align="center"><sub>dsh-bot 是 DeepSeek Harness 的第三方社区插件，与深度求索官方无关。</sub></p>
