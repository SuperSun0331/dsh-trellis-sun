# Fix Note — 发版 v1.3.1（GitHub #11）

提交 `41d9cc7` + tag `v1.3.1`（annotated）。

## 改动清单

| 文件 | 改动 |
|---|---|
| `package.json` | `version` 1.3.0 → **1.3.1** |
| `CHANGELOG.md` | `## 未发布（Unreleased）` 折叠为 `## v1.3.1 — 2026-12-10`，首段补版本摘要；四组（功能/文档/修复/维护 + Features/Docs/Fixed/Chores）内容保留 |

未触碰：`lib/`、`skills/`、`scripts/`、任何配置项（发版不改代码）。

## 验证证据

1. **版本一致**：`node -e "require('./package.json').version"` → `1.3.1`；`CHANGELOG.md` 最高版本标题同值。
2. **管道可取正文**（发版前本地试跑，等价于 release.yml 的那一步）：
   `node scripts/extract-changelog.mjs v1.3.1` → 输出该段正文（含"## 功能"与"allowlist 体检"），非空。
3. **全量测试**：`npm test` → `# tests 419 / # pass 419 / # fail 0`。
4. **Release 已生成且 body 来自 CHANGELOG**：
   `GET /releases/tags/v1.3.1` → `Release v1.3.1`、`draft=false`、`prerelease=false`、
   资产 `dsh-trellis-sun-1.3.1.tgz (719KB)`；body 逐字包含 `## 功能` / `## Features` / `allowlist 体检`，
   说明走的是 `extract-changelog.mjs` 抽取路径而不是自动生成。
5. **工作流**：`Release`（head=v1.3.1）**success**；`Mirror to Gitee`（head=v1.3.1）**success**。
   `PUBLISH_TO_NPM` 未设置且无 `NPM_TOKEN` ⇒ npm 发布步骤跳过（该包在 registry 上本就 404）。
6. **本机重播**：allowlist 28 条中 26 条有 `.agents/skills`（另 2 条是已删除工作树的失效条目），
   逐根 `node scripts/install.mjs --reseed --project <root>` → **26/26 成功**，
   复核 marker：`1.3.1×26`，无 marker 的恰好是那 2 条失效条目；本仓自身也在其中（16 个技能覆写，`保留 0`）。

## 覆盖清单与落点

| # | 项 | 结论 | 依据 |
|---|---|---|---|
| 1 | `package.json` / `CHANGELOG.md` | 通过 | 版本一致；未发布段 0 残留（`grep 未发布|Unreleased` 无命中） |
| 2 | 发布管道 | 通过 | `extract-changelog.mjs` 本地通过 + Release body 实测命中 |
| 3 | 工作流 | 通过 | Release / Mirror 均 success（同一 tag） |
| 4 | 已播种项目 | 通过 | 26/26 marker = 1.3.1；2 条失效条目不参与（见 #10 的体检输出） |

## 文档小审（S1–S4）

| 维度 | 结论 |
|---|---|
| S1 引用能落地 | ✓ `41d9cc7`、tag `v1.3.1`、Release URL、四条工作流状态、26 条 marker 均可复核 |
| S2 数值自洽 | ✓ 1.3.0 → 1.3.1；419 用例；28 条 allowlist − 2 条失效 = 26 条已播种；tgz 719KB |
| S3 判据可测 | ✓ 每条验收都有可执行命令（`require('./package.json').version`、`extract-changelog`、`npm test`、marker 复核） |
| S4 文内自洽 | ✓ `report.md` 的「待办 1–5」与本文件逐项对应；"v1.2.0/v1.3.0 未打 tag"在两处口径一致 |

## 遗留与说明

1. **v1.2.0 与 v1.3.0 从未打 tag**：直接发 `v1.3.1` 在 GitHub 上形成跳号。**不在本任务倒补**——补 tag 会产生
   两个时间错乱的 Release，收益低于风险；已在 #11 的关闭说明里披露。
2. **本机 26 个项目的技能副本被覆写**（每个项目各自的工作区因此有未提交改动）：这是版本抬升的预期后果
   （`.trellis-version` 即内容指纹），那些仓库不归本任务提交。
3. **桌面版需重启**才会加载新版本插件代码；重启后首个会话即可看到 `allowlist` 体检输出与 #9 的诊断提示。
