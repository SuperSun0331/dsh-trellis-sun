# PRD — 升级本机 20 个项目的 dsh-trellis-sun 技能副本到 v1.3.0

> 任务：`feat-12-10-upgrade-local-projects-1-3-0`（quick）。
> 用户已明确选择：范围＝18 个现代项目 + 迁移 C:/work 两个旧命名项目；版本抬到 **1.3.0**；
> 各仓库**只提交 `.agents/skills`**；**不刷新** `.trellis/templates`。

## 1. 背景与问题

12-08 的三个提交（`b5a96d3` / `3214da7` / `34c2d79`）加入 `deadline` 执行模式，改动了
**4 个 `SKILL.md`**（`dsh-trellis-sun-{feat,issue,refactor,start}`）与 **3 个 `_templates` 文件**
（`work-types.md`、`feat/design.md`、`refactor/refactor-design.md`），但：

1. `package.json` 版本仍为 `1.2.0`，最新 tag 停在 `v1.1.3`，npm 上本包 404（本分支按 README 走 git 分发）；
2. 播种（`lib/skills.js` `ensureProjectSkills`）按项目内 `.agents/skills/.trellis-version` 判定：
   **版本号相同即整体跳过**。本机 18 个项目的 marker 全部是 `1.2.0`，等于包版本 ⇒
   自动升级分支永远不触发，技能副本永久停在 deadline 之前；
3. 12-09 只对本仓库手工 `--reseed` 修了单点，其余项目未动；另有 2 个仍按旧插件命名
   （`trellis-*`）的项目根本没有 `dsh-trellis-sun-*` 技能。

**核心矛盾**：内容变了，版本没变，于是"更新"这件事没有任何人喊。这与刚归档的
`issue-12-09-stale-owner-refs` 是同一类病：状态漂移缺少断言。

## 2. 目标

| 编号 | 目标 | 可验证形态 |
|---|---|---|
| G1 | 让"内容 = 版本"可自证 | `package.json` 为 `1.3.0`，CHANGELOG 有对应条目 |
| G2 | 18 个现代项目副本与包一致 | 逐文件 SHA256 比对 0 差异，marker 读作 `1.3.0` |
| G3 | 2 个旧命名项目完成迁移 | 16 个新技能就位；旧 `trellis-*` 不再双份残留（有引用则记录例外） |
| G4 | 改动按仓库落账且不夹带 | 每仓库只提交 `.agents/skills`，提交后该路径 `git status` 为空 |

## 3. 非目标

- 不刷新 `.trellis/templates/`（用户已定；新任务产物直接从包内 `skills/_templates` 读取，该目录只是参考镜像）。
- 不推送远端、不建 tag、不发 Release（用户选择"只提交"）。
- 不改插件代码、不改 `--reseed` 语义、不新增 CLI 参数。
- 不处理退役仓库 `C:\Code\projects\trellis-sun`、测试样本 `C:\Code\projects\_probe\sun-smoke`（marker `0.5.1`）。
- 不触碰任何项目 `.trellis/tasks/` 历史产物。

## 4. 范围（20 个根目录）

**A 组｜18 个已带 `dsh-trellis-sun-*` 技能（force 重播）**

`C:/Code/DSH`、`C:/Code/DSH-BOT`、`C:/Code/GAME/MFD-MOD`、`C:/Code/GAME/xiuxian-zhongtian`、
`C:/Code/Project-Manager`、`C:/Code/Stock-IDE`、`C:/Code/QC-Trio`、`C:/Code/QC-Trio/app`、
`C:/Code/QC-Trio/Collection`、`C:/Code/QC-Trio/tools/SunSimulator`、`C:/Code/QC-Trio/joint-env/alpha-sim`、
`C:/Code/QC-Trio/.worktree/collection-1.0`、`C:/Code/QC-Trio/.worktree/infer-train-1.0`、
`C:/Code/QC-Trio/.worktree/rejudge-1.0`、`C:/Code/projects/flow-launcher-workflow`、
`C:/Code/projects/Music-Center`、`C:/Code/projects/PDF Reader`、`C:/Code/projects/dsh-trellis-sun`（自身已是 1.2.0 内容，仅随版本刷新 marker）。

**B 组｜2 个旧命名项目（迁移）**

`C:/work/Code/TOOLS/SunHandEye`、`C:/work/Code/TOOLS/SunSimulator` —— 各带 12 个旧 `trellis-*`
技能目录、无 `dsh-trellis-sun-*`；`SunSimulator` 另有自有技能 `sunsim-customize`（**不得触碰**）。

**排除**：白名单里指向已不存在路径的 `C:/Code/DSH/.worktree/DSH1`、`DSH2`（2 条陈旧条目，本任务不清理配置）。

## 5. 验收标准

- **AC1** `package.json.version === "1.3.0"`；`node -e` 读取校验通过。
- **AC2** `CHANGELOG.md` 顶部新增 `## v1.3.0 — 2026-12-10`，含 deadline 模式与本次重播说明，格式遵循文件内既有模板约定。
- **AC3** `npm test` 全绿（基线 356 用例），无新增失败。
- **AC4** A 组 18 根逐个执行 `node scripts/install.mjs --reseed --project <root>` 退出码 0；
  随后逐文件比对：包内 `skills/**` 与各项目 `.agents/skills/**` **0 差异**。
- **AC5** 20 根的 `.agents/skills/.trellis-version` 全部读作 `1.3.0`。
- **AC6** B 组 2 根：16 个 `dsh-trellis-sun-*` + `_templates` 就位；旧 `trellis-*` 目录若在项目内
  （`.trellis/`、`AGENTS.md`、`CLAUDE.md`、docs）无引用则移除，有引用则保留并在报告中逐条记录原因。
  `sunsim-customize` 等自有技能哈希不变。
- **AC7** 每个受影响 git 仓库只提交 `.agents/skills`；提交后 `git status --porcelain -- .agents` 为空；
  提交前已存在的其他脏改动原样保留、不被夹带。
- **AC8** 报告给出逐根 before/after 表（差异文件数、marker、提交哈希或"非 git 仓库/未跟踪"）。

## 6. 风险与回滚

| 风险 | 证据 | 处置 |
|---|---|---|
| force 覆写覆盖自定义内容 | 18 根差异集合完全一致（同为 7 文件），无逐项目定制 | 安全；回滚＝各仓库 `git checkout -- .agents/skills` |
| 提交夹带其他脏改动 | 7 个仓库当前有 1–13 项无关改动 | 只用 `git add <.agents/skills 路径>` + `git commit -- <路径>` |
| 删除旧 `trellis-*` 破坏引用 | 尚未查引用 | 删前 grep `.trellis`/`AGENTS.md`/`CLAUDE.md`/docs；有引用即保留并记录 |
| 无 remote 仓库无法推送 | Music-Center、Project-Manager、MFD-MOD、Stock-IDE、DSH-BOT、xiuxian-zhongtian 无 upstream | 仅本地提交，报告标注 |
| 工作树分支被改动 | QC-Trio 三个 `.worktree/*` 各自独立分支 | 只提交各分支的 `.agents/skills`，报告列出分支名 |
