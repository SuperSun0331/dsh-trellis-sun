# Report — 发版 v1.3.1（GitHub #11）

`mode: quick`。这是发版待办，不是缺陷修复；根因不需要分析（跳过 `analyze`）。

## 现状（2026-12-10 实测）

| 项 | 值 |
|---|---|
| `package.json` `version` | `1.3.0` |
| `CHANGELOG.md` 未发布段 | 累积 4 组：`## 功能`（allowlist 体检）、`## 文档`、`## 修复`（#7 + #9 各一条）、`## 维护`（#8），英文对应 `Features` / `Docs` / `Fixed` / `Chores` |
| 已打 tag | `v1.1.3` / `v1.1.1` / `v1.1.0` / `v1.0.0` —— **`v1.2.0` 与 `v1.3.0` 从未打过 tag** |
| 仓库变量 | 无（`PUBLISH_TO_NPM` 未设置 ⇒ release.yml 的 npm 发布步骤不会执行） |
| 仓库 secrets | 只有 `GITEE_TOKEN`（镜像用），没有 `NPM_TOKEN` |
| npm registry | `dsh-trellis-sun` 未发布（GET 返回 404） |

## 为什么要发这一版（而不是继续攒）

1. **`.trellis-version` 的语义是「版本 = 内容」**：已播种项目按 marker 判定是否覆写。技能文本改了而版本不动，
   已播种项目会永远停在旧副本且没有任何信号（v1.3.0 就是为修这个问题才抬的版本）。
2. 本次 `## 功能` 里的 allowlist 体检会**改变**装好的插件行为（多了 `allowlist` 输出字段与告警），
   用户需要一条能追溯的发布记录。
3. `## 修复` 里的两条（#7 最深登记根、#9 漏登记提示）都是"静默错树"类问题，值得一个 Release。

## 发布边界（重要）

- **不发布 npm**：`PUBLISH_TO_NPM` 未设、也没有 `NPM_TOKEN` ⇒ 打 tag 只会跑测试、打包并生成 GitHub Release。
- 打 tag 会顺带触发 `mirror-to-gitee.yml`（每个 push 都跑）。
- **v1.2.0 / v1.3.0 没有 tag**：直接发 `v1.3.1` 会在 GitHub 上留下一个"跳号"。这是历史状态，不在本任务内
  倒补 tag（补 tag 会生成两个时间错乱的 Release，收益低于风险）；只在 issue 里如实说明。

## 待办

1. `package.json` → `1.3.1`；`CHANGELOG.md` 顶部新增 `## v1.3.1 — 2026-12-10`，把未发布段的四组折叠进去并删掉该段。
2. 本地 `node scripts/extract-changelog.mjs v1.3.1` 验证管道能取到正文（取不到时 Release 会回退到自动生成）。
3. `npm test` 全绿（当前基线 419）。
4. 提交推送 → `git tag v1.3.1` → 推送 tag → 观察 `release.yml` 与 `mirror-to-gitee.yml`。
5. 版本变化会让 26 个有效根的 marker（当前全为 `1.3.0`）失配 ⇒ 用
   `node scripts/install.mjs --reseed --project <root>` 逐根重播，并核对 marker 全部为 `1.3.1`。
   注意 allowlist 里有 2 条失效条目（`C:/Code/DSH/.worktree/DSH1|DSH2`，目录已不存在），不在统计内。

## 验收标准

- [ ] `package.json` = `1.3.1`，与 CHANGELOG 最高版本一致；未发布段已消失。
- [ ] `node scripts/extract-changelog.mjs v1.3.1` 输出该段正文（非空、含"allowlist 体检"）。
- [ ] `npm test` 全绿（≥ 419）。
- [ ] tag `v1.3.1` 已推送；`release.yml` 成功；Release body 与 CHANGELOG 条目一致。
- [ ] 26 个有效根的 `.agents/skills/.trellis-version` 全部为 `1.3.1`。
