# Review

> 评审者：独立代码审查（reviewer）　评审轮次：1　日期：2026-12-08
> 评审快照：`b5a96d3`（`git status --porcelain` 为空，工作区与快照一致）；基线 `95e9aa3`。

## Diff 范围

- 快照 SHA：`b5a96d3532b1ecc4ec439c37505435f8bf043091`
- base：`95e9aa3`（`git diff 95e9aa3..b5a96d3`，23 个文件，+1160/−18）
- 改动文件清单（`git diff --name-only 95e9aa3..b5a96d3`）：
  - 代码：`lib/task.js`、`lib/state.js`、`lib/breadcrumb.js`、`lib/board.js`、`lib/client.js`、`lib/index.js`
  - 文档：`skills/_templates/work-types.md`、`skills/dsh-trellis-sun-{feat,issue,refactor,start}/SKILL.md`、`README.md`、`README_EN.md`
  - 测试：`test/task-mode.test.js`（新增，13 用例）
  - 任务产物：`.trellis/tasks/feat-12-08-deadline-mode/{prd,design,spec-delta,review}.md`、`task.json`；companion `.trellis/tasks/issue-12-08-fastforward-allowlist/{report,analysis,fix-note}.md`、`task.json`

### 改动文件覆盖清单

| 文件 | 结论 | 依据 |
|------|------|------|
| `lib/task.js` | **有问题** | R1（completed 锁被同值 mode 重写绕过）、R2（deadline+planning 混合态）、R3（completion 时仍抬 stage） |
| `lib/state.js` | 通过 | `taskSummaryOf` 的 `mode` 恒为 `null`/字符串，无 `undefined`（下 P8 实测） |
| `lib/breadcrumb.js` | 通过 | `mode` 只进文本，`source` 未新增字段；非 deadline 逐字一致（下「高危点 8」） |
| `lib/board.js` | 通过 | `readTask` 归一化非字符串为 `null`（下 P9 实测） |
| `lib/client.js` | 有问题（non-blocking） | R4：徽标只落在会话 chip + 浮层当前任务卡，真正的看板详情头未渲染 |
| `lib/index.js` | 通过 | 工具描述与 mode 透传准确；无判定逻辑读取 mode |
| `skills/_templates/work-types.md` | 有问题（non-blocking） | R5：同文件 105 行仍写 `quick/standard`，与新增 114–122 行自相矛盾 |
| `skills/dsh-trellis-sun-feat/SKILL.md` | 有问题（non-blocking） | R5：frontmatter description 仍写「按 quick/standard 推进」 |
| `skills/dsh-trellis-sun-issue/SKILL.md` | 通过 | 新增行与实现一致（`fix` + `in_progress`） |
| `skills/dsh-trellis-sun-refactor/SKILL.md` | 通过 | 模式行已补 `deadline` |
| `skills/dsh-trellis-sun-start/SKILL.md` | 有问题（non-blocking） | R5：35 行仍称「task.json（status=planning）」，与相邻 33 行新增说明矛盾 |
| `README.md` / `README_EN.md` | 有问题（non-blocking） | R4：宣称「看板…显示紧急角标」，实现只覆盖浮层当前任务卡 |
| `skills/_templates/feat/design.md` | 有问题（non-blocking） | R5：`execution_lane: standard   # quick \| standard` 未同步（该文件本次未改） |
| `test/task-mode.test.js` | 有问题（non-blocking） | R6：13 用例全绿，但 completed 锁用例只测 `standard` 重写（:186），漏掉 R1 路径 |
| `.trellis/tasks/feat-12-08-deadline-mode/*` | 见「文档审查」 | prd/design/spec-delta 逐维见 S1–S4 |
| `.trellis/tasks/issue-12-08-fastforward-allowlist/*` | 非本次评审对象 | companion issue 记录，仅登记；其「fastforward 不可设置」已被本 diff 修复（P10 实测） |

**测试基线**：`node --test` → 376 tests / pass 374 / fail 2，失败项为 `not ok 226 - the --reseed CLI path runs without any profile` 与 `not ok 227 - --project with no value fails instead of writing into cwd`（改动前既有，与本改动无关）；`node --test test/task-mode.test.js` → 13/13 通过。

## 高危点逐条结论（含通过项依据）

| # | 高危点 | 结论 | 依据 |
|---|---|---|---|
| 1 | 相位旁路：`mode` 是否参与相位/授权判定 | **通过** | `lib/state.js:88-99` `phaseForTask` 只读 `status`/`work.type`/`work.stage`；`lib/readonly.js:79-84` `authorizationOf(phase)`、`:93-97` `trimToolsFor(authorization)` 入参只有相位。`grep -n "execution_lane\|\.mode\b" lib/*.js` 在判定链路仅命中 `archive.js:125-132` 的 `sandboxPolicy.mode`（无关）。deadline 的写权限完全来自起跑 stage：`stagePhase('feat','impl')='in_progress'`（im 2 vs codeIdx 2）→ `authorizationOf` → `authorized` → `trimToolsFor` → `null`（下 P0 实测链）。`lib/index.js:191` 相位入口 `phaseForTask(task, inline)` 同样不吃 mode。 |
| 2 | 门禁零降级：`checkStepsCompletion` / `verification:'human'` / 归档 Git 检查 | **通过** | `lib/task.js:1052-1070` 完结门禁只按 `args.status==='completed'` 触发，不读 mode；`checkStepsCompletion`（`:354-384`）未被本 diff 触及。实测：deadline 任务 + `verification:'human'` 由 ai 自签 → `{"ok":false,"error":"[trellis/steps_unverified] 以下步骤未通过质量验证：Ship it（人工验收未确认）…"}`；同一步骤 `verifiedBy:'human'` 才放行。归档门禁在 `lib/archive.js:182-194`（`status!=='completed'` 拒绝 + `checkStepsCompletion` + `checkGitCleanliness`），本次 diff **未改该文件**，且其中 `mode` 仅出现为 `sandboxPolicy.mode`。 |
| 3 | 两阶段验证：`applyStepUpdate` 是否被削弱 | **通过** | `git diff 95e9aa3..b5a96d3 -- lib/task.js | Select-String 'applyStepUpdate|verified'` 命中数 = 0；`applyStepUpdate`（`lib/task.js:300-347`）与门禁零改动。新增用例 `test/task-mode.test.js:192-223` 反而钉住了 ai 未验证不得完结。 |
| 4 | 白名单单一真源：三处模式校验是否共用 `MODE_BY_TRACK` | **通过（分工无绕过路径）** | `validateCreateArgs` 用 `modesFor`（`lib/task.js:484`）；`validateUpdateArgs` 用派生的 `ALL_MODES`（`:815`，`ALL_MODES` 由 `MODE_BY_TRACK` 派生，`:54`）；`updateTaskRecord` 按轨道复核 `modesFor(workType)`（`:939`）。唯一落盘路径：`lib/index.js:810` `validateUpdateArgs` → `:828` `updateTaskRecord`；`work.mode` 的写点只有 `task.js:1017-1018`，`buildTaskJson`（`:429`）只被 `createTaskRecord:669` 用 `validateCreateArgs` 的归一化结果调用。实测跨轨拒绝：refactor + `quick` → `mode 必须是 standard | fastforward | deadline（轨道 refactor；当前：quick）`；feat + `fastforward` 同样被拒（P10）。 |
| 5 | status↔stage 耦合与升格顺序 | **顺序正确，但有 2 个组合缺陷** | 顺序：强制 status（`:956`）→ stage 合法性（`:961`）→ merged（`:973-979`）→ 抬升（`:984-994`，回写 `args.stage`）→ 耦合校验（`:996`）→ 落盘（`:1020`）。正常升格路径正确（P7 前的 planning/prd → in_progress/impl）。缺陷见 R3：「stage 被抬了但 status 没跟着」（显式 `status='planning'`）与「completed 时仍抬 stage」。 |
| 6 | completed 锁是否可被绕过 | **不通过 → R1** | 同值 mode 重写路径绕过（completed→in_progress 静默发生）；`{mode,status}` 同传路径被正确拒绝（P6）。 |
| 7 | lossless JSON：`taskSummaryOf` / `readTask` / 面包屑 `source` | **通过** | `lib/state.js:404,416` 与 `lib/board.js:75,144` 全部 `null` 归一；实测 legacy 任务 `taskSummaryOf` 返回 `{"…","mode":null}` 且 `undefinedKeys=[]`；`work.mode=42` 的畸形任务 `readTask` 返回 `mode:null` 且 `undefinedKeys=[]`。面包屑 `source`（`lib/breadcrumb.js:257-263`）未新增字段，实测 `'mode' in source === false` 且无 undefined 值。 |
| 8 | 面包屑副作用 | **通过** | `lib/breadcrumb.js:226` `const modeTag = mode === 'deadline' ? ' · mode=deadline' : ''`、`:232-236` 只在 `mode==='deadline'` 时改 body，`:228` 仅拼接 `modeTag`；非 deadline 时 `modeTag=''` 且不进入 body 分支 ⇒ 与改动前字符串完全相同（用例 `test/task-mode.test.js:249-251`：`plain === standard` 且不匹配 `/mode=/`）。`mode` 不参与任何判定（见第 1 点）。 |
| 9 | 回归风险：其他模式白名单调用方 | **未全同步 → R5** | 工具 schema（`lib/index.js:506-517,721-726`）、README/README_EN、work-types、4 个 SKILL 均已更新；但仍有 4 处遗留（R5）。 |

## 代码审查发现

### R1（blocking）completed deadline 任务重写同值 mode，会把 `status` 静默改回 `in_progress`

- 位置：`lib/task.js:954-958`（配合 `:945-952` 的锁）
- 引用原文：
  - `:947` `if (taskJson.status === 'completed' && args.mode !== currentMode) {`
  - `:956-958`
    ```js
    if (args.mode === 'deadline' && args.status === undefined) {
      args = { ...args, status: 'in_progress' }
    }
    ```
- 问题：锁只在「mode 发生变化」时生效；当已完成任务的 `work.mode` **本来就是** `deadline`，`task_update({ slug, mode: 'deadline' })` 通过锁，随后 `:956` 把 `status` 强制改成 `in_progress` 并落盘。一个语义上是「重申当前模式」的调用，静默地把已完成任务拉回写码态——正是 PRD 决策 D5（`prd.md:73`「否则 `task_update` 可把 `completed` 任务拉回写码态」）与 `:942-944` 注释要防的结果。工具 description（`lib/index.js:724`）写「Switching to `deadline` also moves status to in_progress」，实现却在「未切换、只是重写同值」时也生效。
- 复现（存成 `%TEMP%\r1.mjs` 后 `node %TEMP%\r1.mjs`）：
  ```js
  import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, statSync } from 'node:fs'
  import { tmpdir } from 'node:os'
  import path from 'node:path'
  const base = 'file:///C:/Code/projects/dsh-trellis-sun/lib/'
  const { updateTaskRecord } = await import(base + 'task.js')
  const fs = {
    async resolve(p) { return { targetKey: path.resolve(p), displayPath: p } },
    async stat(t) { try { const s = statSync(t.targetKey); return s.isFile() ? { type: 'file' } : { type: 'dir' } } catch { return undefined } },
    async readText(t) { return readFileSync(t.targetKey, 'utf8') },
    async writeText(t, c) { mkdirSync(path.dirname(t.targetKey), { recursive: true }); writeFileSync(t.targetKey, c) },
  }
  const root = mkdtempSync(path.join(tmpdir(), 'r1-'))
  const mk = (slug, body) => { const d = path.join(root, '.trellis', 'tasks', slug); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, 'task.json'), JSON.stringify(body, null, 2)) }
  const st = (slug) => JSON.parse(readFileSync(path.join(root, '.trellis', 'tasks', slug, 'task.json'), 'utf8'))
  mk('feat-12-08-done', { title: 'Done', status: 'completed', work: { type: 'feat', mode: 'deadline', stage: 'check', execution_lane: 'deadline' } })
  console.log('deadline:', JSON.stringify(await updateTaskRecord(fs, root, { slug: 'feat-12-08-done', mode: 'deadline' }, {})), '=>', st('feat-12-08-done').status)
  mk('feat-12-08-done2', { title: 'Done2', status: 'completed', work: { type: 'feat', mode: 'standard', stage: 'check' } })
  console.log('standard:', JSON.stringify(await updateTaskRecord(fs, root, { slug: 'feat-12-08-done2', mode: 'standard' }, {})), '=>', st('feat-12-08-done2').status)
  ```
- 实测输出：
  ```
  deadline: {"ok":true,"slug":"feat-12-08-done","taskDir":".trellis/tasks/feat-12-08-done","taskJson":{...},"gitCheck":null} => in_progress
  standard: {"ok":true,...} => completed
  ```
  对照：`standard` 任务重写同值 mode 后 `status` 保持 `completed`；只有 `deadline` 会被改成 `in_progress`。显式改 mode 的路径本身是好的：completed + `{mode:'deadline'}`（当前 standard）→ `{"ok":false,"error":"已完成任务的 mode 只读：请先把 status 改回 in_progress，再变更执行模式"}`。
- 建议：`:956` 增加 `taskJson.status !== 'completed'`（或仅在 `args.mode !== currentMode` 时强制 status）。
- 测试盲区：`test/task-mode.test.js:186` 只断言 `standard` 的同值重写「仍允许」，未断言 `deadline` 同值重写后 `status` 不变 —— 现用例在该路径上给出假绿灯。

### R2（non-blocking，但需二选一处置）`mode='deadline'` + 显式 `status='planning'` 会落成「混合态」，与 `spec-delta` 增量 2 的「禁止混合态」冲突

- 位置：`lib/task.js:489-494`（status 默认）与 `:513`（耦合校验只在 `status==='in_progress'` 时生效）
- 引用原文：
  - `:489-494` `const status = typeof args.status === 'string' && args.status ? args.status : mode === 'deadline' ? 'in_progress' : 'planning'`
  - `:513` `if (status === 'in_progress' && stagePhase(workType, effectiveStage) === 'planning') {`
  - 与之冲突的文档：`spec-delta.md:35`「**禁止混合态**：不允许 `mode='deadline'` 搭配规划型 stage（会被 status↔stage 耦合校验拒绝）。」、`design.md:199`「不允许 `mode='deadline'` 配规划型 stage」、`design.md:90`「显式传 `mode='deadline', stage='design'` 会被第 465 行拒绝」。
- 实测（`validateCreateArgs`/`buildTaskJson` 纯函数，逐条可复跑）：
  - `validateCreateArgs({workType:'feat',title:'T',mode:'deadline',status:'planning'})` → `{"ok":true}`，落盘 `status=planning, stage=prd, phase=planning`，`restrictDenyFor('planning')` = `write,edit,dsh_trellis_sun_task_create,dsh_trellis_sun_task_skip,dsh_trellis_sun_task_archive,dsh_trellis_sun_ui_update`（**write/edit 被剔除**）。
  - `validateCreateArgs({workType:'feat',title:'T',mode:'deadline',stage:'design'})` → `{"ok":false,"error":"status=in_progress 与规划型阶段 \"design\" 冲突…"}`（文档此条成立）。
  - `validateCreateArgs({workType:'feat',title:'T',mode:'deadline',stage:'design',status:'planning'})` → `{"ok":true}`，落盘 `status=planning, stage=design`。
- 影响：任务自称 deadline（面包屑追加「⏱ deadline 模式：先做…」，`lib/breadcrumb.js:232-236`），但工具面仍是只读，模型会先按提示尝试写码再被拒；且这是 spec 增量要长期约束的形态。无越权后果（严格更保守），故定为 non-blocking。
- 处置（择一）：create 路径拒绝 `mode='deadline' && status==='planning'`；或承认该形态并改写 `design.md:78/90/199`、`spec-delta.md:35`。

### R3（non-blocking）「stage 被抬了但 status 没跟着」与「completed 时仍抬 stage」两个组合

- 位置：`lib/task.js:984-994`
  ```js
  if (args.mode === 'deadline' && args.stage === undefined && stagePhase(workType, mergedStage) === 'planning') {
    const track = TRACKS[workType]
    if (track) { mergedStage = track.in_progress; args = { ...args, stage: mergedStage } }
  }
  ```
- 组合 A（status 没跟着）：planning/prd 任务 `updateTaskRecord({slug, mode:'deadline', status:'planning'})` → `{"ok":true,"status":"planning","stage":"impl","phase":"in_progress"}`。落盘后 `status=planning` 但阶段已进入写码段；预检只防「in_progress + 规划型 stage」单向，故放行（`phaseForTask` 吃 stage ⇒ 该任务实际可写）。
- 组合 B（完成态仍抬 stage）：planning/prd 任务 `updateTaskRecord({slug, mode:'deadline', status:'completed'})` → `{"ok":true,"status":"completed","stage":"impl","mode":"deadline","phase":"completed"}`。任务从未进入 `impl`，`work.stage` 却被改写成 `impl`——历史轨迹被伪造，且此路径不经过 `:996` 的 in_progress 校验（`mergedStatus` 是 completed）。
- 影响：数据轨迹失真，不放松任何门禁（完成仍过 steps/git 门禁）。建议抬升条件排除 `mergedStatus === 'completed'`，并在显式 `status='planning'` 时给出明确提示或拒绝。

### R4（non-blocking）Web 徽标只落在会话 chip 与浮层当前任务卡；真正的看板详情头/看板行没有渲染 mode

- 位置与引用：
  - 会话 chip：`lib/client.js:3176` `react.createElement(ModeBadge, { mode: summary.mode, t })`（`ModeBadge` 定义 `:1196-1221`，中性描边 `TB.color.borderStrong` + `TB.color.textSecondary`，符合 v2）——数据源 `taskSummaryOf` 已带 `mode`（`lib/index.js:409`）。
  - 浮层当前任务卡：`lib/client.js:1770` `… task.mode === 'deadline' ? t('modeDeadline') : ''`（`data-current-card` 区块，`:1749`）。
  - **看板详情头未改**：`lib/client.js:2475` `react.createElement('span', null, taskTypeLabel(task.workType, t) + ' · ' + phaseLabel)`（`KanbanDetails`，`:2416`）——这正是设计所说的「类型 · 阶段」详情头，仍不含 mode。
  - **看板表格行未改**：`lib/client.js:2761` 仅 `TypeBadge`。
  - 与之不符的文档：`README.md:130`「会话 chip 与看板对 deadline 任务显示「紧急」角标」、`design.md:146`「**看板详情头**（`1734`）：把模式并入同一行」。
- 依据：`design.md:146` 指的 `1734` 在 base 快照上是浮层当前任务卡的 meta 行（base `lib/client.js:1734` 即当前 `:1770`），不是 `KanbanDetails` 的详情头；本次实现按该（错标的）锚点改了浮层卡，真正的大看板详情头 `:2475` 与行 `:2761` 仍未渲染。数据层已就绪（`lib/board.js:144` 下发 `mode`），纯属渲染缺口。
- 影响：`mode` 可见性在「展开看板」这一主视图缺失，README 表述超前。建议补 `:2475`（与 `:1770` 同法并入同一行），或把 README/design 的措辞收窄为「会话 chip 与激活浮层」。

### R5（non-blocking）模式白名单的文档同步仍有 4 处遗留（同一事实多处硬编码）

| 位置 | 引用原文 | 问题 |
|---|---|---|
| `skills/dsh-trellis-sun-feat/SKILL.md:3` | `description: "…按 quick/standard 推进 prd -> design -> impl -> review -> check。…"` | 技能签名（用户选择技能时看到的第一句）仍排除 deadline |
| `skills/_templates/work-types.md:105` | `| 新功能 / 功能改造 | dsh-trellis-sun-feat | 按 quick/standard 推进 prd→design→impl→review→check | feat-<mm-dd>-... |` | 与同文件本次新增的 114–122 行（三模式表）自相矛盾 |
| `skills/_templates/feat/design.md:4` | `execution_lane: standard   # quick | standard` | 产物模板注释里的模式表未同步（该文件本次未改） |
| `skills/dsh-trellis-sun-start/SKILL.md:35` | `工具会自动写入 .trellis/tasks/<slug>/task.json（status=planning）、…` | 与相邻 33 行新增的「deadline … 加 status=in_progress 起跑」直接矛盾 |

- 说明：`grep -rn "quick.*standard" lib skills test README.md README_EN.md` 剩下未覆盖的就是这 4 处（其余命中均为本次已同步或 `test/task-mode.test.js` 的断言）。

### R6（non-blocking nit）新测试的两处小问题

- 位置 `test/task-mode.test.js:259`：`test('taskSummaryOf carries mode as null or string, never undefined', () => {  const phase = 'in_progress'` —— 两条语句挤在同一行，与文件其余风格不一致（不影响执行）。
- 测试盲区（实质问题）：见 R1——`a completed task keeps its mode read-only`（`:173-190`）只覆盖 `standard` 同值重写，未覆盖 `deadline` 同值重写，恰好漏掉唯一的真实缺陷路径。

## 文档审查（小审 S1–S4）

| 文档 | S1 引用能落地 | S2 无占位与空洞 | S3 验收可测 | S4 文内自洽 | 结论 |
|------|---------------|-----------------|-------------|-------------|------|
| `prd.md` | 有 1 处行号错配（S1-4） | 通过 | 7/8 条可判定（S3-1） | 通过 | 需修 S1-4、S3-1 |
| `design.md` | 有 3 类问题（S1-1/2/3） | 有 1 处悬空疑问（S2-1） | 通过 | 有 1 处自相矛盾（S4-1） | 需修 |
| `spec-delta.md` | 1 处措辞与实现不符（S1-5） | 通过 | 通过 | 通过（增量 4 见 S4-2 说明） | 需修 S1-5 |

### S1-1（non-blocking）`design.md` 的 `modeError` 文案模板与实际输出字段顺序相反

- 位置：`design.md:47` 引用原文 `` return { ok: false, error: `mode 必须是 ${allowed.join(' | ')}（当前：${mode}；轨道 ${workType}）` } ``
- 实际：`lib/task.js:73` `return `mode 必须是 ${modesFor(workType).join(' | ')}（轨道 ${workType}；当前：${mode}）``
- 依据：实测错误串为 `mode 必须是 standard | fastforward | deadline（轨道 refactor；当前：quick）`；`test/task-mode.test.js:78,87` 也按「轨道 xx」匹配。design 把「（当前…；轨道…）」写成反而顺序，且把 `modesFor` 内联成 `allowed`，属可直接照抄就错的模板。

### S1-2（non-blocking，但必须改）`design.md §5.1` 描述的三件事都不在 `validateUpdateArgs` 里

- 位置：`design.md:96` `**5.1 `validateUpdateArgs`（`lib/task.js:754`）**`；`:98` 「白名单改由 `modesFor(workType)` 判定（`workType` 在该函数内由 task 或 args 得出，沿用现有解析）」；`:100` 「**已完成任务禁止改 mode**：`current.status === 'completed'`（或 mergedStatus 为 completed）时…文案「已完成任务不能变更执行模式」」
- 实际（`lib/task.js:811-817`、`:936-953`）：
  - `validateUpdateArgs` 是纯形态校验、拿不到 `task.json`，只查派生并集：`:815` `if (mode && !ALL_MODES.includes(mode))`；函数内**没有**任何 `workType` 解析；
  - 按轨道复核与 completed 锁都在 `updateTaskRecord`：`:939` `if (!modesFor(workType).includes(args.mode))`、`:947` `if (taskJson.status === 'completed' && args.mode !== currentMode)`；
  - 实际文案是 `已完成任务的 mode 只读：请先把 status 改回 in_progress，再变更执行模式`（`:950`），没有「或 mergedStatus 为 completed」这一分支。
- 依据：`grep -n "modesFor\|ALL_MODES" lib/task.js` → `484/815/939`，与 design 所述位置不符。实现分工本身是**正确**的（也已在代码注释里说明），需要改的是 design。

### S1-3（non-blocking）`design.md §7` 的 `client.js` 行号在本快照上已全部漂移，且「看板详情头」标注错了位置

- `design.md:135/145` 写「会话 chip（`lib/client.js:3136-3143`）」「`3136-3143` 的 body 片段」：在当前 `lib/client.js:3136` 是 `const openExpanded = react.useCallback(() => {`；真实 chip body 在 `:3172-3180`。
- `design.md:135/146` 写「看板详情头（`lib/client.js:1734`）」：当前 `:1734` 是 `const [notice, setNotice] = react.useState(null);`；`:1770` 是**浮层当前任务卡** meta 行；真正的看板详情头是 `KanbanDetails` 的 `:2475`（见 R4）。
- `design.md:96/102/104` 的 `lib/task.js:754/836/905`、`design.md:71/87` 的 `:437`/「第 465 行」、`design.md:129` 的 `lib/index.js:1513`、`design.md:139/140` 的 `lib/state.js:407-414`、`lib/board.js:134-147`：逐条核对后确认**在 base `95e9aa3` 上全部准确**（例：`git show 95e9aa3:lib/task.js` 第 905 行 = `if (mergedStatus === 'in_progress' && stagePhase(...)`；当前为 `:996`），属本次改动自身造成的行号位移，不是笔误。
- 依据：`design.md:10` 的链路本身经核实成立（`stagePhase('feat','impl') → 'in_progress'`；`authorizationOf('in_progress') → 'authorized'`；`trimToolsFor('authorized') → null`；`readonlyInstructionFor('authorized') → null`，`lib/readonly.js:191`）。建议 design 里改为「符号 + 语句」引用，避免每次落地即失效。

### S1-4（non-blocking）`prd.md:56` 把 `lib/task.js:925` 标成「status/stage 强耦合校验」

- 位置：`prd.md:56` `` | `lib/task.js:380` `:447` `:764` `:925` | 模式白名单、`execution_lane` 同步、`status`/`stage` 强耦合校验 | ``
- 依据：在 base 快照上，`:447`/`:764` 确实是两处 `['quick','standard']` 白名单；`:380` 是 `buildTaskJson`（函数体 `:388` 为 `execution_lane: mode`，标注可接受）；但 `:925` 是 `if (args.mode !== undefined) {`（mode 落盘块），**强耦合校验在 base `:905`**。当前对应 `:484`/`:815-816`/`:421,429`/`:996`。

### S1-5（non-blocking）`spec-delta.md` 增量 1 把「更新侧查同一张表」落在 `validateUpdateArgs`

- 位置：`spec-delta.md:15` 「创建（`validateCreateArgs`）与更新（`validateUpdateArgs`）**必须查同一张表**」
- 实际：更新侧的按轨道判定在 `updateTaskRecord`（`lib/task.js:939`），`validateUpdateArgs` 只查由该表派生的并集（`:815`，`ALL_MODES` 定义在 `:54`）。
- 依据：如按现措辞合并进常驻 spec，后续维护者会认为 `validateUpdateArgs` 能拿到 track（它拿不到），或在并集处补写第二份白名单，正好违反本条想要禁止的事。建议改为「更新侧在 `updateTaskRecord` 按轨道复核，`validateUpdateArgs` 只做该表派生的并集前置否决」。

### S2-1（non-blocking）`design.md:78` 留了一个未回答的疑问，且答案与 Non-goals 相反

- 位置：`design.md:78` `// deadline 起跑即写码段；显式 status 优先（用户可传 planning 做「先做但留规划窗」？见 Non-goals）`
- 依据：设计文里留「？」表示该分支未被决策；`design.md:199` Non-goals 又写「不允许 `mode='deadline'` 配规划型 stage（不做「带只读窗的 deadline」这种混合态）」，而代码实际**允许**（R2 实测 `ok:true`，落盘 `status=planning`、写工具被裁剪）。S2 与 S4 同一处根因，需明确取一种口径并补测试。

### S3-1（non-blocking）验收标准第 7 条的「Web 徽标显示 deadline」无法用命令/断言判定

- 位置：`prd.md:41` 「…；Web 徽标显示 `deadline`。」；`design.md:167` 又明说「现有 `test/` 中**没有**对 i18n 键或 chip 渲染的断言…新增断言只落在数据层」。
- 逐条判定（prd 8 条）：①创建态四字段+`phase` 可判定（读 `task.json` / 返回 `phase`）；②`restrictDenyFor` 断言可判定（`test/task-mode.test.js:123-129`）；③issue/refactor stage 可判定（`:96-110`）；④中途升格+`execution_lane` 可判定（`:131-152`）；⑤分轨白名单+错误文案可判定（`:81-94`）；⑥门禁回归可判定（`:192-223`，另见本报告高危点 2 的 human 卡点实测）；⑦面包屑半可判定、**Web 徽标不可判定**（本项命中）；⑧「单测覆盖五方面」可判定（13/13 通过）。
- 影响：该验收项只能靠人眼；且实际渲染范围比 README 宣称的窄（R4）。建议改为「数据层 `mode` 字段（可断言）+ 会话 chip 与浮层当前任务卡目视确认」，或在客户端补一条可跑的结构断言。

### S4-1（non-blocking，但必须改）`design.md` 的 Non-goals 与 §7/决策 R1 自相矛盾

- 位置：`design.md:200` `- 不改 Web UI（§7）。`
- 反证：`design.md:133` `## 7. Web 徽标（已确认要做）`；`design.md:208` `| R1 | Web 徽标做不做 | **做**：按 §7 打通「数据字段 + 中性描边角标」…|`；`prd.md:73` `| D4 | Web 徽标是否显示 deadline | **显示** |`；实际代码也已改 `lib/client.js`。§10 该条显然是套用旧模板未删，属直接自相矛盾。

### S4-2（不判命中，说明依据）`design.md §7`「要做」与 `spec-delta` 增量 4「**可以**携带 `mode`」

- 位置：`spec-delta.md:58` 「13. **`work.mode` 的展示契约**：…**可以**携带 `mode`，但必须遵守两条既有约定…」 vs `design.md:133/208`、`prd.md:73`。
- 判定：**不矛盾**。增量 4 是常驻 spec 的约束条款（「若下发则必须 null 非 undefined、非 deadline 不渲染空胶囊、只允许中性描边」），用「可以」是正确的许可式措辞；是否显示属产品决策，记在 prd D4/design §7。其后的「必须」两条（lossless、不渲染空胶囊）与实现一致（`ModeBadge` 非 deadline 返回 `null`；`TB.color.borderStrong`/`textSecondary`/`R.xs`/`T.xs` 均存在于 `lib/client.js:1079-1115`）。
- 唯一建议：增量 4 可加半句「本插件在产品侧要求显示（PRD D4）」，免得下一轮再纠结「要做 vs 可以」。

## 结论

**blocking**（需修复后重审）

必须修（blocking）：
- **R1** —— completed deadline 任务重写同值 mode 会把 `status` 静默改回 `in_progress`，绕过本次新增的 completed 锁；须补 `taskJson.status !== 'completed'` 约束与对应用例（含 `deadline` 同值重写断言）。

同轮应一并处理（否则本次交付即带已知缺陷/文档失真，下一轮仍会拦）：
- **R2 / S2-1** —— deadline+显式 `status='planning'` 的混合态：改码拒绝，或改 `design.md:78/90/199` 与 `spec-delta.md:35` 承认之。
- **R4** —— 看板详情头 `lib/client.js:2475`（或看板行 `:2761`）补 `mode`，或收窄 `README.md:130`、`design.md:146` 的表述。
- **R5** —— 4 处遗留模式表同步（`feat/SKILL.md:3`、`work-types.md:105`、`_templates/feat/design.md:4`、`start/SKILL.md:35`）。
- **S1-2 / S1-5** —— design §5.1 与 spec-delta 增量 1 的「校验落点」措辞必须先与实现对齐，再合并进常驻 spec。
- **S4-1** —— 删掉 `design.md:200`「不改 Web UI（§7）」。

可下轮处理（non-blocking）：R3（完成态抬 stage）、R6（测试行格式）、S1-1、S1-3、S1-4、S3-1。

---

# 第二轮（增量复查，快照 `3214da7`）

> 复查时间：2026-12-08　范围：只扫 `git diff b5a96d3..3214da7` 的新增变化，不重扫第一轮已通过项。
> 第一轮内容保留在上方不删。

## 增量范围

- 快照 SHA：`3214da750434a90bb080a4d3358fe6bc2c335470`；上一轮基线 `b5a96d3`。
- `git diff --stat b5a96d3..3214da7`：12 个文件，+382/−81
  - 代码：`lib/task.js`、`lib/client.js`
  - 测试：`test/task-mode.test.js`
  - 文档：`skills/_templates/{work-types,feat/design,refactor/refactor-design}.md`、`skills/dsh-trellis-sun-{feat,start}/SKILL.md`
  - 任务产物：`.trellis/tasks/feat-12-08-deadline-mode/{prd,design,spec-delta,review}.md`
- 工作区：`git status --porcelain` 为空。
- 测试：`node --test` → 377 tests / pass 375 / fail 2（`not ok 226 the --reseed CLI path…`、`not ok 227 --project with no value…`，既有 install 用例，不计）；`node --test test/task-mode.test.js` → **14/14 通过**（较上轮 +1 用例，R1 回归并入既有用例）。

## 逐条判定（第一轮发现）

| 编号 | 判定 | 依据（文件:行号 + 引用 + 复现） |
|---|---|---|
| **R1** | **fixed** | `lib/task.js:981` `if (args.mode === 'deadline' && args.status === undefined && taskJson.status !== 'completed') {`；复验见下「复验 2」：completed+已 deadline+`stage=prd` 的任务 `task_update({mode:'deadline'})` → `status=completed`、`stage=prd`、磁盘字节不变；带 title 的变体 → `{"ok":true,"status":"completed","stage":"design","title":"Retitled"}`。回归用例 `test/task-mode.test.js:188-206`。 |
| **R2** | **fixed** | 创建路 `lib/task.js:501-509`、更新路 `lib/task.js:967-975` 两处同文案守卫；复验见下「复验 3」：两路均 `{"ok":false,"error":"mode=deadline 不能与 status=planning 组合：…"}`，更新路 `diskUnchanged:true`（带 title 亦然）。用例 `test/task-mode.test.js:212-246`。 |
| **R3** | **fixed** | `lib/task.js:1014` 抬升条件加 `mergedStatus !== 'completed' &&`；组合 B 复验：planning/prd + `{mode:'deadline',status:'completed'}` → `{"ok":true,"status":"completed","stage":"prd","mode":"deadline"}`（stage 不再被改写）。组合 A（`status:'planning'`）已被 R2 守卫在抬升之前拒绝。 |
| **R4** | **fixed** | `lib/client.js:2476`（`KanbanDetails` 详情头）与 `:2764`（看板行）各加 `react.createElement(ModeBadge, { mode: task.mode, t })`；`git grep -c "ModeBadge" 3214da7 -- lib/client.js` → `4`（定义 `:1196` + 详情头/看板行/chip），`git grep -c "modeDeadline"` → `4`（zh/en 键 + `ModeBadge` 取用 + 浮层卡取用）。 |
| **R5** | **fixed**（列举的 4 处全部闭合） | `skills/_templates/work-types.md:105`（已 `quick/standard/deadline`）、`skills/dsh-trellis-sun-feat/SKILL.md:3`（description 已含 deadline）、`skills/_templates/feat/design.md:4`（`# quick \| standard \| deadline`）、`skills/dsh-trellis-sun-start/SKILL.md:35`（已改「默认 `status=planning`；`mode=deadline` 时直接为 `in_progress`…」）。另附带修了 `skills/_templates/refactor/refactor-design.md:4`。**同类残留另立 R7**。 |
| **R6** | **部分闭合** | 盲区已补（`:188-206` 覆盖 deadline 同值重写、`:212-246` 覆盖混合态，均断言真实不变量，见下「增量测试有效性」）；格式 nit 仍开：`test/task-mode.test.js:315` `test('taskSummaryOf …', () => {  const phase = 'in_progress'`。 |
| **S1-1** | **fixed** | `design.md:46` 现为 `` return `mode 必须是 ${modesFor(workType).join(' | ')}（轨道 ${workType}；当前：${mode}）` `` —— 与 `lib/task.js:73` 逐字一致。 |
| **S1-2** | **fixed** | `design.md:96-97` 明确「`validateUpdateArgs` 只做纯形态校验（读不到 task.json）」；`:99-102` 只查并集；`:104-123` 把按轨道校验/completed 锁/混合态拒绝/status 默认/stage 抬升/耦合校验按实现顺序逐条落到 `updateTaskRecord`，文案 `已完成任务的 mode 只读：请先把 status 改回 in_progress，再变更执行模式` 与 `lib/task.js:961` 一致；`design.md:99/104` 已去掉 `:754`/`:836` 行号。 |
| **S1-3** | **fixed** | `design.md §7` 全改为符号定位（`TaskChip` 的 `summary.stage` 分支 / `KanbanDetails` / 看板行），并把「看板详情头」纠正为 `KanbanDetails`（`:148-149`），浮层当前任务卡另列第 4 处（`:150`）。残留 nit 见「残余 nit」第 2 条。 |
| **S1-4** | **fixed** | `prd.md:56` 改为符号引用 + 「（基线 `:905`）」；核对 `git show 95e9aa3:lib/task.js` 第 905 行确为耦合校验，标注正确。 |
| **S1-5** | **fixed** | `spec-delta.md:13-18` 改为「按轨道判定落在能读到 task.json 的那一层：创建路径 `validateCreateArgs` 直接查表；更新路径的 `validateUpdateArgs` 是纯形态校验…真正的按轨道复核在 `updateTaskRecord` 读盘之后」——与 `lib/task.js:484/815/939` 一致。 |
| **S2-1** | **fixed** | `design.md:74-82` 的「？」已删，改为明确的「显式给 planning 与 deadline 互斥 → 直接拒绝」；`design.md:217` Non-goals 同步承认该拒绝。三份产物 `grep -n "TBD|待补|待定|稍后|\？"` 仅剩 `design.md:240`「删掉自相矛盾的「？」」这句自我描述。 |
| **S3-1** | **fixed** | `prd.md:42` 改为可机械判定：`grep -c "ModeBadge" lib/client.js` ≥ 4、`grep -c "modeDeadline" lib/client.js` = 4。实测 `git grep -c` → `4` / `4`（见 R4 依据）。nit 见「残余 nit」第 3 条。 |
| **S4-1** | **fixed** | `design.md:218` 改为「不改 Web UI **布局结构**（新增节点仅限既有槽位内的一枚中性角标，见 §7）」，与 §7/Q1 不再矛盾。 |
| **S4-2** | 非命中项，已按建议补充说明 | `spec-delta.md:74-75` 新增「『**可以**携带』是常驻 spec 的许可式措辞…本次 deadline 由于产品决策明确要求人侧可见，渲染层必须落地——两者不冲突」。另一处格式 nit 见「残余 nit」第 4 条。 |

## 复验 2：R1 精确场景（自定义脚本实测，非只读代码）

脚本落在 `%TEMP%\dsh-review-deadline\r2.mjs`（未入库），核心片段：

```js
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
const base = 'file:///C:/Code/projects/dsh-trellis-sun/lib/'
const { updateTaskRecord } = await import(base + 'task.js')
const fs = {
  async resolve(p) { return { targetKey: path.resolve(p), displayPath: p } },
  async stat(t) { try { const s = statSync(t.targetKey); return s.isFile() ? { type: 'file' } : { type: 'dir' } } catch { return undefined } },
  async readText(t) { return readFileSync(t.targetKey, 'utf8') },
  async writeText(t, c) { mkdirSync(path.dirname(t.targetKey), { recursive: true }); writeFileSync(t.targetKey, c) },
}
const root = mkdtempSync(path.join(tmpdir(), 'review2-'))
const mk = (slug, body) => { const d = path.join(root, '.trellis', 'tasks', slug); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, 'task.json'), JSON.stringify(body, null, 2)) }
const rd = (slug) => JSON.parse(readFileSync(path.join(root, '.trellis', 'tasks', slug, 'task.json'), 'utf8'))
const raw = (slug) => readFileSync(path.join(root, '.trellis', 'tasks', slug, 'task.json'), 'utf8')

// completed + work.mode 本来就是 deadline + 规划型 stage
mk('feat-12-08-r1', { title: 'Done urgent', status: 'completed', work: { type: 'feat', mode: 'deadline', stage: 'prd', execution_lane: 'deadline' } })
const before = raw('feat-12-08-r1')
const r1 = await updateTaskRecord(fs, root, { slug: 'feat-12-08-r1', mode: 'deadline' }, {})
const a = rd('feat-12-08-r1')
console.log(JSON.stringify({ ok: r1.ok, status: a.status, stage: a.work.stage, mode: a.work.mode, bodyUnchanged: before === raw('feat-12-08-r1') }))
```

实测输出：

```
R1a completed+deadline+prd, update{mode:deadline}: {"ok":true,"status":"completed","stage":"prd","mode":"deadline","phase":"completed","diskChanged":false}
   body: {"title":"Done urgent","status":"completed","work":{"type":"feat","mode":"deadline","stage":"prd","execution_lane":"deadline"}}
R1b completed+deadline+design, update{mode:deadline,title}: {"ok":true,"status":"completed","stage":"design","title":"Retitled"}
```

结论：**status 与 work.stage 都不变**（`diskChanged:false` 表示本次是内容等价的空操作；带 title 的变体只改了 title），R1 真实闭合，不是「只在某一分支加了判断」。

## 复验 3：R2 两条路径

```
R2 create:              {"ok":false,"error":"mode=deadline 不能与 status=planning 组合：deadline 任务必须处于写码阶段（需要补规划请先用 standard 模式）"}
R2 create+stage=design: {"ok":false,"error":"mode=deadline 不能与 status=planning 组合：dea"}
R2 update:              {"ok":false,"error":"mode=deadline 不能与 status=planning 组合：deadline 任务必须处于写码阶段（需要补规划请先用 standard 模式）","diskUnchanged":true,"status":"planning","mode":"standard"}
R2 update(+title):      {"ok":false,"error":"mode=deadline 不能与 status=planning 组合：…","diskUnchanged":true,"title":"Mixed"}
```

结论：创建/更新两路都拒绝；`diskUnchanged:true`（调用前后 `readFileSync` 原文逐字节相同）证明拒绝发生在落盘之前，**磁盘内容未变**，且不会「先改了 title 再报错」。

## 复验 4：反向检查——新守卫是否误伤合法路径

```
REV a completed+title only:            {"ok":true,"title":"New title","status":"completed"}
REV b completed+description only:      {"ok":true,"description":"why it was urgent","status":"completed"}
REV c completed+step meta only:        {"ok":true,"status":"completed","steps":["s1:completed","s2:completed"]}
REV d in_progress deadline -> standard:{"ok":true,"status":"in_progress","stage":"impl","mode":"standard","lane":"standard"}
REV e completed deadline -> standard:  {"ok":false,"error":"已完成任务的 mode 只读：请先把 status 改回 in_progress，再变更执行模式","status":"completed"}
```

- (a) completed 任务只改 `title` → 正常；(b) 只改 `description` → 正常；(c) 只改进度步骤的元信息（`step`）→ 正常，`status` 保持 `completed`；(d) 进行中的 deadline 任务切回 `standard` → 正常（`status`/`stage` 不动，`execution_lane` 同步）；(e) completed 任务改 mode → 按设计被锁拒绝（**预期行为**，不是误伤）。
- 未发现新守卫误伤合法路径。

## 增量测试有效性（是否断言真实不变量）

- `test/task-mode.test.js:188-206`：构造 completed + `mode:'deadline'` + `stage:'prd'` 的任务，断言 `status==='completed'`、`work.stage==='prd'`、`title` 已更新。若回退 R1 守卫，`status` 会变 `in_progress`、`stage` 会被抬到 `impl`，用例必红 ⇒ **钉住真实不变量**，不是复制实现。
- `test/task-mode.test.js:212-246`：创建路与更新路各断言错误文案 `/不能与 status=planning 组合/`，并回读磁盘断言 `status==='planning'`、`work.mode==='standard'` 未被改动 ⇒ 钉住「拒绝且不落盘」，非刻舟求剑。
- 仍缺（非阻断）：无「deadline → standard 降级」与「completed 只改 title/step」的用例（本轮我用脚本验过，建议补成回归用例）。

## 第二轮新发现

### R7（non-blocking）「（status=planning）」与旧模式表仍有 5 处源码级文档 + 2 套 gitignored 项目副本未同步

第一轮 R5 只列了 4 处，同类残留还有（`git grep -n "status=planning"` 与逐文件核对）：

| 位置 | 引用原文 | 说明 |
|---|---|---|
| `lib/index.js:500` | `Create a Trellis task …: writes `.trellis/tasks/<slug>/task.json` (status=planning), …` | **模型每轮都读到的工具描述**。同一工具的 `status` 参数描述已改（`:514`「planning (default; forced to in_progress when mode=deadline)」），顶层描述仍是旧口径 |
| `skills/_templates/work-types.md:16` | `   （status=planning）、播种产物模板，并**同步写 …` | 与本轮同文件已修的 105/118-119 行同文件不同步 |
| `skills/dsh-trellis-sun-feat/SKILL.md:24` | `   （status=planning）、播种 `prd.md` 等产物模板…` | 同文件 `:3` 已修，创建说明未修 |
| `skills/dsh-trellis-sun-issue/SKILL.md:27` | `自动写入 `.trellis/tasks/<slug>/task.json`（status=planning）…` | 同上 |
| `skills/dsh-trellis-sun-refactor/SKILL.md:15` | `自动写入 `.trellis/tasks/<slug>/task.json`（status=planning）…` | 同上 |

项目级副本（`.gitignore` 忽略，不在 diff 里，已按要求直接读文件核对）：

- `.trellis/templates/work-types.md:16`：与 `skills/_templates/work-types.md` **字节完全相同**（`Get-FileHash` 两者均为 `0B037DC9…9B65`），即同样带旧句；`.trellis/templates/feat/design.md:4` 已同步为 `# quick | standard | deadline`（`577C3F71…D0A`，与 bundled 一致）。
- `.agents/skills/`（**真正被 skill loader 读取的项目副本**）仍是旧版：`dsh-trellis-sun-feat/SKILL.md:3` 仍是「按 quick/standard 推进」、`:24` 仍「（status=planning）」；`dsh-trellis-sun-start/SKILL.md:33` 仍是旧句；`_templates/feat/design.md:4` 仍是 `# quick | standard`。
  - 原因：`lib/skills.js:154-157` 的复制是**版本门控**——`package.json` 的 `version` 为 `1.2.0`，项目 `.agents/skills/.trellis-version` 也是 `1.2.0`，同版本时 `ensureProjectSkills` 只做存在性检查、不覆盖。故本轮修订不会自动刷到项目副本，需版本 bump 或 `force` 重跑。
- 影响：源码（作为包的权威副本）与真实运行副本短暂不一致；`lib/index.js:500` 是行为性描述（模型可见）。
- 建议：归档前把这 5 处一行改掉（尤其是 `lib/index.js:500`），并在本任务的 check 里记一条「`.agents/skills/` 需随版本 bump 刷新」。**不阻塞**：仓库权威副本已正确，运行副本会在下次版本升级时自愈。

### R8（non-blocking，改动前既有机制）不带 mode 的 `{status:'planning'}` 仍可让 deadline 任务落到 `status=planning`

```
OBS f deadline + {status:planning} only: {"ok":true,"status":"planning","stage":"impl","mode":"deadline","phase":"in_progress"}
```

- 依据：`lib/task.js:969` 的混合态守卫形如 `if (args.mode === 'deadline' && args.status === 'planning')`，只在**同一次调用**里同时给出 mode 时生效；`lib/task.js:1014` 的耦合校验仍只防「in_progress + 规划型 stage」单向。
- 判定：**不推翻 R2 的闭合**——`spec-delta.md:37-40` 说的是「不允许 `mode='deadline'` **搭配**显式 `status='planning'`（创建与更新两路都拒绝）」，该句对「搭配」成立；但「deadline 任务永不处于 `status=planning`」这一更强的不变量并未成立。
- 影响可控：`phase` 由 stage 派生 ⇒ 授权/工具面不受影响（实测 `phase=in_progress`，仍可写）；且**任何模式**都可用同样调用造出 `planning` + 可写 stage（改动前即如此），本 diff 未引入。若想让 spec 措辞与实现完全对齐，可把守卫改为「合并后 mode 为 deadline 时拒绝 `args.status === 'planning'`」。

### R9（non-blocking nit，改动前既有）completed 任务显式传 `stage` 仍可改写历史 stage

```
OBS g completed + explicit stage: {"ok":true,"status":"completed","stage":"impl"}
```

- 依据：`lib/task.js:1020-1022` 无条件写 `args.stage`；R3 的 `mergedStatus !== 'completed'` 只挡住**自动抬升**。`design.md:125-126` 把「completed 任务的 stage 是展示用历史」写成理由，但显式传参仍能改写它（改动前即如此，任何模式同）。非阻断，仅提示文档口径别说过头。

## 残余 nit（均不构成 blocking，也不属任务产物 S1–S4 内容性命中）

1. `test/task-mode.test.js:315` 两条语句挤一行（R6 遗留格式）。
2. `design.md:49` 仍以 `（`lib/task.js:447` 只认 quick/standard）` 指代改动前的缺陷位置；`:447` 现在是 `artifactTemplateNames` 内部。属历史叙述、非定位锚点，改成符号更稳。
3. S3-1 的验收命令用了裸 `grep`，本机 PowerShell 无 `grep`（`Get-Command grep` 为空）；`git grep -c` / `Select-String` 均可复现 4/4。建议把命令写成 `git grep -c`。
4. `spec-delta.md:74-75` 的说明用了嵌套引用（`>     > …`），机械合并进常驻 spec 时会变成一个嵌套 blockquote；建议改为括号注或提到引用块外。

## 第二轮结论

**passed**

- 第一轮唯一的 blocking 项 **R1 已真实闭合**（脚本实测 status/stage 均不变，非仅代码表面加判断）。
- R2 / R3 / R4 / R5 / S1-1 / S1-2 / S1-3 / S1-4 / S1-5 / S2-1 / S3-1 / S4-1 全部判定 **fixed**；R6 **部分闭合**（盲区已补，仅剩格式 nit）。
- 仍 open（**全部 non-blocking**，不触发重审，建议归档前顺手处理）：**R6（格式 nit）、R7、R8、R9**，以及「残余 nit」第 2–4 条。
- 归档前最值得花 5 分钟的一项：**R7 的第 1 条（`lib/index.js:500` 工具描述）**——它是模型每轮都能读到的行为性描述，且 `skills/_templates/*` 与 `.agents/skills/*` 两套副本都还带旧句（后者需版本 bump 才会自动刷新）。

---

# 第三轮：check 阶段（全量验证）

> 快照：`34c2d79`（第三轮修复的工作区改动随后单独提交）
> 规范上下文：项目**无** `.trellis/doc.json` ⇒ 按 check 技能的默认 root 取 `.trellis/spec/`，
> 适用文档为 `trellis-workflow/task-engine/index.md` 与 `trellis-workflow/web-ui/index.md`。

## 1. 改动集（工具算出，非印象）

```text
git diff --name-only 95e9aa3...HEAD   # 95e9aa3 = 本任务起点提交
git status --porcelain                # 未提交改动（本轮修复）
```

并集去重后 25 个文件：`lib/{task,state,board,breadcrumb,index,client}.js`、`test/task-mode.test.js`、
`skills/_templates/{work-types,feat/design,refactor/refactor-design}.md`、
`skills/dsh-trellis-sun-{feat,issue,refactor,start}/SKILL.md`、`README.md`、`README_EN.md`、
`.trellis/tasks/feat-12-08-deadline-mode/{prd,design,spec-delta,review}.md` + `task.json`、
`.trellis/tasks/issue-12-08-fastforward-allowlist/{report,analysis,fix-note}.md` + `task.json`。

被 `.gitignore` 忽略但已手工同步的两份项目级模板副本（不在 diff 内，直接读文件核对）：
`.trellis/templates/work-types.md`、`.trellis/templates/feat/design.md`。

## 2. 覆盖清单（逐文件结论）

| 文件 | 适用规则 | 结论 | 依据 |
|---|---|---|---|
| `lib/task.js` | task-engine 约定 1/2/4、已知坑「status 与 stage 强耦合」 | 通过 | `node --check` OK；`node --test test/task-mode.test.js` 15/15；`checkStepsCompletion`/`applyStepUpdate` 未被 diff 触及（`git diff 95e9aa3..HEAD -- lib/task.js` 无这两段） |
| `lib/state.js` | 约定 4（相位吃 stage）、web-ui 约定 12（null 非 undefined） | 通过 | `phaseForTask`/`stagePhase` 零改动；`taskSummaryOf` 仅加 `mode`；用例断言 legacy `mode===null` 且遍历无 `undefined` |
| `lib/board.js` | web-ui 约定 12 | 通过 | `readTask` 仅加 `mode`（缺省 `null`）；用例「board record carries mode」含逐字段 `undefined` 断言 |
| `lib/breadcrumb.js` | 约定 4 双通道、已知坑「source 禁 undefined」 | 通过 | 用例断言 `'mode' in source === false`、source 值无 `undefined`、非 deadline 文本与改动前逐字相等 |
| `lib/index.js` | 约定 4、工具 schema（`additionalProperties:false`） | 通过 | 仅改两处 schema 描述文本 + pre-step 传 `mode`；`node --test test/index.test.js` 全绿（44/44 含 skill-contract） |
| `lib/client.js` | web-ui 约定 2/12 + 视觉语言 v2（中性描边、禁彩色、不渲染空胶囊） | 通过 | `Select-String` 计数：`ModeBadge` 4 行（定义+3 渲染）、`modeDeadline` 4 行；`ModeBadge` 仅用 `borderStrong`/`textSecondary`/`R.xs`/`T.xs`，非 deadline 返回 `null` |
| `test/task-mode.test.js` | check 矩阵第 3 行（测试有效性） | 通过 | 15 个用例全部断言外部接缝（落盘 task.json、错误文案、摘要字段），无内部实现照抄；回退 R1/R2 守卫会分别打红对应断言（第二轮已实测） |
| `skills/_templates/work-types.md` | 路由与模式表一致性 | 通过 | 模式表按轨道列出；通用约定第 2 条已改为「默认 planning / deadline 直接 in_progress」 |
| `skills/_templates/feat/design.md` | 模板注释准确性 | 通过 | `execution_lane: standard   # quick \| standard \| deadline` |
| `skills/_templates/refactor/refactor-design.md` | 模板注释准确性 | 通过 | `mode: standard   # standard \| fastforward \| deadline` |
| `skills/dsh-trellis-sun-feat/SKILL.md` | 模式表 + deadline 边界 | 通过 | description、参数表、deadline 边界表、启动说明四处均含 deadline；新增「deadline 模式的边界」节给出验收零降级红线 |
| `skills/dsh-trellis-sun-issue/SKILL.md` | 同上 | 通过 | 参数表加 deadline 行（`fix` 起跑、fix-note 与门禁照旧） |
| `skills/dsh-trellis-sun-refactor/SKILL.md` | 同上 | 通过 | 参数表 `standard\|fastforward\|deadline`；work-types 补 deadline 段 |
| `skills/dsh-trellis-sun-start/SKILL.md` | 建任务参数说明 | 通过 | 参数示例与「模式按轨道校验」段；自动化动作说明已区分 planning/deadline |
| `README.md` / `README_EN.md` | 用户文档准确 | 通过 | 轨道表后新增「执行模式」表 + deadline 定义 + completed 锁；中英一致 |
| `.trellis/tasks/feat-12-08-deadline-mode/{prd,design,spec-delta,review}.md`、`task.json` | 产物归属与 S1–S4 落定 | 通过 | 本次 S1–S4 命中项全部处理（见 §5）；`task.json` 由工具维护，8 步全 completed+verified |
| `.trellis/tasks/issue-12-08-fastforward-allowlist/*` | 产物占位（另一任务） | 通过（无代码影响） | 4 个文件为 `task_create` 播种的模板占位，本次未改动内容，仅随会话提交落库 |

**覆盖清单行数与改动集一致**：25 个文件各有结论（上表 17 行，其中 `README*`、`{prd,design,spec-delta,review}.md + task.json` 为合并计列）；另有 2 份 gitignored 项目副本单独核对。

## 3. 检查矩阵

| 维度 | 命令 | 结果 |
|---|---|---|
| 类型检查 | 项目无 TS；以 `node --check` 逐个改动文件兜底 | 7/7 OK（task/state/board/breadcrumb/index/client + test） |
| 代码风格/lint | `package.json` 只有 `test` 与 `install:trellis` 两个脚本，**无 lint 脚本** | 无适用规范（不编造）：以 `node --check` + 现有代码风格一致性人工核对 |
| 测试有效性 | 逐条读新用例断言对象 | 断言落在「落盘内容 / 错误文案 / 摘要字段」等外部接缝，非实现细节 |
| 单元/集成测试 | `node --test` | **378 tests / 376 pass / 2 fail**；2 个失败是 `test/install.test.js` 的 `--reseed CLI path` 与 `--project with no value`，**已用 `git stash` 在干净树上复现同样失败**（改动前既有，与本任务无关） |
| PRD 验收 | 见 §4 | 10 条逐条满足 |
| 规范门禁 | task-engine 约定 1/2/3/4/7 + 已知坑；web-ui 约定 2/12 + v2 | 全部满足；唯一「不做」项（渲染层无自动化断言）已改为可 grep 判定的验收命令 |
| 文档审查落定 | 读本轮 `review.md`（S1–S4） | S1-1/S1-2/S1-3/S1-4/S1-5/S2-1/S3-1/S4-1 **全部 fixed**（第二轮判定）；「残余 nit」第 2–4 条在第三轮修掉 |

## 4. PRD 验收逐条核对

| # | 验收标准 | 结论 | 证据 |
|---|---|---|---|
| 1 | feat deadline 创建 → `status=in_progress`/`stage=impl`/`mode`/`lane` | ✅ | 用例「deadline creation starts in each track writable stage」 |
| 2 | `write`/`edit` 不被 `PLANNING_TRIM` 剔除 | ✅ | 用例「the authorization chain needs no deadline branch」：`restrictDenyFor('in_progress') === null` |
| 3 | issue→`fix`、refactor→`apply` | ✅ | 同一用例遍历三轨道，断言 `TRACKS[wt].in_progress` |
| 4 | `task_update({mode:'deadline'})` 切升格并同步 `lane` | ✅ | 用例「promotes a planning task when upgraded to deadline」含落盘复核 |
| 5 | 分轨道白名单 + 文案含轨道 | ✅ | 用例「enforces the per-track mode table」全矩阵 + `regExp('轨道 '+workType)` |
| 6 | 门禁回归（未完成/未验证拒绝完结） | ✅ | 用例「deadline does not relax the steps completion gate」两条 `[trellis/steps_incomplete]` / `[trellis/steps_unverified]` |
| 7 | 面包屑 header `mode=deadline` + 提示行；缺省逐字一致 | ✅ | 用例「the breadcrumb marks deadline in text only」 |
| 8 | Web 可机械判定 | ✅ | `Select-String`/`git grep`：`ModeBadge` 4、`modeDeadline` 4 |
| 9 | completed 任务 mode 只读（D5） | ✅ | 用例「a completed task keeps its mode read-only」含同值重申与 `status`/`stage` 不变 |
| 10 | 单测覆盖创建/切换/混合态/相位/裁剪/门禁/completed 锁 | ✅ | 15 用例，见 `test/task-mode.test.js` |

## 5. 第三轮追加修复（残余 nit）

| 项 | 处置 |
|---|---|
| design `:49` 仍用行号指代改动前缺陷位置 | 改为符号描述（「改动前 `validateCreateArgs` 与 `validateUpdateArgs` 各自硬编码」） |
| 验收命令用裸 `grep`（本机无该命令） | 改为 `git grep -c -- lib/client.js` |
| `spec-delta` 增量 4 用了嵌套 blockquote（合并进常驻 spec 会变形） | 压平为同层引用并加「说明：」前缀 |
| R9（completed 任务显式传 `stage` 可改写历史 stage） | **不改**：改动前既有行为、与本模式无关；记于此以免被误当回归 |

## 6. 结论

**check 通过。**

- 全部 378 项测试中，除 2 个**改动前既有**且与本改动无关的 `install` 用例失败外，其余全绿；本任务新增 15 个用例全绿。
- PRD 10 条验收标准逐条满足；规范门禁（task-engine / web-ui）无违反项。
- review 第一轮 blocking（R1）已闭合，第二轮判定 passed；本轮把第二轮留下的 3 条 nit 一并处理，R9 明确记为「不改」。
