# HOST-CONTRACT — 宿主契约与真机教训

> 从 `ROADMAP-v0.3.md` §七 拆出：这份是**宿主怎么工作**的知识，不是计划。
> 与 [LESSONS.md](./LESSONS.md) 的分工：LESSONS 是「我们该守的工程原则」，本文件是「宿主实际长什么样」。
>
> 适用宿主：`@deepseek-ai/dsh-desktop-runtime` **0.2.1-rc.x / 0.2.2-rc.x（rc.1 / rc.2 / rc.5）与 0.3.0-rc.1**。
> **rc.5 审计结论（2026-11-19）**：无破坏性变更——`defineTool` 实现逐字一致、`inject` 契约（tools/webServer/llm）与四个客户端插槽（sidebar.panellist / main.keyed / conversation.input.dock / settings.section）语义不变、`__ModuleLoader__.load` 加载形态不变、WebRoute 形状不变（`{kind:'exact'|'prefix', path, handler}`）。hostProtocolVersion 仍为 4。
> **0.3.0-rc.1 审计结论（2026-12-13）**：见下方「0.3.0-rc.1 审计」一节。核心两条：`engines.dsh` 必须放宽到接受 0.3 预发布；`ctx.tools.schemas()` 已移除，改用 `getAll()`。
> **rc.5 新增可用能力**：`ctx.layout.selectPanel(panelId)`（SERVICE_API 正式契约；需在 `inject` 声明 `'layout'`）——dock 快捷条的「管理中心」按钮用它直达主面板，旧宿主缺失时 try/catch 降级。
> **每个宿主版本升级后，按 RELEASES.md 的 A1 回归一次。**

## 0.3.0-rc.1 审计（2026-12-13）

- **版本门禁**：dsh-bot 0.3.14 的 `engines.dsh` 是 `>=0.2.0-0 <0.3.0-0`，宿主 0.3.0-rc.1 直接判 `incompatible-version`（bundle `error.incompatible[0].runtimeVersion = 0.3.0-rc.1`，`rows: []`）。这是「装上但完全不可用」的直接原因。
- **工具清单**：`ToolsService` 公开面为 `register / include / get / getAll / setRoot / execute`，**`schemas()` 已删除**。`createToolInvoker().list()` 与 `listToolNames()` 必须支持 `getAll()`，否则工具清单静默为空，Bot 退化成「只能说不能做」。
- **不变**：`defineTool` 仍导出；`ToolDefinition.output.{schema,render}`、`execute(args, exec)`、`ctx.tools.execute({ calls, signal })` 与 `ToolBatchResult{ results:[{callId,result}] }` 形状不变；`ctx.llm.stream` 的 `GenerateOptions` / `StreamChunk` 不变；`ctx.webServer.register({kind,path,handler})` 未变；四个客户端插槽名与 `__ModuleLoader__.load({id,factory})` 未变。
- **客户端**：0.3 跑 React 19。dsh-bot 客户端只用 hooks / `createElement` / `createPortal`，无已移除 API；仍需真机确认面板无 React 警告。
- **待观察**：0.3 的 `WebRoute.auth` 默认「必须已认证」，dsh-bot 路由未显式声明 auth；若面板 API 出现 401/403 再补声明。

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
- **0.3.0-rc.1 沿用批量签名**（`ToolBatchInput{ calls, signal }` → `ToolBatchResult{ results:[{callId,result}] }`），这一节无需改动。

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

→ 0.3.15 起 `engines.dsh` 写 `>=0.2.0-0 <0.4.0-0`：一次覆盖 0.2.x 的 alpha/rc 与 0.3.0-rc.1，同时仍挡住 0.4。
→ 上界必须用 `<0.4.0-0`；写 `<0.3.0-0` 会把 0.3 的 pre-release 全挡掉（`-0` 小于 `-rc.1`）。只写 `>=0.2.x-rc.1` 会在 npm/pnpm 的严格 engine 校验下失效。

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
