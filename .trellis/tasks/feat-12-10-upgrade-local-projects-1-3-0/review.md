# Feature Code Review — v1.3.0 发版与 20+6 项目技能副本重播

status: blocking（唯一阻塞项 R1 + R8；纯运维动作可闭环，见结论）
snapshot: 本仓库 `a09b2d9`（任务产物随后有未提交修订）；外部 17 个提交见下
base: `7a2e8ee`（a09b2d9 父提交）
round: 2（增量复查；第一轮 R1–R7 的编号与证据保留，状态在「第二轮复核」更新）

> **行号基准**：第一轮各节引用的行号是 `a09b2d9` 里那版文档。第二轮修订后行号有位移，对照：
> `design.md:33`→`:30-31`、`design.md:62`→`:58`、`design.md:71`→`:65-66`、`design.md:44`→`:40-42`、
> `design.md:50`→`:44`；`prd.md` AC1–AC8（`:60-71`）→`:67-81`。

## Diff 范围

**本仓库**（`git -C C:\Code\projects\dsh-trellis-sun show --stat a09b2d9`）：

```
 CHANGELOG.md                                       | 54 +++++++
 package.json                                       |  2 +-
 .trellis/tasks/feat-12-10-upgrade-local-projects-1-3-0/{design,prd,review,spec-delta}.md | 240 +++
 .trellis/tasks/feat-12-10-upgrade-local-projects-1-3-0/task.json | 68 +++
 7 files changed, 363 insertions(+), 1 deletion(-)
```

- `package.json` 读作 `"version": "1.3.0"`（AC1 ✓）。
- `CHANGELOG.md:15` `## v1.3.0 — 2026-12-10`；`:42` 独立 `---`；中文块 15–40 在上、英文块 44–67 在下；分组镜像（`功能/文档/升级说明/测试` `:19,25,32,38` ↔ `Features/Docs/Upgrade Notes/Tests` `:46,52,59,65`），与 v1.2.0（`:69,73,81,88` ↔ `:99,107,114`）同构（AC2 ✓）。

**外部提交 17 个**（`git -C <root> show --name-only`；"越界文件"= 不在预期 `.agents/skills` 前缀下的文件数）：

| # | 仓库/工作树 | 提交 | 文件 | 越界 | 覆盖的根 |
|---|---|---|---|---|---|
| 1 | C:/Code/DSH | `e3d5dd9` | 8 | 0 | 根 |
| 2 | C:/Code/DSH-BOT | `2ac0d0f` | 8 | 0 | 根 |
| 3 | C:/Code/GAME/MFD-MOD | `bba1d13` | 8 | 0 | 根 |
| 4 | C:/Code/GAME/xiuxian-zhongtian | `a0f75e3` | 8 | 0 | 根 |
| 5 | C:/Code/Project-Manager | `be5996a` | 8 | 0 | 根 |
| 6 | C:/Code/Stock-IDE | `0f30b48` | 8 | 0 | 根 |
| 7 | C:/Code/QC-Trio | `0f53fcc` | 8 | 0 | 根 |
| 8 | C:/Code/QC-Trio | `c576dee` | 24 | 0 | `app/`、`Collection/`、`tools/SunSimulator/`（第二轮补提） |
| 9 | …/.worktree/collection-1.0 | `9e9a889` | 8 | 0 | 根 |
| 10 | …/.worktree/collection-1.0 | `7119088` | 16 | 0 | `app/`、`Collection/`（第二轮新增范围） |
| 11 | …/.worktree/infer-train-1.0 | `7ab5e56` | 8 | 0 | 根 |
| 12 | …/.worktree/infer-train-1.0 | `881048c` | 16 | 0 | `app/`、`Collection/` |
| 13 | …/.worktree/rejudge-1.0 | `d6bba2e` | 8 | 0 | 根 |
| 14 | …/.worktree/rejudge-1.0 | `2e48561` | 16 | 0 | `app/`、`Collection/` |
| 15 | C:/Code/projects/PDF Reader | `c622138` | 8 | 0 | 根 |
| 16 | C:/work/Code/TOOLS/SunHandEye | `5de30da` | 30 | 0 | 根（16 技能 + 13 模板 + marker） |
| 17 | C:/work/Code/TOOLS/SunSimulator | `1b0a53a` | 30 | 0 | 根 |

## 代码审查

本任务**无源码改动**（`git show --name-only a09b2d9` 只有 `package.json` / `CHANGELOG.md` / 任务产物）。审查对象是包元数据、17 个外部提交、26 个根的技能副本。

### 第一轮基线结果（已复现，仍然成立）

- 20 根 `diff=0`、`missing=0`；包内 `skills/**` 29 文件 = 16 个 `SKILL.md` + 13 个 `_templates` 文件。
- `npm test`：`# tests 381 / # pass 381 / # fail 0`（AC3 ✓，`CHANGELOG.md:40` 的「356 → 381」自洽）。
- 忽略/非仓库判定：`flow-launcher-workflow` = `.gitignore:21:.agents/skills/`；`alpha-sim` = `.gitignore:52:/joint-env/`；本仓库 = `.gitignore:7:.agents/`；`Music-Center` **不是 git 仓库**（`rev-parse` → `fatal: not a git repository`）。

### 第二轮：26 根全量重算（不复用主会话脚本）

复现方式：包内 `skills/**` 与 `<root>/.agents/skills/**` 各建「相对路径 → SHA256」集合，比对 `diff`/`missing`/`extra`；marker 逐根读；并额外做两组"组合态"扫描（① marker=1.3.0 但内容不符 ② 内容符合但 marker≠1.3.0）。

| 根目录 | diff | missing | extra（不含 marker） | marker | 提交 / 状态 |
|---|---|---|---|---|---|
| C:/Code/DSH | 0 | 0 | 0 | 1.3.0 | `e3d5dd9` |
| C:/Code/DSH-BOT | 0 | 0 | 0 | 1.3.0 | `2ac0d0f` |
| C:/Code/GAME/MFD-MOD | 0 | 0 | 0 | 1.3.0 | `bba1d13` |
| C:/Code/GAME/xiuxian-zhongtian | 0 | 0 | 0 | 1.3.0 | `a0f75e3` |
| C:/Code/Project-Manager | 0 | 0 | 0 | 1.3.0 | `be5996a` |
| C:/Code/Stock-IDE | 0 | 0 | 0 | 1.3.0 | `0f30b48` |
| C:/Code/QC-Trio | 0 | 0 | 0 | 1.3.0 | `0f53fcc` |
| C:/Code/QC-Trio/app | 0 | 0 | 0 | 1.3.0 | `c576dee` |
| C:/Code/QC-Trio/Collection | 0 | 0 | 0 | 1.3.0 | `c576dee` |
| C:/Code/QC-Trio/tools/SunSimulator | 0 | 0 | 1（`sunsim-customize/SKILL.md`） | 1.3.0 | `c576dee` |
| C:/Code/QC-Trio/joint-env/alpha-sim | 0 | 0 | 1（同上） | 1.3.0 | ignored（`.gitignore:52`） |
| …/.worktree/collection-1.0 | 0 | 0 | 0 | 1.3.0 | `9e9a889` |
| …/.worktree/collection-1.0/app | 0 | 0 | 0 | 1.3.0 | `7119088` |
| …/.worktree/collection-1.0/Collection | 0 | 0 | 0 | 1.3.0 | `7119088` |
| …/.worktree/infer-train-1.0 | 0 | 0 | 0 | 1.3.0 | `7ab5e56` |
| …/.worktree/infer-train-1.0/app | 0 | 0 | 0 | 1.3.0 | `881048c` |
| …/.worktree/infer-train-1.0/Collection | 0 | 0 | 0 | 1.3.0 | `881048c` |
| …/.worktree/rejudge-1.0 | 0 | 0 | 0 | 1.3.0 | `d6bba2e` |
| …/.worktree/rejudge-1.0/app | 0 | 0 | 0 | 1.3.0 | `2e48561` |
| …/.worktree/rejudge-1.0/Collection | 0 | 0 | 0 | 1.3.0 | `2e48561` |
| C:/Code/projects/flow-launcher-workflow | 0 | 0 | 0 | 1.3.0 | ignored（`.gitignore:21`） |
| C:/Code/projects/Music-Center | 0 | 0 | 0 | 1.3.0 | 非 git 仓库 |
| C:/Code/projects/PDF Reader | 0 | 0 | 0 | 1.3.0 | `c622138` |
| C:/Code/projects/dsh-trellis-sun | 0 | 0 | 0 | **1.2.0**（R1） | ignored（`.gitignore:7`） |
| C:/work/Code/TOOLS/SunHandEye | 0 | 0 | 46（12 个旧 `trellis-*`，AC6 允许） | 1.3.0 | `5de30da` |
| C:/work/Code/TOOLS/SunSimulator | 0 | 0 | 47（46 + `sunsim-customize`） | 1.3.0 | `1b0a53a` |

**合计**：`n=26`，`diff=0`，`missing=0`，`extra=95`（不含 marker；含则 115），marker `1.3.0` = **25/26**。

组合态扫描（针对主会话的提问）：

- 「marker=1.3.0 但内容不是 1.3.0」→ **0 行**。
- 「内容符合但 marker≠1.3.0」→ **1 行**，即本仓库自身（1.2.0）。

## 文档审查（小审 S1–S4，第一轮）

对象：`prd.md` / `design.md` / `spec-delta.md`（行号以 `a09b2d9` 版为准，见文首对照表）。

### S1 引用能落地

`prd.md`：`b5a96d3`/`3214da7`/`34c2d79` 三提交存在且合计恰为「4 个 `SKILL.md` + 3 个 `_templates` 文件」✓；tag `v1.1.3` 为最新 ✓；`_probe\sun-smoke` marker `0.5.1` ✓；白名单陈旧条目 `C:/Code/DSH/.worktree/DSH1/DSH2` 逐字见于 `profiles\desktop\cordis.patch.yml:258-259` 且两路径均不存在 ✓；`sunsim-customize` 存在 ✓。未落地：`:49`「自身…仅随版本刷新 marker」（R1）、`:80`「Music-Center…无 upstream」（实为无仓库，已由 R6 修订）。

`design.md`：`lib/skills.js:23-34` 导入期常量 / `:186` `isUpgrade` / `:240` 写 marker ✓；`scripts/install.mjs:111,114,618`（`--reseed`/`--project`/`force:true`）✓；`SKILL_DIRS` 16 项（`lib/skills.js:115-132`）✓；`DEPRECATED_PROJECT_TEMPLATES` 20 根 0 命中 ✓；B 组各 12 个旧目录 ✓。未落地：`:50`「在 `report.md` 逐条写明」（R5）、`:62` Music-Center `git add`（R6）。

`spec-delta.md`：`.trellis/spec/trellis-workflow/{task-engine,web-ui}/index.md` 均存在 ✓。未落地：`:13` 版本判定"在 task-engine 规范已有描述"（R7）。

### S2 无占位与空洞

三份文档无 `TODO`/`TBD`/`FIXME`/空表格单元；`design.md` 代码块与风险表、`prd.md` 目标/风险表均填实。**S2 无命中**（逐行通读 + `grep -n 'TODO|TBD|FIXME|待填'` 三文件 0 命中）。

### S3 验收标准可测

AC1–AC5、AC7 均可执行断言，本轮全部复现。第一轮命中 2 条（AC6/AC8 的"报告"无载体、AC5 与 AC7 实测不达标），已在第二轮修订，见 R5 / R1 / R2。

### S4 文内自洽

`prd.md` 自洽（`quick` 与 `task.json` 一致；20+6 根清单与实测一一对应；非目标与实际 diff 一致）。第一轮 `design.md:71` 的 `extra=0` 判据与 AC6 冲突（R6），已作废。`spec-delta.md` 自洽。**跨文档**：无文档预料到"运行中宿主持有旧 `PACKAGE_VERSION`"会反向覆写 marker（R1/R8）。

## 发现

| 编号 | 级别 | 一句话 | 第一轮 | 第二轮 |
|---|---|---|---|---|
| R1 | blocking | 宿主进程用导入期常量 `PACKAGE_VERSION=1.2.0` 把本仓库 marker 回写成 1.2.0；26 根实测 25/26 | open | **open（事实成立，按已知限制登记）** |
| R2 | blocking | QC-Trio 仓内 3 个嵌套根的 1.3.0 改动未提交（24 文件） | open | **fixed**（`c576dee`） |
| R3 | non-blocking | `task.json` 漂移：s1 pending 却 verified、stage 停在 impl、工作区不 clean | open | **fixed（部分）**（5/5 completed；stage=impl 为有意保留；产物仍未提交，属收尾动作） |
| R4 | non-blocking | B 组保留理由的取证范围与 `design.md` 自定范围不一致、漏记最强证据 | open | **fixed**（`design.md:40-42`、`prd.md:89`） |
| R5 | non-blocking | AC6/AC8 要求的"报告"在 feat 轨无载体 | open | **fixed**（`prd.md:77,80-81`、`design.md:44`） |
| R6 | non-blocking | `design.md` 三处事实/判据与实测不符（7 vs 8、Music-Center、`extra=0`） | open | **fixed**（`design.md:30-31,58,65-66`） |
| R7 | non-blocking | `spec-delta.md:13` 依据出处不成立 | open | **fixed**（新增「更正（审查 R7）」节） |
| R8 | blocking（新增） | `design.md` 的缓解措施"收尾前重播一次，使交付时 marker 为 1.3.0"**不可行** | — | **open** |
| R9 | non-blocking（新增） | 6 个嵌套根不在 allowlist：既免疫回写、也永远不会自动升级 | — | **open** |
| R10 | non-blocking（新增） | `task.json` 三处 `verificationNotes` 与终态不符（20 根/13 提交/`.template-hashes.json`） | — | **open** |

### R1 — blocking：本仓库 marker 回落到 1.2.0（第一轮，事实已被主会话确认并登记）

- **文件:行号**：`C:\Code\projects\dsh-trellis-sun\.agents\skills\.trellis-version`（内容 `1.2.0`，5 字节，mtime `2026/12/10 9:56:02`）
- **引用原文**：`prd.md` AC5（现 `:72`）「26 根的 `.agents/skills/.trellis-version` 全部读作 `1.3.0`」
- **复现/输出**：
  ```
  PS> (Get-Content ...\.agents\skills\.trellis-version -Raw).Trim()      → 1.2.0
  PS> Get-ChildItem ...\.agents\skills -Recurse -File | Group LastWriteTime
      15×09:55:59 / 6×09:56:00 / 5×09:56:01 / 4×09:56:02                  ← 30 文件在会话首轮被整体重写
  ```
- **成因**：`lib/index.js:1440` 在 pre-step 调 `ensureProjectSkills`；`lib/skills.js:23-34` 的 `PACKAGE_VERSION` 是**导入期常量**，运行中宿主（pid 29568，`C:\SoftWare\DSH\_upgrade\_probe-empty\DeepSeek Harness.exe`，`StartTime=2026-12-09 10:43:39`，早于 12-10 09:51:59 的抬版本）内存值仍为 `1.2.0` ⇒ `lib/skills.js:186` `isUpgrade=true` ⇒ `:240` 把 `1.2.0` 写回 marker（技能正文从磁盘读，仍是 1.3.0，故 `diff=0`）。
- **第二轮核对主会话的状态描述：准确**。我独立测得 26 根 25 个 marker=1.3.0、本仓库 1.2.0、内容全 0 差异；pid/启动时间/路径/junction（`profiles\desktop\node_modules\dsh-trellis-sun -> C:\Code\projects\dsh-trellis-sun`）逐项吻合。`prd.md:72-74` 与 `design.md:68-76` 已如实写成"只能在宿主重启后稳定持有"，**没有说成已修好**。

### R2 — blocking→fixed：QC-Trio 嵌套根漏提交

- **原缺陷引用**：`prd.md` AC7（现 `:78-79`）「每个受影响 git 仓库只提交 `.agents/skills` 路径（**含嵌套根**）」
- **第二轮复现/输出**：
  ```
  PS> git -C C:/Code/QC-Trio show --name-only c576dee | measure
      total=24  matching ^(app|Collection|tools/SunSimulator)/\.agents/skills/ = 24  other=0
  PS> git -C …/collection-1.0 show --name-only 7119088   → total=16 matching=16 other=0
  PS> git -C …/infer-train-1.0 show --name-only 881048c → total=16 matching=16 other=0
  PS> git -C …/rejudge-1.0   show --name-only 2e48561   → total=16 matching=16 other=0
  PS> 四个仓库/工作树 status | ? { $_ -match '\.agents' } → 0 / 0 / 0 / 0
  ```
- **判定**：fix 成立；且新增的 6 个嵌套根（三个工作树的 `app/`、`Collection/`）在磁盘上已是 1.3.0、已提交、`diff=0`（见上表）。

### R3 — non-blocking→fixed（部分）：task.json 元数据

- **复现**：`task.json` 5 步全部 `status=completed`、`verified=true`、`verifiedBy=ai`；`task.status=in_progress`、`mode=quick`、`stage=impl`（主会话说明：R1 未闭前有意不推进，我接受该理由——`stage` 推进到 `review/check` 属完成动作，不是事实陈述）。
- **残留**：`git status --porcelain` 仍有 5 个任务产物未提交（本轮修订后必然如此），收尾提交时统一落账即可；`verificationNotes` 的时效性问题单列为 R10。

### R4 — non-blocking→fixed：B 组保留理由取证

- **已在位**：`design.md:40-42` 把范围扩到 `.trellis/**`（排除 `tasks/archive/**`）+ `.codex/**`，并直接点名「`.trellis/workflow.md` 多行 `Load trellis-*`」，另列 `.codex/skills/trellis-requirement-intake/SKILL.md:159` 与 `.codex/hooks.json:16`；`prd.md:89` 风险行同步。
- **残留**：`.template-hashes.json` 的"降级"**未落到任何文件**（`rg '旧安装器|不计作引用'` 任务目录 0 命中），`task.json:52` 仍把它列为三条引用证据之一 —— 并入 R10。

### R5 — non-blocking→fixed：AC6/AC8 载体

- `prd.md:77`「`extra` 不要求为 0：B 组旧目录即是合法 extra」；`prd.md:80-81`「逐根 before/after 表与提交哈希记录在 `review.md` 的复核节（feat 轨不产出 `report.md`）」；`design.md:44` 改为"在 `review.md` 逐条记录"。载体与本文件一致 ✓。

### R6 — non-blocking→fixed：design.md 三处事实/判据

- `design.md:30-31`「**7 个内容文件 + 1 个 marker = 8 条路径**（早期草稿写"7 个"，漏计 `.trellis-version` 本身）」✓ 与 17 个提交的实际文件数一致。
- `design.md:58`「Music-Center **不是 git 仓库**（`Test-Path .git` 为 false），只落盘不提交」✓ 与我 `rev-parse` 的 `fatal: not a git repository` 一致。
- `design.md:65-66`「判据：**diff=0 且 missing=0**；`extra` 允许（实测 95，早期草稿"extra=0"与 AC6 自相矛盾，已作废）」✓ 与我的 26 根实测（extra=95）一致。

### R7 — non-blocking→fixed：spec-delta 依据出处

- `spec-delta.md:15-19`「更正（审查 R7）…只写了「废弃模板自动修剪」（`index.md:83-86`），**没有**描述 `.trellis-version` 判定；唯一说明在 `lib/skills.js:151-158` 注释与 README」——逐条核对成立：`task-engine\index.md:83-86` 确为修剪条款；`lib/skills.js:151-158` 确为版本语义注释；`README.md:76` 确有「升级或改动了技能之后」一节。另新增"待观察"两条（版本静默跳过、导入期常量）措辞准确 ✓。

## 第二轮复核（新增 R8–R10 与扩散面核对）

### R8 — blocking（新增）：`design.md` 的缓解措施不可行

- **文件:行号**：`design.md:75-76`（现行版）
- **引用原文**：「本任务的处置：**收尾前重播一次，使交付时 marker 为 1.3.0**；同时在报告里明确"新开任一 allowlist 会话会把它改回 1.2.0，直到宿主重启"」
- **依据（两条，互证）**：
  1. 代码：`lib/index.js:1411` 的 `agent/pre-step` 内 `:1440` 无条件调用 `ensureProjectSkills`（`grep -n 'provisionedRoot|skillProvision|ensureProjectSkills' lib/index.js` 只命中 `:1440` 与局部 `provisionedNote`，**没有任何 per-root 记忆化**；`:1429` 的注释 "session-start, once per project root" 与实现不符）。首轮回写后之所以"安静"，是因为 marker 已等于内存常量（1.2.0 == 1.2.0 ⇒ `isUpgrade=false`），并非有会话级闩。
  2. 实测：本任务在 09:52 前后把 26 根重播为 1.3.0（其余 20 根 mtime 停在 09:52–09:53），本仓库在 **09:56:02 的首次 pre-step 被整树改回 1.2.0**。即"重播 → 下一轮立刻失效"这一实验已经在本次会话里跑过了。
- **结论**：只要宿主不重启，"交付时 marker=1.3.0"无法成立；`design.md:75-76` 与 `prd.md:92`（"重启前后各重播一次"）中的"收尾前重播一次"一条应删或注明"仅重启后重播有效"。

### R9 — non-blocking（新增）：6 个嵌套根不在 allowlist，免疫回写也不再自动升级

- **依据**：`profiles\desktop\cordis.patch.yml:246-267` 共 22 条（含 2 条失效的 `DSH1/DSH2`），其中**有** `C:/Code/QC-Trio/app`（`:263`）、`C:/Code/QC-Trio/Collection`（`:260`）、`C:/Code/QC-Trio/tools/SunSimulator`（`:253`），但**没有** `${worktree}/app`、`${worktree}/Collection`；`matchAllowlist`（`lib/resolve.js:59-73`）是"首个前缀命中即返回"，会话 cwd 在 `…/collection-1.0/app` 时命中 `…/collection-1.0` ⇒ `root` 是工作树根，播种落在 `<worktree>/.agents/skills`，永远够不到嵌套副本。
- **双向影响**：(i) 好的一面——这 6 根的 marker 不会被旧宿主回写（实测 mtime 停在 10:08，无 09:56 式覆写）；(ii) 坏的一面——未来任何版本抬升都**不会**自动到达这 6 根，只能靠显式 `--reseed --project`。同一仓的 `app/`、`Collection/` 在主工作树里是 allowlist 条目、在工作树里不是，属不对称配置，建议要么补进 allowlist，要么在 `design.md`/README 明写"嵌套根一律手工重播"。
- **扩散面补充结论**：写 marker 的代码路径**唯一**（`rg 'VERSION_FILE_NAME|\.trellis-version' lib scripts` 仅 `lib/skills.js:236-244`，CLI 复用同一函数），因此扩散源只可能是"持有旧 `PACKAGE_VERSION` 的进程调用它"。已排除的面：`sunweb`/`sunprobe`/`trellis-e2e` 三个 profile 虽都是指向本仓库的 junction（版本读作 1.3.0），但其 `cordis.patch.yml` 允许列表条目数 = 0 ⇒ `matchAllowlist` 恒空、不会播种，不构成第二条扩散路径。

### R10 — non-blocking（新增）：`task.json` 三处 `verificationNotes` 与终态不符

- **位置与原文**（`task.json`）：
  1. s3（`:52`）「保留，因仍在被引用：`.codex/skills/trellis-requirement-intake/SKILL.md:159`、`.codex/hooks.json:16`、`.trellis/.template-hashes.json`」——R4 只改了 `design.md`/`prd.md`，此处仍是旧三条（含已应降级的哈希清单），且未提更强的 `.trellis/workflow.md`。
  2. s4（`:66`）「**13 个仓库**…（8 文件×11 仓库 / 30 文件×2）」——现为 **17 个提交**（新增 `c576dee` 24 文件、三个工作树各 16 文件）。
  3. s5（`:80`）「**20 根**终局扫描 BAD=0/20…marker=1.3.0」——现为 **26 根**，且本仓库 marker 为 1.2.0（R1），"BAD=0/20"既不覆盖新范围也与事实不符。
- **影响**：不影响交付物，但 `task.json` 是归档后唯一的机器可读记录，与 review/design 冲突会误导下一次接手者。收尾提交前应更新为 26 根 / 17 提交 / 25 个 marker=1.3.0 + 1 例已知限制。

## 结论

- [ ] 通过
- [x] **blocking** —— 唯一阻塞项为 **R1 + R8**（同一根因的两面）
- 历轮状态：R1 open（第 2 轮）、R2 fixed、R3 fixed、R4 fixed、R5 fixed、R6 fixed、R7 fixed、R8 open、R9/R10 open（non-blocking）。同一问题连续 3 轮 blocking 或总轮次超 3 轮 → 转人工。

**为什么仍判 blocking，而不是"通过（R1 作为已知限制移交）"**：`prd.md` AC5 修订后仍把「26 根 marker=1.3.0」写成可测断言，实测 25/26；且 R8 证明文档给出的补救（收尾前重播）并不成立——若此刻签"通过"，归档记录会同时包含一条不成立的验收项和一个无效的补救措施。按 Trellis 纪律（验收门禁不放松），这两条必须先落成文字或落成事实。

**闭环只需运维动作，不需要改代码**：
1. 重启 DSH 宿主（当前 pid 29568，启动于 12-09 10:43:39）——新进程导入 `lib/skills.js` 时读到 1.3.0；
2. 重启后对新宿主所在会话覆盖的 allowlist 根重播一次（或首轮 pre-step 自动完成），复验 26 根 marker；
3. 把 `design.md:75-76` / `prd.md:92` 的"收尾前重播"改为"重启后重播"（R8）；
4. 更新 `task.json` 三处 `verificationNotes` 为 26 根 / 17 提交（R10），并决定 R9 的 allowlist 取舍（补条目或写进文档）。

完成 1–4 后本轮即可由 blocking 改判"通过"，无需再次改动 20+6 根的副本内容（内容侧已全部 `diff=0`/`missing=0`，且 17 个提交的路径边界已核实无夹带）。
