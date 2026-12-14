# Fix Note — 发版 v1.3.2

提交 `694e305` + annotated tag `v1.3.2`（`v1.3.2^{commit}` = `694e305` = 推送时的 `main` 头）。

## 改动清单

| 文件 | 改动 |
|---|---|
| `package.json` | `version` 1.3.1 → **1.3.2** |
| `CHANGELOG.md` | 顶部新增 `## v1.3.2 — 2026-12-14`：中文摘要 + `## 修复` / `## 兼容性` / `## 测试`，`---` 后为英文 `## Fixed` / `## Compatibility` / `## Tests` |

未触碰：`lib/`、`skills/`、`scripts/`、任何配置项（发版不改代码）。

## 验证证据

1. **版本一致**：`node -e "require('./package.json').version"` → `1.3.2`；`CHANGELOG.md` 最新版本标题同值；
   `未发布|Unreleased` 残留 **0**。
2. **管道可取正文**（= release.yml 的那一步）：`node scripts/extract-changelog.mjs v1.3.2` → 非空，含 `## 修复`。
3. **全量测试**：`npm test` → `# tests 422 / # pass 422 / # fail 0`。
4. **tag**：annotated（`git for-each-ref` 的 objecttype = `tag`），subject
   `tag v1.3.2 — DSH 0.3 兼容：注入 section 补 order + 版本上界放宽到 <0.4.0-0`。
5. **工作流**（全部按 sha/branch 回查 `GET .../actions/runs`，不是假设派发）：
   `CI`（main）success、`Mirror to Gitee`（main）success、`Release`（tag）success、
   `Mirror to Gitee`（tag）success。
6. **Release 实测**：`GET /releases/tags/v1.3.2` → `Release v1.3.2`、`draft=false`、`prerelease=false`、
   资产 `dsh-trellis-sun-1.3.2.tgz`（738,454 B ≈ 721 KB）、body 3,286 字符且逐字含 `## 修复` / `## Fixed` /
   `TOOL_BASH` ⇒ 走的是 `extract-changelog.mjs` 抽取路径，不是自动生成。
7. **本仓重播**：`node scripts/install.mjs --reseed --project C:/Code/projects/dsh-trellis-sun` →
   目标版本 `1.3.2`、覆写 16 个技能、保留 0、无清理；`.agents/skills/.trellis-version` = `1.3.2`。

## 与 v1.3.1 发版的一处刻意差异：没有批量重播其它根

v1.3.1 那次逐根 `--reseed` 了 26 个根，并把「那些仓库因此有未提交改动」写进遗留。这次先查了后果再决定：

- 抬版本后**全部**已播种根都变旧（marker 实测：`1.3.1×24`、`1.3.0×1`、`1.2.0×2`、无 marker `×1`、失效条目 `×2`）。
- 关键差别：`.agents/` 在 `QC-Trio` 家族与 `DSH` 里是**被 git 跟踪的**（`git ls-files .agents` = 30 个文件），
  在 `SunQtWorkbench` 是未跟踪未忽略。批量重播等于在 27 个别的仓库里改**已跟踪文件**，
  每个仓库都要各自提交——那是各仓库自己的事，不该由一次发版顺带压过去。
- 因此本次只重播本仓（本仓 `.agents` 被忽略，零污染），其余走文档化的懒同步：各自下一轮会话
  `ensureProjectSkills` 检测到版本不符即覆写。CHANGELOG 的摘要已如实写「升级后每个已播种项目会在
  首轮会话重播技能副本」。

要立刻把所有根统一到 1.3.2 也可以，但那是一次独立决定（27 个仓库会产生未提交改动），不塞进发版里。

## 覆盖清单

| # | 项 | 结论 | 依据 |
|---|---|---|---|
| 1 | `package.json` / `CHANGELOG.md` | 通过 | 版本一致；未发布段 0 残留；`package-meta.test.js` 的版本/CHANGELOG 双断言在 422 里通过 |
| 2 | 发布管道 | 通过 | `extract-changelog.mjs` 本地通过 + Release body 实测命中 |
| 3 | 工作流 | 通过 | CI / Mirror(main) / Release / Mirror(tag) 四条均 success |
| 4 | 本机技能副本 | 通过（范围已按风险收窄） | 本仓 marker = 1.3.2；其余根见上一节 |

## 遗留

1. **27 个已播种根停在旧 marker**（`1.3.1×24`、`1.3.0×1`、`1.2.0×2`、从未播种 `×1`）：各自下一轮会话自动覆写；
   要现在统一就单独跑一轮 `--reseed`，并接受那些仓库出现未提交改动。
2. **allowlist 仍有 2 条失效条目**：`C:/Code/DSH/.worktree/DSH1`、`DSH2`（目录已不存在，`dsh_trellis_sun_state`
   的 `allowlist.missing` 报出来）。只 warn 不阻塞，清理是独立的小事。
3. **v1.2.0 / v1.3.0 的 tag 断档仍在**（沿用 #11 的结论：不倒补）。
