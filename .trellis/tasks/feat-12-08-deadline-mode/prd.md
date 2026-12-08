# Feature PRD — deadline 执行模式

> 关联：GitHub Issue [#5](https://github.com/supersun3757/dsh-trellis-sun/issues/5)（本 PRD 为实现侧细化）
> 任务：`feat-12-08-deadline-mode`　轨道：feat　模式：standard

## 背景

Trellis 现有三种执行模式（`work.mode` / `work.execution_lane`）：`quick`（feat/issue）、`standard`（三轨道通用默认）、`fastforward`（refactor）。三者共同的前提是**先规划再写码**——即便最轻的 `quick` 也被要求「最小 prd + 验收标准」后才允许 `status=in_progress`。

紧急场景下这个前提会直接卡住工作：规划门禁使 `write`/`edit` 在规划期被剔除（`lib/readonly.js` 的 `PLANNING_TRIM`），而紧急任务的正确做法常常是**先止血、再复盘**——即俗称「先枪毙再调查」。

因此需要第四种模式 `deadline`：**只砍规划门禁，不砍验收门禁**。

## 范围

### In Scope

1. **新增执行模式 `deadline`**，三轨道（feat / issue / refactor）均可用。
2. **创建即可写**：以任务落点阶段起跑并置 `status=in_progress` —— feat→`impl`，issue→`fix`，refactor→`apply`；由既有 `stagePhase()`（`lib/state.js:66`）自然判定为 `in_progress` 相位，从而合法打开写权限。
3. **规划产物后补**：`prd.md` / `design.md` 由播种生成、实施中或收尾时补记（记录「做了什么、为什么急、放弃了什么、遗留什么」），**不新增产物类型**、不改 `ALLOWED_ARTIFACTS`。
4. **模式白名单分轨道校验**：`lib/task.js:447` 与 `:764` 的全局 `['quick','standard']` 硬编码改为按 `workType` 分轨道判定，顺带修复 `refactor` 的 `fastforward` 无法设置的历史缺陷。
5. **模式可观测**：面包屑提示、`task.json.work.mode`、Web 徽标均能读出当前为 deadline。
6. **文档同步**：`skills/_templates/work-types.md`、feat / start / issue / refactor 技能的模式表、`README.md` / `README_EN.md`、`task_create` / `task_update` 的工具 description。

### Out of Scope

- **不放松任何验收门禁**：`checkStepsCompletion`、`verification: 'human'` 卡点、归档前 Git 清洁检查、`dsh-trellis-sun-check` 全部照旧。
- **不新增轨道或 status**：不引入 `meta` 之类的第四种 `work.type`，`deadline` 只是模式不是轨道。
- **不新增产物模板**：不为 deadline 造 `deadline-note.md` 一类的新文件名（会牵动 `ALLOWED_ARTIFACTS` 白名单、`skills/_templates/<type>/` 模板播种与 `test/skill-contract.test.js` 的双向钉合，收益不足）。
- **不改 Web UI 布局**：允许在既有槽位内新增一个**中性描边角标**（会话 chip、看板详情头），不新增面板、不改列结构、不为模式引入彩色（视觉语言 v2 单强调色原则）。
- **不做自动化超时/降级**：deadline 不因为时间流逝自动改状态。

## 验收标准

- [ ] `dsh_trellis_sun_task_create({ workType: 'feat', mode: 'deadline' })` 产出 `task.json`：`status=in_progress`、`work.stage='impl'`、`work.mode='deadline'`、`work.execution_lane='deadline'`，且返回 `phase='in_progress'`。
- [ ] 同一调用下 `write` / `edit` 不被 `PLANNING_TRIM` 剔除（以 `restrictDenyFor()` 的返回值为断言对象）。
- [ ] issue 轨道 `deadline` → `stage='fix'`；refactor 轨道 `deadline` → `stage='apply'`。
- [ ] `dsh_trellis_sun_task_update({ mode: 'deadline' })` 能把既有 planning 任务切到 deadline 并同步 `execution_lane`。
- [ ] 分轨道白名单：feat/issue 接受 `quick | standard | deadline`；refactor 接受 `standard | fastforward | deadline`；越轨道取值返回错误，错误文案指明该轨道允许的模式。
- [ ] 门禁回归：deadline 任务在 `steps` 未全部 `completed` 或验证未通过时，`status=completed` 与归档仍被拒绝（`[trellis/steps_incomplete]` / `[trellis/steps_unverified]`）。
- [ ] 面包屑在 `mode='deadline'` 时 header 含 `mode=deadline` 且正文含「check 与归档门禁未放松」提示行；`mode` 缺省时输出与改动前**逐字一致**。
- [ ] Web 可见性（可机械判定，不做浏览器实测）：`git grep -c "ModeBadge" -- lib/client.js` = 4（1 处定义 + 会话 chip / 看板详情头 / 看板行渲染），且 `git grep -c "modeDeadline" -- lib/client.js` = 4（zh/en 各 1 个键定义 + 各 1 处取用）；非 deadline 任务不渲染该节点。
- [ ] 单元测试覆盖：三轨道创建、模式切换、混合态拒绝、相位推导、工具面裁剪、门禁拒绝、completed 锁与 R1/R3 回归。

## 约束与风险

- **相位推导不得加旁路**：`.trellis/spec/trellis-workflow/task-engine/index.md` 已知坑明令「禁止新增只看 status 不看 stage 的相位/授权/分列逻辑」。deadline 必须靠**起跑 stage 本身就落在写码段**来满足授权，而不是在 `phaseForTask()` 里加 `if (mode === 'deadline') return 'in_progress'`。
- **`status` 与 `work.stage` 的强耦合校验不能被绕过**：`task.js` 拒绝「规划型阶段 + `status=in_progress`」，起跑阶段必须与 `status` 自洽（impl/fix/apply 都是写码段，自洽）。
- **风险：deadline 被滥用为跳过验收的万能钥匙**。缓解：收尾门禁零降级；面包屑明示「验收门禁未放松」；`review.md` / `fix-note.md` / `apply-notes.md` 仍为归档前必需件。
- **风险：白名单改为分轨道后放宽了非法写入面**。缓解：以「轨道 → 允许集合」单一表驱动创建与更新两处，禁止两处各写一份判断；测试对每轨道枚举全部取值。
- **风险：后补记录形同虚设**。缓解：面包屑在 deadline 任务收尾前提示补记；归档工具无需额外改动。

## 相关代码/文档

| 位置 | 关系 |
|---|---|
| `lib/task.js` `validateCreateArgs` / `validateUpdateArgs` / `updateTaskRecord` / `buildTaskJson` | 模式白名单（`MODE_BY_TRACK`）、`execution_lane` 同步、`status`/`stage` 强耦合校验（基线 `:905`）、deadline 升格与 completed 锁 |
| `lib/state.js:66-99` | `stagePhase` / `phaseForTask` 相位推导 |
| `lib/readonly.js:53` | `PLANNING_TRIM` 工具面裁剪 |
| `lib/breadcrumb.js` / `lib/state.js:101` | 面包屑回退文案 |
| `lib/index.js:506` `:713` | 工具 schema 的 mode 描述 |
| `skills/_templates/work-types.md:114` `:149` | 模式定义与 fastforward 说明 |
| `skills/dsh-trellis-sun-{feat,issue,refactor,start}/SKILL.md` | 各轨道模式表 |
| `.trellis/spec/trellis-workflow/task-engine/index.md` | 约定 4、已知坑（相位必须吃 stage） |
| `test/` | 现有 task / state / readonly 相关用例 |

## 决策记录（2026-12-08 用户确认）

| # | 问题 | 决策 | 理由 |
|---|---|---|---|
| D1 | 三轨道全支持还是只跟 feat/issue | **三轨道全支持** | 三轨道同构，落点阶段（impl/fix/apply）各自已存在，不增加实现成本 |
| D2 | 后补记录写进哪里 | **复用 `prd.md` / `design.md`** | YAGNI：新增 `deadline-note.md` 要连带改白名单、播种模板、工具描述与 skill-contract 双向钉合测试，收益不足 |
| D3 | 是否允许把进行中的普通任务中途升格为 deadline | **允许** | 突击场景常在任务开跑后才发现要升级处理方式；`task_update` 已支持改 mode |
| D4 | Web 徽标是否显示 deadline | **显示** | 紧急程度必须在人侧一眼可见；限定为既有槽位内的中性描边角标，不引彩色、不改布局 |
| D5 | 已完成任务能否再变更模式 | **禁止** | 否则 `task_update` 可把 `completed` 任务拉回写码态，绕开归档前的 Git 清洁检查 |
