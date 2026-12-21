# C0 Host Spike — DSH 0.3.0-rc.4 可见受管会话 API（只读结论）

> 日期：2026-12-20。方法：只读安装包源码/README（app.asar/dsh/node_modules/@deepseek-ai/...），未创建真实会话、未触发真实 CUA、未修改宿主。
> 结论：**有条件 Go，但本阶段未通过 Release Gate**。公开接口存在可行路线；还需配套 Client 握手、生命周期/安全隔离与真机验证，不能直接把 UI 改成「电脑操作可用」。

## 1. 可行路径

- 插件可通过 ctx.get('sessionController') 访问宿主可选服务（无需把它加进根 inject 的必需依赖）；ctx.get('agents')、ctx.get('llm') 同理。Cordis 4.2 的 inject 没有 required/optional 双列表，对象键/数组都是必需；可选依赖用 get 或子 fiber。
- ctx.sessionController.create({ cwd 或 workspaceId, agentPreset }) 是 UI 新建会话同一 Host 方法，创建普通 root Session（不是 origin:'subagent'）。返回 { sessionId, agentPreset }。
- 空白 Session 默认不进侧栏，且 **CUA 审批卡只能出现在当前活动 Session 的 composer**。Host API 不能强制某浏览器标签选中它；没有活动 UI answerer 时 CUA 询问可能 NO_PROVIDER。必须由 dsh-bot Client 在收到 sessionId 后等 sessions 列表出现摘要，再调用 uiWorkspace.openSession(sessionId)，确认激活后才允许 prompt 触发需要审批的电脑操作。这是「先打开可见会话并等客户端回执，再发 prompt」的两阶段握手，不能把 sessionId 丢给用户后立刻启动。
- sessionController.prompt({sessionId, requestId, mode:'queue'|'steer', content:[{type:'text',text}]}, signal) 返回 accepted 仅表示入队，不是完成。wait({sessionId,timeoutMs,maxMessages},signal) 返回 idle/input-required/timeout；input-required 时 state.pendingInput 可通知 dsh-bot 面板「正在等你在会话里授权」。timeout/abort 只结束 wait，不停止 Agent。
- sessionController.cancel({sessionId}) 尽力取消当前 turn 但保留 inbox；要清队列并等释放需对 ctx.agents.get(sessionId) 调 cancel({kind:'user'},{keepInbox:false}) 并观察 whenIdle()/wait。accepted 不等于已释放。
- create 没有 model 参数，先继承全局默认；不要用 sessionController.selectModel（会改用户全局默认）。候选：解析校验后对 live Agent 的 model.select(selection)（Agent API），但需真机验证与截图图像能力。

## 2. 不可行/高风险路径

- ctx.subagents.startActivation 需要已有 live parent root；子 Session 标记 origin:'subagent'，不在侧栏独立出现；userQuestions 对 delegated caller 返回 DELEGATED_CALLER，CUA 新应用授权变 APP_APPROVAL_UNAVAILABLE、系统输入不可用。它不能承载首次 CUA 审批，只适合已有用户可见已授权 root 下的后台任务。
- **工具面/最小权限未解决**：sessionController.create 使用的内置 preset（standard/ptc 等）不是 dsh-bot 的 allowedTools 过滤器；新建 root Agent 可能拥有该 preset 的 shell/fs/其他工具，超出「只开电脑操作」的 Bot 策略。dsh-bot 不能仅靠提示词声称最小权限。需要宿主提供受限 preset/工具过滤，或在插件层实测能对 live Agent 做严格工具门控；否则不能把 broad root 会话暴露给 Bot。
- 生命周期：controller 拥有 Agent，不随 dsh-bot 卸载自动 dispose；插件 stop/卸载必须显式取消清理或提供接管。现有 Bot 的 dry-run/预算/快照不会自动保护新 root Agent 的 LLM 调用；费用 usage 也不自动回到 dsh-bot RunRecord，需要另做计量/额度门禁。
- 多标签页 answerer 焦点竞争、用户切走会话后审批超时、cancel 后审批卡清理/输入释放均未实测。
- 安装包缺少可用 .d.ts（lib/types 只有 js，package 指向 .d.ts），插件需要本地最小类型或动态 any + 运行时校验；公开 Service 能力未见跨版本稳定承诺，需版本适配。

## 3. 本阶段判定与下一步

- 纯 Host 自动弹卡：No-Go。Host + dsh-bot 配套 Client 两阶段握手：条件可行。
- 真正要走通还需：专门受限 preset/工具隔离；用无害应用在 rc.4 真机走通创建→Client openSession→prompt→审批卡→允许/拒绝/超时→取消释放；把 usage/预算映射回同一 RunRecord；补齐 redaction。当前四项均未通过，故 **CUA 线阻塞于 C0，不实现假桥、不声称可用**。
- 建议宿主团队提供：可组合的最小 CUA-only preset（只暴露 cua/受控 cua_run_code）或对 sessionController.create 传 allowedTools/toolFilter；以及对插件获取活动 UI answerer 的正式回执/超时接口。若先用 standard/ptc root，需要用户另行明确同意授予该宿主 Agent 全部预设工具，不可由本计划默认代批。

## 4. 关键源码定位（本次只读）

- dsh-api-session-controller/src/index.ts:63-66,156-170,238-305,333-413
- dsh-api-session-controller/src/commands.ts:119-193,346-413,549-568
- dsh-agent/src/index.ts:32-33,454-464；src/runtime-types.ts:43-72,191-252
- dsh-subagent/src/index.ts:197-213,260-299；src/child-agent.ts:127-143
- dsh-user-questions/src/index.ts:157-170；dsh-client-ui-user-questions/src/client/index.ts:262-272；README.md:125
- dsh-cua/src/application-access.ts:373-416,536-544；src/system-input.ts:25-31；src/config.ts:45-49；src/tool-registration.ts:108-127
- dsh-client-ui-workspace/src/client/navigation.ts:42-47,157-161,309-310,567-588；src/client/tree.ts:243-268,345-384
- dsh-api-session-controller/src/client/sessions/manager.ts:140-151；src/client/sessions/service.ts:306-313

> 本文件是只读研究，不是实机通过证明；cua-c7 真机验收未完成。
