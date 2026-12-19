# Feature Design — 父子任务支持

status: approved
execution_lane: quick

## 目标与非目标
### 目标
- 建立单父 `parentSlug` 数据契约、宿主端图校验/状态级联、Web 端链式折叠树。
### 非目标
- 不做多父/循环图编辑、不做权限继承；不改 create/update/skip/bind 的既有绑定语义。

## 方案
- **数据层** `lib/task.js`：
  - `buildTaskJson` 有合法 `parentSlug` 才写入（缺省不产生键）；`validateParentSlug` 返回规范化
    `{ok,parentSlug}`，缺省/null → null，空串/非字符串/`.`/`..`/越字符集拒绝。
  - `validateCreateArgs` 校验并带出 `parentSlug`；`createTaskRecord` 传入 `buildTaskJson`。
  - `validateUpdateArgs`：`parentSlug === undefined` 表示不改，`null` 表示清除，其余经校验；
    仅 'parentSlug' 的更新也算有效更新；`updateTaskRecord` 写盘时 string 写入 / null `delete`。
  - `cascadeParentStatus`：读 child → 校验 parentSlug（跳过无效/自引用）→ active parent 存在且非
    archived/completed → 扫 tasks 目录（resolve 每个 name/task.json，兼容不同 fs target 形态）聚合
    同父 sibling status → any in_progress 推进父 status 与 planning stage；all completed 置
    completed 并写 `auto-<stage>` completed steps（`verification:'none',verified:true`）；
    `checkStepsCompletion` 通过后直接 `dshFs.writeText`（无 git 门禁，内部写）；异常/无变化 skip。
- **看板** `lib/board.js`：
  - `readTask` 增加 `parentSlug: string|null`；`normalizeParentLinks(tasks)` 在 `bySlug` 上沿父链
    查自引用/重复（环）/缺失，非法或非字符串/空 → null；返回新对象，合法记录原样，不裁剪任务。
  - `buildBoard` 的 `tasks = normalizeParentLinks([...bySlug.values()])`，归档父与 active 同表，
    因此归档父链接保留。
- **工具** `lib/index.js`：create/update schema 增 `parentSlug`（string|null）；update 成功后
  `await cascadeParentStatus(...)` 包在 try/catch（best-effort），再做既有摘要刷新。
- **类型/文档**：`BoardTaskRecord.parentSlug?`；README/README_EN 父子树功能与工具参数；FORK 记录上游合并；
  task-engine spec 新增约定 12。
- **客户端** `lib/client.js`：
  - `buildTaskTree(tasks)` 纯函数：bySlug/children/roots/subtree（前序，防环）；`isEntryVisible`
    逐级检查祖先 expanded；`childGroupId`；`RelationTag`（`TB.R.pill` + border + well 底 +
    textSecondary）；`ChildToggle`（button，chevron + `childrenCount`，aria-expanded / 条件 aria-controls /
    aria-label，phrasing-only）。
  - `KanbanBoard`：others → tree；`useState(initialCollapsed)` 种子为所有有直接子任务者折叠；
    duck-type `has` 兼容跨 realm；navigable 仅可见项；group 递归渲染 `nodeFor`（父 + 子
    `role=group`），映射 KanbanTaskItem 新 props depth/childCount/expanded/onToggleChildren。
  - `KanbanExpandedModal`：同样 useState 种子折叠；`expanded = q!=='' || !folded.has(slug)`；
    搜索时 toggle 点击 early-return；groups 用 roots 分到进行中/规划中/归档；visibleSlugs 用
    visibleEntries；`row(entry)` 增加 depth 缩进/chain 样式/父/子标签；`renderEntries(roots)` 前序递归，
    toggle 放在与 row 同一 flex 行（兄弟按钮，不嵌套），展开时渲染子 `role=group`。
  - CSS 增 `.tw-chain-link/.tw-chain-toggle/.tw-chain-pill` 过渡与 hover，并加入 reduced-motion 关闭列表。

## 验证
1. `node --check lib/task.js lib/board.js lib/index.js lib/client.js`
2. `node --test test/parent-child.test.js test/client-theme.test.js test/client-polish.test.js`（覆盖数据/工具/UI）
3. `npm test` 全量（原 437 + 新增 9 条 → 446）。

## 风险与回滚
- 级联为便捷聚合而非强一致事务：子写成功后级联失败不回滚子，符合 best-effort；人工 update 仍可修正父。
- 父子链接仅数据关联，无权限/绑定副作用；UI 默认折叠防止层级撑爆浮层。
- 回滚：git revert 本任务；历史任务不含 parentSlug 时读出 null，不迁移。
