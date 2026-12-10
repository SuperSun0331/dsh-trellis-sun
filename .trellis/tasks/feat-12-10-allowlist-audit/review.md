# Review — allowlist 体检与登记片段（GitHub #10）

审查方式：**独立子代理**（`reviewer-audit`）对未提交 diff 做证据型审查，自行跑变异与端到端测量；
本文件记录其结论、逐条处置与复核证据。审查者未改任何文件（四份文件哈希在审查前后一致）。

## 结论

审查者初判 **blocking**（1 条），另有 4 条 major、8 条 minor。blocking 与全部 major 已修复并**补红锤**；
minor 修 7 条、接受 1 条（挂载期体检未挂 fiber，见下）。修复后 `npm test` **419/419**。

## Blocking（已修复）

**B1 — `isUnregisteredNestedRoot` 把"尾分隔符"当成嵌套项目**（`lib/resolve.js:92-97`）

- 现象（审查者实测，未改动代码时）：`cwd = "C:/A/"`、`root = "C:/A"` 被判为严格后代 ⇒ 状态工具对
  **已经拥有该会话的根**回一段"请登记我"的片段；#9 的面包屑提示同样会对根本身谎报"未登记"。
  这在 Windows 上是常见写法（`C:\Code\proj\`），等于让"清理重复条目"的工具自己制造重复条目。
- 根因：比较两侧都用 `normalizePath`，而它不剥尾分隔符。
- 修复：两侧改用 `canonicalProjectRoot`（`lib/resolve.js:97-106`）。
- 红锤：`isUnregisteredNestedRoot('C:/A/','C:/A',true) === false`（纯层）+ 端到端两条
  （`cwd = <root> + '/'` 与 `+ '\\'` 均要求 `suggestion === null`）。变异回 `normalizePath` ⇒
  **2 条转红**。

## Major（已修复）

| # | 发现 | 处置 |
|---|---|---|
| M1 | "探测失败 ≠ 目录不存在"只在纯函数层被钉住，真正能破坏它的适配器（`probeAllowlistEntry` 的 `catch`）无覆盖：把 `catch` 改成返回 `{exists:false}` 时 **412 条全绿** | 新增端到端用例：让 `fs.stat` 对项目根及其下全部路径抛 `FS_PERMISSION_DENIED`，断言 `missing`/`untracked` 为空且挂载期不产生告警。变异 M1 复跑 ⇒ **转红**（`not ok 6`） |
| M2 | `suggestion` 的**正向**路径零覆盖：`const uncovered = true` 时仍全绿（既有那条断言因 mock fs 没有 `.trellis` 而恒为 `null`，属假绿） | 新增用例：exact → `null`、普通子目录 → `null`、未登记嵌套根 → 等于 `allowlistSnippet`、白名单外的 Trellis 项目 → 同上。变异 M2 ⇒ **转红** |
| M3 | 体检用规范化条目、而 `matchAllowlist` 用原始条目 ⇒ 同一对象自相矛盾（`allowlist: ["C:/X/"]`、`cwd: "C:/X"` 时报"不在白名单"却又报该条目健康） | `matchAllowlist` 内部改为 `canonicalProjectRoot(raw)`；`describeAllowlist` 先规范化去重一次，`total` 用去重后的数量；补两条 `matchAllowlist` 用例 |
| M4 | `lib/types/index.d.ts` 的 `TrellisState` 未加 `allowlist` 字段，而 `package.json` 以它作为对外类型 | 补字段与注释 |

## Minor（7 修 1 接受）

- ✅ 挂载期对 `untracked` 也告警，但 prd/design/spec-delta 只写 `missing` ⇒ 三份产物统一为"两类各汇总一条"
  （代码更实用，改文档而不是删告警）。
- ✅ `total` 计原始条目数与去重后的体检范围不一致 ⇒ 改为去重后的规范化条目数。
- ✅ `buildAllowlistProbe` 串行 await（28 条 × 2 次 stat）⇒ 改 `Promise.all`。
- ✅ mount 期体检未挂 `ctx.effect`、无 dispose 检查 ⇒ **接受**：一次性的 stat 批处理、无定时器、
  单层 try/catch，dispose 后最多多读几次磁盘，无副作用泄漏；为它引入 fiber 生命周期收益不值当
  （若将来体检变重，改挂 `ctx.effect`）。
- ✅ `auditAllowlist` 接受非数组会把字符串拆成字符 ⇒ 加 `Array.isArray` 守卫。
- ✅ `canonicalProjectRoot('C://')` 会退化成 `'C:'` ⇒ 剥完若成裸盘符则补回 `/`。
- ✅ 新增 schema 属性缺 `description`（模型不知道 `suggestion` 是可粘贴配置行）⇒ 四项全部补描述。
- ✅ `test/mount.test.js` 旧注释夸大了断言强度（"proof that the probe really goes through ctx.fs"）⇒ 改写注释，指向真正钉住该路径的用例。

## 变异探针（修复后复跑，全部转红）

| 变异 | 命令 | 结果 |
|---|---|---|
| 适配器 `catch` 返回 `{exists:false}`（拒绝 ⇒ 不存在） | `node --test test/mount.test.js` | **红** `not ok 6 - a denied stat is unknown, not a missing entry` |
| `const uncovered = true` | `node --test test/mount.test.js` | **红** `not ok 5 - suggestion fires only for an uncovered Trellis project` |
| 删掉 `untracked` 告警分支 | `node --test test/mount.test.js` | **红** `not ok 7 - the mount warns about dead entries and entries without .trellis` |
| `isUnregisteredNestedRoot` 退回 `normalizePath` | 两个测试文件 | **红** `not ok 15`（纯层）+ `not ok 23`（端到端） |

每次变异后都以原文覆盖并核对 SHA256（`restored identical=True`）。

## 文档小审（S1–S4）

| 维度 | 结论 |
|---|---|
| S1 引用能落地 | ✓ 审查者引用的行号（`lib/resolve.js:92-97`、`lib/index.js:152-161/189-204`、`lib/types/index.d.ts:124-139`）均已逐条核对；修复后的新行号在 `apply-notes` 与本文件同步 |
| S2 数值自洽 | ✓ 412 + 7 = 419；真实配置 28 条 → `missing` 2、`untracked` 0、健康 26，与 prd 的计数一致 |
| S3 判据可测 | ✓ 每条 major 都有"变异 → 红"的成对证据；README 的两处行为描述与用例一一对应 |
| S4 文内自洽 | ✓ prd/design/spec-delta 关于 `untracked` 告警的口径已与代码统一；「不做自动发现」在四份产物中口径一致 |

## 覆盖清单（check 矩阵「逐文件结论」）

| # | 文件 | 适用规则 | 结论 | 依据 |
|---|---|---|---|---|
| 1 | `lib/resolve.js` | 模块纯函数契约（`:7-9`）、task-engine 约定 11 | 通过 | 新增 4 个纯导出，均无 fs 依赖；`matchAllowlist` 改为规范化条目，`subtree` 边界与 tie-break 未动；`test/resolve.test.js` 8 条仍绿 |
| 2 | `lib/index.js` | 约定 5（pre-step 不写盘）、工具 schema 必须 `additionalProperties:false` | 通过 | 体检只读；状态工具新增嵌套对象已声明 `additionalProperties:false` 与描述；挂载期体检 try/catch + 失败不下结论 |
| 3 | `lib/types/index.d.ts` | 对外类型与运行时一致 | 通过 | 补 `allowlist` 字段（M4） |
| 4 | `test/allowlist-audit.test.js` | 接缝契约测试惯例 | 通过 | 18 条；两条红线（未知≠缺失、去重）各有变异证据 |
| 5 | `test/mount.test.js` | 同上（端到端） | 通过 | 新增 3 条：suggestion 四态、denied stat、挂载告警两分支 |
| 6 | `README.md` / `README_EN.md` | 文档一致性（配置说明与行为一致） | 通过 | 两语言同步；英文 README 补齐 #7 遗留的嵌套登记段 |
| 7 | `CHANGELOG.md` | 文件内格式约定 | 通过 | `## 未发布` 下 zh 功能/文档 + en Features/Docs，未抬版本 |
| 8 | `.trellis/spec/.../task-engine/index.md` | 自身（规范维护） | 通过 | finish 阶段合并 `spec-delta.md` 的增量 1/2 |
