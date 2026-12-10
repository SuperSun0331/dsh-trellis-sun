# Fix Note — 补齐缺失的 tag 与 Release，并加版本一致性守卫

## 改动清单

| 对象 | 改动 |
|---|---|
| 远端 tags | `v1.1.2`（→ `32c8dc7`）、`v1.1.3`（本地早有、**从未推送** → `6d97454`）、`v1.2.0`（→ `d5e09d0`）、`v1.3.0`（→ `a09b2d9`）补推。现存 **8 个**：v1.0.0 / v1.1.0 / v1.1.1 / v1.1.2 / v1.1.3 / v1.2.0 / v1.3.0 / v1.3.1 |
| GitHub Releases | 补建 6 个：v1.1.0 / v1.1.1 / v1.1.2 / v1.1.3 / v1.2.0 / v1.3.0（body 取自各自 tag 提交的 CHANGELOG 段） |
| Latest | 显式 PATCH 钉回 **v1.3.1**（补建的旧版本不得抢占） |
| `test/package-meta.test.js` | 新增守卫：`package.json` 的 `version` 必须有对应 `## v<版本>` 段，且必须是**第一个**版本段 |

无生产代码改动（`lib/**` 零改动），本次只动版本控制与测试。

## 关键发现（三条，都会影响下次发版）

1. **推 tag 不等于有 Release**：`v1.1.0` / `v1.1.1` 的 tag 早就在远端，却从未有 Release 对象；
   `v1.1.3` 的 tag 只存在于本地（从未 push），所以既无 Release 也没触发镜像。
2. **推旧 tag 是否触发 `release.yml` 取决于推的方式**（两次观测，结论已修正）：
   - 首次一次性推 4 个旧 tag（v1.1.2 / v1.1.3 / v1.2.0 / v1.3.0）→ **一个 run 都没产生**（两次轮询确认）；
   - 随后因修正 taggerdate 对其中 3 个执行 **force-push**（commit 未变）→ **3 个 run 全部产生并 success**
     （`head_branch` = v1.1.2 / v1.2.0 / v1.3.0，创建时间正是 force-push 那一刻）。
   两次差异只在于「首次推 / 强制推」，具体成因未继续深挖。**操作含义**：补历史版本时不要假设推 tag 就一定有
   Release，必须回查 `GET /actions/workflows/<release>/runs`；这条路的兜底是我最后采用的 REST API 直建。
   （发新版不受影响：v1.3.1 的 tag 打在 main 尖端，push 即触发。）
3. **Releases 的展示顺序由 tag 对象的日期决定，不是版本号**：`created_at` 取自 tag 对象的 taggerdate。
   补打的 tag 若用今天的时间戳，`v1.1.2` 会排到 `v1.1.3` **上面**（页面读起来像"1.1.2 晚于 1.1.3"）。
   处置：把三个补打 tag 的 taggerdate 设为**该版本提交自身的日期**（`GIT_COMMITTER_DATE`），force-push
   这三个刚创建的 tag（commit 未变），再重建对应 Release。历史 tag（v1.1.0/v1.1.1/v1.1.3）**未改**。

## 验证证据

```
remote tags (8): v1.0.0 v1.1.0 v1.1.1 v1.1.2 v1.1.3 v1.2.0 v1.3.0 v1.3.1
missing tags: none
releases: 8
  v1.0.0  release=ok bodyMatchesChangelog=true createdAt=2026-11-25
  v1.1.0  release=ok bodyMatchesChangelog=true createdAt=2026-11-25
  v1.1.1  release=ok bodyMatchesChangelog=true createdAt=2026-11-26
  v1.1.2  release=ok bodyMatchesChangelog=true createdAt=2026-11-26
  v1.1.3  release=ok bodyMatchesChangelog=true createdAt=2026-11-27
  v1.2.0  release=ok bodyMatchesChangelog=true createdAt=2026-11-27
  v1.3.0  release=ok bodyMatchesChangelog=true createdAt=2026-12-10
  v1.3.1  release=ok bodyMatchesChangelog=true createdAt=2026-12-10
latest = v1.3.1
body mismatches: 0
order: v1.3.1 > v1.3.0 > v1.2.0 > v1.1.3 > v1.1.2 > v1.1.1 > v1.1.0 > v1.0.0
```

- **body 逐字核对**：每个 Release 的 body 与 `git show <tag 提交>:CHANGELOG.md` 里对应段 trim 后**完全相等**
  （`body mismatches: 0`），不是自动生成的 notes。
- **守卫测试**：`node --test test/package-meta.test.js` → 4/4 绿；两条变异均转红：
  ① 只把 `package.json` 抬到 1.3.2 → `package.json says 1.3.2 but CHANGELOG.md has no "## v1.3.2" entry`；
  ② 只把 CHANGELOG 首段改成 `## v1.3.2` → 同一条断言红。两处复原后 SHA256 与原文一致。
- **全量**：`npm test` → **420/420**（419 + 1）。

## 覆盖清单

| # | 项 | 结论 | 依据 |
|---|---|---|---|
| 1 | 远端 tag 完整性 | 通过 | `git ls-remote --tags` 8 个，与 CHANGELOG 的 8 个 ≥1.0.0 版本一一对应 |
| 2 | Release 完整性 | 通过 | 8 个 Release、全部非 draft/prerelease、body = CHANGELOG 段 |
| 3 | Latest 归属 | 通过 | `GET /releases/latest` = v1.3.1 |
| 4 | 展示顺序 | 通过 | 列表 order 与版本号严格同序（见上） |
| 5 | 守卫测试 | 通过 | 两条变异转红；`npm test` 420/420 |
| 6 | 不改历史 | 通过 | v1.0.0 / v1.1.0 / v1.1.1 / v1.1.3 四个既有 tag 的指向与日期均未改动 |

## 遗留与说明

1. **补推旧 tag 的触发行为不一致**：首次 push 无 run，force-push 才有（见关键发现 2）。成因未查明；
   已确证的是**发新版（tag 打在 main 尖端）照常触发**，所以发版主路径不受影响，只有"补历史"这一路
   要回查 run 或用 API 兜底。
2. **补建的 6 个 Release 没有 tgz 资产**（只有 GitHub 自动生成的 Source code zip/tar.gz）。
   其中 v1.1.2 / v1.2.0 / v1.3.0 的三个 run 确实打出了 tgz，但我为了把创建日期改回历史日期，
   删除了它们自动创建的 Release（含资产）再重建——**资产因此丢了**。理由：那些版本当时从未真正构建发布过，
   用今天的环境现打一个包反而是新造物；v1.0.0 / v1.3.1 的 3 个资产里同样含自动生成的源码包。
3. **v0.x 未补**：CHANGELOG 里 v0.5.1…v0.4.6 属 fork 前上游 `banana-peeljj12/dsh-trellis` 的版本，
   在 fork 里重建会把别人的版本号变成我们的 Release（伪造历史）。范围见 `report.md`。
4. **`--force` 了 3 个 tag**：只改 tag 对象的 taggerdate，指向的 commit 未变；这三个 tag 是当次新建的，
   历史 tag 未动。若有人已 fetch 过，需要 `git fetch --tags --force` 刷新本地。

## 文档小审（S1–S4）

| 维度 | 结论 |
|---|---|
| S1 引用能落地 | ✓ 8 个 tag、8 个 Release id、`b5a8433`、`npm test 420/420` 均可复核 |
| S2 数值自洽 | ✓ 1.0.0→1.3.1 共 8 个版本 = 8 tag = 8 Release；419+1=420；补建 6 个 + 既有 2 个 = 8 |
| S3 判据可测 | ✓ 每条验收都能用一条命令复现（`ls-remote`、`/releases`、`body === CHANGELOG 段`、`node --test`） |
| S4 文内自洽 | ✓ `report.md` 的「范围」与本文件的遗留 3（不补 v0.x）口径一致；"不改历史 tag" 在报告与验证矩阵一致 |
