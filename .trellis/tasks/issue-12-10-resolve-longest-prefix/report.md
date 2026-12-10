# Issue Report — matchAllowlist 顺序依赖与工作树嵌套根漏播种

GitHub: [SuperSun0331/dsh-trellis-sun#7](https://github.com/SuperSun0331/dsh-trellis-sun/issues/7)
来源：`feat-12-10-upgrade-local-projects-1-3-0` 审查发现 R9（归档于 `.trellis/tasks/archive/2026-12/`）。

## 现象

一次会话属于哪个 Trellis 项目，由 `matchAllowlist(cwd, allowlist)` 决定。它当前**按配置顺序取第一个前缀命中**（`lib/resolve.js:62-74`），由此产生两个可观察缺陷：

1. **嵌套项目根会被父根抢走**：allowlist 里 `C:/Code/QC-Trio` 排在 `C:/Code/QC-Trio/app` 之前时，cwd 在 `QC-Trio/app` 内的会话解析出的 root 是 `C:/Code/QC-Trio`，读到的是**父项目的** `.trellis`（任务、规范、面包屑全部指向错误项目），并往父根播种技能。
2. **工作树里的 6 个嵌套根永远不会被自动播种**：`C:/Code/QC-Trio/.worktree/{collection-1.0,infer-train-1.0,rejudge-1.0}/{app,Collection}` 没有 allowlist 条目 ⇒ 命中工作树根 ⇒ 只播种 `<worktree>/.agents/skills`，`<worktree>/app/.agents/skills` 永远是旧的，只能靠人工 `--reseed --project` 补。

## 复现步骤

1. 新增契约测试 `test/resolve.test.js`（本次任务添加），单命令跑：
   ```powershell
   cd C:\Code\projects\dsh-trellis-sun; node --test test/resolve.test.js
   ```
2. 修复前输出（逐字，`exit code: 1`）：
   ```
   not ok 1 - matchAllowlist: the deepest matching root wins even when the parent is listed first
     expected: 'C:/Code/QC-Trio/app'
     actual:   'C:/Code/QC-Trio'
   not ok 2 - matchAllowlist: a worktree nested root wins over its worktree root
     expected: 'C:/Code/QC-Trio/.worktree/collection-1.0/app'
     actual:   'C:/Code/QC-Trio'
   not ok 3 - matchAllowlist: the deepest root wins regardless of where it sits in the list
     expected: 'C:/Code/A/sub/deeper'
     actual:   'C:/Code/A'
   not ok 4 - matchAllowlist: an exact cwd match still resolves to that root
     expected: 'C:/Code/QC-Trio/app'
     actual:   'C:/Code/QC-Trio'
   # tests 8
   # pass 4
   # fail 4
   ```
3. 现网复现（无需改配置）：`C:/Code/QC-Trio`（`cordis.patch.yml:266`）排在 `C:/Code/QC-Trio/app`（`:263`）**之后** ⇒ 本机目前"碰巧正确"；只要新加一条放错位置，缺陷立即生效且**无任何告警**。

## 期望 vs 实际

| | 期望 | 实际（修复前） |
|---|---|---|
| root 选择 | 能覆盖 cwd 的**最深**登记根 | 列表中**最先**命中者，与深度无关 |
| 配置顺序 | 不影响语义 | 隐式约定"深的在前"，仅靠注释维持（`cordis.patch.yml:237-239`） |
| 嵌套根 | 登记后即正确归属 | 排在父根之后就被抢走 |
| 告警 | —— | 静默读错项目 |

## 影响范围

- 调用点 **13 处**：`lib/index.js` 的 `:463/:569/:667/:805/:937/:1015/:1075/:1097/:1120/:1203/:1375/:1416` 与 `lib/artifact.js:215` —— 面包屑、任务绑定、产物写入、技能播种全部走这条路径，一处错则全链路错。
- 现网数据：本次 v1.3.0 升级中，26 个根里有 **6 个**（工作树下的 `{app,Collection}`）属于第 2 类缺陷，靠人工重播才补齐；`extra=95` 与 `missing=0` 的复核结论因此只能在"人工补过"的前提下成立。
- 前缀误配风险已存在但当前被边界检查挡住（`rel === '' || rel.startsWith('/')`），本次测试第 5 条固定住该行为，修复不得回退。

## 证据

- 代码：`lib/resolve.js:59-76`（`for` 循环内 `return root` 即首个命中）
- 配置：`<DSH_HOME>/profiles/desktop/cordis.patch.yml:236-267`（22 条；`237-239` 为顺序约束注释；缺 6 条工作树嵌套根）
- 测试：`test/resolve.test.js`（本任务新增），跑红输出见上；修复前 `# fail 4`
- 历史：`.trellis/tasks/archive/2026-12/feat-12-10-upgrade-local-projects-1-3-0/review.md` §R9、R11

## 修复思路（进入 fix 前确认）

1. `matchAllowlist` 改为**最长前缀匹配**（严格祖先或相等；等长取先出现者），配置顺序不再决定语义。
2. 补 6 条工作树嵌套根 allowlist，并改写 `cordis.patch.yml:237-239` 的顺序约束注释。
3. README 的 `allowlist` 说明补一句"更深登记根优先"。
4. 不做：不改 `candidateProjectRoots`（`lib/resolve.js:36-49`，当前无调用点）、不改播种策略、不加诊断 warn（列为债务）。
