# Fix Note — `matchAllowlist` 最长前缀匹配（GitHub #7）

## 根因

`lib/resolve.js` 的 `matchAllowlist` 在 `for` 循环体内 `return root` —— 命中即返回，因此结果是
**列表中第一个前缀命中**，而不是"覆盖 cwd 的最深登记根"。两个可观察后果见 `report.md`：
父根抢占嵌套项目、工作树下 6 个 `{app,Collection}` 永不自动播种。

## 改动清单

| 文件 | 改动 |
|---|---|
| `lib/resolve.js` | `matchAllowlist` 改为遍历全部候选取**最长匹配**（等长保留先声明者）；`subtree` 边界判定（`rel === '' \|\| rel.startsWith('/')`）与 `normalizePath` 归一化行为未动；`subtree=false` 仍走纯前缀契约。更新函数文档说明顺序无关 |
| `test/resolve.test.js`（新增） | 8 条接缝契约测试：父根在前仍返回子根、工作树嵌套根胜出、列表位置无关、exact 命中、同名前缀兄弟不误配、反斜杠/盘符归一化、`subtree=false`、空输入 |
| `README.md` | 安装步骤补「嵌套项目要各自登记」提示（含 #7 链接）；`allowlist` 配置项说明改为"覆盖 cwd 的最深登记根，与顺序无关" |
| `CHANGELOG.md` | 新增 `## 未发布（Unreleased）` 的**修复/Fixed** 双语条目（未抬版本，理由见「残留债务 3」） |
| `<DSH_HOME>/profiles/desktop/cordis.patch.yml`（**仓库外，不进提交**） | allowlist 由 22 条补到 **28 条**（三个工作树各补 `{app,Collection}`）；改写 `:237-239` 的顺序约束注释为"最长匹配、顺序无关、嵌套必须各自登记" |

未触碰：`candidateProjectRoots`、播种策略、`lib/index.js` 的 13 个调用点、任何 `.agents/skills` 副本。

## 跳过 analyze 的理由（issue 轨准入）

根因落在**单一函数**（15 行）且已有现网配置与红锤测试双证，不存在竞争假说：`candidateProjectRoots`
无调用点（`grep` 仅命中定义），`normalizePath` 行为由既有调用与新增测试第 6 条固定。按
`_templates/work-types.md` 的"根因显然 + 确凿代码证据"准入直接进 fix；红锤输出逐字见 `report.md`。

## 验证证据

1. **红（修复前，同一命令）**：`node --test test/resolve.test.js` → `# tests 8 / # pass 4 / # fail 4`，
   `[exit code: 1]`，失败项恰为顺序依赖四条（见 `report.md` 逐字输出）。
2. **绿（修复后）**：同命令 → `# tests 8 / # pass 8 / # fail 0`。
3. **全量回归**：`npm test` → `# tests 389 / # pass 389 / # fail 0`（381 基线 + 8 新增）。
4. **真实配置校验**（仓库外配置，用 profile 自带 `yaml` 解析 + 新代码模拟 10 条 cwd）：
   ```
   yaml parse: ok
   entries = 28 | duplicates = none
   PASS C:/Code/QC-Trio/.worktree/collection-1.0/app/src -> C:/Code/QC-Trio/.worktree/collection-1.0/app
   PASS C:/Code/QC-Trio/.worktree/rejudge-1.0/Collection -> C:/Code/QC-Trio/.worktree/rejudge-1.0/Collection
   …（6 个新条目 + 主工作树 3 个项目根 + 父根兜底 + allowlist 外 undefined，共 10 例）
   ALL PASS
   ```

## 生效条件

代码与 allowlist 的改动都要**重启桌面版**才作用到运行中的宿主（`lib/*.js` 在插件挂载时导入，profile
配置在启动时读取）。重启后首个 pre-step 会按新规则解析项目根，**不需要**再重播任何技能副本。

## 残留债务

1. **诊断 warn 未做**：cwd 路径下存在比解析结果更深的 `.agents/skills` 时仍无告警。价值中等（能提前
   发现漏登记），单独开任务做。
2. **`candidateProjectRoots` 是死代码**且输出形状可疑（对 `C:/Code/x` 产出 `/C:/Code/x`，多一个前导
   斜杠）：当前无调用点，未在本任务修，避免借修 Bug 夹带重构。
3. **版本未抬**：本次是补丁级修复，但抬版本会让 `.agents/skills/.trellis-version` 变化，触发 26 个
   技能副本根再次重播（刚完成一轮）。因此 CHANGELOG 先用 `## 未发布（Unreleased）` 承载，下次发版时
   折叠进对应版本条目——**这是有意的取舍，不是漏记**。
4. 窗口外配置没有被版本控制覆盖：`cordis.patch.yml` 的 6 条新增条目只存在于本机，换机/重装需重做；
   根治要靠插件自己发现嵌套根（未立项）。

## 文档小审（S1–S4）

| 维度 | 结论 |
|---|---|
| S1 引用能落地 | ✓ `lib/resolve.js:59-76`、`cordis.patch.yml:236-267`（改后 28 条）、归档任务 `review.md` §R9/R11 均存在；`report.md` 的红色输出与第 1 条验证逐字一致 |
| S2 数值自洽 | ✓ 22 → 28（+6，含 3 工作树 × 2）；381 + 8 = 389；失败 4 条 = 顺序依赖四条 |
| S3 判据可测 | ✓ 三个验收都能一条命令复现（`node --test test/resolve.test.js`、`npm test`、yaml 解析 + 模拟脚本） |
| S4 文内自洽 | ✓ `report.md`（现象/修复思路）与本文件（改动/验证/债务）无冲突；"未抬版本"在 `CHANGELOG.md` 与本文件两处口径一致 |

S1/S2/S3 无未处理命中。

## 覆盖清单（check 矩阵「逐文件结论」）

改动集由工具算出：`git status --porcelain`（快照 `bcb3635` 之上），共 6 项（含未跟踪目录）。仓库无 type-check / lint 脚本，唯一门禁为 `npm test` = **389/389**。

| # | 文件 | 适用规则 | 结论 | 依据 |
|---|---|---|---|---|
| 1 | `lib/resolve.js` | `.trellis/spec/trellis-workflow/task-engine/index.md` 约定 11（本次新增） | 通过 | 最长匹配实现；`node --test test/resolve.test.js` 8/8；`subtree` 边界与归一化未动（diff 仅 22 行） |
| 2 | `test/resolve.test.js`（新增） | 同上（接缝契约测试） | 通过 | 8 条断言均打在外部契约，不含内部循环顺序；修复前 4 红、修复后全绿 |
| 3 | `README.md` | 无适用规范（用户文档） | 通过 | 安装步骤 + `allowlist` 配置项与实现同口径（最深根、顺序无关、嵌套需各自登记），附 #7 链接 |
| 4 | `CHANGELOG.md` | 无适用规范（文件内模板） | 通过 | `## 未发布（Unreleased）` + 中文 `## 修复` / `---` / 英文 `## Fixed`，符合开头模板；未抬版本的理由记录在「残留债务 3」 |
| 5 | `.trellis/spec/trellis-workflow/task-engine/index.md` | 自身（规范维护） | 通过 | 新增约定 11，写明边界判定、嵌套根不自动归位与 `test/resolve.test.js` 回归锚点 |
| 6 | `.trellis/tasks/issue-12-10-resolve-longest-prefix/*`（`report.md`/`fix-note.md`/`task.json`） | 同上 约定 3（产物白名单） | 通过 | report/fix-note 齐备；4 个步骤全部 `completed` + 已验证 |

**跨模块一致性**：`matchAllowlist` 的 13 个调用点（`lib/index.js` ×12、`lib/artifact.js` ×1）只消费返回值，签名与返回类型未变（`string | undefined`），无需改动调用方；旧行为"命中即返回"的唯一差异是**多个命中时选谁**，而此前多命中必然来自错误配置。
