# PRD — 升级本机 26 个技能副本根到 dsh-trellis-sun v1.3.0

> 任务：`feat-12-10-upgrade-local-projects-1-3-0`（quick）。
> 用户已定：版本抬到 **1.3.0**；各仓库**只提交 `.agents/skills`**；**不刷新** `.trellis/templates`。
> 修订：范围由 20 根补为 26 根（QC-Trio 三个工作树各有 `app/`、`Collection/` 两个嵌套副本根）；
> 第二轮审查新增 R8（重播时序不可行）与 R9（嵌套根不在 allowlist），已写进 §6 与 design §6/§7。

## 1. 背景与问题

12-08 的三个提交（`b5a96d3` / `3214da7` / `34c2d79`）加入 `deadline` 执行模式，改动 **4 个 `SKILL.md`**
（`dsh-trellis-sun-{feat,issue,refactor,start}`）与 **3 个 `_templates` 文件**（`work-types.md`、
`feat/design.md`、`refactor/refactor-design.md`），但：

1. `package.json` 版本仍为 `1.2.0`，最新 tag 停在 `v1.1.3`，npm 上本包 404（本分支按 README 走 git 分发）；
2. 播种（`lib/skills.js` `ensureProjectSkills`）按 `.agents/skills/.trellis-version` 判定：
   **版本号相同即整体跳过**。各根 marker 全为 `1.2.0`，等于包版本 ⇒ 自动升级分支永不触发；
3. 12-09 只对本仓库手工 `--reseed` 修了单点；另 2 个项目仍用旧插件命名（`trellis-*`），没有新技能。

**核心矛盾**：内容变了、版本没变，于是"更新"没有任何信号。与刚归档的 `issue-12-09-stale-owner-refs`
是同一类病：状态漂移缺少断言。

## 2. 目标

| 编号 | 目标 | 可验证形态 |
|---|---|---|
| G1 | "内容 = 版本"可自证 | `package.json` = `1.3.0`，CHANGELOG 有对应条目 |
| G2 | 各现代根副本与包一致 | 逐文件 SHA256：diff=0、missing=0 |
| G3 | 2 个旧命名项目完成迁移 | 16 个新技能就位；旧 `trellis-*` 有活引用则保留并记录 |
| G4 | 改动按仓库落账且不夹带 | 每仓库只提交 `.agents/skills` 路径（含嵌套根） |

## 3. 非目标

- 不刷新 `.trellis/templates/`（用户已定；新任务产物直接从包内 `skills/_templates` 读取）。
- 不推送远端、不建 tag、不发 Release（用户选择"只提交"）。
- 不改插件代码、不改 `--reseed` 语义、不新增 CLI 参数、**不修** `lib/skills.js` 的版本常量缺陷（见 §6）。
- 不清理 allowlist 里指向已不存在路径的 `DSH1`/`DSH2` 两条陈旧条目。
- 不处理退役仓库 `C:\Code\projects\trellis-sun`、测试样本 `_probe/sun-smoke`（marker `0.5.1`）。
- 不触碰任何项目 `.trellis/tasks/` 历史产物。

## 4. 范围（26 个根）

**A 组｜现代项目（force 重播）**

- 顶级 18 根：`DSH`、`DSH-BOT`、`GAME/MFD-MOD`、`GAME/xiuxian-zhongtian`、`Project-Manager`、`Stock-IDE`、
  `QC-Trio`、`QC-Trio/app`、`QC-Trio/Collection`、`QC-Trio/tools/SunSimulator`、`QC-Trio/joint-env/alpha-sim`、
  `QC-Trio/.worktree/{collection-1.0,infer-train-1.0,rejudge-1.0}`、`projects/flow-launcher-workflow`、
  `projects/Music-Center`、`projects/PDF Reader`、`projects/dsh-trellis-sun`（均在 `C:/Code/` 下）。
- 嵌套 6 根：`QC-Trio/.worktree/{collection-1.0,infer-train-1.0,rejudge-1.0}/{app,Collection}`。
  **这 6 根不在 allowlist**（`matchAllowlist` 首个前缀命中即返回工作树根）⇒ 不会被宿主自动回写，
  但未来抬版本也不会自动到达，只能显式 `--reseed`（design §7）。

**B 组｜2 个旧命名项目（迁移）**

`C:/work/Code/TOOLS/SunHandEye`、`C:/work/Code/TOOLS/SunSimulator` —— 各带 12 个旧 `trellis-*` 技能、
无 `dsh-trellis-sun-*`；`SunSimulator` 另有自有技能 `sunsim-customize`（**不得触碰**）。

## 5. 验收标准

- **AC1** `package.json.version === "1.3.0"`。
- **AC2** `CHANGELOG.md` 顶部新增 `## v1.3.0 — 2026-12-10`，中文在上、`---` 分隔、英文在下，分组同构。
- **AC3** `npm test` 全绿（381 用例）。
- **AC4** 26 根逐个 `--reseed` 退出码 0；逐文件比对 **diff=0、missing=0**。
- **AC5** 26 根 marker 读作 `1.3.0` —— 仅在宿主重启后成立，且**已复验 26/26**（2026-12-10 **10:25** 重启；
  重启前为 25/26，本仓库被旧宿主 pre-step 回写为 `1.2.0`，属宿主内存常量所致、非漏做，见 §6 与
  `design.md §6.1`）。
- **AC6** B 组 2 根：16 个新技能 + `_templates` 就位；旧 `trellis-*` 有活引用 ⇒ 保留并逐条记录；
  `sunsim-customize` 哈希不变。**`extra` 不要求为 0**（B 组旧目录即合法 extra）。
- **AC7** 每个受影响仓库只提交 `.agents/skills` 路径（含嵌套根），**共 17 次提交**；提交后
  `git status --porcelain` 中不再有 `.agents` 记录；其他脏改动不被夹带；不推送。
- **AC8** 逐根 before/after 表与提交哈希记录在 `review.md` 复核节（feat 轨不产出 `report.md`）。

## 6. 已知限制（不在本任务修复）

**宿主回写 marker**：`lib/skills.js:23-34` 在导入期缓存 `PACKAGE_VERSION`；重启前的宿主（pid 29568，
2026-12-09 启动，现已退出）内存值为 `1.2.0`，`lib/index.js:1440` **每轮 pre-step** 调 `ensureProjectSkills`，
`lib/skills.js:240` 把内存版本写回 marker ⇒ 已升到 1.3.0 的根会被改回 `1.2.0`（正文不变，diff 仍 0）。
实测：09:52 重播 1.3.0 → 09:56:02 首次 pre-step 改回。

处置：**重启宿主后再重播一次**，marker 才稳定。重启前的任何"marker 已全部 1.3.0"结论都是暂时的。

**2026-12-10 10:25 已重启并复验：26/26 marker = 1.3.0**（证据见 `design.md §6.1`），本限制对本次交付已解除。
另一条未修的产品缺口是 R9「6 个 worktree 嵌套根不在 allowlist」：`matchAllowlist`（`lib/resolve.js:59-73`）
按列表顺序取**首个**前缀命中，因此**补条目可行但脆弱**（嵌套条目必须排在父根之前才生效）；根治需改为
最长前缀匹配，属后续任务。本次靠显式 `--reseed --project` 覆盖到它们。

## 7. 风险与回滚

| 风险 | 证据 | 处置 |
|---|---|---|
| force 覆写覆盖自定义内容 | 各根差异集合完全一致（7 文件） | 安全；回滚 `git checkout -- .agents/skills` |
| 提交夹带无关改动 | 7 个仓库有 1–13 项既有脏改动 | 只 `git add <路径>` + `git commit -- <路径>` |
| 删旧 `trellis-*` 破坏引用 | `.trellis/workflow.md`、`.codex/**` 有活引用 | 不删除，逐条记录 |
| 嵌套根漏提交 | R2 实证：QC-Trio 24 文件曾被漏 | 显式列嵌套路径 + `status | grep .agents` 兜底 |
| 无 remote / 无仓库 | Music-Center 非 git 仓库；5 个仓库无 upstream | 仅本地提交或不提交，报告标注 |
