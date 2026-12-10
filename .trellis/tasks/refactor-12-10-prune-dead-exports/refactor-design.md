# Refactor Design — 两个死导出的清理（`mode: fastforward`）

`fastforward` 压缩 design：范围极小、可回滚、行为等价。设计要点只有三条，其余见 `scan.md` 与 `apply-notes.md`。

## 1. 方案：删，不修

| 方案 | 结论 |
|---|---|
| 修好 `candidateProjectRoots`（去前导斜杠 + 删不可达分支 + 补 UNC/相对路径）再接入调用链 | ❌ 没有消费者。「未登记自动发现」的决定权在 #10，本任务不应替它做设计 |
| 删除两个零调用导出 | ✅ 唯一需要维护的契约是 `matchAllowlist`，它已覆盖同一职责 |

## 2. 边界：只动这两个函数

- 不碰 `normalizePath`（归一化是全模块唯一约定）、`matchAllowlist`（含 `subtree` 边界判定）、`trellisPaths`（三个调用点）；
- 不碰 `lib/index.js` 的 13 个调用点、`lib/task.js` / `lib/archive.js` 的会话指针、`package.json`；
- 不抬版本（#11 的口径），CHANGELOG 只进 `## 未发布`。

## 3. 行为等价怎么证明

两个函数无调用点 ⇒ 删除不改变任何可达代码路径；模块导出集合不是公共契约（`package.json` 的 `exports`
只暴露 `"."` / `"./client"` / `"./icon"` / 包内单个 skill 文件）。回归锚点：`npm test` 389 条全绿，
其中 `test/resolve.test.js` 的 8 条接缝契约覆盖 `matchAllowlist` 的边界与最深层级语义。

## 步骤清单

执行步骤以 `task.json.steps` 为准（s1 取证 → s2 删除 → s3 回归与收尾），本文件不重复维护平行清单。
