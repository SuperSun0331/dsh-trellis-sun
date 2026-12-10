# Scan — 清理 `lib/resolve.js` 的两个死导出（GitHub #8）

`mode: fastforward`：范围极小、可回滚、行为等价，scan 压缩为「取证 + 纳入清单 + 等价论证」。

## 触发

GitHub [#8](https://github.com/SuperSun0331/dsh-trellis-sun/issues/8)，来自 `issue-12-10-resolve-longest-prefix` 的
「残留债务 2」。本任务只做清理，不夹带任何功能改动。

## 取证（2026-12-10，快照 `d34c216`）

### 1. 两个导出都零调用

全仓 `grep`（含 `test/`、`scripts/`、`skills/`）对两个名字的命中**只有定义行**：

```
lib\resolve.js:36: export function candidateProjectRoots(cwd) {
lib\resolve.js:111: export function sessionKeyFromPath(runtimeFilePath) {
```

补充旁证：

- `lib/index.js:36` 的导入清单是 `{ normalizePath, matchAllowlist, trellisPaths }`——不含二者；
- `package.json` 的 `exports` 只暴露 `"."` / `"./client"` / `"./icon"` / `"./package.json"` / `"./skills/*"`，
  不构成公共 API；
- 会话指针的真实读写路径在 `lib/task.js`（`runtimeDir` + 文件路径直接操作，`:608` `:631` `:723` `:752`
  `:770` `:784`）与 `lib/archive.js:248`，没有"从 runtime 文件路径反解 key"的消费者。

### 2. `candidateProjectRoots` 的输出形状与 `normalizePath` 冲突

实测（`node --input-type=module -e`，逐字）：

```
"C:/Code/projects/dsh-trellis-sun" => ["/C:/Code/projects/dsh-trellis-sun","/C:/Code/projects","/C:/Code","/C:"]
"C:\\Code\\x"                       => ["/C:/Code/x","/C:/Code","/C:"]
"C:/"                              => ["/C:"]
"/"                                => []
""                                 => []
"rel/dir"                          => ["/rel/dir","/rel"]
```

`normalizePath` 产出 `C:/Code/x`（无前导斜杠），所以这些结果**不可能**被任何按归一化路径比较的地方消费。

### 3. 盘符根分支不可达 + JSDoc 幽灵参数

- `:45-47` 用 `/^[A-Za-z]:$/` 测 `roots[last]`，而 `roots` 每个元素都以 `/` 开头（`:42`）⇒ 恒不命中；
- `:33` 文档化 `@param {boolean} [allowDriveRoot]`，签名 `:36` 没有这个参数，函数体也不引用。

## 纳入 / 不纳入

| 项 | 结论 |
|---|---|
| 删除 `candidateProjectRoots`（含 JSDoc） | 纳入 |
| 删除 `sessionKeyFromPath`（含 JSDoc） | 纳入 |
| 保留 `normalizePath` / `matchAllowlist` / `trellisPaths` | 不动（三者都有真实调用点） |
| 「修好 `candidateProjectRoots` 再接进调用链」 | **不做**：没有消费者；"未登记自动发现"是 #10 的设计议题，不该借清理夹带 |
| 诊断 warn（#9） | 不做，另任务 |
| 抬版本 | 不做（见 #11 的口径），CHANGELOG 只写 `## 未发布` |

## 行为等价论证

两个函数无调用点 ⇒ 删除不改变任何代码路径的可达性；`lib/resolve.js` 其余三个导出签名与实现不动。
可观察行为的唯一载体是「模块导出集合」，而它不是公共契约（`package.json` 未暴露单个文件路径）。
回归锚点：现有 389 条用例全绿，`test/resolve.test.js` 的 8 条 `matchAllowlist` 接缝契约保持通过。

## 执行计划

1. 删两个函数与各自 JSDoc（保持文件头注释与其余三个函数不动）；
2. `node --check lib/resolve.js` + `npm test`；
3. `CHANGELOG.md` 的 `## 未发布（Unreleased）` 补「移除未使用的内部函数」中英双语条目；
4. 提交 → 推送 → 在 #8 贴证据并关闭 → `apply-notes.md` 记录。
