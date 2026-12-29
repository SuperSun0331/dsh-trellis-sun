# Spec Delta

status: approved   # draft | approved（与 design.md 同一套批准标记，owner 批准后才进 impl）

> 本文件记录**本次改动本身对常驻 spec 的增量**：事前写好、随 design 一起评审、归档时机械合并。
> 它与 `dsh-trellis-sun-update-spec` 不是一回事——那里沉淀的是实施中复盘出的教训（事后判断），
> 这里是改动的契约增量（事前提案）。
>
> 硬规则：
> - 目标文件必须是 `.trellis/doc.json` 的 `files` 列表里的文件，或 `$root` 文档下的文件；不要指向任务目录内的产物。
> - `MODIFIED` / `REMOVED` 的旧文本必须与目标文件**当前内容逐字一致**（含空白与标点）。
> - 无增量时不要留空：写「无增量：<原因>」，并同样走批准。
> - 规划期写入本文件必须走 `dsh_trellis_sun_artifact_update`（`write` 在只读守卫下不可用）。

## ADDED

### A1
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：文件末尾，新增二级章节 `## 人工验收签收（feat-12-29-human-gate-approval 沉淀）`
- 新文本：
```text
## 人工验收签收（feat-12-29-human-gate-approval 沉淀）

- **人工签收必须走官方用户问答审批**：任何会新增 `verification: 'human'` 签收的写入（`task_create` 初始 steps、`task_update` 的 `step` 增量与 `steps` 全量替换）都必须先经 `ctx.get('userQuestions').ask()` 以 `intent: { kind: 'approval', approve, reject }` 向用户发起**单个阻塞式询问**（`validateAsk` 约束：单问题、禁 `wait`、禁 `multiSelect`、`detail` 必填、`options` 与 approve/reject 标签一一对应且互不相同；不传 `timeoutMs` 属本插件策略——官方注释要求审批类不带 `wait`/`timeout`），携带调用 `agent` 与 `signal`；用户明确选 approve 才允许写入 `verified: true` + `verifiedBy: 'human'`。**不得**使用 `ctx.approval`（工具权限策略 `never` 会误拒人工验收，语义是工具放行而非验收）。
- **Web 0.4.0-rc.1 的呈现是通用问答卡**：`dsh-client-ui-user-questions` 只对 `plan-review` 给专属评审卡；其他 `approval` 意图（含自定义 id）按通用问答卡渲染 `question`/`detail`/`options[].label`，`intent.display` 不保证生效（仅 `dsh-cua` 的 ApplicationApproval 对其自有 id 消费）。面向用户的文案必须放进 `question`/`detail`/`options[].label`（本插件用中英双语可读文案），`dsh-client-ui-approval` 是工具权限审批 UI、不是 user-questions 的应答者。
- **无额外审计**：不带 `wait`/`timeout` 的审批类询问不进 `userQuestions` 投影、不产生 `approval/asked|decided`；`task.json` 的 `verified`/`verifiedBy` 是唯一落盘记录（本插件不新建持久审批审计）。
- **“新增”按步骤 id 对比**：结果中 effective verification 为 `'human'` 且 `verified === true && verifiedBy === 'human'`、持久化前同 id 步骤不具备该签收的，才需要审批；已签收步骤的重复提交（含重复 `step` 增量）与后续 `status: 'completed'` 完成调用不得再次弹审批；一次调用新增多个签收合并进同一问题的 `detail`（只列新增项），恰好调用一次 `ask`。
- **顺序与零写入**：先完成参数/阶段耦合/步骤更新合法性校验、步骤合并、`status: 'completed'` 的 `storedGate`/`checkStepsCompletion` 与 Git 干净度检查，再发起审批，**最后**首次写盘（`updateTaskRecord` 在唯一 `writeText(task.json)` 前；`createTaskRecord` 在 task.json/模板/pointer 任何写盘前）。校验或任一前置门禁失败时 0 次 `ask`。拒绝、skip/空 `selected`、`custom`、关闭卡片（`ASK_CANCELLED`）、中止（`ASK_ABORTED`）、应答者异常（`PROVIDER_ERROR`）一律 fail-closed：返回 `[trellis/human_gate]` 错误，`task.json` 零写入（`task_create` 被拒时 task 目录/模板/项目模板/runtime pointer 均不产生）。
- **不可用通道一律 fail-closed 且按原因给文案**：无调用 agent、`ctx.get('userQuestions')` 缺省、`agent.session.header.origin === 'subagent'`（官方 `ask()` 会以 `DELEGATED_CALLER` 拒绝；插件侧先判并提示“交回父会话/用户处理”）、官方 `DELEGATED_CALLER` / `CALLER_NOT_LIVE` / `NO_PROVIDER` / `PROVIDER_ERROR` / 未知异常都转成 `[trellis/human_gate]` 错误，不抛未捕获异常；**禁止**回退为模型自填 `verifiedBy: 'human'` 即写盘，也**禁止**改用 `ctx.approval`。父会话接续签收是预期恢复路径（联动测试覆盖）。
- **记录层默认 fail-closed**：`createTaskRecord` / `updateTaskRecord` 未注入审批回调却遇到新增人工签收时必须返回 `ok:false`，防止绕过工具层直写；审批通过不改变 `applyStepUpdate` 的纯函数两阶段门禁（仍先签收、后完成）。
- **提示词与文档同步**：`lib/breadcrumb.js` 的 human 步骤提示、`skills/**`、`README.md`/`README_EN.md`、`CHANGELOG.md` 必须同步为“调用 task_update 申请官方人工审批 → 用户批准 → 落签收；子智能体交回父会话”，不得残留“模型填 `verifiedBy:'human'` 即算用户确认”的旧引导。
- 回归锚点：`test/human-gate-approval.test.js`（mount 级：payload 契约、多签收合并、重复不弹卡、校验/阶段耦合/门禁/Git 失败的 0-ask、错误映射、父会话接续、create 零写入；以及记录层回调顺序/零写入/门禁 0-ask 用例）与 `test/native-steps.test.js`（`collectNewHumanSignoffs` 纯函数 + `formatStepPrompt` 新文案）。
```
- 依据：本任务 AC1–AC6；官方 `@deepseek-ai/dsh-user-questions` 0.4.0-rc.1 的 `ask`/`approval` intent/`validateAsk`/`assertLiveRoot`/投影注释，`dsh-plan-mode` 先例，`dsh-client-ui-user-questions` 的 `planReviewOf` 仅识别 `plan-review`，`dsh-subagent` delegation 说明。

## MODIFIED

### M1
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：`## 任务执行引擎约定` 第 2 条的“步骤验证门禁”子项
- 旧文本：
```text
   - **步骤验证门禁**：`applyStepUpdate` 只在验证条件已持久化时放行 `status: 'completed'`——
     `'ai'` 要求 `current.verified === true`；`'human'` 要求 `current.verified === true &&
     current.verifiedBy === 'human'`（模型自证自签被物理拒绝），强制**两阶段提交**；
```
- 新文本：
```text
   - **步骤验证门禁**：`applyStepUpdate` 只在验证条件已持久化时放行 `status: 'completed'`——
     `'ai'` 要求 `current.verified === true`；`'human'` 要求 `current.verified === true &&
     current.verifiedBy === 'human'`（模型自证自签被物理拒绝；人工签收写入前还必须经官方用户问答审批取得用户同意，见文末“人工验收签收”节），强制**两阶段提交**；
```

## REMOVED

无。

## 合并记录（由 `dsh-trellis-sun-finish-work` 归档时填写，实施者不要预填）

| 条目 | 结果 | 说明 |
|------|------|------|
| A1 | applied | 2026-12-29 收尾时机械合并：在 `.trellis/spec/trellis-workflow/task-engine/index.md` 末尾追加 `## 人工验收签收（feat-12-29-human-gate-approval 沉淀）`（heading 合并前不存在）；逐字追加，保留 CRLF。 |
| M1 | applied | 2026-12-29：`## 任务执行引擎约定` 第 2 条“步骤验证门禁”旧文本在 spec 中逐字命中 1 处并替换为新文本；`git diff --check` 0。 |
