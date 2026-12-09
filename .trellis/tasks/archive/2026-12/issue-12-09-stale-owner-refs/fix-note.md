# 修复记录

## 1. 改动清单

| 文件 | 改动 | 说明 |
| --- | --- | --- |
| `package.json:61` | `supersun3757` → `SuperSun0331` | 包元数据 `repository.url` |
| `README.md:59` | 同上 | 中文快速上手的 `git clone` |
| `README_EN.md:59` | 同上 | 英文快速上手的 `git clone` |
| `FORK.md:4` | 同上 | 差异说明首行「本仓库」 |
| `FORK.md:54` | 同上 | 身份对照表「仓库」列 |
| `test/package-meta.test.js` | **新增**（3 个用例） | 守卫：活披露面的仓库身份必须与当前身份一致 |

共 5 行字符串 + 1 个新测试文件。**未改动** `scripts/`、`lib/`、`skills/` 与任何工作流语义。
`git diff --stat`：`4 files changed, 5 insertions(+), 5 deletions(-)`（全部原位替换，行号零漂移）。

## 2. 边界：改了什么、明确没改什么

判据（见 analysis §2）：「**当前事实的陈述**」随事实更新；「**某时刻发生过什么的记录**」是证据，改掉即伪造。

| 处置 | 位置 | 理由 |
| --- | --- | --- |
| **改（5）** | `package.json:61`、`README.md:59`、`README_EN.md:59`、`FORK.md:4`、`FORK.md:54` | 使用者照着做 / 机器读取 / 当前身份陈述 |
| **不改（6）** | `.github/workflows/mirror-to-gitee.yml:16` | 旧名是这条注释的**叙述对象**，改了会变成 "was renamed from X to X" 的自相矛盾 |
| | `.trellis/journal/2026-12.md:6`、`:83` | 日期化流水（只追加）；`:83` 正是发现本问题的那一刻 |
| | `.trellis/tasks/archive/2026-12/feat-12-08-deadline-mode/{prd,design}.md` | 已归档任务产物（只读） |
| | `.trellis/tasks/archive/2026-12/issue-12-08-install-test-fake-metric/fix-note.md:70` | 上一任务对同一不一致的发现记录 |

依据是仓库既有明文（`FORK.md:65`「历史记录不重写」），不是本次自创的规矩。
验证命令 `git grep -n supersun3757` 在修复后仍应输出 6 行；实测 6 行，全部属于上表「不改」列。

## 3. 守卫设计

`test/package-meta.test.js`，三个用例分工：

| 用例 | 查什么 | 依赖 | 可否跳过 |
| --- | --- | --- | --- |
| `…use the current repository identity` | 5 个活文件的自引用 == 当前身份 | CI `GITHUB_REPOSITORY` 或 `git origin` | 两者都取不到时跳过 |
| `…states the same repository identity` | 活文件之间口径一致 | 无 | **永不跳过** |
| `…still references the repository` | 5 个文件都还带着自引用（防误删 clone 命令/链接） | 无 | 永不跳过 |

- **权威源优先级**：`GITHUB_REPOSITORY`（CI 中即当前身份，改名后第一次 CI 必红）> `git remote get-url origin`（本地）。
  本地 origin **滞后于远端改名**（GitHub 保留重定向），所以本地语义是「文档与本克隆配置一致」，
  不是「与 GitHub 一致」——这条限制写进了代码注释，不假装本地检查等价于 CI。
- **检测面覆盖两种写法**：URL 形式（`github.com/<owner>/<repo>`）与裸 slug（表格/正文里的 `` `owner/repo` ``）。
  裸 slug 锚定在 token 边界上，因此本地检路径 `C:\Code\projects\dsh-trellis-sun` 不会被误判成 owner。
  **这是先红后修抓出来的缺口**：只查 URL 的第一版漏掉了 `FORK.md:54`（表格裸 slug），
  红态显示 4 处而非分析预计的 5 处，才补上第二条规则。
- **不硬编码旧 owner**：断言只比对「当前身份」，不写 `supersun3757`。硬编码会让守卫在下次改名时同样失明。

## 4. 验证证据

### 4.1 红 → 绿

| 阶段 | 命令 | 结果 |
| --- | --- | --- |
| 红（修复前） | `node --test test/package-meta.test.js` | `not ok 1`，列出 5 处 `… → supersun3757/dsh-trellis-sun`，exit 1 |
| 绿（修复后） | 同上 | `# pass 3 / # fail 0`，exit 0 |
| 字面量清点 | `git grep -n supersun3757 -- package.json README.md README_EN.md FORK.md` | 无输出，exit 1（干净） |
| 记录完整性 | `git grep -n supersun3757` | 6 行，全部为「不改」列 |
| 全量回归 | `node --test` | **381 / 381，`skipped 0`**（基线 378 + 新增 3） |
| 元数据可解析 | `npm pkg get repository` | `git+https://github.com/SuperSun0331/dsh-trellis-sun.git` |

### 4.2 变异矩阵（证明守卫真的有效，不是碰巧绿）

| 变异 | 预期 | 实测 |
| --- | --- | --- |
| **M1** `package.json` 单点回退旧 owner（模拟改名时漏改一处） | 红 | ✅ `not ok 1` + `not ok 2`（一致性也红） |
| **M2** 在 `README.md` 里加入 `C:\Code\projects\dsh-trellis-sun` 与 `/home/dev/dsh-trellis-sun` | **绿**（不得把路径误报为 owner） | ✅ `exit 0`，0 失败 |
| **M3** 在 `FORK.md` 正文加入裸 slug `supersun3757/dsh-trellis-sun` | 红（非 URL 写法也要抓） | ✅ `not ok 1` + `not ok 2` |

三处变异均以文件快照还原，并以 `Get-FileHash` 三者比对确认还原后与变异前逐字节一致（`restore intact: True`）。

### 4.3 一个与直觉相反的实测结论

「内部一致性」用例（`states the same repository identity`）在**修复前是绿的**——5 处错得整齐一致。
所以只查一致性**查不出本 Bug**，必须比对权威身份。这条保留它仍然有价值：它抓的是另一种形态
（改名时改了一半，各文件自相矛盾），且不依赖 git/CI，任何环境都不会跳过。

## 5. 文档审查（小审）

按 `_templates/doc-review.md` 的 S1–S4 对本任务产物（`report.md` / `analysis.md`）过一遍。

| 文档 | S1 | S2 | S3 | S4 | 结论 |
|------|----|----|----|----|------|
| `report.md` | 通过 | 通过 | 通过 | 通过 | 通过 |
| `analysis.md` | 通过 | 通过 | 通过 | 通过 | 通过 |

| 编号 | 维度 | 级别 | 问题 | 位置 | 引用原文 | 处理 |
|------|------|------|------|------|----------|------|
| — | — | — | 未发现 | — | — | — |

- **S1（引用能落地）**：逐个实测 `package.json:61`、`README.md:59`、`README_EN.md:59`、`FORK.md:4`、`FORK.md:54`
  五行内容与产物表述一致。**特意复核了上一轮的教训**：本轮改动是原位替换
  （`5 insertions / 5 deletions`，行数不变），产物里的行号未漂移，无需声明快照即可落地。
- **S2（无占位）**：检索 `TBD|TODO|待补|xxx|占位` 无命中；各章节均有正文。
- **S3（验收可测）**：每条验证都给到可执行命令与通过判据（exit code / 计数 / 测试名）。
- **S4（文内自洽）**：`11 = 5 + 6` 的拆分在 report 与 analysis 中一致；"11 行命中"与实测一致。

## 6. 残留债务与已知边界

1. **分叉场景会红（已知、可接受）**：守卫把「本检出的 origin/CI 身份」当作权威。别人 fork 本仓库后
   `npm test`，`origin` 指向分叉，第一个用例会红。断言消息已写明这是分叉的正常情形，
   不至于被误判为故障。本仓库通过 git 克隆分发、CI 在正主仓库跑，实际影响为零；
   若将来真的接受外部贡献，再考虑按「文档互洽」降级处理。
2. **Gitee 镜像 owner 未纳入守卫**：`.github/workflows/mirror-to-gitee.yml:20` 指向
   `gitee.com/sun-yaoyang/dsh-trellis-sun`——那是**另一个平台上的另一个账号**，不是本次改名漂移，
   不属本 Bug 范围（改动它需要确认 Gitee 侧账号状态，属需外部核对项）。
3. **重定向不是永久保护**：GitHub 只在旧名未被他人注册时保留重定向。本任务修完前，
   旧名一旦被抢注，5 处活披露面会同时变成死链——这正是补齐守卫而非只改字符串的理由。

## 7. Diff 范围（工具算出，非凭印象）

```
git rev-parse --show-toplevel        → C:/Code/projects/dsh-trellis-sun
git rev-parse HEAD                   → 197b81cf1e7919bc6226eeb94a63c152b9318bbe   (本次快照 = 任务起点)
git diff --name-only 197b81c...HEAD  → (空：本任务尚无已提交改动)
git status --porcelain               → 见下
```

未提交改动（`base` 取任务起点提交 `197b81c`，与 `HEAD` 相同）：

| 状态 | 文件 |
| --- | --- |
| M | `FORK.md` |
| M | `README.md` |
| M | `README_EN.md` |
| M | `package.json` |
| ?? | `test/package-meta.test.js` |
| ?? | `.trellis/tasks/issue-12-09-stale-owner-refs/`（本任务产物） |

改动集 = 上述并集：**5 个产品文件 + 1 个任务产物目录**。`lib/`、`scripts/`、`skills/` 零改动
（`git status --porcelain | grep '^ M (lib|scripts|skills)/'` 为空），故本次无可回归的运行时行为变更。

## 8. 覆盖清单（逐文件，无洞）

| 文件 | 适用规则 | 结论 | 依据 |
| --- | --- | --- | --- |
| `package.json` | 元数据完整性；无专用 spec 层 | 通过 | `node -e require('./package.json')` 解析 OK；`npm pkg get repository.url` → `git+https://github.com/SuperSun0331/dsh-trellis-sun.git`；`npm pack --dry-run` 成功（57 files） |
| `README.md` | 活披露面身份（本任务 analysis §2 判据）；无专用 spec 层 | 通过 | `old=0 new=1`；`git grep` 活面清空；S1 行号核验 `README.md:59` 内容正确 |
| `README_EN.md` | 同上 | 通过 | `old=0 new=1`；S1 行号核验 `README_EN.md:59` 内容正确 |
| `FORK.md` | 同上 | 通过 | `old=0 new=2`（`:4` 与 `:54` 均改写）；S1 行号核验两处内容正确 |
| `test/package-meta.test.js` | 接缝不变量测试（check 矩阵第 3 行） | 通过 | `node --check` exit 0；`node --test` 3/3 绿；变异矩阵 M1/M3 变红、M2 保持绿（证明断言打在外部接缝且不误报） |
| `.trellis/tasks/issue-12-09-stale-owner-refs/` | 产物白名单（`lib/artifact.js`） | 通过（无适用代码规范） | 仅含 `task.json` + `report/analysis/fix-note.md`，全部由受控工具写入；未触碰产品代码 |

行数与改动集一致：**6 行 = 6 个条目**。

### 检查矩阵结论

| 维度 | 命令 | 结果 |
| --- | --- | --- |
| 1. 类型检查 | —（本仓库无 `type-check` / `tsc` 脚本，纯 ESM JS） | **无适用工具**，非「通过」 |
| 2. 代码风格 | —（本仓库无 `lint` 脚本） | **无适用工具**，非「通过」 |
| 3. 测试有效性 | 人工比对 + 变异测试 | 对准外部接缝（仓库身份 == 检出身份），非刻舟求剑 |
| 4. 全量测试 | `node --test` | **381 / 381，`fail 0`，`skipped 0`，exit 0** |
| 5. 验收标准 | 见 `report.md`「期望 vs 实际」 | 5 处活披露面全部改为当前身份；6 处记录保持原样 ⇒ 100% 满足 |
| 6. 规范门禁 | `.trellis/spec/**`（两层：task-engine / web-ui） | 两层均不覆盖元数据与文档口径，无冲突；未越层引入新规则 |
| 7. 文档审查落定 | 读本文档 §5 | S1/S2/S3 无未处理命中，S4 通过 |

**fail-closed 声明**：矩阵 1/2 记的是「本仓库不存在该工具」这一事实，不是「跑了但没报错」；
未用任何更弱的命令替代。矩阵 4/5/6/7 全部实跑并留了输出。

## 9. 规范沉淀评估（已显式走完判断逻辑，结论：本轮不更新 spec）

| 维度 | 本次是否有产出 | 判断 |
| --- | --- | --- |
| 1. 新模式与新约定 | 「活披露面 vs 日期化记录」的二分判据 | 有，但**已由 `test/package-meta.test.js` 机器化执行**。再写一段散文规范属于第二份真相，会漂移 |
| 2. 技术深坑 | ① 重定向 ≠ 正确性；② 守卫第一版只查 URL，漏掉表格里的裸 slug | 属测试纪律类教训，见下方归属问题 |
| 3. 关键架构决策 | 无 | 不适用 |
| 4. 常规修改 | — | 本次改动为 5 行字符串 + 1 个测试 |

**归属判断（这是不沉淀的真正原因，不是"懒得写"）**：本仓库只有两层规范——
`.trellis/spec/trellis-workflow/{task-engine,web-ui}/index.md`，分别描述任务状态机与客户端 UI。
本次沉淀的是「仓库元数据与文档口径」，两层都不覆盖，且它不涉及任何运行时机制
（`lib/`/`scripts/` 零改动）——因此也不触发 update-spec 硬性卡点 3（底层机制缺陷）。

新建第三层 `spec/repo-hygiene/` 的代价是：**每轮装配都要多注入一份上下文**，换来的知识却已由测试守卫生效。
按「没有新认知直接判定无需更新」的纪律，本轮判定为**不更新**，与上一轮（`issue-12-08`）同一处理口径。
若将来再出现第二例同类文档口径问题，再立层——届时有两份真实案例支撑其边界。


