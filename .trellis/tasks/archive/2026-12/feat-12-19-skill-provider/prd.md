# Feature PRD — 内置技能 provider + 旧副本迁移

## 背景
上游 `555d547` 已把随包技能从“每轮向项目 `.agents/skills/` 物理复制”改为 `ctx.skills.registerProvider`
内置提供：技能直接从包内 `skills/` 读取，不写工作区，避免副本与包版本漂移。本分支 16 个
`dsh-trellis-sun-*` 技能仍走旧复制路径，需要合并该架构并清理历史项目副本。

## 范围
### In Scope
- `lib/skills.js`：
  - `parseSkillFrontmatter` / `readPackagedSkill` / `createBundledSkillProvider` /
    `registerBundledSkillProvider`：向 `ctx.skills.registerProvider` 注册 16 个随包技能，
    `source: 'bundled'`、`provider: 'dsh-trellis-sun'`、`rank: 600`、`resourceBase` 指向包内
    `skills/`，list 读 frontmatter、get 按需读正文；
  - `migrateProjectSkillCopies`：仅当项目 `.agents/skills/.trellis-version` 存在时，删除
    官方 16 个技能目录、`_templates/` 与标记本身；自定义技能保留；路径属于 `.agents/skills/`
    直接子项并过 `assertPolicyAllowsWrite`；支持 `dryRun` 只报告不删；同时清理废弃模板。
- `lib/index.js`：apply 时注册 provider；pre-step 不再复制技能，改为每命中的项目执行迁移并
  把清理结果写进面包屑提示。
- `scripts/install.mjs`：`--reseed` 保留为兼容入口，语义改为清理旧项目技能副本（不再复制）；
  更新帮助文案。
- 更新所有受影响的接缝/单元测试：`doc-review-seam`、`spec-delta-seam`、`native-steps`、
  `install`；新增 provider 契约测试（list/get/resourceBase、无工作区写入、旧副本迁移保留用户技能）。
- README/README_EN/FORK docs 的安装说明改为主 provider；`--reseed` 说明改为迁移清理。

### Out of Scope
- 不改任务状态机、board、bind/unbind、父子任务（后续任务）。
- 不触碰 `tasks/` 历史产物、不删除任何非官方技能目录。

## 验收标准
- [ ] 新挂载插件后 provider 注册一次；`list()` 返回 16 个技能，`get()` 读出正文，`resourceBase`
      指向包内 skills 且 `_templates` 下的共享文档可通过该 base 访问。
- [ ] 正常 pre-step/会话启动不写入 `.agents/skills`（除迁移旧副本外零写入）。
- [ ] 有 `.trellis-version` 标记的旧项目：官方技能目录、`_templates`、标记被清理；用户自建技能保留；
      无标记项目不删除任何内容；只读策略下跳过并保持项目原样。
- [ ] `--reseed` / `--dry-run` 的清理/预览行为通过 CLI/单元测试；不再复制技能。
- [ ] 全量 `npm test` 通过（原 426 + 新增/改写用例）。

## 约束与风险
- 迁移删除是破坏性文件操作：必须严格限定硬编码官方目录、marker 门禁、直接子项校验与策略围栏；
  `dryRun` 一律不落盘。
- 旧 DSH 宿主没有 `ctx.skills.registerProvider` 时降级警告且不抛错。
- 本任务不重启宿主；代码生效需用户重启桌面版，文档写明。
