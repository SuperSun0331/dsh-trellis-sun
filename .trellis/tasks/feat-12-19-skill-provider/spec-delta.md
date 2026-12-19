# Spec Delta

status: approved

## ADDED

（无）

## MODIFIED

### M1
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：任务执行引擎约定 6（第 83–86 行）
- 旧文本：
```text
6. **废弃模板自动修剪（self-healing）**：`ensureProjectSkills` 每轮运行时会清理项目级残留的
   废弃模板（`DEPRECATED_PROJECT_TEMPLATES`：`.agents/skills/_templates/` 与 `.trellis/templates/`
   下的 `feat/implement.md`、`refactor/checklist.yaml`）——仅硬编码相对路径、`assertPolicyAllowsWrite`
   沙箱 fail-closed、**绝不触碰 `tasks/` 下任何历史产物**；修剪失败静默跳过，不影响面包屑注入。
```
- 新文本：
```text
6. **技能由内置 provider 提供 + 废弃模板/旧副本自愈清理**：`apply()` 经
   `registerBundledSkillProvider` 调 `ctx.skills.registerProvider` 注册 16 个
   `dsh-trellis-sun-*` 技能（`source: 'bundled'`、`rank: 600`、`resourceBase` 指向包内
   `skills/`），`list` 只读 frontmatter、`get` 按需读正文；**正常轮次不得写项目
   `.agents/skills/`**。pre-step 的 `migrateProjectSkillCopies` 仅在存在
   `.agents/skills/.trellis-version` 标记时删除旧版复制的官方技能目录、`_templates/` 与
   marker（自定义技能保留）；无标记不动任何内容。另每轮清理项目级残留废弃模板
   （`DEPRECATED_PROJECT_TEMPLATES`：`.agents/skills/_templates/` 与 `.trellis/templates/`
   下的 `feat/implement.md`、`refactor/checklist.yaml`）——仅硬编码相对路径、
   `assertPolicyAllowsWrite` 沙箱 fail-closed、**绝不触碰 `tasks/` 下任何历史产物**；
   迁移/修剪失败静默跳过，不影响面包屑注入。旧 `--reseed` 兼容为旧副本清理入口（不再复制）。
```

## REMOVED

（无）

## 合并记录（由 `dsh-trellis-sun-finish-work` 归档时填写，实施者不要预填）

| 条目 | 结果 | 说明 |
|------|------|------|
| M1 | applied | 已把任务执行引擎约定 6 替换为内置 provider + 旧副本/废弃模板自愈清理；目标文件为 `.trellis/spec/trellis-workflow/task-engine/index.md` |
