# Spec Delta

status: approved

## ADDED

### A1
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：任务执行引擎约定 11 之后、`## 已知坑（防复发）` 之前
- 新文本：
```text
12. **父子任务（单父 `parentSlug` + 宿主归一化 + 状态级联 + 折叠树 UI）**（feat-12-19-parent-child-tasks 合并上游 95599a2）：
    - `task.json` 可选单父 `parentSlug`：create 写入（缺省/非法不写）、update `null` 清除且
      `undefined` 保留；`validateParentSlug` 只接受 SLUG_CHARSET 且非空、非 `.`/`..`、非字符串拒绝。
      所有外部路径（create/update 校验与 `updateTaskRecord` 落盘）都必须维护该字段，输出恒为
      `string | null`（lossless JSON）。
    - `buildBoard` 必须先经 `normalizeParentLinks`：自引用 / 悬空 / 环 → `parentSlug: null`
      （保留归档父链接，因为 active+archive 同表）；归一化纯读、不裁剪任务、不改缓存对象。
    - 级联只允许 `cascadeParentStatus`：`task_update` 成功写子后 best-effort 调用；同父 sibling 任一
      `in_progress` → 父 `in_progress` 并把规划型 stage 推进到该轨道 `in_progress`；全部 `completed`
      → 父 `completed` 并写入通过 `checkStepsCompletion` 的 auto steps；已完成父不重写、归档/缺失父
      跳过；内部直接写不跑 git 干净度门禁（不阻塞子更新）。
    - Web 父子树由 `buildTaskTree` 纯投影：所有有直接子任务的父默认折叠；子行仅当全部祖先 expanded
      才可见；折叠控件 `ChildToggle` 必须是独立 button（不得嵌套进行按钮），`aria-expanded` +
      条件 `aria-controls` 指向 `role="group"`；搜索（q 非空）强制展开且点击不得翻转内存折叠态；
      隐藏子行不得进入 ↑/↓ 导航；`data-child-toggle` 等属性保持可测。
```
- 依据：本任务 PRD 验收标准 1–4。

## MODIFIED

（无）

## REMOVED

（无）

## 合并记录

| 条目 | 结果 | 说明 |
|------|------|------|
| A1 | applied | 已在任务执行引擎约定 11 之后、`## 已知坑（防复发）` 之前插入约定 12（parentSlug 数据契约、宿主归一化、级联、折叠树 UI）；目标文件 `.trellis/spec/trellis-workflow/task-engine/index.md` |
