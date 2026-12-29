# Feature Code Review

status: passed   # missing | passed | blocking
snapshot: 357740d7b5b19c6e9d0945e7987b96191fd332ad
base: 357740d7b5b19c6e9d0945e7987b96191fd332ad
round: 1

## Diff 范围

- 快照：`357740d7b5b19c6e9d0945e7987b96191fd332ad`（`git rev-parse HEAD`）
- base：`357740d7b5b19c6e9d0945e7987b96191fd332ad`（任务改动尚未提交；评审对象为**工作树相对 HEAD 的未提交改动**：`git diff HEAD` 的 10 个已跟踪文件 + 未跟踪的新测试与任务目录）
- 改动文件（`git status --porcelain` / `git diff --stat`）：
  - M `lib/task.js`、`lib/index.js`、`lib/breadcrumb.js`（+245/-14 合计，lib 三文件 +223/-8）
  - M `README.md`、`README_EN.md`、`CHANGELOG.md`
  - M `skills/dsh-trellis-sun-refactor/SKILL.md`、`skills/_templates/work-types.md`、`skills/_templates/refactor/refactor-design.md`
  - M `test/native-steps.test.js`（+16）
  - ?? `test/human-gate-approval.test.js`（新增，15 条 test）
  - ?? `.trellis/tasks/feat-12-29-human-gate-approval/`（`prd.md`、`design.md`、`spec-delta.md`、`review.md`、`task.json`；`review.md` 即本报告）

## 覆盖清单（改动集里每个文件都要有结论）

| 文件 | 结论 | 依据（规则 + 证据） |
|------|------|------|
| `lib/task.js` | 通过 | 规范 task-engine 约定 2。`collectNewHumanSignoffs`（243–259）按 step id 比较、只认 effective `human` + `verified===true` + `verifiedBy==='human'`；`requireHumanApproval`（272–296）缺回调 fail-closed、吞 hook 异常并返回 `[trellis/human_gate]`。create：审批 807–813 在首次写盘 816 之前；update：审批 1323–1333 在 `storedGate`/`checkStepsCompletion`/`checkGitCleanliness`（1303–1321）之后、唯一 `writeText(taskJson)`（1336）之前。`git diff -U0 -- lib/task.js` 仅 3 个新增 hunk（`@@ -220,0 +221,77 @@`、`@@ -729,0 +807,8 @@`、`@@ -1237,0 +1323,12 @@`），未改 `applyStepUpdate`/`completionGate`/`checkStepsCompletion` |
| `lib/index.js` | 通过 | 规范约定 2 + AC1/AC3。`requestHumanApproval`（649–721）：单 question（678–684）、`intent.kind==='approval'` 且 approve/reject 与 options 两标签同一常量（643–644、682–683）、`detail` 非空（671–677）、请求 `{ questions:[question], agent, signal }`（687）无 `wait`/`timeoutMs`/`remember`/`multiSelect`/`display`；approve 判定（708–720）要求唯一 APPROVE 且 `custom===undefined`；错误码映射（691–706）+ 无 agent（654）/subagent（658）/无服务（662）/signal aborted（666）；hook 注入 create 828、update 1255；工具描述已同步（726、1135、1177） |
| `lib/breadcrumb.js` | 通过 | AC6。88/91/104 行 human 提示改为“调用 `dsh_trellis_sun_task_update` 写入 verified:true + verifiedBy:'human' 发起官方人工验收审批…子智能体交回父会话/用户”；`formatStepReminder`（132–135）本就是通用单行文案，无 human 旧引导，无需改 |
| `README.md` | 通过 | AC6。172 行已写明官方 `@deepseek-ai/dsh-user-questions` 审批、fail-closed、子智能体交回父会话；全文 `verifiedBy` 仅剩该行（已更新） |
| `README_EN.md` | 通过 | AC6。168 行同步更新；全文 `verifiedBy` 仅剩该行 |
| `CHANGELOG.md` | 通过 | PRD 范围。21 行（中）/42 行（英）在 `## 未发布（Unreleased）` 下新增功能条目，未抬版本号（`package.json:3` 仍 `1.3.2`）。1043/1063 行旧 `verifiedBy` 表述位于历史版本 release notes，不是现行引导 |
| `skills/dsh-trellis-sun-refactor/SKILL.md` | 通过 | AC6。54 行改为官方问答审批 + 子智能体交回父会话；旧句“等待用户人工确认该步骤生效”已不存在 |
| `skills/_templates/work-types.md` | 通过 | AC6。131/157 行 human 步骤均改为“须经官方问答审批由用户批准（子智能体交回父会话/用户）” |
| `skills/_templates/refactor/refactor-design.md` | 通过 | AC6。16 行改为“会发起官方问答审批，用户批准后才落签收”；旧句已不存在 |
| `test/native-steps.test.js` | 通过 | `git diff --stat` +16。603–610 行 `formatStepPrompt` human 断言（含“官方人工验收审批/官方问答卡/交回父会话/用户”，且 `doesNotMatch` 旧句）；621–630 行 `collectNewHumanSignoffs` 纯函数单测（新增/已签收/未签收转签收/ai/none/verifiedBy=ai） |
| `test/human-gate-approval.test.js`（新增） | 通过（R4 已修） | 15 条 `test(`（独立运行 15/15 pass）。覆盖 AC1 payload 契约（186–239）、多签收合并（241–259）、拒绝/空选/custom/多选/畸形（265–288）、create 被拒零写盘（290–302）、官方错误码与未知异常（308–341）、无服务（347–358）、无 agent（360–372）、subagent 0-ask + 父会话接续（374–400）、`steps` 替换保留已签收（406–442）、非签收 0-ask/重复/完成后不再问（448–484）、校验/完成门禁/storedGate 0-ask（493–536）、记录层无 hook fail-closed 与回调时序/上下文（548–626）、完成/Git 门禁前不回调（628–672）、提示词与文档断言（678–713）。R4 已修：mount 级新增 `verification:'none'` 步骤（456/465）、校验失败断言原错误（509–536）、阶段耦合 0-ask 用例（523–525，`stage:'prd'` + 持久化 `status='in_progress'` → 原冲突错误、0 ask、零写入） |
| `.trellis/tasks/feat-12-29-human-gate-approval/`（新增未跟踪） | 有问题（minor，R1–R3 文档漂移） | 文档小审 S1–S4 通过（见下）；`design.md:32/34/42/107` 与 `spec-delta.md:32` 对实现位置/签名的描述与交付代码不符（R1–R3） |
| `lib/task.js` `applyStepUpdate` / `completionGate` / `checkStepsCompletion`（未改，受影响入口） | 通过 | 规范约定 2“强制两阶段提交/完结门禁”未削弱（diff 未触及该区段，`git diff -U0` 证据同上）；旧测试 `test/native-steps.test.js:493–533,907–942` 仍通过（`npm test` 462 pass） |
| `lib/task.js` `cascadeParentStatus`（未改，直接写 task.json 的另一路径） | 通过 | 1459–1465 行自动步骤为 `verification: 'none'`、`verified: true`，不产生人工签收，不构成审批绕过；`updateTaskRecord` 在 `lib` 下仅 `lib/index.js:1248` 一个调用点 |
| `lib/archive.js`（未改） | 无适用规范（通过） | 188 行归档前仍执行 `checkStepsCompletion(taskSteps)`，不写 `verified/verifiedBy`，本次改动不影响 |
| `lib/types/index.d.ts`（未改） | 通过 | `TaskStep`/`TaskStepUpdateInput` 已含 `verification/verified/verifiedBy`（22–46 行）；工具 output schema 不变，无类型增量 |
| `package.json`（未改） | 通过 | PRD 要求不发布版本号；`engines.dsh` 与 peers 已是 `>=0.4.0-rc.1 <0.5.0-0`（65、69–75 行），与 `design.md:128` 一致 |
| `lib/readonly.js` / `lib/state.js` / `lib/board.js` / `lib/client.js`（未改） | 无适用规范 | PRD Out of Scope：阶段机、只读工具裁剪、看板、Web 客户端均未改；`git status --porcelain` 无这些文件 |

## 发现

| 编号 | 级别 | 问题 | 文件:行号 | 引用原文 | 证据（命令/输出） | 状态 |
|------|------|------|-----------|----------|------------------|------|
| R1 | minor | `design.md` / `spec-delta.md` 把“新增的记录层回调顺序/零写入/门禁 0-ask 用例”写成补在 `test/native-steps.test.js`，实际该文件只新增纯函数单测与文案断言，记录层用例在 `test/human-gate-approval.test.js`。`spec-delta.md` 归档后会并入常驻 spec，建议合并前修正措辞 | `design.md:42`、`design.md:107`、`spec-delta.md:32` | `design.md:42`「`test/native-steps.test.js` 补纯函数、记录层回调顺序/零写入/门禁 0-ask 与 `formatStepPrompt` 新文案断言」；`spec-delta.md:32`「与 `test/native-steps.test.js`（纯函数 + 记录层回调顺序/零写入 + `formatStepPrompt` 新文案）」 | `git diff -- test/native-steps.test.js` 仅 +16 行（import、603–610 文案断言、621–630 纯函数单测）；`Select-String -Path test\human-gate-approval.test.js -Pattern '^test\('` 显示记录层两条用例在 535、615 行 | fixed（check：design.md:42/107 与 spec-delta.md:32 已改为“记录层用例在 `test/human-gate-approval.test.js`、`native-steps.test.js` 只放纯函数与文案断言”；重扫旧表述 0 命中） |
| R2 | minor | design 的实现方案把工具层 helper 写成 4 参（多一个 `ctx`），交付实现是闭包捕获 `ctx` 的 3 参函数 | `design.md:34` | 「新增 `requestHumanApproval(ctx, exec, target, steps)`：返回 `{ ok: true } \| { ok: false, error }`」 | `lib/index.js:649`「async function requestHumanApproval(exec, target, steps) {」；`ctx` 由 `apply` 闭包捕获（同函数 661 行 `ctx.get('userQuestions')`） | fixed（check：design.md:34 改为 `requestHumanApproval(exec, target, steps)` 并注明 ctx 闭包捕获；:35 注入 lambda 同步为 `requestHumanApproval(exec, target, steps)`；重扫 `requestHumanApproval(ctx` 0 命中） |
| R3 | minor | design 称 `updateTaskRecord` 唯一调用方是 `lib.execute`，仓库中不存在 `lib.execute` 这个名字，实际调用点在 `lib/index.js` 的 update tool `execute` | `design.md:32` | 「`updateTaskRecord` 只有 1 个调用方 `lib.execute`（工具层）」 | `Select-String -Path lib\*.js -Pattern 'lib\.execute'` 无输出；实际调用 `lib/index.js:1248`「const result = await updateTaskRecord(」（另有测试直接调用） | fixed（check：design.md:32 改为“生产代码里 `updateTaskRecord` 只有 1 个调用方——`lib/index.js` 中 `dsh_trellis_sun_task_update` 工具的 `execute`（实际调用位于 `updateTaskRecord(` 调用行；测试直接调用）”；重扫 `lib.execute` 0 命中） |
| R4 | minor | AC5 要求新增用例覆盖 AC1–AC4 矩阵；AC4 与 design 测试清单第 12 条点名的“阶段耦合错误（planning stage + status in_progress）→ 0 次 ask”未进新增用例；mount 级也未覆盖 `verification:'none'` 不触发；校验失败用例只断言 `ok:false`，未断言“原错误”（如 `steps_incomplete`）。代码顺序本身正确（审批在 updateTaskRecord 末尾），但该反面回归无断言锁定 | `test/human-gate-approval.test.js:490-529`；`design.md:121` | test 11「validation failures, completion-gate failures and storedGate failures ask nothing and write nothing」内 6 次调用依次为 unknown slug / unknown step / `verification:'robot'` / blocked 缺原因 / 签收+completed（合并列表未完成）/ `steps` 替换+completed（storedGate 失败） | `Select-String -Path test\human-gate-approval.test.js -Pattern 'planning\|stage\b'` 仅命中 fixture 的 `stage: 'impl'`（137、538、620、639 行）；`verification: 'none'` 仅命中 166 行纯函数用例 | fixed（check：新增 mount 级 `none` 步骤 456/465；原错误断言 509/513/517/521/533/536；阶段耦合 0-ask 523–525；复跑 `node --test test/human-gate-approval.test.js` 15/15 pass、`npm test` 462 pass） |

- 证据三要素（文件:行号 + 引用原文 + 复现命令/输出）缺一不可；证据不足的结论写「疑似 / 未验证」，**不许把猜测写成发现**。本轮 4 条均为可复现的直接证据；无“疑似”项。

## 验证证据

- `dsh-trellis-sun-check`：本轮为独立只读评审（未改任何业务代码），未执行带自修的 check；按 `.trellis/spec/trellis-workflow/task-engine/index.md` 约定 2 与 PRD AC1–AC6 对照，实现满足验收语义，仅有 R1–R4 的 minor 文档/测试覆盖缺口。以下门禁均已在本机独立执行，可供 lead 的 s5 check 复用。
- 项目质量门（自定义规范文件：`.trellis/doc.json` 不存在，按 root 默认目录 `.trellis/spec/`）：
  - `npm test`（`node --test`，全量）：退出码 0；输出 tail：
    ```
    1..462
    # tests 462
    # suites 0
    # pass 462
    # fail 0
    # cancelled 0
    # skipped 0
    # todo 0
    ```
    独立命中“期望 462 pass / 0 fail / 0 skipped”。（全量日志：`%TEMP%\dsh-review-npm-test.log`）
  - `node --check lib/task.js` → `task=0`；`node --check lib/index.js` → `index=0`；`node --check lib/breadcrumb.js` → `breadcrumb=0`；`node --check test/human-gate-approval.test.js` → `test=0`；`git diff --check` → `diffcheck=0`。
  - 官方契约核对（DSH 0.4.0-rc.1 解包源码 `%TEMP%\dsh-userq-src\`）：`src__index.ts:401–441` `validateAsk` 的 approval 分支要求 `questions.length===1`、`multiSelect!==true`、无 `wait`、labels 互异、`options.length===labels.length`、`detail` 必填；`src__index.ts:157–169` `assertLiveRoot` 对 `session.header.origin==='subagent'` 抛 `DELEGATED_CALLER`；`src__types.ts:74–87` 回答形状 `{ answers: [{ id, selected, custom? }] }`；`src__index.ts:190–195` 注释要求 approval 不带 `wait`/`timeout`。实现 `lib/index.js:678–687` 的 payload 与 `708–716` 的回答判定与之逐项吻合。Web 客户端 `%TEMP%\userq-client.js` 的 `planReviewOf` 仅识别 `plan-review`、`submittedAnswer` 在 `custom` 为空时省略该键（索引 24752 附近），因此通用问答卡下“选中 APPROVE 且无 custom”的批准判定成立。
  - spec-delta 机械核对（脚本 `%TEMP%\dsh-check-spec-delta.mjs` / `dsh-check-spec-delta2.mjs`，只读）：
    - 目标文件 `.trellis/spec/trellis-workflow/task-engine/index.md` 存在；`.trellis/doc.json` 不存在（`Test-Path .trellis/doc.json` → `False`），目标在 root 默认目录 `.trellis/spec` 下。
    - `A1` 新章节标题「## 人工验收签收（feat-12-29-human-gate-approval 沉淀）」当前 spec 中不存在（输出 `A1 heading already in spec: false`），无冲突。
    - `M1` 旧文本 3 行与 spec 21–23 行逐行匹配（输出每行 `match? true`）；工作树 spec 为 CRLF（296 行因 `git config core.autocrlf=true`），`spec-delta.md` 为 LF，原始子串比较为 `false`、LF 归一化后为 `old normalised in spec: true`。历史已归档任务的 `spec-delta.md`（如 `feat-12-19-dsh-03-host-adapt`、`feat-12-10-allowlist-audit`）同样为 LF（CRLF 0 / LF 20、40），属本仓库常态，不判为不一致。
  - 变异验证（独立复跑）：临时副本 `%TEMP%\dsh-human-gate-mut` 的 `lib/task.js`、`lib/index.js`、`lib/breadcrumb.js`、`test/human-gate-approval.test.js`、`test/native-steps.test.js`、`README*`、`CHANGELOG.md`、`skills/_templates/work-types.md` 与工作树逐文件内容一致（node 比较输出均 `SAME`）；运行 `node %TEMP%\dsh-human-gate-mutate.mjs`（不触碰仓库，末尾自动恢复副本）：
    ```
    === baseline (unmutated copy) ===
    exit=0  # tests 15 # pass 15 # fail 0  failing_tests=0
    === (a) update approval call removed ===
    exit=1  # tests 15 # pass 6 # fail 9  failing_tests=9
    === (b) rejection/skip/custom treated as approved ===
    exit=1  # tests 15 # pass 13 # fail 2  failing_tests=2
    === (c) approval moved after the task.json write ===
    exit=1  # tests 15 # pass 9 # fail 6  failing_tests=6
    === (d) approval moved before the completion/git gates ===
    exit=1  # tests 15 # pass 13 # fail 2  failing_tests=2
    === (e) record layer passes without an approval hook ===
    exit=1  # tests 15 # pass 14 # fail 1  failing_tests=1
    all mutations restored; copy is back to the baseline source
    ```
    与任务自带的 `%TEMP%\dsh-human-gate-mutations.log` 数值一致（基线 15/15；a 9 fail；b 2 fail；c 6 fail；d 2 fail；e 1 fail）；对应失败用例覆盖拒绝/跳过写盘、审批后置、门禁前询问、无 hook 静默放行等反面，说明测试能抓回归。
  - 文档同步检索：`grep verifiedBy lib skills README.md README_EN.md` 仅命中已更新的现行文案与 `lib/task.js` 门禁/注释、`lib/types` 字段声明；旧句“只有在用户明确同意且记录 `verifiedBy: 'human'` 后”“完成后须向用户汇报并等待用户确认”“等待用户人工确认该步骤生效”在 `lib/`、`skills/`、`README*.md` 中均无命中（`Select-String` 输出为空）。
- 已知残余（人工验证项）：真实 desktop/Web 审批卡（通用问答卡）的呈现、本地化与关闭/驳回交互无法由 fake `userQuestions` mock 证明，属人工验证项；本轮未重启真实宿主、未做真实卡片冒烟，mock 测试只证调用契约、写盘顺序与错误映射。另：本报告未把 R1–R4 判为阻断；建议在归档合并 `spec-delta.md` 前顺手修正 R1 的测试归属措辞，并由 lead 决定是否补 R4 用例。

## 文档审查（小审 S1–S4）

按 `skills/_templates/doc-review.md` 逐维过一遍本任务的文档产物；**没有引用的意见不写成发现**。

| 文档 | S1 引用能落地 | S2 无占位与空洞 | S3 验收可测 | S4 文内自洽 | 结论 |
|------|---------------|-----------------|-------------|-------------|------|
| `prd.md` | 通过（`lib/task.js`/`lib/index.js`/`lib/breadcrumb.js`、`collectNewHumanSignoffs`/`applyStepUpdate`/`completionGate`/`checkStepsCompletion`、`requestHumanApproval`、`dsh-user-questions` 等名称均存在；官方 package 名在 `app.asar` 中可检索到） | 通过（无 TODO/待补/TBD/（略）等占位，`Select-String` 对三份文档无命中） | 通过（AC1–AC6 均写明验证入口：mount 测试/记录层测试、`npm test`、`node --check`、变异验证、grep/文案断言） | 通过（AC1–AC6、`[trellis/human_gate]`、两阶段门禁、错误前缀前后一致） | 通过 |
| `design.md` | 通过（引用的文件、函数、工具名、版本、章节引用目标均存在；实现描述与交付代码的漂移记在 R1–R3，不构成失效引用） | 通过（无占位，章节均有正文） | 通过（验证计划给出 5 条可执行验证命令与 16 项测试用例映射） | 通过（数据流、错误映射表、验证计划之间名字/编号一致） | 通过（附 R1–R3） |
| `spec-delta.md` | 通过（目标文件存在、`## 任务执行引擎约定` 第 2 条存在、A1 新章节不存在冲突、回归锚点文件均存在；测试归属措辞见 R1） | 通过（无占位；`合并记录` 表按模板要求留空待归档填写，不算空洞） | 通过（A1 带回归锚点、M1 给逐字旧/新文本，可机械核对） | 通过（M1 新文本指向“文末人工验收签收节”，A1 即在文末新增该节） | 通过（附 R1） |

| 编号 | 维度 | 级别 | 问题 | 位置 | 引用原文 | 处理 |
|------|------|------|------|------|----------|------|
| — | — | — | 无 S1/S2/S3/S4 命中；文档与实现描述漂移已记入 R1–R3（不阻断），S1 的引用目标均能落地 | — | — | — |

- S1/S2/S3 无未处理命中，可勾选下方「通过」。
- 小审 S1 依据补充：`prd.md:61` 的 `inject`/`apply` 对应 `lib/index.js:479`/`485`；`design.md:128` 的 `<0.5.0-0` 对应 `package.json:65`；`spec-delta.md:18/40` 的章节与文件均存在。

## 结论

- [x] 通过（含 `dsh-trellis-sun-check` 与任务要求的验证；round 1 的 R1–R4 为 minor、不阻断，已由 lead 在 check 阶段全部修复并复验，状态 fixed；真实 Web/desktop 审批卡为人工验证残余项）
- [ ] 需修复后重审
- 历轮状态（编号稳定，保留 open / fixed / wontfix；同一问题连续 3 轮 blocking 或总轮次超过 3 轮 → 转人工）：round 1 — R1 open（minor，文档/常驻 spec 测试归属措辞）、R2 open（minor，design helper 签名）、R3 open（minor，design 调用方标签）、R4 open（minor，AC5 测试矩阵缺口）；lead check 复核 — R1–R4 全部 fixed（见发现表与下节复验证据）。

### 无问题的关键点（核对结论）

1. 官方 ask payload 契约：`lib/index.js:678–687` 单 question、`intent.kind==='approval'`、approve/reject 与 options 两标签同常量且互异、options 长度 2、无 `remember`/`multiSelect`/`display`，请求无 `wait`/`timeoutMs`，`agent`/`signal` 透传；与 `src__index.ts:401–441` 的 `validateAsk` 逐项吻合。
2. 新增人工签收判定与合并：`lib/task.js:243–259` 按 id 对比 `hasHumanSignoff`；已签收步骤的重复 `step`／`steps` 全量替换／后续 `completed` 不再 ask；一次多个新增签收只 ask 一次且 detail 只列新增项（`test/human-gate-approval.test.js:241–259,406–442,448–484`）。
3. 时序与零写入：create 审批在 task.json/模板/项目模板/runtime pointer 任何写盘前（`lib/task.js:807–813` 先于 816）；update 审批在全部校验与 `storedGate`/`checkStepsCompletion`/`checkGitCleanliness` 之后、唯一写盘前（`lib/task.js:1303–1336`）；拒绝/无服务/无 agent/subagent/官方错误码/未知异常 → `[trellis/human_gate]`、零写入、不抛未捕获异常（`lib/index.js:647,654–706`；`lib/task.js:272–296`）。
4. 双阶段门禁未削弱：`applyStepUpdate`/`completionGate`/`checkStepsCompletion` 零改动，旧测试仍绿；`cascadeParentStatus` 自动步骤为 `verification:'none'` 不构成绕过。
5. 记录层无 hook 默认 fail-closed，且 hook 仅在新增签收时以 `(steps, { slug, title, action })` 调用一次、调用时任务尚未写盘（`lib/task.js:272–296,807–813,1323–1333`；测试 535–613）。
6. 文档与提示词同步：breadcrumb、refactor skill/templates、README/README_EN、CHANGELOG 均已更新，无旧引导残留在现行文案中。
7. 兼容性：`npm test` 462 pass / 0 fail / 0 skipped（exit 0）；AI/none 步骤、无 `userQuestions` profile 的非 human 流程、subagent 的 AI 步骤路径不受影响；create/update 参数 schema 已声明 `verified`/`verifiedBy`（`lib/index.js:757–759,1161–1162,1176–1177`），无新增配置项、无版本号变更。

## check 阶段全量终审（lead，round 1 之后）

- 改动集（工具算出）：`git rev-parse --show-toplevel` = `C:/Code/projects/dsh-trellis-sun`；`git rev-parse HEAD` = `357740d7b5b19c6e9d0945e7987b96191fd332ad`；`git diff --name-only HEAD` 10 个已跟踪文件（`CHANGELOG.md`、`README.md`、`README_EN.md`、`lib/breadcrumb.js`、`lib/index.js`、`lib/task.js`、`skills/_templates/refactor/refactor-design.md`、`skills/_templates/work-types.md`、`skills/dsh-trellis-sun-refactor/SKILL.md`、`test/native-steps.test.js`）+ `git status --porcelain` 未跟踪的 `test/human-gate-approval.test.js` 与任务目录 `.trellis/tasks/feat-12-29-human-gate-approval/`。与上表覆盖清单一致，无新增/遗漏文件。
- R1–R4 修复后复验：
  - `npm test`（全量）：exit 0，`# tests 462 / # pass 462 / # fail 0 / # skipped 0`。
  - `node --test test/human-gate-approval.test.js`：exit 0，15/15 pass（新增断言均在其中）。
  - `node --check`：`lib/task.js`、`lib/index.js`、`lib/breadcrumb.js`、`test/human-gate-approval.test.js`、`test/native-steps.test.js` 全部 0；`git diff --check` 0。
  - 变异验证复跑（同步更新后的测试到临时副本 `%TEMP%\dsh-human-gate-mut`，仓库未触碰）：基线 15/15 pass；(a) 删除 update 审批调用 → 9 fail；(b) 拒绝/跳过/custom 当通过 → 2 fail；(c) 审批挪到写盘之后 → 6 fail；(d) 审批挪到完成/Git 门禁前 → 2 fail；(e) 记录层无 hook 静默放行 → 1 fail；全部被测试捕获，副本已恢复。日志 `%TEMP%\dsh-human-gate-mutations2.log`。
  - spec-delta 机械核对复跑（`%TEMP%\check-new-specdelta.mjs`）：A1 锚点不存在、M1 旧文本在当前 spec 中（LF 归一化）、`failed=0`。
  - 设计/规格措辞扫描：`lib.execute`、`requestHumanApproval(ctx`、native-steps 承载记录层用例等旧表述 0 命中。
- AC1–AC6 对照：AC1 payload（`lib/index.js:678–687` + 测试 186–239）；AC2 拒绝/跳过/空选/custom/关闭/中止/PROVIDER_ERROR/未知异常 → `[trellis/human_gate]` 且零写入（测试 265–341、create 被拒 290–302）；AC3 无 agent/无服务/subagent/官方错误码/父会话接续（347–400）；AC4 非签收与校验/阶段耦合/完成/Git 门禁 0-ask、已签收不重复 ask（448–536、记录层 548–676）；AC5 全量测试 462 pass + 5 项变异；AC6 breadcrumb/技能/README/CHANGELOG 文案断言（678–713）。
- 文档小审：round 1 三份文档 S1–S4 均通过；R1–R3 与 `formatStepReminder` 措辞修正后 S1 引用保持能落地（design 改为真实符号与调用点），无新增 S1/S2/S3 命中。
- 结论：**check 全绿**，R1–R4 已 fixed，无待修项。残余人工验证项不变：真实 desktop/Web 通用问答卡的呈现、关闭/驳回交互需人工冒烟，mock 测试只证调用契约、写盘顺序与错误映射。
