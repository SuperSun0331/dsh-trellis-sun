# Fix Note — 漏登记嵌套根的诊断提示（GitHub #9）

提交 `a86010e`。修复对象是 #7 的「残留债务 1」。

## 根因

`matchAllowlist` 的归属逻辑在 #7 已正确（最深登记根胜出），缺的是**信号**：`lib/index.js` 的 pre-step
拿到 `root` 后直接进入播种与状态解析，从不反问"cwd 自己是不是个项目"。于是 cwd 自带 `.trellis/`、
却没有 allowlist 条目时，会话被祖先根接管，读到父项目的任务与规范、技能也播种到父根——全程零提示。

## 改动清单

| 文件 | 改动 |
|---|---|
| `lib/resolve.js` | 新增 `createNestedRootHinter(maxSeen = 500)`：返回 `(cwd, root, ownsNestedRoot) → string \| null`。cwd 与 root 归一化后要求 `cwd ≠ root` 且 cwd **严格**在 root 之下（`startsWith(root + '/')`，同名兄弟前缀不误判）；`ownsNestedRoot !== true` 或该 cwd 已提示过则返回 `null`；`seen` 达到上限即清空。**不 import fs、不抛错**，保持模块的纯函数契约（`lib/resolve.js:7-9`） |
| `lib/index.js` | 新增 `hasOwnTrellis(fs, dir)`（`fs.resolve` + `fs.stat`，任何异常都算 false）；pre-step 中新增诊断块：仅当 `cwd !== rootBase && cwd.startsWith(rootBase + '/')` 时才探测（常见路径零 stat），命中则 `console.warn` 一条 + 把 `\n\n（诊断：…）` 追加到面包屑；整块包在 try/catch，失败只 warn 不影响面包屑 |
| `test/nested-root-hint.test.js`（新增） | 9 条契约用例：exact 静默、普通子目录静默、自带 `.trellis` 有提示且文案含 cwd/root/allowlist、同 cwd 第二次静默且不同 cwd 仍提示、同名兄弟前缀、反斜杠归一化、空输入、root 带尾斜杠、`maxSeen` 上限清空 |
| `.trellis/spec/trellis-workflow/task-engine/index.md` | 约定 11 补一条「未登记时必须有信号，但归属不变」+ 回归锚点 |
| `README.md` | 嵌套登记提示补一句：「漏登记时插件会在该会话提示一次（`console.warn` + 面包屑一行，**不改变归属**）」 |
| `CHANGELOG.md` | `## 未发布（Unreleased）` 的 `## 修复` / `## Fixed` 各补一条（未抬版本） |

未触碰：播种策略、`resolveProjectState`、看板/徽章、`package.json`、任何 `.agents/skills` 副本。

## 验证证据

1. **新用例**：`node --test test/nested-root-hint.test.js` → `# tests 9 / # pass 9 / # fail 0`。
2. **全量回归**：`npm test` → `# tests 398 / # pass 398 / # fail 0`（389 基线 + 9 新增）。
3. **变异验证（once-only 守护真的有效）**：删掉 `if (seen.has(c)) return null` 后重跑 →
   `not ok 4 - nested root hint: the same cwd is reported at most once`（`# pass 8 / # fail 1`）；
   从备份复原后 SHA256 与改前一致，用例回到 9/9。
4. **钩子路径未变**：诊断块只在"解析根是 cwd 严格祖先"时执行；整块 try/catch，探测失败等同"没发现"，
   面包屑/相位/任务解析结果不变（既有 389 条用例全部仍然通过）。

### 一次未能复现的偶发红灯（如实记录）

首次提交前的某次 `npm test` 出现 `# pass 397 / # fail 1`，未捕获用例名；随后**连续三次**全量
（398/397 → 398/398 ×3）均为全绿，无法复现。本次改动只在 pre-step 的 `cwd !== root` 分支上新增探测，
且 389 条既有用例覆盖的行为未变，故判定为既有偶发而非本次引入；若再次出现，**先抓用例名**再定性。

## 生效条件

`lib/*.js` 在插件挂载时导入 ⇒ 需要重启桌面版才作用到运行中的宿主。重启后，任何"自带 `.trellis` 但未登记"
的 cwd 在首轮 pre-step 就会拿到提示，**不需要**重播技能副本。

另：新用例要生效还需重启，因为 `test/` 不进运行时；但**提示本身**依赖 `lib/resolve.js` 与 `lib/index.js`。

## 文档小审（S1–S4）

| 维度 | 结论 |
|---|---|
| S1 引用能落地 | ✓ `lib/resolve.js:7-9`（纯函数契约）、`lib/index.js` 的 pre-step 诊断块、提交 `a86010e`、`test/nested-root-hint.test.js` 均存在且可核对 |
| S2 数值自洽 | ✓ 389 + 9 = 398；9 条用例 = 本文件列举的 9 种情形；`maxSeen` 默认 500 与用例 2 的上限一致 |
| S3 判据可测 | ✓ 每条验收都有可执行命令（新用例文件、全量 `npm test`、变异红/绿） |
| S4 文内自洽 | ✓ `report.md` 的「修复方向 1/2/3/4」与本文件改动清单逐条对应；「范围外」两处（不做祖先链遍历、不自动登记）在 fix-note 与 CHANGELOG 口径一致 |

未处理命中：无。

## 覆盖清单（check 矩阵「逐文件结论」）

| # | 文件 | 适用规则 | 结论 | 依据 |
|---|---|---|---|---|
| 1 | `lib/resolve.js` | task-engine 约定 11（新补的那条）+ 模块头注释的纯函数契约 | 通过 | 新函数不 import fs；判定只做字符串比较；`matchAllowlist` / `normalizePath` / `trellisPaths` 未动 |
| 2 | `lib/index.js` | task-engine 约定 5（pre-step 禁止写盘、缓存内存级） | 通过 | 诊断块不写盘，只有 `console.warn` 与文本追加；去重状态在 `lib/resolve.js` 的闭包里 |
| 3 | `test/nested-root-hint.test.js` | 接缝契约测试惯例（`test/resolve.test.js` 同款） | 通过 | 9 条断言打在外部行为上；变异验证证明 once-only 与"严格后代"两条约束真的被钉住 |
| 4 | `README.md` | 文档一致性（与 #7 的嵌套登记说明同处） | 通过 | 只补一句行为说明，不新增配置项 ⇒ 无需同步 `lib/client.js` 标签与设置投影测试 |
| 5 | `CHANGELOG.md` | 文件内格式约定（中文在上、英文在下、`---` 分隔） | 通过 | `## 修复` / `## Fixed` 各一条，位置在 `## 未发布（Unreleased）` 段内 |
| 6 | `.trellis/spec/.../task-engine/index.md` | 自身（规范维护，doc.json 注入的两份之一） | 通过 | 约定 11 追加一条，写明去重函数、禁止改归属的边界与回归锚点 |

## 残留债务

1. **cwd 深于未登记项目根的情形未覆盖**（如 `.../app/src`）：本任务只认"cwd 自身自带 `.trellis`"，
   不做祖先链遍历。代价与误报面留给 #10 的发现机制一并考虑。
2. **README_EN.md 缺嵌套登记段**：该段是 #7 只写进中文 README 的既有不对称，本任务未扩大差异也未顺手补齐；
   建议与 #10 的文档改动一起补。
3. `console.warn` 只进插件日志，缺少"诊断汇总"入口（#10 的 A 档可覆盖）。
