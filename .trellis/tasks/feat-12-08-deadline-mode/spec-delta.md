# Spec Delta — deadline 执行模式

status: approved   # 2026-12-08 design 阶段与 design.md 同批由用户批准（「批准，进实施」）；此行为归档前补记

> 目标文档：`.trellis/spec/trellis-workflow/task-engine/index.md`、`.trellis/spec/trellis-workflow/web-ui/index.md`
> 合并时机：归档时由 `dsh-trellis-sun-finish-work` 逐条机械合并；本文件不代表已合并。

## 增量 1 · 执行模式属于「轨道 × 模式」二维表，不是全局集合

**要写入的位置**：`## 任务执行引擎约定` 新增第 8 条。

**增量正文**：

> 8. **执行模式按轨道声明**：`task.json.work.mode`（同义字段 `execution_lane`）的允许取值由
>    「轨道 → 模式集合」单一表给出（`lib/task.js` `MODE_BY_TRACK` / `modesFor` / `modeError`）：
>    `feat`/`issue` = `quick | standard | deadline`；`refactor` = `standard | fastforward | deadline`。
>    **按轨道判定落在能读到 task.json 的那一层**：创建路径 `validateCreateArgs` 直接查表；
>    更新路径的 `validateUpdateArgs` 是**纯形态校验**（读不到 task.json），只校验
>    `mode ∈ ALL_MODES`（并集），真正的按轨道复核在 `updateTaskRecord` 读盘之后。
>    禁止在任一校验点写死全局白名单——历史缺陷：全局 `['quick','standard']` 使 `refactor` 文档声明的
>    `fastforward` 永远无法通过工具设置（issue-12-08-fastforward-allowlist）。错误文案由该表生成并注明轨道。

## 增量 2 · `deadline` 模式的定义与边界

**要写入的位置**：`## 任务执行引擎约定` 新增第 9 条。

**增量正文**：

> 9. **`deadline` 模式＝只砍规划门禁，不砍验收门禁**：面向紧急任务（俗称「先枪毙再调查」），
>    语义顺序为「先做 → 边做边提交迭代结果 → 最后测试与归档」。
>    - **授权靠起跑阶段，不靠新增分支**：`mode='deadline'` 创建的任务直接落在写码阶段
>      （feat `impl` / issue `fix` / refactor `apply`）并置 `status='in_progress'`，
>      由既有 `stagePhase()` → `phaseForTask()` 推出 `in_progress` 相位，
>      进而 `authorizationOf()` 返回 `authorized`、`trimToolsFor()` 返回 `null`。
>      **严禁**在 `phaseForTask()` / `authorizationOf()` 内加 `mode` 分支——那会绕过阶段建模（已知坑）。
>    - **规划产物事后补**：`prd.md` / `design.md` 由播种生成，实施中或收尾时补记；不新增产物文件名。
>    - **验收零降级**：`checkStepsCompletion`、`verification:'human'` 卡点、归档前 Git 清洁检查照旧；
>      不得以「任务紧急」为由跳过 check 或放宽步骤验证。
>    - **禁止混合态**：不允许 `mode='deadline'` 搭配规划型 stage（会被 status↔stage 耦合校验拒绝），
>      也**不允许**搭配显式 `status='planning'`（创建与更新两路都拒绝）——否则会产出「面包屑喊着先做、
>      `write`/`edit` 却被 `PLANNING_TRIM` 剔除」的反态任务。
>    - **已完成任务不得变更模式**：`status='completed'` 时 `mode` 只读，防止已完成任务被拉回写码态。
>      **同值重申不算变更**：`args.mode === 当前 work.mode` 必须放行；但放行时**不得**触发 deadline 的
>      `status='in_progress'` 默认与 stage 抬升，否则一个本来就已完成且已是 deadline 的任务会被静默
>      复活成 `in_progress`（review R1），或其展示用 stage 被改写成 `impl`（review R3）。
>    - **中途升格**：允许把进行中的普通任务 `mode` 改为 `deadline`，此时规划型 `stage` 自动抬到
>      该轨道的 `track.in_progress`，且必须在校验前生效（否则耦合校验误拒）；`status='completed'` 的任务除外。

## 增量 3 · 面包屑可按 mode 追加提示，但不得据此改相位

**要写入的位置**：`## 任务执行引擎约定` 第 4 条（规划期只读保护）末尾追加一句，或独立第 10 条。

**增量正文**：

> 10. **模式提示只进文本，不进判定**：`buildBreadcrumbMessage` 可接收可选的 `mode` 参数，
>     在 `mode='deadline'` 时于 header 追加 `· mode=deadline` 并在正文追加一行固定提示
>     （先做、收尾门禁未放松、规划产物事后补）。该参数**只影响注入文本**，
>     不得参与相位、授权、工具面裁剪的任何判断；`source` 对象不得为此新增字段（lossless JSON 约定）。
>     其他模式下输出必须与现状逐字一致，以免现有面包屑断言漂移。

## 增量 4 · web-ui：模式是可选的展示字段，只用中性描边角标

**要写入的位置**：`.trellis/spec/trellis-workflow/web-ui/index.md` 约定 12（看板聚合字段）之后。

**增量正文**：

> 13. **`work.mode` 的展示契约**：会话 chip 摘要（`lib/state.js` `taskSummaryOf`）与看板任务记录
>     （`lib/board.js` `readTask`）**可以**携带 `mode`，但必须遵守两条既有约定：
>     - 可选字段用 `null`、**禁止 `undefined`**（lossless-JSON，见本文件约定 2 与 12）；
>     - 非默认模式才渲染，非 deadline 时**不渲染任何节点**（不留空胶囊），避免布局抖动。
>     视觉上只允许**中性描边角标**（`TB.color.borderStrong` 描边 + `TB.color.textSecondary` 文字，
>     `TB.R.xs` 圆角、`TB.T.xs` 字号），**禁止**为模式引入彩色——颜色语义已被
>     `phaseDotColor` 占用（执行中 brand / 完成 successSoft），符合 v2「单强调色」原则。
>     新增模式文案必须两种 locale 各加一个 i18n 键（zh `modeDeadline: '紧急'` / en `'Deadline'`），
>     且键名随模式命名归一（`mode<CamelMode>`），便于后续模式扩展时机械补齐。
>     说明：「**可以**携带」是常驻 spec 的许可式措辞（不强制每个模式都上 UI）；本次 deadline 由于产品决策
>     明确要求人侧可见，渲染层必须落地——两者不冲突：规范的约束是「若展示，则遵守 null 与中性描边」。

## 不产生增量的部分（明确记录，避免下次重新论证）

| 文档 | 结论 | 理由 |
|---|---|---|
| `lib/artifact.js` 白名单 | **无增量** | 后补记录复用 `prd.md` / `design.md`，不新增 `deadline-note.md`（PRD 决策 D2） |
| `lib/state.js` / `lib/readonly.js` 判定函数 | **无增量** | deadline 不引入新相位、不引入新授权态；靠起跑阶段复用既有 `in_progress` / `authorized` |

## 核对要点（合并前自检）

- [x] 增量 1 的表述与 `lib/task.js` 实际表一致；
- [x] 增量 2 的边界都能在测试里找到对应用例（尤其「已完成任务不得变更模式」与「门禁零降级」）；
- [x] 增量 3 明确「只进文本」——这是防止后人用 mode 抄近路的关键措辞；
- [x] 增量 4 的「null 非 undefined」与「中性描边、禁止彩色」两条措辞与 web-ui 现有约定 2/12 及 v2 视觉语言完全对齐；
- [x] 两个「无增量」结论在合并时保留，否则下次改动会被重新论证一遍。

## 合并记录（2026-12-08）

| 增量 | 目标 | 结果 | 说明 |
|---|---|---|---|
| 1（执行模式按轨道声明） | `.trellis/spec/trellis-workflow/task-engine/index.md` | **applied** | 作为「任务执行引擎约定」第 8 条插入（约定 7 之后、`## 已知坑（防复发）` 之前） |
| 2（deadline 定义与边界） | 同上 | **applied** | 作为第 9 条插入；「禁止混合态」与「同值重申不算变更」两条边界按 review R2/R8/R1/R3 的实际实现写入 |
| 3（模式提示只进文本） | 同上 | **applied** | 作为第 10 条插入 |
| 4（mode 的展示契约） | `.trellis/spec/trellis-workflow/web-ui/index.md` | **applied（编号调整）** | 提案写的「约定 13」该编号已被占用；实际追加为**第 45 条**并新开一节 `## 执行模式的展示（feat-12-08-deadline-mode 沉淀）`。正文措辞未改动，仅编号与所在节按文件现状落位 |

**未改动目标的原则**：合并只做插入与编号落位，未顺手改写任何既有条目；两个「无增量」结论（`lib/artifact.js` 白名单、`lib/state.js` / `lib/readonly.js` 判定函数）保持原样记录在本文件，未写入目标文档。

**lesson 与 delta 的关系**：`dsh-trellis-sun-update-spec` 的复盘结论是「本次教训已全部被增量 2 的边界条目覆盖（混合态、同值重申、completed 只读），无需另建 spec 文件或另加章节」——因此没有额外的 lesson 写入，也未与增量冲突。
