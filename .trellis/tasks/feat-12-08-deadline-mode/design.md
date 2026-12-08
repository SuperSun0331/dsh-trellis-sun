# Feature Design — deadline 执行模式

> Active task: `.trellis/tasks/feat-12-08-deadline-mode`
> 关联 PRD：同目录 `prd.md`（决策 D1/D2/D3）　关联 Issue：[#5](https://github.com/supersun3757/dsh-trellis-sun/issues/5)

## 0. 结论摘要

**8 处代码改动 + 7 处文档同步，相位与授权逻辑零改动。**

deadline 的「创建即可写」不是靠新增授权分支实现的，而是靠**让任务起跑在写码阶段**（`impl`/`fix`/`apply`）——既有 `stagePhase()` 自然判定为 `in_progress`，`authorizationOf()` 自然返回 `authorized`，`trimToolsFor()` 自然返回 `null`。整条链路一行不改。

## 1. 需求 → 落点映射

| # | 需求（PRD 验收项） | 落点 | 改动性质 |
|---|---|---|---|
| A | 模式可选且按轨道校验 | `lib/task.js` `validateCreateArgs` / `validateUpdateArgs` | 替换硬编码白名单为查表 |
| B | feat 创建即 `stage=impl`、`status=in_progress` | `lib/task.js` `validateCreateArgs` | `mode==='deadline'` 且未显式给 status 时默认 `in_progress`；stage 由既有 `fallbackStage()` 推导 |
| C | issue→`fix`、refactor→`apply` | 同上（`fallbackStage` 已按轨道返回 `track.in_progress`） | 零额外代码 |
| D | 进行中任务可中途升格 | `lib/task.js` `validateUpdateArgs` + `updateTaskRecord` | 补默认 status，并把规划型 stage 抬到 `track.in_progress` |
| E | 模型侧可观测（面包屑） | `lib/breadcrumb.js` `buildBreadcrumbMessage` + `lib/index.js` pre-step | 新增可选 `mode` 参数 |
| F | 工具描述文案 | `lib/index.js:506` `:713` | 字符串 |
| G | 文档同步 | 4 个 SKILL + `work-types.md` + 2 个 README | 文本 |
| H | Web 徽标显示 deadline | `lib/state.js` `taskSummaryOf`、`lib/board.js` `readTask`、`lib/client.js` i18n + chip + 详情头 | 数据字段（null 非 undefined）+ 中性描边角标，见 §7 |

## 2. 常量与单一真源

`lib/task.js` 新增（导出以便测试与后续复用）：

```js
/** Per-track execution modes. Single source of truth: create AND update both look here. */
export const MODE_BY_TRACK = {
  feat: ['quick', 'standard', 'deadline'],
  issue: ['quick', 'standard', 'deadline'],
  refactor: ['standard', 'fastforward', 'deadline'],
}

export function modesFor(workType) {
  return MODE_BY_TRACK[workType] || ['standard']
}
```

错误文案由同一表生成，避免两处各写一份：

```js
// lib/task.js — modeError(workType, mode)
return `mode 必须是 ${modesFor(workType).join(' | ')}（轨道 ${workType}；当前：${mode}）`
```

**为什么不是全局白名单**：`fastforward` 本就走不通（改动前 `validateCreateArgs` 与 `validateUpdateArgs` 各自硬编码只认 quick/standard），说明「全局集合」这个模型本身就是错的——每加一种模式都得污染其余轨道。查表后 `refactor` 的 `fastforward` 同时修复。

## 3. 相位与授权：为什么零改动

链路（已在代码中验证）：

```
work.stage='impl' → stagePhase('feat','impl') → 'in_progress'
                  → phaseForTask() → 'in_progress'
                  → authorizationOf('in_progress') → 'authorized'
                  → trimToolsFor('authorized') → null（不裁剪）
                  → readonlyInstructionFor('authorized') → null（不注入只读指令）
```

四处判定全部由 `stage` 派生，无一读取 `mode`。**因此本设计不修改** `lib/state.js`、`lib/readonly.js` 的判定函数。

硬约束（spec 已知坑，`task-engine/index.md`「status 与 work.stage 必须强耦合」）：**禁止**在 `phaseForTask()` / `authorizationOf()` 里加 `if (mode === 'deadline')` 分支。若将来有人这么改，`deadline` 就绕过了阶段建模本身。

## 4. 创建路径

`validateCreateArgs`（`lib/task.js:437`）：

```js
const mode = typeof args.mode === 'string' && args.mode ? args.mode : 'standard'
if (!modesFor(workType).includes(mode)) return { ok: false, error: modeError(workType, mode) }

// deadline 起跑即写码段：未显式给 status 时默认 in_progress。
// 显式给 planning 与 deadline 互斥（spec-delta 增量 2「禁止混合态」）→ 直接拒绝，
// 否则会产出「面包屑喊着先做、write/edit 却被 PLANNING_TRIM 剔除」的反态任务。
const status = typeof args.status === 'string' && args.status
  ? args.status
  : (mode === 'deadline' ? 'in_progress' : 'planning')
if (mode === 'deadline' && status === 'planning') {
  return { ok: false, error: 'mode=deadline 不能与 status=planning 组合：…' }
}
```

之后既有逻辑自动收尾：

- `effectiveStage = stage || fallbackStage(workType, status)` → feat `impl` / issue `fix` / refactor `apply`；
- 第 465 行的 status↔stage 耦合校验：`impl` 属写码段 → 放行；
- `buildTaskJson` 把 `mode` 同步写进 `work.mode` 与 `work.execution_lane`（现有代码）。

**边界（有意不放行）**：显式传 `mode='deadline', stage='design'` 会被第 465 行拒绝（规划型阶段 + `status=in_progress`）。错误文案已提示「请以写码阶段创建」。不做特殊放行——否则等于允许「贴着规划阶段名的写码态」，正是 spec 要防的形态。

## 5. 更新路径

两处，职责分明：`validateUpdateArgs` 只做**纯形态校验**（它读不到 task.json，因此不知道轨道），
轨道相关的一切判定都在 `updateTaskRecord`（读盘之后）。

**5.1 `validateUpdateArgs`（`lib/task.js`）**

- 只校验 `mode ∈ ALL_MODES`（全部轨道取值的并集），错误文案列出并集；
- **不**做按轨道判定、**不**做 completed 锁、**不**改 `status`——这三件事都需要 task.json，本函数是纯形态校验，看不到它。

**5.2 `updateTaskRecord`（`lib/task.js`）—— 轨道判定与升格都在这里**

按代码顺序（顺序敏感）：

1. **按轨道校验**：`if (!modesFor(workType).includes(args.mode)) return modeError(workType, args.mode)`；
2. **completed 锁**：当前 `taskJson.status === 'completed'` 且 `args.mode !== 当前 work.mode` → 拒绝，
   文案「已完成任务的 mode 只读：请先把 status 改回 in_progress，再变更执行模式」。
   **注意**：同值重申（`args.mode === 当前 mode`）不算变更，必须放行——但放行时**不得**触发下一条的 status 默认，
   否则一个已完成且本来就是 deadline 的任务会被静默拉回 `in_progress`（review R1）；
3. **混合态拒绝**：`args.mode === 'deadline' && args.status === 'planning'` → 拒绝；
4. **status 默认**：`args.mode === 'deadline' && args.status === undefined && taskJson.status !== 'completed'`
   → `args = { ...args, status: 'in_progress' }`；
5. **stage 抬升**：`args.mode === 'deadline' && args.stage === undefined && mergedStatus !== 'completed'`
   且合并后的 stage 属规划期 → `mergedStage = TRACKS[workType].in_progress`，并把同一个值回写进 `args.stage`；
6. 之后才进入既有的 merged status↔stage 耦合校验（`if (mergedStatus === 'in_progress' && stagePhase(...) === 'planning')`），
   再落盘 `work.mode` / `work.execution_lane` / `work.stage`。

**为什么 5、6 的顺序不能颠倒**：耦合校验在「任务原在 `stage=prd`、本次只改 mode」时会误拒
（规划型 stage + 新 status `in_progress`）。抬升必须发生在校验之前，且回写 `args.stage`，
否则校验放行了、写盘那里仍然用旧 stage。

**为什么 completed 任务不抬升 stage**：已完成任务的 stage 是**展示用历史**，把它改写成 `impl`
等于声称「做过实现」，而它可能从未进入过写码段（review R3）。

## 6. 面包屑（模型侧可观测）

`buildBreadcrumbMessage`（`lib/breadcrumb.js:215`）新增可选参数 `mode`：

- header 追加：`[trellis/in_progress] Workflow state (…) · mode=deadline`；
- body 尾部追加固定中文一行（与现有中文指令段风格一致）：

  > `⏱ deadline 模式：先做，边做边提交迭代结果；收尾的 check 与归档门禁未放松，规划产物事后补进 prd.md / design.md。`

- 只在 `mode === 'deadline'` 时追加，其余模式输出与现状逐字一致（保证现有面包屑测试不受影响）。
- `source` 对象**不新增字段**（`typeof` 可选字段的条件展开约定见 `issue-09-05-breadcrumb-undefined`），模式只出现在文本里。

调用方 `lib/index.js:1513` 已有 `st.task`，传 `mode: st.task?.work?.mode`（取值失败即 undefined → 不追加）。

**去重缓存**：`practicesInjectedCache` 的 key 是 `workType:stage:blocked`，与 mode 无关；面包屑本身每轮重新生成、仅在 `source.kind` 已出现时跳过整条。因此**不需要**改缓存 key。

## 7. Web 徽标（已确认要做）

现状（按符号定位，避免行号漂移）：会话 chip 的 body 片段渲染「阶段 · 标题」（`lib/client.js` 内 `TaskChip` 的 `summary.stage` 分支）；看板详情头在 `KanbanDetails`（渲染 `taskTypeLabel(...) + ' · ' + phaseLabel`）；看板行渲染 `TypeBadge` + 阶段名。这些位置都**不读 mode**；`lib/board.js` `readTask` 与 `lib/state.js` `taskSummaryOf` 的返回对象也**不携带 mode**。因此要显示 deadline，需同时打通「数据字段」与「渲染」。

### 7.1 数据层（两处，遵循 lossless-JSON 约定：可选字段用 `null`，禁止 `undefined`）

- `lib/state.js` `taskSummaryOf`：返回值增加 `mode: (task.work && typeof task.work.mode === 'string') ? task.work.mode : null`；JSDoc 的返回类型同步补 `mode?: string|null`。
- `lib/board.js` `readTask`：返回值增加 `mode`，取 `parsed.work.mode` 的字符串归一化，缺失为 `null`。

### 7.2 渲染层（`lib/client.js`，四处）

- **i18n**：两种 locale 各加一个键，zh `modeDeadline: '紧急'`、en `modeDeadline: 'Deadline'`（插在 `phaseCompleted` 之后，保持现有分组顺序）。
- **会话 chip**：`TaskChip` 的 body 片段在阶段名之后插入 `<ModeBadge>`。
- **看板详情头**：`KanbanDetails` 头部的「类型 · 阶段」行插入 `<ModeBadge>`（review R4 修正了原先把它错标为浮层当前任务卡的说法）。
- **看板行**：行内阶段名之后插入 `<ModeBadge>`。
- 浮层当前任务卡（`taskTypeLabel · stageDisplayName · mode` 的只读行）把 `modeDeadline` 并进同一行文本。

### 7.3 视觉处方（受 web-ui 规范约束）

看板 v2 只允许**单强调色 + 中性描边徽标**（`web-ui/index.md` 视觉语言 v2：`borderStrong` 描边 + `textSecondary` 文字，**禁止彩色**，**不渲染空胶囊**）。故角标为：

```
display:inline-flex; align-items:center;
padding:0 6px; height:16px; border-radius:TB.R.xs;
border:1px solid TB.color.borderStrong; color:TB.color.textSecondary;
font-size:TB.T.xs; font-weight:600;
```

非 deadline 模式**不渲染任何节点**（`null`），避免空胶囊与布局抖动。

### 7.4 为什么不是「chip 整体改色」

彩色会违反 v2 的单强调色原则；且 `phaseDotColor` 已占用颜色语义（执行中=brand、完成=successSoft）。紧急程度用「中性角标 + 文案」表达，语义与视觉都不越界。

### 7.5 测试影响

现有 `test/` 中**没有**对 i18n 键或 chip 渲染的断言（已全量检索 `phaseInProgress` / `workTypeFeat` / `taskSummaryOf`，无命中），故 UI 改动不牵动既有用例。新增的**自动化**断言只落在数据层：`taskSummaryOf` 与 `readTask` 的 `mode` 字段为 `null`（缺省）或 `'deadline'`（设定），且**永不为 `undefined`**。

渲染层不做浏览器实测，改用两条**可 grep 判定**的机械检查（见 prd 验收第 7 条）：
`grep -c "ModeBadge" lib/client.js` ≥ 4（定义 + 3 处渲染），且 `modeDeadline` 在 zh/en 两份 i18n 各出现 1 次。

## 8. 测试计划

新增 `test/task-mode.test.js`（沿用现有 `node:test` + `assert` 风格，参考 `test/index.test.js:504` 的 `validateUpdateArgs` 用例形态）：

| 用例 | 断言 |
|---|---|
| 三轨道 × 全取值矩阵 | feat/issue 接受 quick/standard/deadline，拒绝 fastforward；refactor 接受 standard/fastforward/deadline，拒绝 quick；错误文案含轨道允许集 |
| deadline 创建（feat） | `status='in_progress'`、`work.stage='impl'`、`work.mode='deadline'`、`execution_lane='deadline'` |
| deadline 创建（issue / refactor） | stage 分别为 `fix` / `apply` |
| deadline + 显式规划型 stage | 被 `validateCreateArgs` 的 status↔stage 耦合校验拒绝 |
| 中途升格 | 原 `planning/prd` 任务 `update({mode:'deadline'})` → `status=in_progress`、`work.stage='impl'` |
| 已完成任务改 mode | 被拒（completed 锁） |
| 已完成任务同值重申 mode（R1/R3 回归） | `ok:true` 但 `status` 仍为 `completed`、`work.stage` 不被抬升 |
| deadline + 显式 `status=planning`（R2） | 创建与更新两路都被拒，且磁盘内容不变 |
| 门禁回归 | deadline 任务 `steps` 含 pending 时 `update({status:'completed'})` 返回 `[trellis/steps_incomplete]`；含 `verification:'human'` 未签时返回 `[trellis/steps_unverified]` |
| 面包屑 | `buildBreadcrumbMessage({mode:'deadline',…})` 文本含 `mode=deadline` 与提示行；`mode` 缺省时与现状逐字一致 |
| 摘要字段（Web 数据层） | `taskSummaryOf` / `readTask` 的 `mode` 缺省为 `null`、deadline 时为 `'deadline'`，且**永不为 `undefined`**（lossless JSON） |

现有测试的回归口径：`test/index.test.js` 与 `test/skill-contract.test.js` 必须全绿（skill-contract 钉住产物白名单与模板对应，本设计不改产物名，故应无影响）。

## 9. 影响面（codebase-memory 图查询证据）

- `phaseForTask` 入边 6 条：`lib.board.buildBoard`、`lib.board.readTask`、`lib.execute`、`refreshSessionSummary`、`resolveProjectState`、`apply` —— **全部不改**，它们吃的是阶段派生结果，deadline 只是让 stage 落在写码段。
- `validateCreateArgs` 入边 1 条：`lib.execute`（工具处理器）—— 签名不变，仅内部判定替换。
- 图查询披露：`phaseForTask` 的消费方含看板与摘要两处展示路径，故「不改 board」这个决定是**有依据的**，不是遗漏。

## 10. Non-goals 与回滚

**Non-goals**

- 不新增 `work.type` 轨道、不新增 `status`、不新增产物文件名；
- 不做「deadline 自动降级/超时」；
- 不允许 `mode='deadline'` 配规划型 stage 或 `status=planning`（不做「带只读窗的 deadline」这种混合态，见 §5.2 第 3 条）；
- 不改 Web UI **布局结构**（新增节点仅限既有槽位内的一枚中性角标，见 §7）。

**回滚**：`mode` 只是 `task.json` 的字符串字段，读取路径不校验取值，旧版本插件读到 `deadline` 不会崩，只会当成未知 lane、按 `stage` 正常推进。因此回滚只需 revert 代码提交；已产生的 deadline 任务无需迁移。

## 决策确认（2026-12-08 用户决议）

> 记法说明：本表用 **Q** 前缀，避免与 `review.md` 的发现编号 **R** 撞车。

| # | 议题 | 决议 |
|---|---|---|
| Q1 | Web 徽标做不做 | **做**：按 §7 打通「数据字段 + 中性描边角标」，遵循 v2 视觉约束（无彩色、无空胶囊） |
| Q2 | 已完成任务能否变更 mode | **禁止**：`status='completed'` 时 mode 只读（§5.2 第 2 条） |

## 评审修复记录（review.md 第一轮）

| 发现 | 处置 |
|---|---|
| **R1（blocking）** 已完成且本来就是 deadline 的任务，同值重申 mode 会把 `status` 静默改回 `in_progress` | 已修：status 默认加 `taskJson.status !== 'completed'` 守卫；新增回归用例「re-asserting an ALREADY-deadline mode」 |
| R2 `mode=deadline` + 显式 `status=planning` 被接受，形成「面包屑说先做、工具面只读」的反态 | 已修：创建与更新两路都拒绝该组合，文案「不能与 status=planning 组合」；新增用例「deadline and planning can never be combined」 |
| R3 抬升分支把已完成任务的 stage 改写成 `impl`；显式 `status=planning` 产生 `planning/impl` 反态 | 已修：抬升条件加 `mergedStatus !== 'completed'`；`planning` 组合由 R2 的拒绝挡住 |
| R4 徽标只落在会话 chip 与浮层卡片，真正的看板详情头与看板行未渲染 | 已修：`KanbanDetails` 头部与看板行各加一处 `ModeBadge` |
| R5 四处模式表遗留（feat skill description、work-types 路由表、feat/design 模板注释、start skill 的 status 说明） | 已修，并同步 `.trellis/templates/` 的项目级副本与 `refactor-design.md` 注释 |
| S1-1 / S1-2 / S1-3 / S1-4 / S1-5 / S2-1 / S3-1 / S4-1 | 已修：错误文案与 `modeError` 对齐；§5 按「纯形态校验 vs 轨道判定」重写；§7 改用符号定位并纠正对象；行号引用改为符号；删掉自相矛盾的「？」；验收标准改为可 grep 判定；Non-goals 不再声称「不改 Web UI」 |
