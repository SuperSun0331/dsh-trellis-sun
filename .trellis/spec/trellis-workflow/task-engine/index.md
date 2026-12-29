# dsh-trellis-sun / task-engine — 质量检查与约定

> 本文件由 `feat` 任务 `feat-09-05-native-steps-guard`（原生执行步骤、验证门禁与规划期产物写入保护）沉淀。
> 证据：任务规划产物（prd/design/design-review/implement/review）与本包 `lib/` 源码（task.js / artifact.js / breadcrumb.js / index.js）。
> 补充：`issue-09-05-breadcrumb-undefined` 沉淀"注入消息 source 不得含 undefined"反模式（见已知坑 3）；
> `feat-09-06-unified-steps-engine` 沉淀步骤 5 态状态机、多主体验证门禁与废弃模板自愈修剪（见约定 1/2/6 与白名单兼容条款）。

## 任务执行引擎约定

1. **执行步骤清单用 `steps`，不用外来术语**：`task.json` 的步骤分解统一为
   `steps: TaskStep[]`（`id/title/spec/acceptance/status/verification/verify/verified/verifiedBy/verificationNotes/blockedReason`）。
   不引入 `subtask`/`needsVerification`/`L1/L2`/`RedTeam` 等旁路词表——单一原生词表；
   也不保留 `checklist.yaml` / `implement.md` 平行清单（feat-09-06 收编：验证计划与风险/回滚归
   `design.md`，执行推进 100% 走 `steps`；旧项目残留模板由 `ensureProjectSkills` 每轮自动修剪）。
   向下兼容（无 `steps` 的旧任务仍按原有阶段推进）。
2. **步骤 5 态状态机与多主体验证（先验证后完结，先校验后写盘）**：
   - **状态机**：`pending` → `in_progress` → `verifying` → `completed`（可中途 `blocked`，
     `blocked` 必须携带 `blockedReason`）；`verifying` 是"代码写完、等待验证"的显式缓冲态；
   - **验证主体**：`verification: 'none' | 'ai' | 'human'`（`verify: true` 是 `'ai'` 的遗留别名）；
     `'ai'` = 模型/自动化验证，`'human'` = 人工验收卡点；
   - **步骤验证门禁**：`applyStepUpdate` 只在验证条件已持久化时放行 `status: 'completed'`——
     `'ai'` 要求 `current.verified === true`；`'human'` 要求 `current.verified === true &&
     current.verifiedBy === 'human'`（模型自证自签被物理拒绝；人工签收写入前还必须经官方用户问答审批取得用户同意，见文末“人工验收签收”节），强制**两阶段提交**；
   - **任务完结门禁**：`updateTaskRecord` 置 `status: 'completed'` 与 `archiveTaskRecord`
     归档前都必须过 `checkStepsCompletion`——任一步骤处于 `blocked`（`[trellis/steps_blocked]`）、
     `status !== 'completed'`（`[trellis/steps_incomplete]`）或验证未通过
     （`[trellis/steps_unverified]`，含 `'human'` 未确认）均拒绝；
   - 布尔字段必须严格类型校验（`typeof === 'boolean'`），`Boolean()` 会把字符串 `"false"`
     强制转成 `true`，是历史旁路点。
3. **产物写入走专属受控工具 `dsh_trellis_sun_artifact_update`**：
   - 只允许写入当前任务目录 `.trellis/tasks/<slug>/` 下的标准交付文档（全工种白名单，见
     `lib/artifact.js` `ALLOWED_ARTIFACTS`），禁止触碰项目源码；
   - **白名单分两档，机器可核对**：`CURRENT_ARTIFACTS`（10 个，当前流程真实产出，每个都在
     `skills/_templates/<type>/` 有同名模板）+ `LEGACY_ARTIFACTS`（`implement.md` / `checklist.yaml` /
     `check.md` / `design-review.md`，已无流程、无模板），二者并集即沙箱放行的 `ALLOWED_ARTIFACTS`。
     工具描述只把 `CURRENT_ARTIFACTS` 列为目标，历史名标为「仅更新老任务」——否则模型会照着白名单
     往新任务写一个必然被剪除的名字，写进去也等于没写；
   - **废弃名必须继续可写（兼容历史任务）**：`implement.md` / `checklist.yaml` 虽已从模板体系
     废弃并被自愈修剪，但**必须继续留在 `ALLOWED_ARTIFACTS`**——历史任务的读/归档仍按这些名字访问，
     移除条目会破坏存量任务产物（feat-09-06 边界条款：绝不触碰 `tasks/` 历史产物；清理模板时严禁连带移除）；
     `test/skill-contract.test.js` 双向钉住：当前档必须有模板、历史档必须无模板且仍在放行清单里；
   - **slug 必须做穿越校验**：`SLUG_CHARSET` 之外还要 `path.relative(tasksDir, taskDir) === safeSlug`
     强制 slug 是 `tasks/` 的直接子段（拒绝 `.`、`..`、含分隔符）——仅靠文件名字符集校验
     会放过 `..`（点号在合法字符集内）。
4. **规划期只读保护（`enforceReadonlyPlanning`）＝授权状态机 + 阶段感知相位**（issue-09-06 重述）：
   - **相位必须由细粒度 `work.stage` 派生（`lib/state.js` `stagePhase`/`phaseForTask`），不能只看 `status`**。
     status↔stage 耦合（`skills/_templates/work-types.md`）：planning ↔ feat prd/design/design-review；
     issue report/analyze；refactor scan/design；in_progress ↔ feat impl/review/check；issue fix/fix-note；
     refactor apply。`completed` 状态恒胜（展示终态）。未知/遗留 stage 回退到基于 status 的粗粒度相位。
  - 三态授权（`lib/readonly.js` `authorizationOf`）：`undecided`（无任务且未跳过）→
    仅裁剪 `write`/`edit`/`apply_patch` + 任务写工具（`dsh_trellis_sun_task_update` / `dsh_trellis_sun_artifact_update` /
     `dsh_trellis_sun_task_archive` / `dsh_trellis_sun_ui_update`），`dsh_trellis_sun_state` / `dsh_trellis_sun_task_create` /
    `dsh_trellis_sun_task_bind` / `dsh_trellis_sun_task_unbind` / `dsh_trellis_sun_task_skip` 与其余工具（含其他插件工具）保留；`planning`（规划型阶段）→
    仅裁剪 `write`/`edit`/`apply_patch` + 任务生命周期工具（`dsh_trellis_sun_task_create` / `dsh_trellis_sun_task_bind` / `dsh_trellis_sun_task_unbind` /
    `dsh_trellis_sun_task_skip` / `dsh_trellis_sun_task_archive` / `dsh_trellis_sun_ui_update`），`dsh_trellis_sun_state` / `dsh_trellis_sun_task_update` /
     `dsh_trellis_sun_artifact_update` 与其余工具保留；`authorized`（写码阶段 / completed / 已跳过）→
     完整工具面（不裁剪）。裁剪是 **denylist**（只移除指定工具），不是 allowlist——
     其他插件注册的工具（web_search、generate_image、subagent、skill 等）绝不能被连带裁剪
     （issue-09-07-trim-tools-denylist）。经 `system-prompt/assemble` 按会话 cwd 命中 allowlist
     后物理裁剪工具 Schema。
   - **写路径必须拒绝状态漂移**：`dsh_trellis_sun_task_create` / `dsh_trellis_sun_task_update` 校验合并后的
     status↔stage，拒绝「规划型阶段 + `status=in_progress`」（`lib/task.js`），保证只读窗口不被
     模型纪律失误打开；`write`/`edit` 从规划期工具面剔除，但 `dsh_trellis_sun_artifact_update` 必须保留
     为唯一写通道，否则规划期"想写方案却无工具"会死锁。
   - **只读语义双通道：工具面裁剪 + 显式指令文本注入**（feat-09-07-inject-readonly-prompt）：
     除了 denylist 裁剪，`system-prompt/assemble` 处理器在 `undecided`/`planning` 时还会向
     sections 追加 `trellis:readonly` 指令段（`lib/readonly.js` `appendReadonlyInstruction` +
     `readonlyInstructionFor`），让模型在提示词文本里明确读到"当前只读、方案获批前禁止改码"，
     而不只是面对裁剪后的工具面。注入条件与裁剪条件一致（`enforceReadonlyPlanning=true` +
     命中 allowlist + `undecided`/`planning`）；`authorized` 时三函数均返回 null、装配结果与
     现状一致——但 `trellis:spec-index` 段与授权无关、任何相位都可能存在（见约定 7）。`trellis:readonly` 是**预留 section 名**：追加前先过滤同名段保证至多一份，
     满足 harness invariant（name 非空唯一 + 字符串 text）。指令文本为中文硬编码（PRD 决策，
     无 i18n；无 workflow.md 的项目会出现英文默认面包屑 + 唯一中文指令段的混排，属有意为之）。
   - Web 看板/徽标同样消费解析后的 `phase`（`lib/board.js` 记录携带 `phase` 字段），不直接按裸
     `status` 分列/标色。
5. **当前步骤高信噪比注入**：`impl`/`in_progress` 阶段经 `agent/pre-step` 注入当前活跃步骤
   （`findActiveStep` + `formatStepPrompt`），并用**内存级** `stepInjectedCache`（`Map<sessionId, key>`，
   key = `stepId:status:verified`）防刷屏——同一步骤未变化时降级为 `formatStepReminder` 单行提示；
   **禁止在 pre-step 内写盘**；`session/disposed` 时清理该缓存。
   `findActiveStep` 优先级：`blocked` > `in_progress` > `verifying` > `pending`（阻塞最先暴露）；
   `formatStepPrompt` 分级渲染：`blocked`（阻塞原因）、`verifying + human`（👤 人工验收等待卡点，
   严禁模型擅自推进）、`verifying + ai`（执行 design.md 验证命令并记录证据）。
6. **技能由内置 provider 提供 + 废弃模板/旧副本自愈清理**：`apply()` 经
   `registerBundledSkillProvider` 调 `ctx.skills.registerProvider` 注册 16 个
   `dsh-trellis-sun-*` 技能（`source: 'bundled'`、`rank: 600`、`resourceBase` 指向包内
   `skills/`），`list` 只读 frontmatter、`get` 按需读正文；**正常轮次不得写项目
   `.agents/skills/`**。pre-step 的 `migrateProjectSkillCopies` 仅在存在
   `.agents/skills/.trellis-version` 标记时删除旧版复制的官方技能目录、`_templates/` 与
   marker（自定义技能保留）；无标记不动任何内容。另每轮清理项目级残留废弃模板
   （`DEPRECATED_PROJECT_TEMPLATES`：`.agents/skills/_templates/` 与 `.trellis/templates/`
   下的 `feat/implement.md`、`refactor/checklist.yaml`）——仅硬编码相对路径、
   `assertPolicyAllowsWrite` 沙箱 fail-closed、**绝不触碰 `tasks/` 下任何历史产物**；
   迁移/修剪失败静默跳过，不影响面包屑注入。旧 `--reseed` 兼容为旧副本清理入口（不再复制）。

7. **工程规范索引（`trellis:spec-index`）＝ 免 workflow.md 的 spec 注入通道**（feat-10-22 沉淀）：
   本插件不再创建或注入 `.trellis/workflow.md`（项目级 `[workflow-state:*]` 覆盖块**仍然读取**），
   因此"项目带 `.trellis/spec/`"这一事实不能只靠面包屑传递。
   - **装配期注入**：`system-prompt/assemble` 在命中 allowlist 后追加 `trellis:spec-index` 段
     （`lib/spec.js` + `appendSpecInstruction`），分两条分支：
     存在 `.trellis/doc.json` 时按 `files` 注入**正文**（`renderDocBodies`；上限由 `resolveDocBudget` 决定的生效预算控制——插件设置 `docFileBudgetKB` / `docTotalBudgetKB` 可被项目的 `budgets` 覆盖，默认 8KB/32KB、硬顶 128KB/512KB，
     超限截断并标注「已截断/超出预算 + read 路径」）；无配置时仍走 `.trellis/spec/**` **索引**
     （路径 + 先读约束，不注入正文）。
   - **与只读策略解耦**：spec 索引是领域知识而非写保护，由独立开关 `injectSpecIndex`（默认 true）控制，
     **不得**挂在 `enforceReadonlyPlanning` 之下。
   - **路径必须有根锚点**：`matchAllowlist` 是祖先匹配，会话 cwd 可能是子目录，渲染必须带
     「路径相对项目根 `<root>`」，否则子目录会话的 `read` 必然打空。
   - **热路径必须 memo**：`system-prompt/assemble` 按**请求**触发（改动前未开只读保护时该处理器零 fs），
     故 spec 索引以 project root 为键做短 TTL memo（`SPEC_INDEX_TTL_MS`），并把 `context.signal`
     透传给 `fs.resolve/stat/listDir`。无 memo 的目录遍历属于回归项。
   - **walk 必须收着走**：`maxDirs` 限广度、`maxDepth` 限深度、`maxEntries` 限输出，且必须
     **先收全有界树再排名截断**（index.md 优先 → 深度 → 字典序），否则浅层旁支文档会把真正管事的
     深层 `index.md` 挤掉；越界条目（symlink/junction 指向 root 之外）用
     `fs.contains(rootTarget, childTarget)` 拦掉，判定失败即跳过。
   - **失败一律 fail-open**：目录缺失/不可读/已 abort/恶意树都返回"无规范"（不注入、不抛错），
     绝不因为索引坏掉而中断一轮对话。

8. **执行模式按轨道声明**：`task.json.work.mode`（同义字段 `execution_lane`）的允许取值由
   「轨道 → 模式集合」单一表给出（`lib/task.js` `MODE_BY_TRACK` / `modesFor` / `modeError`）：
   `feat`/`issue` = `quick | standard | deadline`；`refactor` = `standard | fastforward | deadline`。
   **按轨道判定落在能读到 task.json 的那一层**：创建路径 `validateCreateArgs` 直接查表；
   更新路径的 `validateUpdateArgs` 是**纯形态校验**（读不到 task.json），只校验
   `mode ∈ ALL_MODES`（并集），真正的按轨道复核在 `updateTaskRecord` 读盘之后。
   禁止在任一校验点写死全局白名单——历史缺陷：全局 `['quick','standard']` 使 `refactor` 文档声明的
   `fastforward` 永远无法通过工具设置（issue-12-08-fastforward-allowlist）。错误文案由该表生成并注明轨道。

9. **`deadline` 模式＝只砍规划门禁，不砍验收门禁**：面向紧急任务（俗称「先枪毙再调查」），
   语义顺序为「先做 → 边做边提交迭代结果 → 最后测试与归档」。
   - **授权靠起跑阶段，不靠新增分支**：`mode='deadline'` 创建的任务直接落在写码阶段
     （feat `impl` / issue `fix` / refactor `apply`）并置 `status='in_progress'`，
     由既有 `stagePhase()` → `phaseForTask()` 推出 `in_progress` 相位，
     进而 `authorizationOf()` 返回 `authorized`、`trimToolsFor()` 返回 `null`。
     **严禁**在 `phaseForTask()` / `authorizationOf()` 内加 `mode` 分支——那会绕过阶段建模（已知坑）。
   - **规划产物事后补**：`prd.md` / `design.md` 由播种生成，实施中或收尾时补记；不新增产物文件名。
   - **验收零降级**：`checkStepsCompletion`、`verification:'human'` 卡点、归档前 Git 清洁检查照旧；
     不得以「任务紧急」为由跳过 check 或放宽步骤验证。
   - **禁止混合态**：不允许 `mode='deadline'` 搭配规划型 stage（会被 status↔stage 耦合校验拒绝），
     也**不允许**搭配显式 `status='planning'`（创建与更新两路都拒绝，且 `{status:'planning'}` 单更新
     同样拒绝）——否则会产出「面包屑喊着先做、`write`/`edit` 却被 `PLANNING_TRIM` 剔除」的反态任务。
   - **已完成任务不得变更模式**：`status='completed'` 时 `mode` 只读，防止已完成任务被拉回写码态。
     **同值重申不算变更**：`args.mode === 当前 work.mode` 必须放行；但放行时**不得**触发 deadline 的
     `status='in_progress'` 默认与 stage 抬升，否则一个本来就已完成且已是 deadline 的任务会被静默
     复活成 `in_progress`，或其展示用 stage 被改写成 `impl`。
   - **中途升格**：允许把进行中的普通任务 `mode` 改为 `deadline`，此时规划型 `stage` 自动抬到
     该轨道的 `track.in_progress`，且必须在校验前生效（否则耦合校验误拒）；`status='completed'` 的任务除外。

10. **模式提示只进文本，不进判定**：`buildBreadcrumbMessage` 可接收可选的 `mode` 参数，
    在 `mode='deadline'` 时于 header 追加 `· mode=deadline` 并在正文追加一行固定提示
    （先做、收尾门禁未放松、规划产物事后补）。该参数**只影响注入文本**，
    不得参与相位、授权、工具面裁剪的任何判断；`source` 对象不得为此新增字段（lossless JSON 约定）。
    其他模式下输出必须与现状逐字一致，以免现有面包屑断言漂移。

11. **项目根解析取「最深登记根」，白名单顺序不参与语义**（issue-12-10-resolve-longest-prefix 沉淀）：
    `lib/resolve.js` 的 `matchAllowlist` 遍历全部候选取**最长匹配**（等长时保留先声明者），不再
    "命中即返回"。因此：
    - 配置顺序**不得**再被当成正确性前提；任何"深的根要排在父根前面"的注释都是过时口径。
    - `subtree` 边界（`rel === '' || rel.startsWith('/')`）必须保留，否则 `C:/Code/A` 会匹配
      `C:/Code/Ax` 这类同名兄弟。
    - 归属判定只决定"哪个根拥有会话"，**不会**让未登记的嵌套目录自动归位：`<root>/app` 这类子项目
      必须各自登记一条，否则会话归父根、技能也播种到父根（工作树下的 `app`/`Collection` 曾因此
      停在旧版本，只能靠 `--reseed` 手工补）。
    - 回归锚点：`test/resolve.test.js` 的 8 条接缝契约（父根在前仍返回子根、列表位置无关、同名兄弟
      不误配、归一化、`subtree=false`、空输入）。
    - **未登记时必须有信号，但归属不变**（issue-12-10-nested-root-hint 沉淀）：pre-step 仅当 `cwd`
      严格位于解析根之下、且 `cwd/.trellis` 由 `ctx.fs` 探测为真时，`console.warn` 一条并往面包屑追加
      一行（含 cwd、当前归属根与"加进 allowlist"的指引）；去重由 `lib/resolve.js` 的
      `createNestedRootHinter()` 负责（每个 cwd 只提示一次，`seen` 有上限）。提示**不得**改变解析结果或
      触发自动登记——静默改归属正是 #7 修的 bug，自动发现属 #10 的设计范围。
      回归锚点：`test/nested-root-hint.test.js` 的 9 条（GitHub #9）。
    - **allowlist 可以腐烂，必须有体检入口**（feat-12-10-allowlist-audit 沉淀）：配置是仓库外的手工列表，
      条目会指向已删除的目录。`dsh_trellis_sun_state` 的 `allowlist` 字段必须报告 `missing`（目录不存在）、
      `untracked`（目录存在但无 `.trellis`）与 `total`（**去重规范化后的**条目数，不是原始条数），并在当前
      cwd 未被覆盖时给 `suggestion`（可粘贴的 `      - '<path>'` 片段，6 空格缩进；只给片段，**不替用户写配置**）。
      挂载期只做一次体检，`missing` 与 `untracked` 各自汇总成一条 `console.warn`。
      两条红线：① 体检失败（探测抛错/不可用）**不得**当作"目录不存在"，否则会诱导用户删掉有效条目；
      ② 判定"未登记嵌套根"时 cwd 与 root 都必须用 `canonicalProjectRoot`（尾分隔符是同一个目录，
      `C:/A/` 不是 `C:/A` 的子项目），否则工具会给已经拥有会话的根再要一条登记。回归锚点：
      `test/allowlist-audit.test.js`（18 条）与 `test/mount.test.js` 末尾三条端到端审计用例。
    - **不自动登记、不自动发现**：`suggestion` 只给片段，插件不写宿主配置；任何"自动纳入白名单"都要先有
      独立设计（默认关闭 + 面包屑可区分登记根/临时根），否则会退回 #7 的"静默改归属"。

12. **父子任务（单父 `parentSlug` + 宿主归一化 + 状态级联 + 折叠树 UI）**（feat-12-19-parent-child-tasks 合并上游 95599a2）：
    - `task.json` 可选单父 `parentSlug`：create 写入（缺省/非法不写）、update `null` 清除且
      `undefined` 保留；`validateParentSlug` 只接受 SLUG_CHARSET 且非空、非 `.`/`..`、非字符串拒绝。
      所有外部路径（create/update 校验与 `updateTaskRecord` 落盘）都必须维护该字段，输出恒为
      `string | null`（lossless JSON）。
    - `buildBoard` 必须先经 `normalizeParentLinks`：自引用 / 悬空 / 环 → `parentSlug: null`
      （保留归档父链接，因为 active+archive 同表）；归一化纯读、不裁剪任务、不改缓存对象。
    - 级联只允许 `cascadeParentStatus`：`task_update` 成功写子后 best-effort 调用；同父 sibling 任一
      `in_progress` → 父 `in_progress` 并把规划型 stage 推进到该轨道 `in_progress`；全部 `completed`
      → 父 `completed` 并写入通过 `checkStepsCompletion` 的 auto steps；已完成父不重写、归档/缺失父
      跳过；内部直接写不跑 git 干净度门禁（不阻塞子更新）。
    - Web 父子树由 `buildTaskTree` 纯投影：所有有直接子任务的父默认折叠；子行仅当全部祖先 expanded
      才可见；折叠控件 `ChildToggle` 必须是独立 button（不得嵌套进行按钮），`aria-expanded` +
      条件 `aria-controls` 指向 `role="group"`；搜索（q 非空）强制展开且点击不得翻转内存折叠态；
      隐藏子行不得进入 ↑/↓ 导航；`data-child-toggle` 等属性保持可测。

## 已知坑（防复发）

- **"不再注入 workflow.md" 不等于"不再读它"**：插件仍读项目级 `[workflow-state:*]` 覆盖块
  （`composeBreadcrumb` 的 `source: 'project'` 分支）。删掉 `readOptionalText(fs, p.workflow)`
  会静默丢掉项目自定义面包屑，属功能回退（feat-10-22）。
- **配置项不得只在 schema 里加字段**：任何新增 volatile 字段都要同步 `lib/client.js` 的中英
  label/hint + `settingsBoolField` + `projection()`，以及 `test/settings-projection.test.js`
  的 `FIELDS` 全等断言与 README/README_EN 配置表——否则设置面板看不见、测试直接红（feat-10-22）。
- **更新任务数据不等于切换会话绑定**（issue-10-21-fix-stale-task-binding）：`updateTaskRecord`
  不写 runtime 指针；显式 `slug` 只选更新目标。否则旧任务更新晚完成会把新建任务的绑定改回旧任务。
  绑定由创建和显式激活/取消激活负责；不得用“先检查再写回指针”的非原子补丁恢复隐式重绑。
- **新增任务绑定类工具必须三件套同步**（feat-12-19-task-bind-tools 合并上游 feat-11-11）：
  ① `lib/readonly.js` 裁剪集（`undecided` 保留 bind/unbind，`planning` 裁剪两者，否则规划期可用
  bind 跳到进行中任务逃逸只读窗口）；② README/README_EN 工具表与本文件约定 4；③
  `test/readonly.test.js` 工具面断言。校验与写盘收敛在 `lib/task.js`
  `bindSessionToExistingTask`（字符集 → `path.relative` 直接子段 → 存在性 → 合法 `status` →
  拒绝 `completed` → 复用 `bindTaskPointer`），工具只负责 cwd→allowlist→sandboxPolicy→sessionId
  解析与 `invalidateSummary` + `refreshSessionSummary`；拒绝路径必须零写入。
- **摘要必须读取当前绑定，异步旧读不能覆盖新状态**：创建/更新/skip 完成后都先失效、再从实际
  会话指针刷新，不能直接缓存操作目标（创建的指针写入后也可能已有新绑定）。宿主摘要解析用
  mutation epoch 丢弃并重试过期读；pre-step 遇到 epoch 变化则不发布旧摘要。回归测试须用门闩
  覆盖“旧更新晚完成”“旧刷新晚返回”“指针已提交但创建/skip 晚返回”，不依赖随机 sleep。

- **status 与 work.stage 必须强耦合，相位/授权/展示一律吃阶段感知相位**（issue-09-06-refactor-scan-readonly）：
  只按 `status` 派生相位会让 refactor 的 scan（规划型阶段）在 `status=in_progress` 时被当作执行中，
  只读授权直接放开。禁止新增"只看 status 不看 stage"的相位/授权/分列逻辑。
- 工具 `output.schema` 必须声明 `additionalProperties: false`，否则 `defineTool` 抛
  `UNSUPPORTED_SCHEMA`（见 web-ui 约定 2 的 lossless JSON 配对要求）。
- 注入消息的 `source` 可选字段必须**条件展开省略**（`...(x ? { key: x } : {})`），**禁止写 `undefined` 值**：
  `createUserMessage` 经 `structuredClone`/`deepFreeze` 会保留 `undefined` 键值（只有 `JSON.stringify` 丢键）；
  `agent/pre-step` 注入的面包屑会被 `dsh-agent-loop` 整体 append 为 `user/message` 会话事件，
  而 `dsh-session` 的 lossless-JSON 校验（`snapshotJsonValue`）拒绝任何 `undefined`，
  直接抛 `session event "user/message" carries non-JSON-serializable data` 使本轮运行失败
  （证据：issue-09-05-breadcrumb-undefined；参考实现 `dsh-agent-instructions` 即用条件展开）。
- **注入 `system-prompt` 的 section 必须自带有限数值 `order`**（DSH 0.3 起）：`AssembledSection.order`
  已是必填项，且宿主**不补默认值**——`dsh-system-prompt` 的 `appendSection()` 无条件把
  `order: section.order` 写进 `source.sections[]`，缺省即变成显式 `order: undefined`，再撞上同一条
  lossless-JSON 校验，首轮抛 `session event "system/message" carries non-JSON-serializable data`。
  只有 allowlist 命中的项目会触发（`system-prompt/assemble` 第一步按项目根过滤），所以症状是
  "带 Trellis 的工作区报错、其他工作区正常"。新增任何注入点都要显式给 `order`，并补一条断言其
  有限的回归测试——只断言 `name`/`text` 的测试抓不到这个回归（证据：`fix(assemble)` 那次，420 个
  测试全绿却漏了它）。
- **只读工具掩码只走 `restrict({ deny })`**（DSH 0.4+）：`ctx.tools.definitions()` 已移除，`restrict({ deny })`
  接受任意名称（包括尚未注册的工具）；直接把 `restrictDenyFor(...)` 的 deny 列表传给 `agent.ctx.tools.restrict`，
  不要再加 `definitions()` 求交或旧宿主回退（证据：`test/dsh-03-compat.test.js`、`test/dsh-04-compat.test.js`）。
  `apply_patch` 已纳入两个只读 deny 集，否则可绕过只读门禁。
- **重写 `agent/pre-step` decision 必须展开原 decision**：宿主/其它插件（如 `dsh-goal-round-driver`）
  会在 `next()` 的 enter decision 上携带 `startsRequestSeries` 等字段；本插件位于 `await next()`
  之后，必须返回 `{ ...decision, messages: ... }`，禁止只构造 `{ kind: 'enter', messages }`
  而丢弃其余字段（证据：`test/dsh-03-compat.test.js`）。
- **`system-prompt/assemble` 只读 0.4 官方 `context.agent` / `context.session`**：DSH 0.4 的
  `AssembleContext`（由 `dsh-agent` 合并扩展）显式携带 `agent?: Agent` 与 `session`，插件直接使用；
  不再回退 `ctx.agents.currentInitiator()`，也不再注入 `agents` 服务（证据：`test/assemble.test.js`
  的显式 context 用例；agentless/preview 由宿主传入 `session`）。
- 安全边界别只信"文件名/字符集"校验：路径穿越要结合 `path.relative` 强约束为直接子段。
- 删除类操作（模板修剪、归档移动）用 `node:fs` 时必须以**硬编码相对路径 + 沙箱策略 fail-closed**
  双保险，绝不允许"扫描并删除用户内容"的宽松实现；`dsh-fs` 无 delete/move 原语是已知边界。
- **宿主工具上下文与底层执行参数不能混用**（issue-10-25-artifact-task-binding）：宿主工具的会话 ID 在
  `exec.agent.session.id`，底层任务函数常用 `exec.sessionId`。产物默认目标解析必须兼容宿主形态，
  否则会把“有当前会话”误当作“无会话”，回退 canonical 指针并覆盖旧任务。回归测试应通过真实
  注册工具调用，构造 canonical 旧任务与当前会话新任务并存，断言返回 slug、实际文件及绑定均正确。
- `dsh_trellis_sun_artifact_update` 的默认 slug 跟随**会话绑定任务**，不一定是本次正在推进的任务
  （证据：feat-09-07 曾把 design.md 误写入绑定任务 trellis-right-phase-panel，靠 `git checkout`
  还原）。写产物时若会话绑定任务 ≠ 目标任务，必须显式传 `slug`，否则会污染其他任务目录。

## 项目文档入口（feat-11-02-custom-doc-index-setup-spec 沉淀）

1. **`.trellis/doc.json` 的 `files` 是运行时注入白名单**：每项必须是项目根相对的
   Markdown 完整路径；支持多个文件，按配置顺序注入**正文**，归一化后去重。目录永远不进入提示词。
   正文受双预算约束（默认单文件 8KB、合计 32KB，可用插件设置 `docFileBudgetKB` / `docTotalBudgetKB`
   调整，项目还可用 `.trellis/doc.json` 的 `budgets: { fileKB, totalKB }` 覆盖）：
   优先级 **`doc.json` 的 `budgets` > 插件设置 > 内置默认**，硬顶 128KB / 512KB，非法值逐级回退；
   KB→字节换算与夹紧只允许在 `lib/spec.js` 的 `resolveDocBudget` 一处发生。超限必须截断并
   标注「已截断/超出预算 + read 路径」，读取失败同样标注路径；禁止静默省略或悄悄降级为纯路径。
2. **无配置时保留旧扫描**：不存在 `.trellis/doc.json` 时继续扫描 `.trellis/spec/**/*.md`。
   显式配置后只认 files，不回退旧目录；任一 files 项无效时整组配置无效，并注入固定诊断
   （`DOC_CONFIG_ERROR_INSTRUCTION`），不抛错中断 assembly。
3. **`root` 只是 Skill 元数据**：默认 `.trellis/spec`，供 bootstrap/update-spec 做文档发现
   与沉淀；不得用它拼接或过滤 files，也不得让它改变运行时注入结果。
4. **bootstrap 分支**：`dsh-trellis-sun-spec-bootstrap` 的迁移分支只写 `.trellis/doc.json`，不改业务
   Docs；初始化分支保留最小 Spec 骨架，并把实际创建、需注入的文件写入 files。
5. **files 必须随新增规范同步维护**：`dsh-trellis-sun-update-spec` 新建需长期注入的文档时，必须把
   完整相对路径加入 files；只更新已有文件正文无需改配置。归属不明时询问用户，禁止静默
   写回旧 Spec。
6. **不要回退为目录扫描**：自定义 files 只支持明确文件，不新增 root 递归扫描、多 root 或
   目录注入；需要目录内新文件时由 Skill 显式加入 files。
7. **Web 配置视图是同一份语义的第二个入口**（feat-11-03-doc-config-ui）：会话顶部
   `conversation.view` 的「项目文档」经 `/api/doc-config` 读 / 校验 / 写 `.trellis/doc.json`。
   - 校验必须复用 `normalizeDocFile` / `validateDocFile`，预算必须复用 `planDocBudget`；
     不得在路由或客户端复制规则（预览与真实注入同源）。
   - 写盘前**整组校验**：任一 files 项无效即拒绝保存（与「显式配置失败不降级」一致），
     不允许把坏配置写进项目。
   - 保存成功后必须失效 `trellis:spec-index` 的 TTL 缓存（`specIndexCache.delete(root)`），
     保证下一轮装配立即读到新配置。

## DSH 0.4 兼容基线（feat-12-28-dsh-04-host-adapt 沉淀）

- **版本声明与 devDependencies 同步**：自 2026-12-28 官方优先收敛起，插件只面向 DSH `>=0.4.0-rc.1 <0.5.0-0`（七个 DSH peer 同，含 `@deepseek-ai/dsh-auxiliary-model`）；devDependencies 对齐 DSH `0.4.0-rc.1`、Cordis `4.3.0`、Schemastery `3.21.0`。升级 DSH 时先对照官方 `docs/upgrade-guide` 命中插件使用面，再更新 `package.json` / `pnpm-lock.yaml`；不要用版本豁免冒充兼容。
- **0.3 → 0.4 已知无破坏的接触面**：`system-prompt/assemble` 仍以 `context.agent` / `context.session` 提供上下文；`agent/pre-step` 仍允许展开 `decision` 保留 `startsRequestSeries`；`ctx.tools.restrict({ deny })` 仍接受尚未注册的工具名；`ctx.skills.registerProvider` 仍用 `list` / `get`；客户端 `plugins.bundle.config` / `conversation.session.header.utilities` / `conversation.input.dock` / `conversation.view` slot 与 `uiWorkspace.pickDirectory` / `sidebarRight.openResource` 仍在。不要为追版本删除这些兼容分支。
- **0.4 新变化但不涉及本插件**：`agent/request-finish` 取代 `agent/request-error`、`ctx.agents.create` 取代 `ctx.agentLoop.create`、Workspace 环境 v3、`client-commands` / `input-trigger` 组合迁移、`@deepseek-ai/dsh-llm/types` 模块声明迁移（本包纯 JS，无 TS augmentation）。只有插件实际使用相关面时才迁移；辅助模型已用于 Trellis 子代理角色模型（见文末“Trellis 子代理角色模型”节）。

## 人工验收签收（feat-12-29-human-gate-approval 沉淀）

- **人工签收必须走官方用户问答审批**：任何会新增 `verification: 'human'` 签收的写入（`task_create` 初始 steps、`task_update` 的 `step` 增量与 `steps` 全量替换）都必须先经 `ctx.get('userQuestions').ask()` 以 `intent: { kind: 'approval', approve, reject }` 向用户发起**单个阻塞式询问**（`validateAsk` 约束：单问题、禁 `wait`、禁 `multiSelect`、`detail` 必填、`options` 与 approve/reject 标签一一对应且互不相同；不传 `timeoutMs` 属本插件策略——官方注释要求审批类不带 `wait`/`timeout`），携带调用 `agent` 与 `signal`；用户明确选 approve 才允许写入 `verified: true` + `verifiedBy: 'human'`。**不得**使用 `ctx.approval`（工具权限策略 `never` 会误拒人工验收，语义是工具放行而非验收）。
- **Web 0.4.0-rc.1 的呈现是通用问答卡**：`dsh-client-ui-user-questions` 只对 `plan-review` 给专属评审卡；其他 `approval` 意图（含自定义 id）按通用问答卡渲染 `question`/`detail`/`options[].label`，`intent.display` 不保证生效（仅 `dsh-cua` 的 ApplicationApproval 对其自有 id 消费）。面向用户的文案必须放进 `question`/`detail`/`options[].label`（本插件用中英双语可读文案），`dsh-client-ui-approval` 是工具权限审批 UI、不是 user-questions 的应答者。
- **无额外审计**：不带 `wait`/`timeout` 的审批类询问不进 `userQuestions` 投影、不产生 `approval/asked|decided`；`task.json` 的 `verified`/`verifiedBy` 是唯一落盘记录（本插件不新建持久审批审计）。
- **“新增”按步骤 id 对比**：结果中 effective verification 为 `'human'` 且 `verified === true && verifiedBy === 'human'`、持久化前同 id 步骤不具备该签收的，才需要审批；已签收步骤的重复提交（含重复 `step` 增量）与后续 `status: 'completed'` 完成调用不得再次弹审批；一次调用新增多个签收合并进同一问题的 `detail`（只列新增项），恰好调用一次 `ask`。
- **顺序与零写入**：先完成参数/阶段耦合/步骤更新合法性校验、步骤合并、`status: 'completed'` 的 `storedGate`/`checkStepsCompletion` 与 Git 干净度检查，再发起审批，**最后**首次写盘（`updateTaskRecord` 在唯一 `writeText(task.json)` 前；`createTaskRecord` 在 task.json/模板/pointer 任何写盘前）。校验或任一前置门禁失败时 0 次 `ask`。拒绝、skip/空 `selected`、`custom`、关闭卡片（`ASK_CANCELLED`）、中止（`ASK_ABORTED`）、应答者异常（`PROVIDER_ERROR`）一律 fail-closed：返回 `[trellis/human_gate]` 错误，`task.json` 零写入（`task_create` 被拒时 task 目录/模板/项目模板/runtime pointer 均不产生）。
- **不可用通道一律 fail-closed 且按原因给文案**：无调用 agent、`ctx.get('userQuestions')` 缺省、`agent.session.header.origin === 'subagent'`（官方 `ask()` 会以 `DELEGATED_CALLER` 拒绝；插件侧先判并提示“交回父会话/用户处理”）、官方 `DELEGATED_CALLER` / `CALLER_NOT_LIVE` / `NO_PROVIDER` / `PROVIDER_ERROR` / 未知异常都转成 `[trellis/human_gate]` 错误，不抛未捕获异常；**禁止**回退为模型自填 `verifiedBy: 'human'` 即写盘，也**禁止**改用 `ctx.approval`。父会话接续签收是预期恢复路径（联动测试覆盖）。
- **记录层默认 fail-closed**：`createTaskRecord` / `updateTaskRecord` 未注入审批回调却遇到新增人工签收时必须返回 `ok:false`，防止绕过工具层直写；审批通过不改变 `applyStepUpdate` 的纯函数两阶段门禁（仍先签收、后完成）。
- **提示词与文档同步**：`lib/breadcrumb.js` 的 human 步骤提示、`skills/**`、`README.md`/`README_EN.md`、`CHANGELOG.md` 必须同步为“调用 task_update 申请官方人工审批 → 用户批准 → 落签收；子智能体交回父会话”，不得残留“模型填 `verifiedBy:'human'` 即算用户确认”的旧引导。
- 回归锚点：`test/human-gate-approval.test.js`（mount 级：payload 契约、多签收合并、重复不弹卡、校验/阶段耦合/门禁/Git 失败的 0-ask、错误映射、父会话接续、create 零写入；以及记录层回调顺序/零写入/门禁 0-ask 用例）与 `test/native-steps.test.js`（`collectNewHumanSignoffs` 纯函数 + `formatStepPrompt` 新文案）。

## Trellis 子代理角色模型（feat-12-29-trellis-subagent-models 沉淀）

- **角色槽与工具一一对应**：`trellis-code-review` ↔ `dsh_trellis_sun_subagent_review`（证据型 code review）；`trellis-doc-review` ↔ `dsh_trellis_sun_subagent_doc_review`（文档小审子代理路径 / 文档大审 D1–D7）；`trellis-impl` ↔ `dsh_trellis_sun_subagent_impl`（实现/交付子代理）。技能按角色派发时必须调用对应工具；角色工具不可用时回退官方 `subagent`；`subagent_fork` 官方不支持模型选择，不覆盖。
- **官方辅助模型槽是唯一模型来源**：`lib/subagent-models.js` 对每个角色调用 `AuxiliaryModel.bindSlot(ctx, { id, label, defaultModel: 'primary', defaultEffort: 'inherit' })`（label 为 `LocalizedText`，含 `en` 与 `zh`）；bundle `cordis.patch.yml` 必须同时插入 `auxiliary-model-trellis-code-review` / `auxiliary-model-trellis-doc-review` / `auxiliary-model-trellis-impl` 三行（name `@deepseek-ai/dsh-auxiliary-model/slot`，无固定 `config`，默认主模型）。用户可在 设置 → 模型 配共享辅助模型、在 插件 → dsh-trellis-sun → 设置 配各角色。**禁止**为角色新增 Trellis 自有模型配置字段，或让角色工具暴露 `provider`/`model`/`reasoning_effort` 参数。
- **每次委派动态 resolve，禁止在挂载时固化**：官方 `dsh-tool-subagent` 的 `agentOptions` 在挂载时静态固定且不读辅助模型槽，不能通过再挂它的实例实现本机制；角色工具在 `execute` 内调用 `slot.resolve(parentRoute 或 lazy reader, signal)`，把 `selection.route` 的 `provider`/`model` 与 `selection.requestedEffort`（若有）组成 `agentOptions` 传给 `ctx.subagents.startActivation({ provider: 'spawn', delivery: 'parent', label, name?, prompt: [{ type: 'text', text }], parent, signal, agentOptions?, maxDepth? })`；`maxDepth` 取 `ctx.subagents.resolveMaxDepth(undefined)` 的结果，不硬编码。
- **默认与回退语义**：槽解析出的 `provider`/`model` 与父 agent 的 `model.current()` 相同且无 `requestedEffort` 时，**省略** `agentOptions`（与官方 `subagent` 继承父模型/强度一致）；没有 `auxiliaryModel` 服务或 `slot.resolve` 抛错（`AUXILIARY_MODEL_UNAVAILABLE` 等）时同样省略并继续委派（父 Agent 无模型时由官方启动校验以 `MODEL_UNAVAILABLE` 拒绝，插件不吞、不阻断）；`signal` 中止不吞、重新抛出；固定路由无效或模型不支持工具调用/强度时由官方 `startActivation` 报错并原样传播，不静默回退。
- **工具声明对齐官方 spawn 工具**：角色工具必须声明 `host: 'independent'`（否则在显式 exec-host 选择非本机执行主机的会话里于策略前以 `HOST_UNSUPPORTED` 失败），并共享官方委托 `guidance`（section `tool:subagent`、order `TOOL_SUBAGENT`），让角色工具进入 DSH 委托指引列表；不额外注册深度系统提示（超出深度时官方 `startActivation` 仍按 maxDepth 拒绝并原样报错）。
- **注册与失败边界**：角色工具只在 `ctx.inject(['subagents'], ...)` 子 fiber 注册并在卸载时注销；`subagents` 缺失时 3 个工具不出现、其它功能照旧；`lib/index.js` 顶层 `inject` 保持 `['fs', 'skills', 'tools']`；无调用 agent（`exec.agent` 缺失）时抛带 `[trellis/subagent_model]` 前缀的可操作错误且不调用 `startActivation`。
- **依赖与清单**：`@deepseek-ai/dsh-auxiliary-model` 为 optional peer（`>=0.4.0-rc.1 <0.5.0-0`）+ devDependency `0.4.0-rc.1`；`test/dsh-04-compat.test.js` 的 DSH 包列表同步；`pnpm-lock.yaml` 同批更新。
- 回归锚点：`test/subagent-models.test.js`（3 工具与 3 槽声明、`host: 'independent'`/共享 guidance、无 subagents 不注册、默认为主模型不带 agentOptions、auxiliary 自动命中/固定模型/推理等级、偏好变更即生效、解析失败回退与直接单测、中止、无 agent、错误传播、maxDepth、manifest/patch/技能/README 断言）。
