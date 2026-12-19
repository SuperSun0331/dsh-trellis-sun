# Feature PRD — 模型侧 task bind / unbind 工具

## 背景
上游 `b8e76fe`：此前新会话只能用 `task_create` 建新任务（拒绝同名），已绑定会话无法回到
`no_task`，也无法先解绑再 `task_skip`。需要把 Web chip 已具备的会话↔任务指针能力暴露给模型。

## 范围
### In Scope
- `lib/task.js`：新增 `bindSessionToExistingTask`（写前全套校验：slug 字符集/非空、`path.relative`
  直接子段、`task.json` 存在且可解析、合法 `status`、拒绝 `completed`；通过后复用 `bindTaskPointer`）。
- `lib/index.js`：注册 `dsh_trellis_sun_task_bind`（参数 slug/cwd）与
  `dsh_trellis_sun_task_unbind`（参数 cwd），输出 lossless JSON（可选 null），写后
  `invalidateSummary` + `refreshSessionSummary`，沙箱拒绝映射为现有 `[sandbox: ...]` 错误。
- `lib/readonly.js`：`PLANNING_TRIM` 增加 bind/unbind；`UNDECIDED_TRIM` 保持可用（允许未建任务
  会话绑定已有任务）；更新只读指令文案。
- README/README_EN 工具表、只读裁剪表和工具清单同步。
- 测试：bind 成功并刷新摘要/阶段；非法 slug/不存在/解析坏/非法 status/completed 时零写入；
  unbind 保留平台字段并回到 no_task；unbind 后可 skip；late-bind 不覆盖更新绑定。

### Out of Scope
- 不改 Web `/api/bind` 路由语义（仅存在性校验；未来若统一再同步）。
- 不做父子任务（后续任务）。

## 验收标准
- [ ] 新工具注册并在工具描述/README 中出现；bind/unbind 输出 schema 为 lossless JSON。
- [ ] 合法 bind 成功切换活动任务与阶段；所有拒绝路径不改变 session pointer（零写入）。
- [ ] planning 态 deny 集含 bind/unbind；undecided 态不含。
- [ ] 全量 `npm test` 通过（原 434 + 新增用例），无回归。
