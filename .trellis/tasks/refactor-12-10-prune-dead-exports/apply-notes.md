# Apply Notes — 清理 `lib/resolve.js` 的两个死导出（GitHub #8）

**行为等价清理**，不改任何可观察行为。提交 `7e8c2e8`。

## 改动清单

| 文件 | 改动 |
|---|---|
| `lib/resolve.js` | 删除 `candidateProjectRoots`（含 JSDoc）与 `sessionKeyFromPath`（含 JSDoc）。117 → 81 行；保留 `normalizePath` / `matchAllowlist` / `trellisPaths` 三个在用导出，实现与签名零改动 |
| `CHANGELOG.md` | `## 未发布（Unreleased）` 下新增 zh `## 维护` 与 en `## Chores` 各一条；**未抬版本**（口径见 #11，抬版本会触发 26 个技能副本根重播） |

未触碰：`lib/index.js` 的 13 个 `matchAllowlist` 调用点、`lib/task.js` / `lib/archive.js` 的会话指针逻辑、
`package.json`、任何 `.agents/skills` 副本。

## 为什么是「删除」而不是「修好」

`scan.md` 里记过：`candidateProjectRoots` 的能力已被 `matchAllowlist(cwd, allowlist, subtree=true)` 覆盖，
没有任何消费者；「未登记根自动发现」是 #10 的设计议题，不该借清理夹带。修好它只会留下一个仍然没人调用、
但看起来该被调用的函数——正是 #8 描述的那个陷阱。

## 验证证据

1. **语法**：`node --check lib/resolve.js` → `exit=0`。
2. **导出集合**：`node --input-type=module -e "import * as m from './lib/resolve.js'; ..."`
   → `matchAllowlist, normalizePath, trellisPaths`（两个死导出消失，其余三个不变）。
3. **全仓残留检查**：`grep candidateProjectRoots|sessionKeyFromPath|allowDriveRoot`
   → 源码零命中；仅剩归档任务文档（`archive/2026-12/issue-12-10-.../fix-note.md`、`report.md`）与本任务产物。
   归档文档是历史证据，**按规范不改**。
4. **全量回归**：`npm test` → `# tests 389 / # pass 389 / # fail 0`（与清理前同数，说明没有用例依赖这两个死导出）。

## 覆盖清单（check 矩阵「逐文件结论」）

仓库无 type-check / lint 脚本，唯一门禁为 `npm test`。

| # | 文件 | 适用规则 | 结论 | 依据 |
|---|---|---|---|---|
| 1 | `lib/resolve.js` | `.trellis/spec/trellis-workflow/task-engine/index.md` 约定 11（`subtree` 边界与归一化必须保留） | 通过 | 只删无调用点的两个函数；`normalizePath`、`matchAllowlist`（含 `rel === '' \|\| rel.startsWith('/')` 边界）、`trellisPaths` 逐字未动；`test/resolve.test.js` 8 条接缝契约仍通过 |
| 2 | `CHANGELOG.md` | 文件内格式约定（中文在上、英文在下、`---` 分隔、要点加粗） | 通过 | `## 维护` / `## Chores` 成对出现，位置在 `## 修复` / `## Fixed` 之后、`## v1.3.0` 之前 |

## 文档小审（S1–S4）

| 维度 | 结论 |
|---|---|
| S1 引用能落地 | ✓ `lib/resolve.js:28-49`（删除前区间，见 `scan.md` 取证）、提交 `7e8c2e8`、`npm test` 389 均可复核 |
| S2 数值自洽 | ✓ 117 → 81 行；导出 5 → 3；389 = 清理前 389（无新增/删除用例） |
| S3 判据可测 | ✓ 两个验收各有一条命令（`node --check` + 导出集合打印、`npm test`） |
| S4 文内自洽 | ✓ `scan.md` 的「纳入/不纳入」与本文件改动清单一致，均声明不夹带 #9/#10 |

## 步骤推进

| 步骤 | 状态 | 验证 |
|---|---|---|
| s1 取证：确认零调用点 | completed | 全仓 grep 只命中定义；`lib/index.js:36` 导入清单不含二者 |
| s2 删除两个死导出 | completed | `node --check` exit 0；导出集合 = 三个在用函数 |
| s3 回归、记录与收尾 | completed | `npm test` 389/389；CHANGELOG 未发布段已补；已推送并关闭 #8 |

## 残留债务

无新增。本任务只关掉 #8 这一条；#9（诊断 warn）、#10（allowlist 校验与可移植）、#11（发版折叠）仍按既定顺序处理。
