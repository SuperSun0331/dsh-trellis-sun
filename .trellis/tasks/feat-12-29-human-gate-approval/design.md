# Feature Design

status: approved   # draft | approved
execution_lane: standard

## 目标与非目标

### 目标（Goals）

- 把 `verification: 'human'` 的步骤签收从“模型自填 `verifiedBy: 'human'`”改为经 DSH 官方 `userQuestions` 的 `approval` intent 向用户发起阻塞式询问；用户明确选择 approve 才落 `verified: true` + `verifiedBy: 'human'`。
- 无通道（无 `userQuestions`/无调用 agent）、无应答者（`NO_PROVIDER`）、subagent 来源（预判 + `DELEGATED_CALLER`）、拒绝/跳过/空选择/关闭/中止/应答者异常一律 fail-closed：返回 `[trellis/human_gate]` 可操作错误（按原因区分文案）、零写入、不抛未捕获异常。
- 保留既有两阶段完成门禁与任务完结门禁；已签收后的完成调用、重复提交、AI/none 步骤不重复弹卡；审批发生在**全部校验与门禁之后、首次写盘之前**。

### 非目标（Non-goals）

- 不使用 `ctx.approval`（工具权限审批 seam）：受会话审批策略 `never` 影响（会误拒人工验收）、语义是“允许执行工具”不是“验收是否通过”，审计事件也不是验收记录。
- 不新增自定义 UI、路由、配置项，不实现 `plan-review` 式专属卡片（Web 0.4.0-rc.1 对非 plan-review 的 approval 意图走通用问答卡，这是官方行为）。
- 不转发/代理 subagent 的人工交互（官方以 `DELEGATED_CALLER` 拒绝，父会话负责）。
- 不写 `userQuestions` 投影、不新建审批审计存储（官方：不带 wait/timeout 的审批类询问 stay out of projection；`task.json` 的 `verified/verifiedBy` 为唯一落盘记录）。
- 不改 AI/none 验证语义、任务绑定、阶段机、归档/产物/看板工具与 Web 客户端代码。

## 需求拆解与实现方案

### 涉及模块与边界

- **`lib/task.js`（领域/记录层）**
  - 新增导出纯函数 `collectNewHumanSignoffs(existingSteps, nextSteps)`：按 step id 对比，返回“结果中 effective verification 为 `'human'` 且 `verified === true && verifiedBy === 'human'`，而持久化前同 id 步骤不具备该签收”的步骤数组。`verificationOf` 继续复用（`verify: true` 为 `ai` 别名）。
  - `createTaskRecord` / `updateTaskRecord` 接受注入的异步审批回调 `exec.requestHumanApproval(steps, { slug, title, action })`（放在 `exec`/options 参数里，不新增全局状态）：
    - **`createTaskRecord`**：在已存在性检查、`buildTaskJson`（args 已由工具层校验/规范化）之后，**首次 `writeText` 之前**计算 `collectNewHumanSignoffs([], taskJson.steps)`；非空时 await 回调；回调返回 `{ ok: true }` 才继续原有写盘（task.json → 播种模板 → `.trellis/templates` 初始化 → runtime pointer）；回调返回 `{ ok:false, error }` 直接返回该错误，**任何写盘都不发生**（无目录、无模板、无 pointer）。
    - **`updateTaskRecord`**：在 steps 合并（`args.steps` 全量替换 / `args.step` 增量）与 `status: 'completed'` 的 `storedGate` → `checkStepsCompletion` → `checkGitCleanliness` 全部通过之后、**唯一一次 `writeText(task.json)` 之前**，计算 `collectNewHumanSignoffs(storedSteps, taskJson.steps)`；非空时 await 回调；拒绝则返回 `{ ok:false, error }` 且零写入（不写 task.json、不写 pointer、不刷新摘要）。校验/门禁失败先返回，**不发起审批**（0 次 ask）。
    - 回调缺省而存在新增人工签收 → 记录层默认 fail-closed，返回 `[trellis/human_gate]` 错误（防止绕过工具层直写）。
  - 图查询结论（codebase-memory，`trace_path` inbound，后经交付代码核对）：生产代码里 `updateTaskRecord` 只有 1 个调用方——`lib/index.js` 中 `dsh_trellis_sun_task_update` 工具的 `execute`（实际调用位于 `lib/index.js` 的 `updateTaskRecord(` 调用行；测试直接调用该记录层函数）；`createTaskRecord` 被工具与测试直接调用。改动边界清晰：领域函数 + index.js 工具适配层。
- **`lib/index.js`（工具适配层）**
  - 新增 `requestHumanApproval(exec, target, steps)`（`ctx` 由 `apply` 闭包捕获）：返回 `{ ok: true } | { ok: false, error }`，按官方契约构造并 `await ctx.get('userQuestions').ask({ questions: [q], agent: exec.agent, signal: exec.signal })`。
  - `createTool` / `updateTool` 的 `execute` 调用 `createTaskRecord` / `updateTaskRecord` 时注入 `requestHumanApproval: (steps, target) => requestHumanApproval(exec, target, steps)`；其它参数/结果形状不变。
  - 错误映射与文案（见下）；工具描述（`task_create` / `task_update` / `step.verifiedBy`）更新为“人工签收需要经官方问答向用户发起审批；子智能体无法签收”。
- **`lib/breadcrumb.js`（运行时提示词）**
  - `formatStepPrompt` 的 `verifying + human` 分支与 `verification === 'human'` 提示改为：“调用 `dsh_trellis_sun_task_update` 写入 `verified: true` + `verifiedBy: 'human'` 发起官方人工验收审批，等待用户批准；不得自签；子智能体遇到人工步骤把结果交回父会话/用户”。（只改文案，不改 `findActiveStep` 优先级/状态机；`formatStepReminder` 是通用单行文案、不含 human/verification 内容，经核对无需改动。）
  - 同步更新 `test/native-steps.test.js` 的 `formatStepPrompt` 断言（必须断言含“审批/批准”语义，防止文案漂移）。
- **`skills/**`**：`skills/dsh-trellis-sun-refactor/SKILL.md`、`skills/_templates/work-types.md` 等提到 human 步骤的文案同步为“主会话发起官方审批、用户批准后落签收；子智能体交回父会话”。
- **`README.md` / `README_EN.md` / `CHANGELOG.md`**：工具说明、人工验收行为（headless/CI 与 subagent 的 fail-closed 影响）、变更记录（不抬版本）。
- **测试**：新增 `test/human-gate-approval.test.js`（mount 级：真实注册工具 + 假 `userQuestions` 服务 + stub fs/webServer；记录层回调顺序/零写入/门禁 0-ask 用例也在该文件）；`test/native-steps.test.js` 补 `collectNewHumanSignoffs` 纯函数单测与 `formatStepPrompt` 新文案断言；技能/README 文案断言并入 `test/human-gate-approval.test.js`。

### 核心数据流与逻辑拆解

```text
dsh_trellis_sun_task_update / task_create (execute)
  → index.js：resolve cwd → allowlist → sandboxPolicy → validateCreateArgs / validateUpdateArgs（原有）
  → task.js：
      create：已存在性检查 → buildTaskJson → newSignoffs = collectNewHumanSignoffs([], steps)
      update：读 task → 合并 args.steps / applyStepUpdate(args.step)
              → status==='completed' 时：storedGate(checkStepsCompletion) → checkStepsCompletion(merged) → checkGitCleanliness
              → newSignoffs = collectNewHumanSignoffs(storedSteps, merged steps)
      （任何校验/门禁失败→直接返回错误，0 次 ask）
      ├─ newSignoffs 为空 → 原流程（update: 写 task.json；create: 写 task.json + 模板播种 + pointer）
      └─ 非空 → await exec.requestHumanApproval(newSignoffs, { slug, title, action })
            ├─ agent 缺失 → fail
            ├─ origin === 'subagent' → fail（“交回父会话/用户”）
            ├─ ctx.get('userQuestions') 缺省 → fail（无官方问答通道）
            ├─ ask({ questions: [q], agent, signal })             // 不带 wait/timeoutMs/multiSelect/remember
            │     ├─ 抛错：NO_PROVIDER / DELEGATED_CALLER / CALLER_NOT_LIVE / ASK_CANCELLED / ASK_ABORTED / PROVIDER_ERROR / 未知 → fail（按 code 映射）
            │     ├─ 非 approve（reject / skip / selected 不唯一 / custom）→ fail（未通过）
            │     └─ approve → { ok: true } → 继续原写盘（args 已含 verified:true + verifiedBy:'human'）
            └─ fail：返回 { ok:false, error:'[trellis/human_gate] …' }，零写盘
  → 成功写盘 → 原有结果（create：seeded/initialized/pointer；update：cascade / invalidateSummary / refreshSessionSummary / summary）
```

实现顺序铁律：**校验与全部门禁 → 合并 → 计算新增签收 → （如需）审批 → 首次写盘**；`task_update` 的 `step` 增量与 `steps` 全量替换都在合并后计算一次；`task_create` 以空持久化 steps 为基线计算；审批只在全部前置校验/门禁通过后发生。

### 契约变更

- 记录层（模块内部契约）：`createTaskRecord` / `updateTaskRecord` 的 `exec`/options 新增可选 `requestHumanApproval(steps, context)` 异步回调：入参为**仅新增**的签收步骤与 `{ slug, title, action: 'create' | 'update' }`；返回 `{ ok: true } | { ok: false, error }`；每次调用至多调用一次；无回调且新增人工签收 → 返回 `ok:false` + `[trellis/human_gate]` 错误（fail-closed）；回调必须在首次写盘前完成。
- 工具行为：`dsh_trellis_sun_task_create` / `dsh_trellis_sun_task_update` 在**新增人工签收**的调用中会先发起 1 次官方问答；错误统一带 `[trellis/human_gate]` 前缀；参数与 output schema 不变；无新增配置字段。
- 官方 `ask` 请求形状（被测试钉住）：
  - `question`: `{ id: 'human-verification', question, detail, options: [{ label: approveLabel }, { label: rejectLabel }], intent: { kind: 'approval', approve: approveLabel, reject: rejectLabel } }`；不带 `display`（Web 通用卡不消费它）、不带 `remember`、不带 `multiSelect`。
  - 文案（不依赖本地化机制，直接中英双语可读）：`approveLabel = '确认通过 / Approve'`、`rejectLabel = '驳回 / Reject'`；`question` 为“人工验收：是否确认通过以下步骤？/ Human verification: approve the following steps?”；`detail` 列出任务 `slug`、`title` 与每个新增签收步骤的 `id`、`title`，并注明“批准=签收 `verified:true/verifiedBy:'human'`；驳回或关闭=不签收”。
  - 请求级：`{ questions: [q], agent: exec.agent, signal: exec.signal }`；**不传** `timeoutMs`、`wait`（`validateAsk` 对 approval 只禁止 `wait`；`timeoutMs` 合法但官方注释要求审批类不用，本插件策略为不传 → 无内建超时，挂起至用户操作/客户端关闭/signal abort/服务失败）。
  - 批准判定：`answers` 中 `id === 'human-verification'` 的项 `selected.length === 1 && selected[0] === approveLabel && custom === undefined`；否则视为未通过（reject、skip、空 selected、custom 均未通过）。
- 错误映射（每次均返回 `{ ok:false, error:'[trellis/human_gate] …' }`，`ok:false` 的其他字段按工具既有 shape 填 null）：
  - `agent` 缺失 → “没有可询问的用户会话：人工验收需要在面向用户的交互式 Web 会话里调用。”
  - `origin === 'subagent'`（预判）或官方 `DELEGATED_CALLER` → “子智能体会话不能完成人工验收：官方审批只面向用户会话；请把该步骤的验收结论交回父会话/用户处理。”
  - `ctx.get('userQuestions')` 为 `undefined` → “当前 profile 未提供官方问答通道（@deepseek-ai/dsh-user-questions）；请在带官方问答界面的交互式 Web 会话中完成人工验收，或为部署启用该服务。”
  - `NO_PROVIDER` → “没有可用的审批应答者（headless/CI 或无界面环境）；人工验收只能在带官方问答通道的交互式 Web 会话中完成。”
  - `CALLER_NOT_LIVE` → “当前调用不属于存活的用户会话，无法发起人工审批；请在用户会话中重试。”
  - `ASK_CANCELLED` → “用户关闭了人工验收审批，未签收（未写盘）。”
  - `ASK_ABORTED` → “人工验收审批被取消/中止，未签收（未写盘）。”
  - `PROVIDER_ERROR` / 其他 code / 未知异常 → “人工验收审批失败（<code 或 unknown>）：<message>；未签收（未写盘）。”
- 工具描述、`lib/breadcrumb.js` 提示词、`skills/**`、`README.md`、`README_EN.md`、`CHANGELOG.md` 同步更新。

### 关键技术选型与取舍

- **选 `userQuestions` 的 `approval` intent，不选 `ctx.approval`**：`ctx.approval.request` 受会话 `never` 策略影响（CI/禁用权限提示会把人工验收一并拒掉），审计事件 `approval/asked|decided` 语义是工具放行；`userQuestions` 是官方“让用户决定”通道（`plan-mode` 的 `plan-review` 用同一 seam），支持 Web 应答者、无应答者 `NO_PROVIDER` fail-closed、subagent 来源由官方 `CALLER_NOT_LIVE`/`DELEGATED_CALLER` 拒绝。
- **Web 0.4.0-rc.1 的呈现限制已知并接受**：`dsh-client-ui-user-questions` 的 `planReviewOf` 只识别 `plan-review`；非 plan-review 的 approval 意图走通用问答卡（question/detail/options 原文渲染），`intent.display` 不生效（只有 `dsh-cua` 的 ApplicationApproval 对其自有 id 消费）。因此文案放 `question`/`detail`/`options[].label`（中英双语），保留 `intent: { kind:'approval', approve, reject }` 作为官方语义标签并满足 `validateAsk` 约束（单问题、options 与标签一一对应、无 wait、无 multiSelect、detail 必填、无 remember）。
- **不传 `timeoutMs`**：官方注释要求审批类不带 wait/timeout（timed 会让 share viewer 也能回答）；代价是无内建超时——挂起至用户操作、客户端关闭、signal abort、服务失败。用户可在卡片关闭/驳回解除，turn abort 走 `ASK_ABORTED`。
- **一次调用一张卡**：一次调用新增多个签收时合并进同一问题的 `detail`（只列新增项），只问一次；批准后按 args 写入全部（包括已有签收保留）。
- **重复不弹卡**：按步骤 id 的“签收布尔”比较（effective verification `'human'` && `verified === true` && `verifiedBy === 'human'`）；已持久化签收的 `steps` 全量替换、重复 `step` 增量签收、后续 `completed` 调用不再询问。
- **审批排在全部门禁之后**：`updateTaskRecord` 的 `storedGate`（替换时检查持久化步骤）、`checkStepsCompletion`、`checkGitCleanliness` 失败都会在审批前返回错误 → 不发生“用户先批、随后工具拒绝”；由测试用例 12/13 断言 0 次 ask。
- **记录层也 fail-closed**：回调缺省不静默放行。
- **无配置开关、无额外审计**：人工验收的安全语义不应有“关闭审批即自签”的回退；审批不写入问答投影、不产生 `approval/asked|decided`；`task.json` 的 `verified/verifiedBy` 为唯一落盘记录；headless/CI 需要时把步骤改成 `ai`/`none` 或改由交互式 Web 签收（文档说明）。

## 验证计划

- 每项验收标准对应的可执行验证命令：
  1. `npm test`（node --test；全量 + 新增用例）→ AC1–AC6
  2. `node --check lib/task.js && node --check lib/index.js && node --check lib/breadcrumb.js` → 语法
  3. 变异验证（check 阶段在临时副本进行，记录到 `review.md` 的「验证证据」）：(a) 删除审批回调调用；(b) 拒绝/不可用路径返回 `ok:true`；(c) 把审批挪到写盘之后；(d) 把 reject 当 approve；(e) 把审批挪到 `checkGitCleanliness` 之前 → 对应新增用例必须转红。
- 新增测试用例（`test/human-gate-approval.test.js`，mount 级 + 假 `userQuestions` + stub fs/webServer，含记录层用例；`test/native-steps.test.js` 只放纯函数与文案断言）：
  1. **approve 基本路径**：root 会话 `task_update` 用 `step` 增量写 `verified:true, verifiedBy:'human'` → 恰好 1 次 ask；payload 满足 AC1（单 question；`intent.kind==='approval'`；`intent.approve===options[0].label`、`intent.reject===options[1].label` 且两标签不同；options 长度 2；无 remember/multiSelect/display；`detail` 含任务 slug 与步骤 id/title；`question`/`detail`/label 非空且可读；`agent`/`signal` 为传入对象；无 wait/timeoutMs）；写盘成功且 `verifiedBy==='human'`；随后 `status:'completed'` 不再 ask（ask 仍为 1）。
  2. **多签收合并**：`steps` 全量替换（或 `task_create` 初始 steps）一次新增 2 个 human 签收 → 恰好 1 次 ask，`detail` 同时包含两个 id/title、不含未新增项；approve → 两个都写入；reject → 零写入。
  3. **已有 + 新增**：`steps` 全量替换保留一个已签收步骤并新增另一个 → 1 次 ask 且 `detail` 只含新步骤；approve → 新签收落盘、既有签收不变。
  4. **reject**：选 reject → `ok:false` + `[trellis/human_gate]`，`task.json` 原文不变（deep equal / 字符串相等），无写入调用记录。
  5. **skip/空/custom**：`selected: []`、或带 `custom` 文本、或两项同时选 → 未通过 → `ok:false` + 前缀错误，零写入。
  6. **ASK_CANCELLED / ASK_ABORTED**：stub 抛对应 code → 错误含可操作文案与前缀，零写入。
  7. **无 userQuestions 服务**：`ctx.get('userQuestions')` 为 `undefined` → 不抛异常、`ok:false`、错误提及 `@deepseek-ai/dsh-user-questions` 与交互式 Web、零写入、0 次无法计 ask（未调用）。
  8. **无 agent**：execute 传无 agent 的 exec → `ok:false` + 前缀错误、零写入、ask 0 次。
  9. **subagent 与官方错误码**：(a) `origin:'subagent'` → ask 0 次、`ok:false`、错误含“交回父会话/用户”且带前缀、零写入；(b) stub 抛 `DELEGATED_CALLER` → 同文案；(c) `CALLER_NOT_LIVE` / `PROVIDER_ERROR` / 无 code 的未知 Error → 各自映射为前缀错误、不抛未捕获异常、零写入。
  10. **父会话接续（联动）**：同一任务先由 `origin:'subagent'` agent 调用签收 → 0 次 ask、`ok:false`（含“交回父会话/用户”）、task 未变；随后同一任务由 root agent（`origin` 缺省、同 cwd）发起同一签收 → 恰好 1 次 ask、approve → 写入 `verified:true/verifiedBy:'human'`、随后 `completed` 成功；ask 总计数 1。
  11. **非签收调用 0 次 ask**：AI verified；`verification:'none'`；title/verificationNotes/blockedReason 更新；AI/none 完成；`task_create` 无签收 steps；已签收后 completed；已签收步骤重复 `step` 增量签收同值 → ask 0 次。
  12. **前置校验失败 0 次 ask 且零写入**：未知 slug；阶段耦合错误（如 planning stage + status in_progress）；未知 step id；blocked 缺原因；坏 `verification` 值；`task_update` 校验错误 → ask 0 次、错误为原错误、无写盘。
  13. **完成门禁 / Git 失败 0 次 ask**：同一调用同时新增 human 签收并 `status:'completed'` 而 (a) `steps` 替换时 `storedGate` 失败、(b) 合并后 `checkStepsCompletion` 失败、(c) `checkGitCleanliness` 脏 → 返回原错误、ask 0 次、零写盘。
  14. **记录层**：直接 `updateTaskRecord` / `createTaskRecord` 不注入回调 + 新增签收 → `ok:false` + `[trellis/human_gate]`、零写入；回调返回 `{ok:false,error}` → 零写入；回调收到恰为新增签收（id/title）与 `{slug,title,action}`；回调被调用时 task.json 尚未写入（在回调内断言 fs 未写）且只调用一次；无新增签收不调用回调。
  15. **create 被拒零写入**：`task_create` 选 reject → 新 task 目录不存在、`task.json` 不存在、无播种模板、`.trellis/templates` 未创建、runtime pointer 未变化（fresh root 下不存在/既有内容未变）。
  16. **文案断言**：`formatStepPrompt` human verifying 分支含“审批/批准/官方问答卡/交回父会话”语义且不含旧句；`formatStepReminder` 为通用文案、不含 human 专用表述（已核对，无需改动）；`skills/**`、`README.md`、`README_EN.md` 的 human 文案/工具说明已更新（`grep` 检查旧引导不存在）；`CHANGELOG.md` Unreleased 有记录。

## 风险与回滚

- 风险点：
  1. 官方 `userQuestions.ask` 契约/错误码随 DSH 升级漂移（已按 0.4.0-rc.1 源码锁定请求形状与错误码；`engines.dsh` 上界 `<0.5.0-0`）。
  2. **无内建超时**：审批卡展示期间工具调用保持挂起，直到用户批准/驳回/关闭、客户端关闭、signal 中止或服务失败（`ASK_ABORTED` / `PROVIDER_ERROR` / `NO_PROVIDER`）。用户关闭卡片按未通过处理，不影响会话继续。
  3. **Web 呈现是通用问答卡**（非固定审批卡、`intent.display` 不生效）：中英双语文案放 question/detail/options；观感与 plan-mode 的评审卡不同，属官方 0.4.0-rc.1 行为。
  4. **无额外审计**：审批不进 userQuestions 投影、不产生 approval/asked|decided；`task.json` 的 `verified/verifiedBy` 为唯一落盘记录。
  5. headless/CI 或未挂 `dsh-user-questions` 的 profile 无法签人工验收（有意 fail-closed）；存量依赖“模型自填 verifiedBy”的流程会从静默通过变为明确失败，步骤可改 `ai`/`none` 或到交互式 Web 签收；文档/CHANGELOG 说明。
  6. subagent 评审者进入人工步骤 → `[trellis/human_gate]` 错误并交回父会话（官方 delegation 语义），不会死锁（不发起 ask）；父会话可接续签收（用例 10）。
  7. fake `userQuestions` 的 mock 测试只证明调用契约/门禁顺序/错误映射，**不能证明真实 Web 卡片的呈现、本地化与关闭交互**；真实 desktop/Web 冒烟（approve / reject / 关闭卡片）列为残余人工验证项，不宣称自动验收通过。
  8. 询问若未放在 `checkStepsCompletion` / Git 干净度之后会出现“用户先批、随后工具拒绝”；design 的时序与用例 12/13 的 0-ask 断言锁定此点。
- 回滚策略：本改动无数据/配置迁移；`git revert` 业务提交即回到模型自签语义（既有已签收的 `task.json` 仍合法）；不改 `.trellis` 历史产物。

## 人审检查点

- [ ] 需求拆解完整，实现方案清晰
- [ ] 设计已获用户确认（status=approved）后再进入实现
