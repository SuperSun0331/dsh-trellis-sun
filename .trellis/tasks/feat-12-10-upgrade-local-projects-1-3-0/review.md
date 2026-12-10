# Feature Code Review — v1.3.0 发版与 26 个项目技能副本重播

status: **通过**（附归档前条件 R11：五处文字更正，不改变任何交付工件）
snapshot: 本仓库 `a09b2d9`（+ 提交 `da1dd40`/`c4c1a90` 落账审查记录）；外部 17 个提交见下
base: `7a2e8ee`
round: **3**（重启后终审）

> **行号基准**：第一轮引用行号是 `a09b2d9` 版；第二轮修订后位移：`design.md:33`→`:30-31`、`:62`→`:58`、
> `:71`→`:65-66`、`:44`→`:40-42`、`:50`→`:44`；`prd.md` AC1–AC8（`:60-71`）→ 现 `:59-70`。

## Diff 范围

**本仓库**：`a09b2d9` 只改 `package.json` / `CHANGELOG.md` / 任务产物（`git show --stat a09b2d9`：7 文件、+363/−1）。
`package.json` 读作 `1.3.0`（AC1）；`CHANGELOG.md:15` = `## v1.3.0 — 2026-12-10`，`:42` 独立 `---`，中文 15–40 / 英文 44–67，分组镜像且与 v1.2.0 同构（AC2）。

**外部 17 个提交**（`git -C <root> show --name-only`，"越界"= 不在预期 `.agents/skills` 前缀下的文件数）：

| 仓库/工作树 | 提交 | 文件 | 越界 | 覆盖根 |
|---|---|---|---|---|
| C:/Code/DSH | `e3d5dd9` | 8 | 0 | 根 |
| C:/Code/DSH-BOT | `2ac0d0f` | 8 | 0 | 根 |
| C:/Code/GAME/MFD-MOD | `bba1d13` | 8 | 0 | 根 |
| C:/Code/GAME/xiuxian-zhongtian | `a0f75e3` | 8 | 0 | 根 |
| C:/Code/Project-Manager | `be5996a` | 8 | 0 | 根 |
| C:/Code/Stock-IDE | `0f30b48` | 8 | 0 | 根 |
| C:/Code/QC-Trio | `0f53fcc` / `c576dee` | 8 / 24 | 0 / 0 | 根 / `app`、`Collection`、`tools/SunSimulator` |
| …/.worktree/collection-1.0 | `9e9a889` / `7119088` | 8 / 16 | 0 / 0 | 根 / `app`、`Collection` |
| …/.worktree/infer-train-1.0 | `7ab5e56` / `881048c` | 8 / 16 | 0 / 0 | 根 / `app`、`Collection` |
| …/.worktree/rejudge-1.0 | `d6bba2e` / `2e48561` | 8 / 16 | 0 / 0 | 根 / `app`、`Collection` |
| C:/Code/projects/PDF Reader | `c622138` | 8 | 0 | 根 |
| C:/work/Code/TOOLS/SunHandEye | `5de30da` | 30 | 0 | 根 |
| C:/work/Code/TOOLS/SunSimulator | `1b0a53a` | 30 | 0 | 根 |

## 代码审查

本任务**无源码改动**。审查对象：包元数据、17 个提交、26 个根的技能副本。三轮独立复算（自写哈希脚本，未用主会话脚本）。

## 文档审查（小审 S1–S4）

### 第一轮（`a09b2d9` 版）S1 命中已修

`prd.md:9-11` 的 `b5a96d3`/`3214da7`/`34c2d79`（4 SKILL.md + 3 `_templates`）、`:13` tag `v1.1.3`、`:37` probe marker `0.5.1`、`:56` 白名单陈旧条目（`profiles\desktop\cordis.patch.yml:258-259`，两路径不存在）全部落地 ✓；未落地项（`:49`、`:80`、`design.md:50`、`:62`、`:71`、`spec-delta.md:13`）已按 R5/R6/R7 修订。

### 第二轮 S1–S4

修订后 `design.md:30-31`（7+1=8）、`:40-42`（范围含 `.codex/**`，点名 `.trellis/workflow.md`）、`:58`（Music-Center 非 git 仓库）、`:65-66`（判据 diff/missing + extra 允许）、`:70-72`（作废旧说法）；`prd.md:66-70`（AC6/AC7/AC8）；`spec-delta.md:15-19`（更正节）——逐条重读成立。

### 第三轮 S1–S4（本轮新增改动）

- **`design.md §6.1`、`prd.md` AC5/§6、`task.json` s6**：结构与用词自洽（S4 成立：`§6` 讲问题、`§6.1` 讲闭环结论，二者不冲突）；`AC5` 由"仅重启后成立"改为"重启后成立（已复验）"与 `§6.1` 结论一致（S4 成立）。**S1 命中 2 处 + 精度问题 3 处**（见 R11）：`design.md:79` 的写入时间与写入者、`prd.md:63` / `task.json` s6 的"11:06 重启"、`design.md:62` 的"当前宿主 pid 29568"时态、`design.md:94` 的"mtime 停在 10:08"、`prd.md:82` 的"仅补条目也无效"。
- **S2**：新增段落无占位、无空洞表述 ✓。
- **S3**：`§6.1` 五项证据中 4 项可复现（进程表、junction+版本、26 根终局扫描、`npm test`），仅"marker 由宿主 pre-step 写入"这一条不可复现——见 R11。
- **S4**：`§6.1` 结论句「新旧宿主版本常量一致 ⇒ pre-step 走同版本分支不再改写」与代码一致（`lib/skills.js:186/204/227/237`）✓。

## 发现

| 编号 | 级别 | 一句话 | R1 | R2 | R3（终态） |
|---|---|---|---|---|---|
| R1 | blocking→ | 本仓库 marker 被旧宿主回写成 1.2.0；26 根实测 25/26 | open | open | **fixed**（宿主已重启，marker 26/26=1.3.0，见第三轮） |
| R2 | blocking | QC-Trio 仓内 3 个嵌套根改动未提交（24 文件） | open | fixed | **fixed** |
| R3 | non-blocking | `task.json` 元数据漂移 | open | fixed（部分） | **fixed**（6 步全 completed，stage=review；仅剩收尾提交） |
| R4 | non-blocking | B 组保留理由取证范围不符 / 漏最强证据 | open | fixed | **fixed**（s3 notes 也已改） |
| R5 | non-blocking | AC6/AC8 的"报告"无载体 | open | fixed | **fixed** |
| R6 | non-blocking | `design.md` 三处事实/判据不符 | open | fixed | **fixed** |
| R7 | non-blocking | `spec-delta.md:13` 依据出处不成立 | open | fixed | **fixed** |
| R8 | blocking | "收尾前重播一次"不可行 | — | open | **fixed**（`design.md:70-72` 改为"重启宿主 → 再重播一次"，旧说法明确作废） |
| R9 | non-blocking | 6 个嵌套根不在 allowlist | — | open | **移交**（文档化 + 显式重播；见下判断） |
| R10 | non-blocking | `task.json` 三处 notes 与终态不符 | — | open | **fixed**（s3/s4/s5 全部改写） |
| R11 | non-blocking | 第三轮新增文字中的 5 处证据/时态不实（归档前必须更正） | — | — | **open** |

### 第一轮 R1 — blocking→fixed（事实侧已闭环，闭合证据见第三轮）

- **原缺陷**：`C:\Code\projects\dsh-trellis-sun\.agents\skills\.trellis-version` 内容 `1.2.0`；根因 `lib/skills.js:23-34` 导入期常量 + `lib/index.js:1440` 每 pre-step 调 `ensureProjectSkills` + `lib/skills.js:186/240` 把内存版本写回 marker。
- **第一轮原始输出**：marker `1.2.0`，30 文件 mtime 全在 `09:55:59–09:56:02`。
- **现状**：marker `1.3.0`（见第三轮第 2 节）。

### 第一轮 R8 — blocking→fixed

- **原缺陷引用**：「收尾前重播一次，使交付时 marker 为 1.3.0；同时在报告里明确…」。
- **现行文本**（`design.md:70-72`）：「**因此"收尾前重播一次，交付时 marker=1.3.0"这个说法不成立**（第一轮草稿写的，已作废）。正确处置：**重启宿主 → 再重播一次**」——与我的实测（09:52 重播 → 09:56:02 回写）一致 ✓。

### 第二轮 R2–R7、R10（已 fix，证据保留）

- **R2**：`c576dee` 24 文件 / `7119088`、`881048c`、`2e48561` 各 16 文件，`--name-only` 与 `^(app|Collection|tools/SunSimulator)/\.agents/skills/` 全匹配、越界 0；4 个仓/工作树 `.agents` 脏 0。
- **R3**：`task.json` 6 步全 `completed`+`verified`，`work.stage=review`。
- **R4**：`design.md:40-42` 与 `task.json` s3 notes 均改为「`.trellis/workflow.md` 多行 `Load trellis-*`、`.codex/skills/trellis-requirement-intake/SKILL.md:159`、`.codex/hooks.json:16`；`.trellis/.template-hashes.json` 只记哈希不计引用」✓。
- **R5**：`prd.md:70` AC8 → `review.md` 复核节；`:67` extra 不要求为 0。
- **R6**：`design.md:30-31`（7+1=8）、`:58`、`:65-66` ✓。
- **R7**：`spec-delta.md:15-19` 更正节成立（`task-engine/index.md:83-86` 只讲修剪；`lib/skills.js:151-158` 才是版本语义；`README.md:76` 确有该节）✓。
- **R10**：`task.json` s3（引用重写 + 哈希清单降级）、s4（17 次提交逐条列名）、s5（26 根、marker 26/26）全部与实测一致 ✓。

## 第三轮复核（重启后）

### 1. 环境证据链（独立采集）

```
PS> Get-Process -Name 'DeepSeek Harness' | Select Id,StartTime
 12044 2026/12/10 10:25:07   ← 现存最早（宿主主进程）
 35552/16292/29356/43364 10:25:08   34644 10:25:21
 31956 11:06:32   41100/41248 11:12:14   （后起的辅助进程，非重启）
PS> Get-Process -Id 29568            → gone
PS> junction: profiles\desktop\node_modules\dsh-trellis-sun -> C:\Code\projects\dsh-trellis-sun
    该目录 package.json.version = 1.3.0
PS> (Get-Content .agents\skills\.trellis-version -Raw).Trim()  → 1.3.0
    其 mtime = 2026-12-10 11:08:58.176；该目录 30 个文件 mtime 全为 11:08:58
```

### 2. 26 根独立复算（自写脚本：相对路径 + SHA256 集合比对）

| 根 | diff | missing | extra（不含 marker） | marker | marker mtime |
|---|---|---|---|---|---|
| C:/Code/DSH | 0 | 0 | 0 | 1.3.0 | 11:08:50 |
| C:/Code/DSH-BOT | 0 | 0 | 0 | 1.3.0 | 11:08:50 |
| C:/Code/GAME/MFD-MOD | 0 | 0 | 0 | 1.3.0 | 11:08:50 |
| C:/Code/GAME/xiuxian-zhongtian | 0 | 0 | 0 | 1.3.0 | 11:08:51 |
| C:/Code/Project-Manager | 0 | 0 | 0 | 1.3.0 | 11:08:51 |
| C:/Code/Stock-IDE | 0 | 0 | 0 | 1.3.0 | 11:08:51 |
| C:/Code/QC-Trio | 0 | 0 | 0 | 1.3.0 | 11:08:52 |
| C:/Code/QC-Trio/app | 0 | 0 | 0 | 1.3.0 | 11:08:52 |
| C:/Code/QC-Trio/Collection | 0 | 0 | 0 | 1.3.0 | 11:08:53 |
| C:/Code/QC-Trio/tools/SunSimulator | 0 | 0 | 1 | 1.3.0 | 11:08:53 |
| C:/Code/QC-Trio/joint-env/alpha-sim | 0 | 0 | 1 | 1.3.0 | 11:08:53 |
| …/.worktree/collection-1.0 | 0 | 0 | 0 | 1.3.0 | 11:08:54 |
| …/.worktree/collection-1.0/app | 0 | 0 | 0 | 1.3.0 | 11:08:54 |
| …/.worktree/collection-1.0/Collection | 0 | 0 | 0 | 1.3.0 | 11:08:54 |
| …/.worktree/infer-train-1.0 | 0 | 0 | 0 | 1.3.0 | 11:08:55 |
| …/.worktree/infer-train-1.0/app | 0 | 0 | 0 | 1.3.0 | 11:08:55 |
| …/.worktree/infer-train-1.0/Collection | 0 | 0 | 0 | 1.3.0 | 11:08:55 |
| …/.worktree/rejudge-1.0 | 0 | 0 | 0 | 1.3.0 | 11:08:55 |
| …/.worktree/rejudge-1.0/app | 0 | 0 | 0 | 1.3.0 | 11:08:56 |
| …/.worktree/rejudge-1.0/Collection | 0 | 0 | 0 | 1.3.0 | 11:08:56 |
| C:/Code/projects/flow-launcher-workflow | 0 | 0 | 0 | 1.3.0 | 11:08:56 |
| C:/Code/projects/Music-Center | 0 | 0 | 0 | 1.3.0 | 11:08:57 |
| C:/Code/projects/PDF Reader | 0 | 0 | 0 | 1.3.0 | 11:08:57 |
| C:/Code/projects/dsh-trellis-sun | 0 | 0 | 0 | 1.3.0 | 11:08:58 |
| C:/work/Code/TOOLS/SunHandEye | 0 | 0 | 46 | 1.3.0 | 11:08:58 |
| C:/work/Code/TOOLS/SunSimulator | 0 | 0 | 47 | 1.3.0 | 11:08:58 |

**合计**：`n=26`，`diff=0`，`missing=0`，`extra=95`（不含 marker；含则 115），**marker 26/26 = 1.3.0**（AC4/AC5 成立）。

### 3. AC7 与回归复验

```
PS> 13 个仓库/工作树 status | ? { $_ -match '\.agents' }  → 全部 0；git diff --stat -- .agents → 0 行
    （11:08 的重播写入了字节相同的内容 ⇒ 无 git 抖动，幂等性成立）
PS> git show c576dee:.agents/skills/.trellis-version → 1.3.0（7119088、5de30da 同）
PS> npm test → 1..381 / # pass 381 / # fail 0
PS> git -C 本仓库 status --porcelain → 仅 design.md / prd.md / task.json 三份任务产物
```
与本轮主会话声称的 `381/381`、`三份产物改动` 一致（后者我复核为真：`review.md` 已在 `da1dd40`/`c4c1a90` 落账）。

### 4. 「11:06:46 的 marker 写入 = 新宿主常量为 1.3.0」这条推理：**不成立**

三处独立反驳：

1. **时间不对**：marker 与全部 30 个文件的 mtime 都是 **11:08:58**，不存在 11:06:46 的写入痕迹（`Get-Item` 精确到毫秒：`11:08:58.176`）。
2. **写入者不对**：26 根的 mtime 是一条 **11:08:50 → 11:08:58 的串行爬行**，顺序与 `--reseed` 清单逐一吻合（DSH→DSH-BOT→…→self→SunHandEye→SunSimulator，含每个父根紧跟其嵌套根）。这只能是 CLI 重播循环（每根 0.2–0.4 s），宿主 pre-step 一次只处理会话所在的一个根。
3. **结构上不可能**：`lib/skills.js:186` `isUpgrade = force || installedVersion !== PACKAGE_VERSION`；`:237` 只有在 `copied/updated 非空 或 isUpgrade` 时才写 marker。若宿主常量真为 1.3.0 且 marker 已是 1.3.0，宿主**一个字节都不会写**——这正是重启后的正常态，"宿主写 1.3.0" 这个事件在逻辑上无法发生。

**但结论（新宿主常量 = 1.3.0）依然成立，另有两条硬证据**（无需宿主日志，也不构成阻塞）：

1. **进程时序**：现存 `DeepSeek Harness` 进程最早 `10:25:07`，全部晚于抬版本的 `09:51:59`；旧 pid 29568 已退出；junction 指向的 `package.json` 现为 `1.3.0` ⇒ 导入期读到的就是 `1.3.0`。
2. **行为证据（决定性）**：`lib/meta.js:46` `injectStep` 默认 **1**（每条用户消息第一步注入），`lib/index.js:1416` allowlist 命中本仓库，`:1420` 步数=1 通过，`:1423` `skipKeywords` 默认 `['no-trellis']` 不命中。本轮用户消息的第一步在 `11:11:50` 触发，`ensureProjectSkills` 照常执行——**结果零写入**（30 文件仍停在 `11:08:58`，marker 仍 `1.3.0`）。若宿主常量仍是 `1.2.0`，`isUpgrade` 必为真，会复刻 `09:55:59–09:56:02` 那次整树改写成 `1.2.0`。反向验证：本轮系统提示中已**不再**出现第一轮那条「已自动将 dsh-trellis-sun-* 技能同步更新至 v1.2.0」注记（该注记仅在 `lib/index.js:1444-1447` `updated.length>0` 时追加）。

补充：**不需要**为这条结论补宿主日志；如需第三种证据，只能靠代码层埋点（属后续任务）。真正需要修的是 `design.md:79` 的表述——它把一个"不可能发生"的写入当成证据，见 R11。

### 5. R9 的处置判断：**可以 non-blocking 移交**（但文字要按 R11 校正）

- 事实侧：6 个 worktree 嵌套根确已被显式 `--reseed` 覆盖并提交（`7119088`/`881048c`/`2e48561`），本轮复算 6/6 `diff=0`、marker 1.3.0。
- 为什么可以移交：R9 不是本任务引入的缺陷（缺条目是既有配置，`matchAllowlist` 的首个前缀命中也是既有实现），本任务已把影响面显式覆盖并写成已知限制；修它要动 `lib/resolve.js`，与 `prd.md` §3"不改插件代码"直接冲突，按 quick 纪律另立任务是正确的。
- **但** `prd.md:82-84`「仅补条目也无效」这句不准确：`lib/resolve.js:59-73` 逐项扫描、**首次前缀命中即返回**，因此把 `${worktree}/app` 放在 `${worktree}` **之前**即可生效；真正脆弱的是"正确性依赖列表顺序"。建议改成"补条目可行但依赖顺序，改最长前缀匹配更稳"（见 R11）。

### R11 — non-blocking（归档前必须更正）：第三轮文字中的 5 处证据/时态不实

| # | 位置 | 现文（引用） | 实测 | 建议 |
|---|---|---|---|---|
| 1 | `design.md:79` | 「本仓库 marker 于 11:06:46 由新宿主 pre-step 写回 `1.3.0`（该分支写的是**内存版本**，只能来自 1.3.0）」 | 无 11:06:46 写入；30 文件 mtime = `11:08:58.176`；写入者是 CLI 串行重播（11:08:50–:58）；1.3.0 宿主在该状态下不会写 marker | 改为：「本仓库 `.agents/skills` 于 11:08:58 由本轮 `--reseed` 写入 1.3.0；新宿主常量为 1.3.0 由下列行为证据确认：重启后本轮会话 step-1 pre-step（`injectStep` 默认 1）执行 `ensureProjectSkills` 却零写入，30 文件 mtime 未再变化」 |
| 2 | `prd.md:63`、`task.json` s6 notes | 「（2026-12-10 **11:06** 重启…）」「2026-12-10 **11:06** 新宿主首轮 pre-step 把本仓库 marker 写成 1.3.0」 | 现存宿主进程最早 `10:25:07`（旧 pid 29568 已退出）；`11:06:32` 的 pid 31956 是后起辅助进程，不是重启时刻 | 改为「2026-12-10 10:25 重启」，并删去"由 pre-step 写入 1.3.0"的归因 |
| 3 | `design.md:62` | 「当前宿主（pid 29568，启动于 2026-12-09 10:43）内存值为 `1.2.0`」 | pid 29568 已退出；§6 描述的是重启前状态 | 改为「重启前的宿主（pid 29568，2026-12-09 10:43 启动，已退出）内存值为 1.2.0」 |
| 4 | `design.md:94` | 「这 6 根**不会被旧宿主回写**（mtime 停在 10:08）」 | 6 根现 mtime = `11:08:54–11:08:56`（本轮重播） | 改为「（重播前 mtime 停在 10:08，未被旧宿主触碰）」 |
| 5 | `prd.md:82-84` | 「`matchAllowlist`… 是"首个前缀命中即返回"，**仅补条目也无效**」 | `lib/resolve.js:59-73` 按列表顺序返回首个命中；把嵌套条目排在父根**之前**即可生效，仅"正确性依赖顺序" | 改为「补条目可行但依赖列表顺序（脆弱），建议改最长前缀匹配」 |

另有一处精度问题（同表，可不改但建议统一）：`design.md:72`「marker **24–25/26** = 1.3.0」——第二轮我实测恰为 **25/26**，区间写法会被读成"不确定"。

**为什么不把 R11 判为 blocking**：三条验收判据（AC4/AC5/AC7）与回归（`npm test`）都由我独立复算成立，交付工件（26 根副本、17 个提交、包元数据）无一处需要修改；R11 只影响归档文档对"证据是怎么来的"的描述，且本文件已给出可粘贴的更正文本。**但它必须在归档提交里落地**——否则归档记录会同时包含一条不成立的证据行。

## 结论

- [x] **通过**（含 `dsh-trellis-sun-check` 与任务要求的验证）
- [ ] 需修复后重审

**通过依据（全部为审查者独立复算，不采信主会话数字）**

| 判据 | 我的复算 | 结论 |
|---|---|---|
| AC1 版本 | `package.json.version` = `1.3.0` | ✓ |
| AC2 CHANGELOG | `:15` 版本标题、`:42` `---`、中上英下、分组镜像 v1.2.0 | ✓ |
| AC3 测试 | `npm test` → `# pass 381 / # fail 0`（本轮重跑） | ✓ |
| AC4 26 根哈希 | `diff=0`、`missing=0`（`extra=95` 全部为 AC6 允许项：B 组 46+47 旧目录/自有技能 + 2 处 `sunsim-customize`） | ✓ |
| AC5 marker | 26/26 读作 `1.3.0`；且重启后 step-1 pre-step 零写入（不再回退） | ✓ |
| AC6 B 组 | 16 新技能 + `_templates` 就位、旧 `trellis-*` 保留且有活引用、`sunsim-customize` 未动 | ✓ |
| AC7 提交 | 17 次提交、`--name-only` 越界 0、13 仓/工作树 `.agents` 脏 0、`git diff --stat -- .agents` 0 行（幂等） | ✓ |
| AC8 记录 | 26 根逐根表 + 17 个提交哈希见「Diff 范围」与「第三轮复核」 | ✓ |

**归档前条件（R11，5 处文字更正，不改任何工件）**：按上表改写 `design.md:62,72,79,94` 与 `prd.md:63,82-84`、`task.json` s6 notes。若归档提交里仍保留「11:06:46 由宿主 pre-step 写回 1.3.0」这一行，则本次结论应回退为 `blocking`（记录含不成立证据，与 Trellis「验收要有可复现断言」纪律冲突）。

**历轮状态**：R1 fixed（第 3 轮）· R2 fixed · R3 fixed · R4 fixed · R5 fixed · R6 fixed · R7 fixed · R8 fixed · R9 移交（non-blocking，配置决策）· R10 fixed · R11 fixed（归档前已按 R11 表落地，见文末「R11 更正落地」）。总轮次 3 轮，无"同一问题连续 3 轮 blocking"情形。

## 覆盖清单（check 矩阵「逐文件结论」）

改动集由工具算出，不凭印象列：`git diff --name-only 7a2e8ee...HEAD` ∪ `git status --porcelain`（收尾快照 `c4c1a90`），共 **7 个文件**；`git diff --stat 7a2e8ee...HEAD -- lib scripts` = **0 行** ⇒ 本任务未改插件代码，"类型检查 / lint" 一栏不适用（仓库无对应脚本，门禁为 `npm test` = 381/381）。

| # | 文件 | 适用规则 | 结论 | 依据 |
|---|---|---|---|---|
| 1 | `package.json` | 无适用规范（版本值是发布事实，`task-engine` 未约定具体版本号） | 通过 | `.version` 读作 `1.3.0`；提交 `a09b2d9` |
| 2 | `CHANGELOG.md` | 无适用规范（沿用文件内既有模板） | 通过 | `:15` 版本标题、`:42` `---`、中上英下与 v1.2.0 同构；纯文档改动，`npm test` 381/381 |
| 3 | `prd.md` | `.trellis/spec/trellis-workflow/task-engine/index.md`（产物与验收可测性） | 通过 | AC5 为可测断言（26/26，10:25 重启）；R11-2 落地 `:63-65`、R11-5 落地 `:74-84` |
| 4 | `design.md` | 同上 | 通过 | R11-3 落地 `:61-62`；精度项 `:72`；§6.1 证据链（R11-1）`:79-80`；R11-4 落地 `:95`；§7 `:98-99` |
| 5 | `review.md` | 同上 | 通过 | 审查者自写第三轮复核；R11 落地见下节 |
| 6 | `spec-delta.md` | 同上 | 通过 | 保留「无增量」+ R7 更正；新增「待观察 4」（R9 的 allowlist 顺序敏感） |
| 7 | `task.json` | 同上（机器可读终态） | 通过 | 6 步全 `completed`+`verified`；s5 20→26 根；新增 s6；`ConvertFrom-Json` 可解析且与 description 一致 |

## R11 更正落地（主会话，归档前）

按 R11 表逐条改写，**未触碰任何交付工件**（26 根副本、17 个提交、包元数据均未改）：

| # | 改后位置 | 落地要点 |
|---|---|---|
| 1 | `design.md:79-80` | 删「11:06:46 由新宿主 pre-step 写回」；改为行为证据（重启后 step-1 pre-step 执行 `ensureProjectSkills` 却零写入，30 文件 mtime 停在 `11:08:58.176`；若常量仍为 `1.2.0` 必复刻 09:55:59 整树回写），并记写入为 `11:08:50→:58` 的 CLI 串行爬行 |
| 2 | `prd.md:63`、`task.json` s6 | 「11:06 重启」→「**10:25** 重启」；s6 notes 删去 pre-step 归因，改记行为证据 |
| 3 | `design.md:61-62` | 「当前宿主（pid 29568…）」→「重启前的宿主（pid 29568，2026-12-09 10:43 启动，**已退出**）」 |
| 4 | `design.md:95` | 加限定：「（重播前 mtime 停在 10:08，未被旧宿主触碰）」 |
| 5 | `prd.md:82-84`、`design.md:98-99` | 「仅补条目也无效」→「补条目**可行但脆弱**（嵌套条目须排在父根之前才生效，正确性依赖列表顺序）；根治需改最长前缀匹配」 |
| 另 | `design.md:72` | 「marker 24–25/26」→「**25/26**」 |

R11 状态：**fixed**（落在归档提交内），本轮结论维持 `- [x] 通过`。
