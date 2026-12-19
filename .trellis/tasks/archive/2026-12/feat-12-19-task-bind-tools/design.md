# Feature Design — 模型侧 task bind / unbind 工具

status: approved
execution_lane: quick

## 目标与非目标
### 目标
- 模型可显式绑定既有未完成任务、可解除当前会话绑定回到 `no_task`，并即时刷新摘要/阶段。
- 校验和写盘收敛到 `lib/task.js`，工具仅负责上下文解析与缓存刷新；规划期只读不能通过 bind 逃逸。

### 非目标
- 不改 Web `/api/bind` 路由校验；不做父子任务；不改变 create/update/skip 既有语义。

## 方案
- `lib/task.js` `bindSessionToExistingTask(dshFs, root, sessionId, slug, opts)`：顺序校验
  `safeSlug` 非空 → `SLUG_CHARSET` → `path.relative(tasksDir, taskDir) === safeSlug` 且不含分隔符
  → `stat(task.json)` 存在 → `JSON.parse` 对象 → `status` 属于 `TASK_STATUSES` → 非 `completed`
  → `bindTaskPointer(..., '.trellis/tasks/<slug>')`；返回 `{ok:true, taskJson, sessionFile}` 或 `{ok:false,error}`。
- `lib/index.js`：在 create 工具后、skip 工具前注册 `dsh_trellis_sun_task_bind` / `_unbind`；
  输出字段全为 string/null/boolean 且 `additionalProperties:false`；bind 失败填满 null 避免
  lossless JSON 的 undefined；成功后 `invalidateSummary` + `await refreshSessionSummary(root, sessionId, inline)`；
  unbind 用 `unbindTaskPointer` 写 `current_task:null`（writePointerFile 保留其它字段）；两者捕获
  `FS_SANDBOX_DENIED` 映射 `[sandbox: ...]`。
- `lib/readonly.js`：`PLANNING_TRIM` 加 `dsh_trellis_sun_task_bind`、`dsh_trellis_sun_task_unbind`；
  `UNDECIDED_TRIM` 不加；更新注释与 undecided 指令文案。
- 文档：README/README_EN 只读表与工具清单同步；task-engine spec delta 更新授权工具列表。

## 验证
1. `node --check lib/index.js lib/task.js lib/readonly.js`
2. 新测试 `test/task-bind-tools.test.js`（注册、成功 bind/unbind、六类拒绝零写入、unbind→skip、
   late-bind 刷新）与 `test/readonly.test.js` 更新
3. `npm test` 全量。

## 风险与回滚
- bind 切换活动任务会改变 artifact 默认落点；工具描述要求先征得用户同意，拒绝 completed。
- 回滚：git revert；不涉及持久格式变化（仅复用现有 runtime pointer）。
