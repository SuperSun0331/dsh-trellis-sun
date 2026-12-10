# Report — 补齐缺失的发版 tag 与 Release（issue-12-10-backfill-release-tags）

## 现象

`CHANGELOG.md` 与 `package.json` 里 v1.1.2 / v1.2.0 / v1.3.0 都已定稿，但版本历史在远端是断的。实测（2026-12-10）：

| 版本 | 本地 tag | 远端 tag | GitHub Release |
|---|---|---|---|
| v1.1.0 | ✅ | ✅ | ❌ **缺失** |
| v1.1.1 | ✅ | ✅ | ❌ **缺失** |
| v1.1.2 | ❌ | ❌ | ❌ |
| v1.1.3 | ✅ | ❌ **未推送** | ❌ |
| v1.2.0 | ❌ | ❌ | ❌ |
| v1.3.0 | ❌ | ❌ | ❌ |
| v1.3.1 | ✅ | ✅ | ✅（Latest） |

`git ls-remote --tags origin` 只有 `v1.0.0 / v1.1.0 / v1.1.1 / v1.3.1` 四个；
`GET /releases` 只有 `v1.3.1` 与 `v1.0.0` 两个对象。Releases 页面因此在 1.1.3 与 1.3.1 之间整段断档。

## 每个缺失版本应该指向哪个提交

判据：**该版本的 bump 提交**（`package.json` 首次变成该版本、且 `CHANGELOG.md` 首次出现 `## v<版本>` 段的那个提交）。
这与最近三次已有 tag 的口径一致（`v1.1.1 → dd75998`、`v1.1.3 → 6d97454`、`v1.3.1 → 41d9cc7` 都指向 bump 提交）。

| 版本 | 提交 | 依据 |
|---|---|---|
| v1.1.2 | `32c8dc7` | `-S'## v1.1.2'` 首次出现于此；该提交 `package.json` version = 1.1.2 |
| v1.2.0 | `d5e09d0` | 同上；version = 1.2.0 |
| v1.3.0 | `a09b2d9` | 同上；version = 1.3.0 |

三个提交都含 `scripts/extract-changelog.mjs` 与 `.github/workflows/release.yml`（`git cat-file -e` 均 exit 0）
⇒ 推 tag 后 `release.yml` 能按 CHANGELOG 抽取 Release body。

已有两个 tag 的指向与「bump 提交」口径不同（`v1.0.0 → ca94e14`、`v1.1.0 → d26cb1c`，都是打 tag 当时的 HEAD），
**不改动它们**：重指向历史 tag 属于改写已发布事实。

## 根因

不是代码缺陷，是发版流程没有把「抬版本」与「打 tag 并推送」绑在一起：

- `v1.1.2` / `v1.2.0` / `v1.3.0` 三次抬版本都只提交了代码与 CHANGELOG，没打 tag；
- `v1.1.3` 打了 tag 但**没 push**（本地有、远端没有，所以既无 Release 也没触发镜像）；
- `v1.1.0` / `v1.1.1` 有 tag 但无 Release（这两个 tag 早于/绕过了 `release.yml` 的生效时点）。

三者叠加的后果：Releases 页面的版本序列与实际发布内容对不上，用户无法从 Release 页追溯版本。

## 范围

**纳入**：v1.1.0 / v1.1.1 / v1.1.2 / v1.1.3 / v1.2.0 / v1.3.0 六个版本的 tag 与 Release 补齐；
恢复 `v1.3.1` 为 Latest（后补的旧版本不得抢占）；加一条**版本一致性守卫测试**防复发。

**不纳入**：v0.x 系列（v0.5.1…v0.4.6）。那些是 fork 之前上游 `banana-peeljj12/dsh-trellis` 的版本，
其 tag 属于上游仓库；在 fork 里重建只会把别人的版本号变成我们的 Release，是伪造历史。

## 验收标准

- [ ] 远端 tags 含 v1.0.0 / v1.1.0 / v1.1.1 / v1.1.2 / v1.1.3 / v1.2.0 / v1.3.0 / v1.3.1 全部八个。
- [ ] 每个 ≥1.0.0 的版本都有 GitHub Release，body 来自对应 CHANGELOG 段（不是自动生成）。
- [ ] `GET /releases/latest` 仍为 **v1.3.1**。
- [ ] 新增守卫：`package.json` 的 `version` 必须在 `CHANGELOG.md` 里有对应的 `## v<版本>` 段，且是第一个版本段。
- [ ] `npm test` 全绿。
