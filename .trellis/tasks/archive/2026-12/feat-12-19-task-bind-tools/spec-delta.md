# Spec Delta

status: approved

## ADDED

（无）

## MODIFIED

### M1
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：任务执行引擎约定 4（第 50–56 行）
- 旧文本：
```text
  - 三态授权（`lib/readonly.js` `authorizationOf`）：`undecided`（无任务且未跳过）→
    仅裁剪 `write`/`edit`/`apply_patch` + 任务写工具（`dsh_trellis_sun_task_update` / `dsh_trellis_sun_artifact_update` /
     `dsh_trellis_sun_task_archive` / `dsh_trellis_sun_ui_update`），`dsh_trellis_sun_state` / `dsh_trellis_sun_task_create` /
    `dsh_trellis_sun_task_skip` 与其余工具（含其他插件工具）保留；`planning`（规划型阶段）→
    仅裁剪 `write`/`edit`/`apply_patch` + 任务生命周期工具（`dsh_trellis_sun_task_create` / `dsh_trellis_sun_task_skip` /
     `dsh_trellis_sun_task_archive` / `dsh_trellis_sun_ui_update`），`dsh_trellis_sun_state` / `dsh_trellis_sun_task_update` /
     `dsh_trellis_sun_artifact_update` 与其余工具保留；`authorized`（写码阶段 / completed / 已跳过）→
```
- 新文本：
```text
  - 三态授权（`lib/readonly.js` `authorizationOf`）：`undecided`（无任务且未跳过）→
    仅裁剪 `write`/`edit`/`apply_patch` + 任务写工具（`dsh_trellis_sun_task_update` / `dsh_trellis_sun_artifact_update` /
     `dsh_trellis_sun_task_archive` / `dsh_trellis_sun_ui_update`），`dsh_trellis_sun_state` / `dsh_trellis_sun_task_create` /
    `dsh_trellis_sun_task_bind` / `dsh_trellis_sun_task_unbind` / `dsh_trellis_sun_task_skip` 与其余工具（含其他插件工具）保留；`planning`（规划型阶段）→
    仅裁剪 `write`/`edit`/`apply_patch` + 任务生命周期工具（`dsh_trellis_sun_task_create` / `dsh_trellis_sun_task_bind` / `dsh_trellis_sun_task_unbind` /
    `dsh_trellis_sun_task_skip` / `dsh_trellis_sun_task_archive` / `dsh_trellis_sun_ui_update`），`dsh_trellis_sun_state` / `dsh_trellis_sun_task_update` /
    `dsh_trellis_sun_artifact_update` 与其余工具保留；`authorized`（写码阶段 / completed / 已跳过）→
```

## REMOVED

（无）

## 合并记录

| 条目 | 结果 | 说明 |
|------|------|------|
| M1 | applied | 已按原文合并 readonly 三态授权工具列表（新增 bind/unbind；`task-engine/index.md` 约定 4）。另以 `update-spec` 补记一条绑定类工具同步纪律。 |
