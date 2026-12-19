# Feature Design — 内置技能 provider + 旧副本迁移

status: approved
execution_lane: quick

## 目标与非目标
### 目标（Goals）
- 16 个随包技能经 `ctx.skills.registerProvider` 直读包内 `skills/`，正常轮次不写工作区。
- 有旧复制标记的项目在 pre-step 自愈清理官方副本并保留用户技能；`--reseed` 兼容为清理入口。

### 非目标（Non-goals）
- 不引入 YAML 依赖、不注册远程技能、不改 `tasks/` 历史产物、不改 `task.js` 模板初始化逻辑。
- 不负责其它上游功能。

## 需求拆解与实现方案
### 涉及模块与边界
- 文本检索（图服务未查询，按降级口径）：调用方集中在 `lib/skills.js`、`lib/index.js`、
  `scripts/install.mjs`、`test/{doc-review-seam,spec-delta-seam,native-steps,install}.test.js`、
  README/README_EN/FORK。
- `lib/skills.js` 重写为 provider + 迁移：
  - `SKILL_DIRS` 保持本分支 16 个 `dsh-trellis-sun-*` 名称（从 `skills/` 目录核对的单一列表）。
  - provider `name: 'dsh-trellis-sun'`、`source: 'bundled'`、`rank: 600`、`INVOCATION` 双 true；
    `resourceBase: { kind:'directory', path: skillsRoot（正斜杠） }`；
    `list({signal})` 读 frontmatter 返回 `{ candidates, complete }`；`get(candidate,{signal})`
    返回含 `content`/`path` 的对象。
  - `registerBundledSkillProvider(ctx)` 调 `ctx.skills.registerProvider(() => createBundledSkillProvider(ctx))`；
    服务缺失只警告不抛错；apply 时用 `ctx.effect` 包住 disposer（测试 stub registerProvider 返回 noop）。
  - `migrateProjectSkillCopies(dshFs, root, { sandboxPolicy, dryRun })`：先查
    `.agents/skills/.trellis-version`（dshFs.stat + fs.existsSync 兜底）；无 marker 仅修剪废弃模板并返回
    `{ pruned: [], skipped: [], migrated: false }`；有 marker 时对官方 16 目录、`_templates`、marker
    逐个检查直接子项路径、`assertPolicyAllowsWrite`，dryRun 只 push `pruned`/跳过真实删除；
    非 dryRun 执行 `fs.rmSync`（marker 用 unlink），最后修剪废弃模板；任何删除失败 push skipped 不抛。
- `lib/index.js`：导入切到 `registerBundledSkillProvider`/`migrateProjectSkillCopies`；apply 中
  在 `effectiveConfig` 后注册 provider；pre-step 中替换 `ensureProjectSkills` 为迁移调用，
  `provisionedNote` 改为 `migrationNote`（清理条数）；保留 `try/catch` 不中断轮次。
- `scripts/install.mjs`：`reseedProjectSkills` 改调 `migrateProjectSkillCopies(nodeFsFileSystem, root, { dryRun })`；
  校验项目目录存在/是目录；输出项目、技能目录、模式（内置 provider，不再写入副本）、清理列表、跳过列表；
  `dryRun` 前缀；帮助文案更新；`nodeFsFileSystem` 保留给迁移/测试。
- 测试更新：
  - `doc-review-seam.test.js`：seam1 改为 provider 提供的 resourceBase 含 `_templates/doc-review.md` 等；
    seam2 继续双向核对 SKILL_DIRS 与 `skills/`，并断言 provider list 返回全部 16 个且无工作区写入。
  - `spec-delta-seam.test.js` seam4 改为 provider get/资源可达，不再要求复制到项目。
  - `native-steps.test.js` 中 `ensureProjectSkills` 用例替换为 `migrateProjectSkillCopies` 迁移/保留用户技能/无 marker/只读/dryRun 场景；`pruneDeprecatedProjectTemplates` 保留。
  - `install.test.js` 中 reseed 用例改清理语义（含 dryRun、CLI 退出、冲突模式）。
  - `lib/index.js` 既有测试若把 `ensureProjectSkills` mock/断言会失败，随跑随改。
- 文档：README/README_EN 去掉“升级需 --reseed 重播”，改为内置 provider + 旧项目自动清理；FORK 差异记录合并上游 555d547。

### 核心数据流与逻辑拆解
```text
apply() -> registerBundledSkillProvider(ctx) -> ctx.skills.registerProvider(factory)
pre-step(root matched) -> migrateProjectSkillCopies(ctx.fs, root) -> 有 marker? 清旧副本 : 只修剪废弃模板
  -> 面包屑追加清理提示 -> 技能由 provider 直读包内 skills/
```

### 契约变更
- 取消向项目 `.agents/skills/` 复制技能（外部可观察：不再写项目技能目录；技能发现改由宿主 registry）。
- 旧项目有 marker 时首次 pre-step 删除官方副本/模板/marker（保留用户技能）；无 marker 不动。
- `--reseed` CLI 语义由重播种改为兼容迁移清理。

### 关键技术选型与取舍
- 照上游 provider 架构与 rank/source 字段，缩写为本地 16 个技能名；不依赖 `@deepseek-ai/dsh-skill`。
- 无 marker 不删任何东西，避免误删用户自建技能；marker 存在的旧项目才清理。
- 兼容旧入口 `--reseed`，避免已有自动化报错；文档明确不再需要重播种。

## 验证计划
1. `node --check lib/skills.js lib/index.js scripts/install.mjs`
2. `node --test test/doc-review-seam.test.js test/spec-delta-seam.test.js test/native-steps.test.js test/install.test.js` 及新增 provider 测试
3. `npm test` 全量（当前 426 条；新增/改写后 ≥426）
4. 重点突变验证：无 marker 不删、dryRun 不删、用户技能保留、provider 不写工作区。

## 风险与回滚
- 迁移删除涉及 node:fs，但仅硬编码官方名 + marker + 直接子项 + 策略围栏；只读策略 fail-closed。
- 回滚：git revert 本任务提交；已删除旧副本无需恢复（provider 直读包内技能，项目仍可用）。
- 现有项目升级后首次运行时 skill 发现依赖宿主 registry；若宿主过旧无 registerProvider 则警告且无内置技能（文档标注 DSH 0.3 前提）。
