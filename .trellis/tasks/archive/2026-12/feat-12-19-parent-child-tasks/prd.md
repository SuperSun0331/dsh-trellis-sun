# Feature PRD — 父子任务支持

## 背景
上游 `95599a2` 引入单父任务关系：模型可给 `task_create` / `task_update` 传 `parentSlug`，任务看板按父子树展示、子任务状态变化自动汇总父任务，宿主对非法链接（自引用/悬空/成环）做归一化。本分支合并该能力并适配自有 v2 看板 UI。

## 范围
### In Scope
- `lib/task.js`：`parentSlug` 写入 `buildTaskJson`；`validateParentSlug`（字符集/非空/拒 `.`/`..`）；
  `validateCreateArgs`/`validateUpdateArgs`/`updateTaskRecord` 全链路支持（`null` 清除、未传保留）；
  `cascadeParentStatus`：兄弟 `in_progress` → 父 `in_progress` 且规划型 stage 推进到可写阶段；
  全部 sibling `completed` → 父 `completed` 并生成可过校验的 completed steps；
  已完成父不重写；归档/缺失父跳过。
- `lib/board.js`：`readTask` 输出 `parentSlug: string|null`；`normalizeParentLinks` 对自引用、悬空、
  环路降级为 null（保留归档父链接）；`buildBoard` 在组装后调用归一化；纯读不改缓存对象。
- `lib/index.js`：create/update 工具参数 schema 增加 `parentSlug`；update 成功后 best-effort 调
  `cascadeParentStatus`，不改 session 绑定。
- `lib/types/index.d.ts`：`BoardTaskRecord.parentSlug?`。
- `lib/client.js`：中英文关系文案；`buildTaskTree` 投影父子树；`RelationTag` / `ChildToggle`
  （中性描边 pill）；`KanbanBoard` 浮层与 `KanbanExpandedModal` 大看板链式折叠：
  所有有直接子任务的父默认折叠、子行仅在全部祖先行展开时可见、折叠控件与行按钮同级不嵌套、
  `aria-expanded`/`aria-controls`/`role=group` 接线、搜索强制展开但点击不翻转内存折叠态、
  隐藏子行不参与 ↑/↓ 导航。
- README/README_EN/FORK 文档与 task-engine spec（新增约定 12）。

### Out of Scope
- 不支持多父/任务内任意图编辑；不把父子关系用于工具权限隔离；不改现有单会话绑定规则。
- 不改归档 `/api/bind` 语义；不做子任务自动创建。

## 验收标准
- [ ] `parentSlug` 在 create/update/read 全链路正确写入/保留/null 清除；非法值在写前拒绝。
- [ ] `readTask` 始终输出 `parentSlug`（旧任务/畸形值为 null）；`normalizeParentLinks` 保留合法及
      归档父链接、降级自引用/悬空/成环，且不修改输入对象。
- [ ] `cascadeParentStatus` 的推进/完成/已完成父不重写/缺失父跳过均通过；`task_update` 工具调用触发级联。
- [ ] 浮层与大看板均默认折叠父下子行、可展开、aria 契约正确、搜索强制展开且不翻转折叠记忆、3 层
      中间父默认折叠、隐藏子行不进入键盘导航。
- [ ] 全量 `npm test` 通过（原 437 + 新增用例），无回归。
