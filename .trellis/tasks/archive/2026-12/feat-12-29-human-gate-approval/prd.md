# Feature PRD

## 背景

现有 `task.json.steps` 的 5 态状态机与两阶段完成门禁已经存在：`applyStepUpdate` 拒绝单次调用自签（写 `verified: true` 时对 `verification: 'human'` 必须同时给 `verifiedBy: 'human'`），`completionGate` 要求持久化状态已有 `verified: true`（human 还需 `verifiedBy: 'human'`）才能 `completed`，`checkStepsCompletion` 也会拦未签收 human 步骤。**真正的缺口是“用户确认的证据/通道”**：`verifiedBy: 'human'` 只是模型在工具参数里写入的字符串，插件无法证明用户真的确认过（模型可自行填 `verifiedBy: 'human'` 完成签收，随后再另一次调用置 `completed`）。

DSH 0.4.0-rc.1 官方提供通道无关的问答 seam：`ctx.get('userQuestions').ask()`。已核对的官方事实（安装包源码/文档）：

- 官方 `plan-mode` 用 `ctx.get('userQuestions').ask()` 与 `intent: { kind: 'plan-review' }` 做计划评审。
- `approval` 意图在 `validateAsk` 中的硬约束：单问题、不得带 `wait`、不得 `multiSelect`、`detail` 必填、`options` 与 approve/reject（及可选 `remember`）标签一一对应且互不相同。`timeoutMs` 在 `validateAsk` 中合法，但官方源码注释明确要求审批类问题保持不带 `wait`/不带 `timeout`（timed 形式会让 share viewer 也能回答）——本插件因此不传 `wait`/`timeoutMs`。
- **Web 0.4.0-rc.1 的 `dsh-client-ui-user-questions` 只对 `plan-review` 渲染专属评审卡**（`planReviewOf`）；非 plan-review 的 `approval` 意图（含自定义 id）走通用问答卡：`question`/`detail`/`options[].label` 原文渲染，`intent.display` 只在 `dsh-cua` 的 `ApplicationApproval` 对其自有 id 消费，**通用路径不保证生效**。`dsh-client-ui-approval` 是工具权限审批 UI，不是 user-questions 的应答者。
- 官方源码注释：不带 `wait`/`timeout` 的 `plan-review` 与 `approval` 类询问的请求不进 `userQuestions` 投影（settled answer / abort / failure，不会是 pending）；也不产生 `approval/asked|decided`（那是 `ctx.approval` 的审计）。
- 无调用 agent 的 agentless 调用走本地未限定 waterfall；带 agent 时验证为存活根实例（否则 `CALLER_NOT_LIVE`），且 `agent.session.header.origin === 'subagent'` 时以 `DELEGATED_CALLER` 拒绝；`dsh-subagent` 指导语写明需审批操作自动拒绝。
- 无应答者（headless/CI）→ `NO_PROVIDER` fail-closed；应答者异常 → `PROVIDER_ERROR`。
- 本机 desktop/web profile 已挂 `dsh-user-questions` 与 `dsh-client-ui-user-questions`（官方 base/web-app patch）；安装包内未找到 TUI 包/应答者，不作为依据。

目标：把人工验收签收变成真实由用户在官方问答卡里作出的决定；不可用通道一律 fail-closed 并给出按原因区分的可操作错误。

## 范围

### In Scope

- `lib/task.js`：新增纯函数 `collectNewHumanSignoffs(existingSteps, nextSteps)`；`createTaskRecord` / `updateTaskRecord` 在**全部校验与门禁之后、首次写盘之前** await 注入的 `requestHumanApproval(steps, context)` 回调；拒绝/取消/不可用一律零写入；记录层缺回调且新增签收时默认 fail-closed。
- `lib/index.js`：`dsh_trellis_sun_task_create` / `dsh_trellis_sun_task_update` 工具层经 `ctx.get('userQuestions').ask()` 发起单个阻塞式人工验收问题（`intent: { kind: 'approval', approve, reject }`，`question`/`detail`/`options[].label` 中英双语可读，不依赖 `intent.display`；不带 `wait`/`timeoutMs`/`multiSelect`/`remember`）；把无 agent / 无服务 / subagent 来源 / `NO_PROVIDER` / `DELEGATED_CALLER` / `CALLER_NOT_LIVE` / `ASK_CANCELLED` / `ASK_ABORTED` / `PROVIDER_ERROR` / 未知异常映射为 `{ ok:false, error: '[trellis/human_gate] …' }` 可操作错误；更新 create/update 工具描述与 `step.verifiedBy` 描述。
- 运行时提示与技能文案：`lib/breadcrumb.js` 的 human 步骤提示（`formatStepPrompt` / `formatStepReminder` 等）改为“调用 task_update 申请人工签收 → 用户批准官方问答卡 → 落 `verified:true/verifiedBy:'human'`”，并说明子智能体无法签收人工步骤；`skills/**` 的 human 卡点文案同步（不改状态机语义）。
- 文档：`README.md` / `README_EN.md` 工具说明与人工签收行为；`CHANGELOG.md` 记录行为变化（headless/CI 与 subagent 的影响）；不发布版本号。
- 测试：纯函数；记录层（审批回调时序/零写入/无回调 fail-closed/门禁失败的 0-ask）；mount 级工具调用（提供/不提供 userQuestions、通过/驳回/跳过/空选择/关闭/中止、subagent origin、无 agent、无服务、官方错误码、AI/none 不触发、两阶段完成不再审批、重复签收不弹卡、多签收合并一次 ask、校验/门禁/Git 失败 0 ask、`steps` 全量替换与 `step` 增量两条路径、create 失败零写入、父会话接续联动）；`lib/breadcrumb.js` 与技能/README 文案断言。

### Out of Scope

- 不改 `verification: 'ai' | 'none'` 语义，不改 AI 两阶段门禁，不改任务完成/归档门禁（`checkStepsCompletion`、Git 干净度）、只读工具裁剪与阶段机。
- 不使用 `ctx.approval`（工具权限审批 seam）：它受会话审批策略 `never` 约束、语义是工具放行而不是“验收是否通过”。
- 不新增自定义 Web/CLI 审批 UI、不实现 `plan-review` 式专属卡片（Web 0.4.0-rc.1 的 approval 意图走通用问答卡，属官方行为）；不新增路由/配置项。
- 不把审批写入 `userQuestions` 投影，也不新建持久审批审计（官方说明不带 wait/timeout 的询问 stay out of projection；`task.json` 的 `verified/verifiedBy` 为唯一落盘记录；需要审计属后续独立设计）。
- 不转发/代理 subagent 的人工交互，不绕过官方 `DELEGATED_CALLER`。
- 不改任务绑定、`dsh_trellis_sun_task_archive` / `artifact_update` / 看板工具与 Web 客户端代码。

## 验收标准

- [ ] AC1（payload 与一次合并）：在带 `userQuestions` 服务的用户会话中，`task_update`（`step` 增量或 `steps` 全量替换）或 `task_create`（初始 steps）引入**新增**人工签收（effective verification 为 `'human'` 且结果 `verified === true && verifiedBy === 'human'`，持久化前同 id 步骤不具备该签收）时，调用恰好一次 `userQuestions.ask`：请求恰有 1 个 question；`intent.kind === 'approval'` 且 `intent.approve`/`intent.reject` 与 `options` 的两个标签逐字一致且互不相同；`options` 长度 2、无 `remember`；`detail` 非空且包含全部（且仅包含）本次新增签收的 step id 与 title；`question`/`detail`/`options[].label` 可直接阅读（中英双语，不依赖 `intent.display`）；请求携带 `agent` 与 `signal`；无 `wait`、无 `timeoutMs`、无 `multiSelect`。同一次调用引入 2+ 个新增签收仍只调用一次 ask。用户选中 approve 后写入 `verified: true/verifiedBy: 'human'` 并返回 `ok: true`；`steps` 全量替换保留已签收步骤不触发 ask。
- [ ] AC2：用户选 reject、skip / 空 `selected`、带 `custom`，或 `ask` 抛 `ASK_CANCELLED` / `ASK_ABORTED` 时：任务工具返回 `ok: false` 且错误含 `[trellis/human_gate]`；`task.json` 原内容不变（对象/字节一致，零写入）。
- [ ] AC3（fail-closed 与父会话接续）：无 `userQuestions` 服务、无调用 agent、`agent.session.header.origin === 'subagent'`（不发起 ask，直接拒绝）、官方 `ask()` 返回 `NO_PROVIDER` / `DELEGATED_CALLER` / `CALLER_NOT_LIVE` / `PROVIDER_ERROR` / 未知异常时：工具返回 `ok: false` + `[trellis/human_gate]` 可操作错误且**按原因区分**——subagent 来源（预判或官方 `DELEGATED_CALLER`）必须含“交回父会话/用户”；无服务时指出需启用/挂载 `@deepseek-ai/dsh-user-questions` 并使用带官方问答通道的交互式 Web；`NO_PROVIDER` 指无审批应答者/无交互界面；不抛未捕获异常、不写盘。且同一任务随后由面向用户（非 subagent）会话发起同一签收调用时可正常调用 ask 并签收（父会话接续联动用例，ask 总计数恰为 1，错误结果未写盘）。
- [ ] AC4（不误触发与先校验后询问）：不引入新增签收的调用不发起询问：AI/none 验证、仅改 title/status（非 human 完成）/verificationNotes/blockedReason、`steps` 全量替换保留已持久化签收、已签收步骤的重复 `step` 增量签收、签收后的 `status: 'completed'` 完成调用、`task_create` 无签收初始 steps；既有两阶段门禁仍生效（未签收直接 completed 返回原 `[trellis/human_gate]` / `[trellis/verification_gate]` 且 0 次 ask）；**不满足任何前置校验/门禁的调用（未知 slug、阶段耦合错误、未知 step、blocked 缺原因、`checkStepsCompletion` 完成门禁失败、Git 干净度检查失败）不发起询问（0 次 ask）**，审批只发生在全部校验与门禁之后、首次写盘之前。
- [ ] AC5（测试与变异）：`npm test` 全绿（0 fail / 0 skipped）；新增用例覆盖 AC1–AC4 矩阵并含真实记录层的零写入断言（`task_create` 被拒时：task 目录/`task.json` 不存在、模板未播种、`.trellis/templates` 未创建、runtime pointer 未变化）；变异验证（check 阶段在临时副本）：删审批调用 / 拒绝当通过 / 审批挪到写盘后 / Git 门禁挪到审批后 至少转红，证据写入 `review.md` 的「验证证据」。
- [ ] AC6（文档与提示词同步，可核对）：`lib/breadcrumb.js` 的 human 步骤提示、`skills/**` human 文案、`README.md`、`README_EN.md`、`CHANGELOG.md` 已更新；不残留“模型填 `verifiedBy:'human'` 即算用户确认”的旧引导（`grep -n "verifiedBy" lib skills README.md README_EN.md` 人工核对，并用 `formatStepPrompt` human 断言锁定含“审批/批准”语义）。

## 约束与风险

- 依赖 DSH 0.4.0-rc.1 的 `ctx.get('userQuestions').ask` 契约、`validateAsk` 的 `approval` 约束与错误码（见背景）。`timeoutMs` 在 `validateAsk` 中合法，但官方源码注释要求审批类问题不带 `wait`/`timeout`；本插件明确不传两者：**没有内建超时**，工具调用会保持挂起直到用户批准/驳回/关闭卡片、客户端关闭、调用 `signal` 中止或服务失败（`ASK_ABORTED`/`PROVIDER_ERROR`/`NO_PROVIDER`）。这是接受的风险，写入 design。
- Web 0.4.0-rc.1 的 approval 意图（非 `plan-review` id）按**通用问答卡**呈现：`question`/`detail`/`options[].label` 原文展示，`intent.display` 不生效 → 文案放 `question`/`detail`/`options[].label`（中英双语），接受“不是固定审批卡”的观感差异。
- 审批不进入 `userQuestions` 投影、不产生 `approval/asked|decided` 审计；`task.json` 的 `verified/verifiedBy` 是唯一落盘记录，不承诺额外审计。
- desktop/web 已挂 `dsh-user-questions` 与 `dsh-client-ui-user-questions`；headless 或未挂服务的 profile 不能签人工验收（fail-closed，预期）。TUI 应答者在本机 0.4.0-rc.1 安装包中未找到、不作为依据。
- 官方拒绝 subagent 来源会话的人工交互（`DELEGATED_CALLER`；`dsh-subagent` 指导语写明需审批操作自动拒绝）——Trellis 预判并给出“交回父会话/用户”文案，父会话接续签收由联动用例覆盖；不会卡死。
- fake `userQuestions` 的 mock 测试只证明调用契约、写盘顺序与错误映射，**不能证明真实 Web 卡片的呈现、本地化与关闭交互**；真实 desktop/Web 冒烟（approve / reject / 关闭卡片）列为残余人工验证项（不宣称已自动验收）。
- 询问必须发生在全部校验与门禁（含 `checkStepsCompletion` 与 Git 干净度）之后、首次写盘之前，否则会出现“用户先批、随后工具拒绝”的体验；由测试的 0-ask 断言锁定。
- 现有纯函数测试（`applyStepUpdate`）不经过审批，保持原有断言；记录层/工具层新增审批路径需新增测试覆盖。

## 相关代码/文档

- `lib/task.js`：`validateSteps` / `validateStepUpdate` / `applyStepUpdate` / `completionGate` / `checkStepsCompletion` / `validateCreateArgs` / `createTaskRecord` / `updateTaskRecord`
- `lib/index.js`：`createTool` / `updateTool` 定义与 `execute`，`inject`/`apply`
- `lib/breadcrumb.js`：`formatStepPrompt` / `formatStepReminder` 的 human 文案
- `skills/**`、`README.md`、`README_EN.md`、`CHANGELOG.md`
- 官方（DSH 0.4.0-rc.1 安装包）：`@deepseek-ai/dsh-user-questions`（`ask`、`approval` intent、`validateAsk`、`assertLiveRoot`、错误码、投影注释）、`@deepseek-ai/dsh-plan-mode`（ask + plan-review 先例）、`@deepseek-ai/dsh-subagent`（delegation 说明）、`@deepseek-ai/dsh-client-ui-user-questions`（Web 通用问答卡；仅 plan-review 专属）、`@deepseek-ai/dsh-user-approval`（工具权限审批，不采用）、`@deepseek-ai/dsh-client-ui-approval`（工具权限审批 UI，不是 user-questions 应答者）
- 常驻规范：`.trellis/spec/trellis-workflow/task-engine/index.md` 约定 2
