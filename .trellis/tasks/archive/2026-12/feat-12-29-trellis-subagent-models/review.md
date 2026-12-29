# Feature Code Review

status: passed   # round 2：R1–R4 已处理；0 blocking / 0 major / 0 minor open（R2 深度提示子项显式 wontfix）
snapshot: bd7b7e2ea5e8756a640d969bf05d539c635d5829
base: bd7b7e2ea5e8756a640d969bf05d539c635d5829
round: 2

> 评审对象：相对 HEAD `bd7b7e2ea5e8756a640d969bf05d539c635d5829` 的**工作树未提交改动**（已跟踪 diff + 未跟踪新文件）。snapshot/base 按要求均记 `git rev-parse HEAD`；未跟踪文件不在 HEAD 中，清单以 `git status --porcelain` 为准。
>
> 本文件保留 round 1 的发现与状态，并追加 round 2 增量复查（修复验证）结果。

## Round 2 增量复查摘要

- 对比 round 1 的工作树（同一 HEAD、未提交改动），本轮变化集中在：
  - `lib/subagent-models.js`：`createRoleTool` 的 `defineTool` 增加 `host: 'independent'`（132 行）与共享 `guidance`（134-140 行，section `tool:subagent`、order `TOOL_SUBAGENT`）；新增 `DELEGATION_SECTION`（18 行）。
  - `test/subagent-models.test.js`：测试 1 增加 `def.host === 'independent'`、`def.guidance.section === 'tool:subagent'`、`def.guidance.order === 'TOOL_SUBAGENT'` 断言（129-131 行）；新增 9 号执行用例（313-352 行，总计 10 个 `test(...)`）直接验证 `resolveRoleAgentOptions` 的相等路由省略、槽失败回退、取消防重抛、不同路由+effort；导入 `resolveRoleAgentOptions`（9 行）。
  - `prd.md`、`design.md`、`spec-delta.md`：按 R1/R2/R4 更新表述（host/guidance 对齐、`MODEL_UNAVAILABLE` 的真实宿主语义、直接单测与回归锚点；spec-delta A1 明示“不额外注册深度系统提示”）。
  - `CHANGELOG.md`：计数更新为 `472 pass / 0 fail / 0 skipped`、`10 条 / 10 tests`，并写明 `host: 'independent'` 与共享 `tool:subagent` guidance。
  - `task.json`：s1–s4 已为 `completed` 且 `verified: true`；s5 仍 `pending`（review + check 收尾中）。
- 其余改动文件（README/README_EN/cordis.patch.yml/lib/index.js/package.json/pnpm-lock.yaml/skills 三处/test/dsh-04-compat.test.js）相对 round 1 未变。
- 独立验证结论：`npm test` 472 pass / 0 fail / 0 skipped；定向单测 10/10；`node --check` 四文件 exit 0；`git diff --check` exit 0；四项变异基线 10/10 均转红（3/5/7/2 fail）；spec-delta 机械核对 failed=0；frozen-lockfile 一致。**round 2 无 blocking / 无 major / 无 open minor；R2 的深度系统提示子项显式 wontfix（理由见 R2 round 2 证据）。**

## Diff 范围

- 快照 / base：`bd7b7e2ea5e8756a640d969bf05d539c635d5829`（`git rev-parse HEAD`，round 1、round 2 相同；均基于工作树未提交改动）
- 已跟踪修改（11 个，`git diff --stat`：`11 files changed, 72 insertions(+), 15 deletions(-)`，与 round 1 相同）：
  - `CHANGELOG.md` (6+/2-)、`README.md` (4+)、`README_EN.md` (4+)、`cordis.patch.yml` (8+)、`lib/index.js` (11+)、`package.json` (5+)、`pnpm-lock.yaml` (15+)、`skills/_templates/work-types.md` (5+/5-)、`skills/dsh-trellis-sun-channel/SKILL.md` (2+)、`skills/dsh-trellis-sun-feat/SKILL.md` (11+/8-)、`test/dsh-04-compat.test.js` (1+)
- 未跟踪新增（不在 HEAD）：
  - `lib/subagent-models.js`（当前 216 行；round 1 为 204 行）
  - `test/subagent-models.test.js`（当前 393 行，10 个 `test(...)`；round 1 为 349 行、9 个）
  - `.trellis/tasks/feat-12-29-trellis-subagent-models/`：`prd.md`、`design.md`、`spec-delta.md`、`task.json`、`review.md`（本文件）
- 复现：`git status --porcelain` 与上列一致；`git diff --check` exit 0（仅 git 的 LF→CRLF 提示，无空白错误）。

## 覆盖清单（改动集里每个文件都要有结论）

| 文件 | 结论 | 依据（规则 + 命令/行号/输出） |
|------|------|--------------------------------|
| `CHANGELOG.md` | 通过 | 新增中英 auxiliary-model 条目，并更新为 `472 pass / 0 fail / 0 skipped`、`10 条 / 10 tests`、`host: 'independent'` 与共享 `tool:subagent` guidance（grep 命中 `CHANGELOG.md:23,46`）；“七个 DSH peer（含 `@deepseek-ai/dsh-auxiliary-model`）”与 `package.json:67-76` 实际 7 个 DSH peer 一致；计数与实测一致（472 pass、10 个 test）。 |
| `README.md` | 通过 | 核心特性与工具表新增三个角色工具、设置入口（设置 → 模型；插件 → dsh-trellis-sun → 设置）、默认主模型/回退、依赖；工具名与 `lib/subagent-models.js:24,31,38` 一致。 |
| `README_EN.md` | 通过 | 与中文 README 同内容（Settings → Models / Plugins → dsh-trellis-sun → Settings），三个工具名一致。 |
| `cordis.patch.yml` | 通过 | 第 14-19 行新增 3 行 `@deepseek-ai/dsh-auxiliary-model/slot`（id `auxiliary-model-trellis-code-review` / `-doc-review` / `-impl`），无 `config`；与官方 `dsh-base/cordis.patch.yml` 的 `auxiliary-model-*` 行同形；测试 `test/subagent-models.test.js:360-367` 正则断言通过。 |
| `lib/index.js` | 通过 | 第 76 行引入 `declareRoleSlots`/`registerSubagentRoleTools`；第 1451-1454 行在主 ctx 声明槽、在 `ctx.inject(['subagents'], ...)` 子 fiber 注册角色工具（与既有 `ctx.inject(['webServer','sessions'], ...)` 模式一致）；第 480 行顶层 `inject: ['fs', 'skills', 'tools']` 未变；`npm test` 472 pass。 |
| `package.json` | 通过 | peer `>=0.4.0-rc.1 <0.5.0-0`（70 行）、`peerDependenciesMeta` optional（96-98 行）、dev `0.4.0-rc.1`（81 行）；`files` 含 `lib` 可随包发布新模块；compat 测试验证 installedVersion=0.4.0-rc.1。 |
| `pnpm-lock.yaml` | 通过 | diff 同步 importer（dsh-auxiliary-model 0.4.0-rc.1 specifier/version）、packages 与 snapshots 三段；独立执行 `npx pnpm@10.20.0 install --frozen-lockfile --ignore-scripts --offline` → `Lockfile is up to date` / `Already up to date` / exit 0（round 2 依赖/锁文件未变，复跑仍一致）。 |
| `skills/_templates/work-types.md` | 通过 | 第 179-186 行子代理表与派发协议改为三个角色工具并写明回退官方 `subagent`、设置入口、`subagent_fork` 不用于角色派发；测试 10 断言三处技能均含三工具名与回退措辞（`test/subagent-models.test.js:375-382`）。 |
| `skills/dsh-trellis-sun-channel/SKILL.md` | 通过 | 第 26 行派发段落按角色选择三工具、默认主模型/设置入口/回退官方 `subagent`；未残留“直接调官方 subagent”旧派发句（`Select-String` 全文检查通过）。 |
| `skills/dsh-trellis-sun-feat/SKILL.md` | 通过 | 第 119、134、136 行及第 165-175 行调度表：review→`subagent_review`、小审/大审→`subagent_doc_review`、impl→`subagent_impl`，均写明角色工具不可用时回退官方 `subagent`；未残留旧派发句。 |
| `test/dsh-04-compat.test.js` | 通过 | 第 16 行 `DSH_PACKAGES` 加入 `'@deepseek-ai/dsh-auxiliary-model'`；compat 测试 6/6 通过（npm test 中通过）。 |
| `lib/subagent-models.js`（新增） | 通过（round 2 已修复 R1/R2） | 槽/解析/工具契约主体正确：`declareRoleSlots`（56-67 行）三槽 id/label/primary/inherit；`resolveRoleAgentOptions`（95-114 行）每次调用 resolve、失败回退省略 agentOptions、`signal.aborted` 重抛（101 行）；`execute`（177-199 行）无 agent 报错带 `[trellis/subagent_model]` 前缀、请求字段与官方 `SubagentActivationSpec` 对齐；`isConcurrencySafe`（176 行）为真。round 2 增加 `host: 'independent'`（132 行，含 129-131 行风险注释）与 `guidance`（134-140 行，section/order/retirement/text 对齐官方），测试 1 断言 host/guidance（`test/subagent-models.test.js:129-131`）；官方 `resolveChildAgentOptions` 证明 route 相等省略与显式同路由在 maxTokens/effort 上等价。深度 `systemPrompt.context` 不实现，见 R2 round 2 判定。 |
| `test/subagent-models.test.js`（新增） | 通过（round 2 已修复 R4） | mount 真实插件 + 真实 `AuxiliaryModel` 服务 + 假 `subagents`，10 个用例覆盖 AC1–AC6；测试 1 断言 host/guidance；新增直接单测（313-352 行）在父模型存在下验证相等路由省略、槽失败回退、取消防重抛、不同路由+effort；独立变异证明非形式化（见验证证据）；测试 6（254-282 行）保留 `parentModel: null` 的 mount 级“插件不阻断/取消”验证，文档已按真实宿主语义收紧。 |
| `.trellis/tasks/feat-12-29-trellis-subagent-models/task.json` | 通过（round 2 已修复 R3） | s1/s2/s3/s4 均为 `status: completed` 且 `verified: true`（15/30/45/60 行与 23/38/53/68 行），s5 为 `pending`、`verified: false`（75/82 行），符合“review + check 收尾中”的状态；顶层 `status=in_progress`/`stage=review` 自洽。 |
| `.trellis/tasks/feat-12-29-trellis-subagent-models/prd.md` | 通过 | round 2 文档小审 S1–S4 全通过；AC2 已改为“继续调用 `startActivation`（插件不阻断；真实宿主父 Agent 无模型时由官方启动校验返回 `MODEL_UNAVAILABLE`，错误原样传播）”（34 行）；AC1–AC6 与 design/测试逐条可对应。 |
| `.trellis/tasks/feat-12-29-trellis-subagent-models/design.md` | 通过 | round 2 文档小审 S1–S4 全通过；`status: approved`；createRoleTool 描述已含 `host:'independent'`/guidance（37 行）；解析失败回退表述（102 行）与验证计划第 8 条（124 行）已对齐真实宿主语义并纳入直接单测；验证计划第 1 条含 host/guidance 断言（117 行）；实现与方案一致。 |
| `.trellis/tasks/feat-12-29-trellis-subagent-models/spec-delta.md` | 通过 | round 2 文档小审 S1–S4 全通过；A1 新增“工具声明对齐官方 spawn 工具”bullet（28 行，含 `host: 'independent'`/共享 guidance/不额外注册深度系统提示），默认与回退语义（27 行）与代码/PRD 一致；回归锚点（31 行）覆盖新断言；独立机械核对 A1 锚点未出现、M1/M2 旧文本各 1 次、新文本 0 次，`failed=0`（归档时合并，当前 spec 未提前改）。 |
| `lib/meta.js` / `lib/settings.js` / `lib/client.js`（未改动） | 通过 / 无适用规范 | 本任务不新增 Trellis 自有配置字段或客户端 UI（由官方设置页自动发现槽）；`SCHEMA` 未变，`npm test` 的 settings-projection 等全量用例 472 pass。 |
| 官方机制接缝（只读核对） | 通过（R1/R2 修复后对齐） | `node_modules/@deepseek-ai/dsh-auxiliary-model/src/index.ts`：`bindSlot`（132-159）在无服务时 `capture(descriptor, primary)`、有服务时 `select`（224-245）；`defaultModel 'primary'` 走父路由、`defaultEffort 'inherit'` 在 `source==='auxiliary'` 且无 override effort 时才传共享 `reasoningEffort`，与实现一致；`capture`（71-92）在无路由抛 `AUXILIARY_MODEL_UNAVAILABLE`。`dsh-subagent/src/index.ts:221,249` 存在 `resolveMaxDepth(configured?)`、`startActivation(spec)` 且字段与调用匹配；`child-agent.ts:75-93` `resolveChildAgentOptions` 证明省略/同路由语义。`dsh-tool-subagent` 的 `agentOptions` 挂载时静态固定且不读 auxiliary 槽，故“角色薄工具 + 每次 resolve”路线正确。官方 `dsh-tool-subagent/src/index.ts:212` `host: 'independent',`、`:213` `guidance: {`、`:374` `ctx.systemPrompt.context({`；本仓角色工具已对齐 `host` 与 `guidance`（深度 `systemPrompt.context` 见 R2 判定）。 |

## 发现

| 编号 | 级别 | 问题 | 文件:行号 | 引用原文 | 证据（命令/输出） | round 1 状态 | round 2 状态 |
|------|------|------|-----------|----------|------------------|--------------|--------------|
| R1 | blocking | 角色工具未声明 `host: 'independent'`：在显式启用 exec-host 并选择非本机执行主机的会话/工作区中，角色工具调用会在工具管线准备阶段以 `HOST_UNSUPPORTED` 被拒，永远到不了 `startActivation`；官方 spawn `subagent` 声明了 `'independent'`，同一会话可正常工作。默认本地会话不受影响，但角色工具是官方 `subagent` 的替代，官方接缝误用导致远程主机场景功能缺失。 | 原判定 `lib/subagent-models.js:126-164`（缺 `host`）；官方对照：app.asar 内 `dsh/node_modules/@deepseek-ai/dsh-tool-subagent/src/index.ts:212`；契约：`node_modules/@deepseek-ai/dsh-tools/src/contracts.ts:109-111`、`src/pipeline.ts:283-294` | 原判定：本仓 `return defineTool({`（126）… `isConcurrencySafe: () => true,`（164）无 `host`；官方 `host: 'independent',`（index.ts:212）；契约原文 `Omitted: the tool runs only on the local host, and a call that targets another host fails as \`HOST_UNSUPPORTED\` before policy.`（contracts.ts:109-111）；`if (host !== undefined && definition.host !== 'bound') { throw new HostUnsupportedError(definition.name, host.id) }`（pipeline.ts:290-291） | round 1：1) `Select-String -Path lib\subagent-models.js -Pattern 'host|guidance|systemPrompt|defineTool'` 仅命中 `L14 import { defineTool } ...` 与 `L126 return defineTool({`，无 `host`；2) 以 Node 读 `%TEMP%\asar-index.json` + app.asar 的官方源码（脚本 `%TEMP%\probe-rv-hostline.mjs`）输出 `212: host: 'independent',`；3) `dsh-tools/README.zh.md` “在执行主机上运行工具”节原文：`目标为某个主机的调用，除非其工具声明了 'bound'，都会在策略之前以 HOST_UNSUPPORTED 失败，不会回退到本地主机。`；4) `dsh-exec-host-policy/src/switch-style.ts:24-28` `SwitchStyle.derive` 对所有非 explicit/independent 条目绑定所选执行主机。 | open | **fixed** |
| R2 | minor | 角色工具未声明官方共享的 `guidance`（`tool:subagent` section）与 `systemPrompt.context` 深度提示：DSH 的委托指引段只会列出带同一 guidance 的工具，角色工具不会出现在 “Start independent delegations with …” 列表中；子代理达到 maxDepth 时的 “remaining levels 0” 提醒也不会对该工具显示（调用仍会被官方运行时拒绝并原样报错）。功能可经工具 schema 与 Trellis 技能指令使用，故非阻断。 | 原判定 `lib/subagent-models.js:126-164`（无 `guidance`/`systemPrompt.context`）；官方对照：app.asar 内 `dsh-tool-subagent/src/index.ts:213`（`guidance: {`）、`:374`（`ctx.systemPrompt.context({`） | 原判定：本仓 defineTool 仅含 `name`/`description`/`parameters`/`output`/`isConcurrencySafe`/`execute`；官方 `guidance: {` 与 `ctx.systemPrompt.context({`；`node_modules/@deepseek-ai/dsh-tools/src/index.ts:202-205` `guidanceText` 以同 section 注册且对当前 scope 可见的工具集合生成 `available` | round 1：`%TEMP%\probe-rv-hostline.mjs` 输出 `212: host: 'independent',` / `213: guidance: {` / `374: ctx.systemPrompt.context({`；`Select-String lib\subagent-models.js` 无 `guidance`/`systemPrompt` 命中。 | open | **fixed（guidance）/ wontfix（深度系统提示）** |
| R3 | minor | `task.json` 步骤状态未与验证结果/任务背景同步：s1、s4 仍为 `in_progress`，s2、s3 仍为 `pending`（s1–s4 均 `verified: true`），s5 仍为 `pending`；不阻塞本轮代码结论，但收尾 check/complete 前须用 `task_update` 推进为 `completed`（s5 待 check 后完成）。 | 原判定 `.trellis/tasks/feat-12-29-trellis-subagent-models/task.json:15,30,45,60,75`（status）与 `:23,38,53,68,82`（verified） | 原判定：`"status": "in_progress",`（15 行 s1）、`"status": "pending",`（30 行 s2）、`"status": "pending",`（45 行 s3）、`"status": "in_progress",`（60 行 s4）、`"status": "pending",`（75 行 s5）；`"verified": true,`（23/38/53/68 行） | round 1：`Get-Content .trellis\tasks\feat-12-29-trellis-subagent-models\task.json -Raw \| ConvertFrom-Json \| ...` 输出 `s1 status=in_progress verified=True` / `s2 status=pending verified=True` / `s3 status=pending verified=True` / `s4 status=in_progress verified=True` / `s5 status=pending verified=False`。 | open | **fixed** |
| R4 | minor | AC2 的“槽解析抛错（如无主模型）时同样不带 `agentOptions` 并成功启动”只在假 `subagents` 服务下成立：真实宿主在父 Agent 无模型时，官方 `startActivation` 会因缺少 provider/model 抛 `MODEL_UNAVAILABLE`；测试 6 用 `parentModel: null` + 假 `startActivation` 只证明了“插件不阻断、省略 agentOptions、继续委派”，不能证明无主模型时真实启动成功。代码回退语义本身符合 design，建议把 AC2 措辞收紧为“由官方启动校验报错并原样传播”，或补一条“父模型存在但槽解析失败（如 `isModelInCatalog` 拒绝）”的回退用例。 | 原判定 `test/subagent-models.test.js:251-264`（257 行 `parentModel: null`）；`prd.md:34`；官方：app.asar 内 `dsh-subagent/src/model-selection.ts:15-18`、`dsh-subagent/README.zh.md:81` | 原判定：测试 `parentModel: null,`（257）与 `await m.call(...)` → 断言 `'agentOptions' in subagents.calls[0] === false`；官方 `if (!provider || !model) { throw new SubagentError('subagent startup requires a provider and model; select both before creating a child', 'MODEL_UNAVAILABLE') }`；README `创建需要完整的 provider/model 选择。` | round 1：`%TEMP%\probe-rv-lines.mjs` 输出 `model-selection.ts:15: if (!provider || !model) {` / `:17: 'subagent startup requires a provider and model; select both before creating a child',` / `:18: 'MODEL_UNAVAILABLE',` / `README.zh.md:81: ... 创建需要完整的 provider/model 选择。`；`test/subagent-models.test.js:79` 注释 `parentModel: null models a calling agent without a model service.` | open | **fixed** |

### Round 2 修复证据（按 R 编号）

#### R1 — fixed

- 当前 `lib/subagent-models.js:127-133`：

```text
  return defineTool({
    name: role.toolName,
    // Match the official spawn subagent tool: these delegations take no
    // target machine. Omitting `host` would make a call targeting a
    // non-local exec host fail as HOST_UNSUPPORTED before policy.
    host: 'independent',
    description: role.description,
```

- 当前 `test/subagent-models.test.js:129`：`assert.equal(def.host, 'independent')`。
- 复核输出：`Select-String -Path lib\subagent-models.js -Pattern "host: 'independent'|guidance:|const DELEGATION_SECTION"` → `lib/subagent-models.js:18: const DELEGATION_SECTION = 'tool:subagent'`、`:132: host: 'independent',`、`:134: guidance: {`；官方 asar 行仍为 `212: host: 'independent',`（`%TEMP%\probe-rv-hostline.mjs`）。
- 判定：与官方 `dsh-tool-subagent` 的 host 语义对齐；远程 exec-host 会话不会再于策略前被 `HOST_UNSUPPORTED` 拒绝。测试断言覆盖。**fixed。**

#### R2 — fixed（guidance）/ wontfix（深度系统提示）

- 当前 `lib/subagent-models.js:134-140` 已声明：

```text
    guidance: {
      section: DELEGATION_SECTION,
      order: 'TOOL_SUBAGENT',
      retirement: 'The subagent delegation tools are no longer available. Their instructions no longer apply.',
      text: (available) =>
        `Start independent delegations with ${available.map((name) => `\`${name}\``).join(' or ')} together in one assistant message and continue useful work while they run. The concurrency limit of all the subagents is ${subagents.maxActiveSubagents}. ...`,
    },
```

- 当前 `test/subagent-models.test.js:130-131`：`assert.equal(def.guidance.section, 'tool:subagent')`、`assert.equal(def.guidance.order, 'TOOL_SUBAGENT')`。
- 复核输出：`node --test test/subagent-models.test.js` 10/10 pass；`guidance` 断言在测试 1 中执行通过。
- **guidance 部分判定：fixed**——section/order/retirement/text 与官方 `dsh-tool-subagent/src/index.ts:213-222` 对齐，角色工具会进入共享 `tool:subagent` 指引的可用列表，且并发上限取自真实 `subagents.maxActiveSubagents`。
- **深度系统提示（`ctx.systemPrompt.context` “remaining levels 0”）部分判定：wontfix（显式保留为 minor 的不实现项，理由如下，不抹掉）**：
  1. 它只是系统提示层的提醒；超出 `maxDepth` 时官方 `startActivation` 经 `resolveChildDepth(parent, maxDepth)` 仍抛出深度错误并原样传播（`dsh-subagent/src/child-agent.ts:89-96` 的 `resolveChildDepth` 校验，`lib/subagent-models.js:185-197` 请求带 `maxDepth`），功能正确性不依赖该提示；
  2. 本插件 `lib/index.js` 顶层未注入 `systemPrompt`，为一条非 AC 要求的提示新增服务依赖/测试 fake 会扩大依赖面；
  3. Trellis 技能已限制角色派发由主会话负责并禁止无界递归；
  4. round 2 已在 `spec-delta.md:28` 明确记录“不额外注册深度系统提示（超出深度时官方 startActivation 仍按 maxDepth 拒绝并原样报错）”，避免常驻 spec 与实现漂移。
- 因此 R2 的不实现子项保持为已记录的 minor/wontfix，不构成 blocking。

#### R3 — fixed

- 当前 `task.json` 校验输出：

```text
s1 status=completed verified=True verifiedBy=ai
s2 status=completed verified=True verifiedBy=ai
s3 status=completed verified=True verifiedBy=ai
s4 status=completed verified=True verifiedBy=ai
s5 status=pending verified=False verifiedBy=ai
```

- 复核命令：`Get-Content .trellis\tasks\feat-12-29-trellis-subagent-models\task.json -Raw | ConvertFrom-Json | Select-Object -ExpandProperty steps | ForEach-Object { "$($_.id) status=$($_.status) verified=$($_.verified) verifiedBy=$($_.verifiedBy)" }`。
- 判定：s1–s4 `completed` + `verified: true`，s5 `pending`（review + check 未完成时保持 pending 合理）。**fixed。**

#### R4 — fixed

- 当前 `test/subagent-models.test.js:313-352` 新增直接单测：

```text
test('resolveRoleAgentOptions omits inheritance-equivalent routes, falls back on slot failures, and rethrows cancellation', async () => {
  const parent = { model: { current: () => PARENT_MODEL } }
  ...
  assert.equal(await resolveRoleAgentOptions(parent, equalSlot, undefined), undefined)
  ...
  assert.equal(await resolveRoleAgentOptions(parent, failingSlot, undefined), undefined)
  ...
  await assert.rejects(() => resolveRoleAgentOptions(parent, failingSlot, controller.signal), /stop-here/)
  ...
  assert.deepEqual(await resolveRoleAgentOptions(parent, differentSlot, undefined), {
    provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'low',
  })
})
```

- 该用例在**父模型存在**（`parent.model.current()` 返回 `PARENT_MODEL`）的前提下验证：相等路由无 effort → `undefined`；`slot.resolve` 抛 `AUXILIARY_MODEL_UNAVAILABLE` → `undefined`（不依赖无父模型）；同一 stub 在已中止 signal 下重抛 abort（`/stop-here/`）；不同 route + requestedEffort → 完整 `{provider, model, reasoningEffort}`。直接证明槽解析失败回退不依赖“无父模型”这一特殊情形。
- 文档同步核对：
  - `prd.md:34` AC2：`没有 auxiliaryModel 服务或槽解析抛错（如 AUXILIARY_MODEL_UNAVAILABLE）时同样不带 agentOptions 并继续调用 startActivation（插件不阻断；真实宿主在父 Agent 无模型时由官方启动校验返回 MODEL_UNAVAILABLE，该错误原样传播）`；
  - `design.md:102`：`角色工具只负责省略 agentOptions 并继续调用官方 startActivation，若父 Agent 本身没有模型，官方启动校验会以 MODEL_UNAVAILABLE 拒绝并原样传播（不吞）`；
  - `design.md:124` 验证计划第 8 条：保留 `parentModel: null` 的 mount 级假 subagents 用例并注明“真实宿主父模型缺失时由官方启动校验以 MODEL_UNAVAILABLE 拒绝并原样传播”，并要求直接调用 `resolveRoleAgentOptions(parent, throwingSlot)` 断言返回 `undefined`；
  - `spec-delta.md:27`：`没有 auxiliaryModel 服务或 slot.resolve 抛错（AUXILIARY_MODEL_UNAVAILABLE 等）时同样省略并继续委派（父 Agent 无模型时由官方启动校验以 MODEL_UNAVAILABLE 拒绝，插件不吞、不阻断）`。
- 测试 6（`test/subagent-models.test.js:254-282`）仍保留 `parentModel: null` 的 mount 级回退/取消用例，并在 `design.md:124` 明确其只证明插件不阻断；符合“保留 mount 级覆盖 + 直接单测补真实语义”的要求。
- 测试/变异证据：定向单测 10/10 pass；变异 (d) 槽失败改抛出时 `# pass 8 / # fail 2`，转红用例 6 与 9（新单测对回退语义敏感）；变异 (a) 转红 4、5、9（新单测对路由/effort 敏感）。**fixed。**

## 验证证据

- `dsh-trellis-sun-check`：本轮由 reviewer 执行独立代码评审与下列验证；`dsh-trellis-sun-check` 作为 review 之后的 check 阶段由 check 流程执行（s5 仍 `pending`）。本 review.md 的 `passed` 表示代码评审范围内 0 blocking，不替代 check 流程。
- `npm test`（全量，round 2 独立执行，退出码 0）：`# tests 472` / `# pass 472` / `# fail 0` / `# cancelled 0` / `# skipped 0`；包含 `test/subagent-models.test.js` 的 10 个用例。
- 定向 `node --test test/subagent-models.test.js`（独立执行，退出码 0）：`# tests 10` / `# pass 10` / `# fail 0` / `# skip 0`；新增直接单测（第 9 个执行用例）通过。
- `node --check`（独立执行）：`lib/subagent-models.js`=0、`lib/index.js`=0、`test/subagent-models.test.js`=0、`test/dsh-04-compat.test.js`=0。
- `git diff --check`：退出码 0；仅 git 输出 `LF will be replaced by CRLF` 提示（`pnpm-lock.yaml`、`test/dsh-04-compat.test.js`），无空白错误。
- 变异验证（round 2 独立执行 `node "$env:TEMP\dsh-subagent-models-mutate.mjs"`，只改 `%TEMP%\dsh-subagent-models-mut` 临时副本，不触碰仓库；脚本结束恢复副本；临时副本 216/393 行与工作树一致）：
  - 基线（未变异副本）：`# tests 10 / # pass 10 / # fail 0`，exit 0
  - (a) `resolveRoleAgentOptions` 恒 `undefined`（忽略角色槽）：`# pass 7 / # fail 3`，转红用例 4、5、9
  - (b) 删除“route==parent 且无 effort → 省略 agentOptions”分支：`# pass 5 / # fail 5`，转红用例 1、3、4、5、9
  - (c) 只注册前两个角色工具：`# pass 3 / # fail 7`，转红用例 1、2、3、4、5、6、8
  - (d) 槽解析失败改为重新抛出（不 fallback）：`# pass 8 / # fail 2`，转红用例 6、9
  - 结论：四项变异均有对应用例转红，测试对 AC3 路由、默认省略、注册完整性与回退语义敏感；新单测（用例 9）对 (a)(b)(d) 敏感。
- spec-delta 机械核对（round 2 独立执行 `node "$env:TEMP\check-subagent-models-specdelta.mjs"`，对工作树 spec 做 CRLF→LF 归一化）：`A1 A-anchor-absent= true | blocks= 1`；`M1 M-old-occurrences= 1 M-new-occurrences= 0`；`M2 M-old-occurrences= 1 M-new-occurrences= 0`；`failed=0`，exit 0。
- 锁文件/依赖一致（round 2 独立执行）：`npx pnpm@10.20.0 install --frozen-lockfile --ignore-scripts --offline` → `Lockfile is up to date` / `Resolution step is skipped` / `Already up to date` / exit 0；仅提示当前 Node v22.13.1 与 `engines.node`（`package.json:64`，本任务未改）不匹配。
- 只读源码核对（Node 读 `%TEMP%\asar-index.json` + `C:\SoftWare\DSH\_upgrade\_probe-empty\resources\app.asar`）：`dsh-subagent/src/index.ts:221,249` 存在 `resolveMaxDepth(configured?)`、`startActivation(spec)`；`dsh-subagent/src/child-agent.ts:75-93` `resolveChildAgentOptions` 先继承父 `model.current()` 与 `parent.options.maxTokens`，再合并 requested，route 变化且无 requested effort 时删除继承 effort → 证明实现选择“route 相同且无 effort 时省略 agentOptions”与官方继承语义等价（maxTokens 始终继承）；`dsh-tool-subagent` 的 `Config.agentOptions` 为挂载期静态配置，不读 auxiliary 槽 → 设计选型正确；`dsh-base/cordis.patch.yml` 含 `- id: auxiliary-model` / `name: '@deepseek-ai/dsh-auxiliary-model'` 与 `auxiliary-model-session-title/timeline-report/translation/auto-review` 行 → 宿主随包提供 auxiliary-model 服务与槽行；官方 `dsh-tool-subagent/src/index.ts:212` `host: 'independent',`、`:213` `guidance: {`（round 2 已与角色工具对齐），`:374` `ctx.systemPrompt.context({`（深度提示显式不实现，见 R2）。
- 工作树未被评审动作改动：`git status --porcelain` 仅列原 11 个已跟踪修改、2 个未跟踪新文件与未跟踪任务目录；review.md 为唯一本轮写入产物。

### 残余未验证项（未重启真实宿主）

- 真实桌面/Web 设置页中三个任务槽的渲染、保存、切换（“设置 → 模型”共享辅助模型行与“插件 → dsh-trellis-sun → 设置”三行）未在运行宿主验证；mock 只证明槽声明/解析请求契约与回退语义。
- 重启后真实委派中子会话的实际路由/推理等级投影未验证（需真实宿主与可用模型）。
- 发布安装（profile bundle 安装）下静态 `import { AuxiliaryModel } from '@deepseek-ai/dsh-auxiliary-model'` 的可解析性：本仓库 `node_modules` 可解析（npm test 472 pass）、lockfile 一致、宿主 `dsh-base` 组合包含该包；若目标宿主完全缺失该包，静态 import 会使插件加载失败（design 风险 1 已登记）。未在实际发布 profile 中安装验证，标为残余项。
- 深度提示（`ctx.systemPrompt.context`）显式不实现，见 R2 round 2 判定；官方运行时深度拒绝与错误传播由既有官方机制保证，但真实宿主超深度调用的提示体验未在实际界面验证。
- 当前环境 Node v22.13.1 低于 `package.json:64` 的 `engines.node`（`^24.22.3 || >=26.13.1`，本任务未改）；本轮测试在该环境通过。

## 文档审查（小审 S1–S4）

> round 2 重新对当前版本的 `prd.md` / `design.md` / `spec-delta.md` 逐维复审。

| 文档 | S1 引用能落地 | S2 无占位与空洞 | S3 验收可测 | S4 文内自洽 | 结论 |
|------|---------------|-----------------|-------------|-------------|------|
| `prd.md` | 通过 | 通过 | 通过 | 通过 | 通过 |
| `design.md` | 通过 | 通过 | 通过 | 通过 | 通过 |
| `spec-delta.md` | 通过 | 通过 | 通过 | 通过 | 通过 |

| 编号 | 维度 | 级别 | 问题 | 位置 | 引用原文 | 处理 |
|------|------|------|------|------|----------|------|
| — | — | — | 无 S1–S4 命中（不放行未证实意见） | — | — | — |

- 逐项依据（round 2 复审）：
  - **S1 引用能落地**：三份文档中的文件（`lib/subagent-models.js`、`lib/index.js`、`cordis.patch.yml`、`package.json`、`test/dsh-04-compat.test.js`、`test/subagent-models.test.js`、`skills/...`、`lib/meta.js`、`lib/settings.js`、`lib/breadcrumb.js`、`lib/state.js`、`lib/task.js`、`lib/client.js`、`test/human-gate-approval.test.js`）经 `glob`/`Test-Path`/源码核对均存在；工具名/任务 id/label 与 `lib/subagent-models.js:21-43` 一致；round 2 新增引用 `host: 'independent'`、`guidance`、`tool:subagent`/`TOOL_SUBAGENT`、`MODEL_UNAVAILABLE`、`resolveRoleAgentOptions` 均在代码/官方源码中可核对（`lib/subagent-models.js:132,134-140`、`prd.md:34`、`design.md:37,102,117,124`、`spec-delta.md:27-31`）；`design.md:65` 的 `lib/index.js` 行号约值（apply ~477、inject ~1445）与实际 486/1456 属“~”近似，不构成引用落空；`spec-delta.md` 的旧文本 M1/M2 经机械核对各在当前 spec 出现 1 次、新文本 0 次，A1 锚点尚未出现（归档时合并符合预期）。
  - **S2 无占位与空洞**：对三份文档检索 `TODO|待补|（略）|<...>` 无命中；各章节均有正文；`spec-delta.md` 的 `REMOVED` 为“无。”、末尾“合并记录”空表是模板规定的归档填写项（“实施者不要预填”），不是文档空洞；`prd.md` 的 `started subagent <name>`、`Active task: <task 目录路径>` 是格式占位符而非未完成内容。
  - **S3 验收可测**：`prd.md:33-38` AC1–AC6 逐条对应 `design.md:110-128` 的可执行命令与测试场景，测试入口 `test/subagent-models.test.js` 存在且 10 个用例通过、变异可判红；AC2 经 round 2 收紧后可准确判定：mount 级测试 6 证明插件不阻断/不带 `agentOptions`/取消不启动，直接单测（313-352 行）证明父模型存在时槽解析失败回退并省略、取消重抛、不同路由+effort 透传；`design.md:124` 已说明无父模型时真实宿主由官方 `MODEL_UNAVAILABLE` 拒绝并原样传播；残余人工验证项在 `design.md:129` 明确列出。
  - **S4 文内自洽**：三份文档内部工具名（`dsh_trellis_sun_subagent_review` / `_doc_review` / `_impl`）、槽 id（`trellis-code-review` / `trellis-doc-review` / `trellis-impl`）、默认值（`primary` / `inherit`）、依赖版本（peer `>=0.4.0-rc.1 <0.5.0-0`、dev `0.4.0-rc.1`）、补丁行 id（`auxiliary-model-trellis-*`）多处一致；round 2 的 AC2/回退语义在 `prd.md:34`、`design.md:102,124`、`spec-delta.md:27` 三处口径一致（`MODEL_UNAVAILABLE`、插件不阻断、错误原样传播、`agentOptions` 省略）；host/guidance 口径在 `design.md:37,117` 与 `spec-delta.md:28,31` 一致；`CHANGELOG.md:23,46` 的“472 pass / 10 条”与实测一致；`CHANGELOG.md:27,50` 的“七个 DSH peer”与 `package.json:67-76` 的 7 个 DSH peer 一致。

## 结论

- [x] 通过（round 2：0 blocking；含本轮独立验证与文档小审 S1–S4；`dsh-trellis-sun-check` 由 check 阶段执行）
- [ ] 需修复后重审
- 历轮状态（编号稳定，保留 open / fixed / wontfix；同一问题连续 3 轮 blocking 或总轮次超过 3 轮 → 转人工）：
  - **round 1**（snapshot `bd7b7e2ea5e8756a640d969bf05d539c635d5829`，工作树未提交改动）：status = **blocking**；R1 blocking open，R2 minor open，R3 minor open，R4 minor open；文档 S1–S4 全通过；独立验证 npm test 471/0/0、4 文件 node --check 0、git diff --check 0、四项变异基线 9/9 均转红（2/4/7/1）、spec-delta failed=0、frozen-lockfile 一致。
  - **round 2**（同一 HEAD `bd7b7e2ea5e8756a640d969bf05d539c635d5829`，当前工作树未提交改动）：status = **passed**；R1 **fixed**（`host: 'independent'` + 测试断言）；R2 **fixed（guidance）/ wontfix（深度系统提示，显式记录，见上）**；R3 **fixed**（s1–s4 completed）；R4 **fixed**（父模型存在下的直接单测 + 文档收紧）；当前 open blocking 0 / open major 0 / open minor 0；文档 S1–S4 全通过、无 DR 命中；独立验证 npm test 472/0/0、定向单测 10/10、4 文件 node --check 0、git diff --check 0、四项变异基线 10/10 均转红（3/5/7/2）、spec-delta failed=0、frozen-lockfile 一致。

### 无问题的关键点

- 三个角色槽：`trellis-code-review` / `trellis-doc-review` / `trellis-impl`，label 含 `en`+`zh`，`defaultModel: 'primary'`、`defaultEffort: 'inherit'`、`settingsNs: auxiliary-model-<task>`（`lib/subagent-models.js:56-67`；测试 2 断言；真实 `AuxiliaryModel` 服务 `list()` 核对）。
- 三个工具名、参数 `description`(required)/`name`(optional)/`prompt`(required)、输出 `{ kind: 'activation', name }`、`render` 为 `started subagent <name>`、`presentationMeta`、`isConcurrencySafe()===true`（`lib/subagent-models.js:126-200`；测试 1 断言）；`host: 'independent'` 与共享 `tool:subagent` guidance（section `tool:subagent`、order `TOOL_SUBAGENT`）已对齐官方 spawn 工具（测试 1 断言；round 2）。
- 默认/显式 `primary`/无 `auxiliaryModel` 服务/槽解析抛错时请求不带 `agentOptions`；`slot.resolve` 每次调用重新解析（测试 1/3/4/5/6/9；变异 (a)(b)(d) 验证）；`signal.aborted` 时重抛、不吞取消（`lib/subagent-models.js:100-102`；测试 6、9）。
- `auxiliary` 命中共享候选时仅该角色带 `agentOptions`，固定 `{provider, model}` + 可选 `reasoningEffort`，共享 `reasoningEffort` 经 `defaultEffort:'inherit'` 以 `requestedEffort` 传到子级；父路由相等且无 effort 时省略与官方 `resolveChildAgentOptions` 继承语义等价（maxTokens/effort 均等价，`dsh-subagent/src/child-agent.ts:75-93` 核对；测试 4/5/9）。
- 委派请求字段 `provider:'spawn'`、`delivery:'parent'`、`label: description`、`prompt:[{type:'text',text}]`、`parent: exec.agent`、`signal: exec.signal`、`name` 仅提供时传入、`maxDepth: resolveMaxDepth(undefined)`（有该方法时）、无 agent 时带 `[trellis/subagent_model]` 前缀错误且不调用 `startActivation`、`startActivation` 错误原样传播（`lib/subagent-models.js:177-199`；测试 1/6/7/8）。
- `subagents` 缺失时不注册 3 个角色工具、其余工具照旧；顶层 `inject` 仍为 `['fs','skills','tools']`（`lib/index.js:480,1451-1454`；测试 7；`dsh-04-compat.test.js` 通过）。
- 清单/依赖/锁文件：`cordis.patch.yml` 3 行 slot 无固定 `config`；`package.json` optional peer + dev + meta；`test/dsh-04-compat.test.js` 列表同步；`pnpm-lock.yaml` 一致（frozen-lockfile 离线安装 exit 0）。
- 技能/README/CHANGELOG 一致：feat/work-types/channel 均写三个角色工具、默认主模型/设置入口与回退官方 `subagent`，未发现“直接调官方 subagent”旧派发句残留；README/README_EN/CHANGELOG 三工具名与 auxiliary-model 说明齐全（测试 10 + `Select-String` 全量检查）；CHANGELOG 计数 472/10 与实测一致。
- 步骤状态：`task.json` s1–s4 `completed` 且 `verified:true`，s5 `pending` 合理；review.md 已更新为 round 2 / passed。
- 测试质量：mount 真实插件 + 真实 `AuxiliaryModel` 服务，10 个用例覆盖 AC1–AC6 的非形式化断言；新增直接单测在父模型存在下验证回退/取消/路由；四项变异均使对应用例转红（证据见上）。

## check 阶段全量终审（lead，round 2 之后）

- 改动集（工具算出，与 round 2 评审范围一致）：`git rev-parse HEAD` = `bd7b7e2ea5e8756a640d969bf05d539c635d5829`；`git diff --name-only HEAD` 11 个已跟踪文件（`CHANGELOG.md`、`README.md`、`README_EN.md`、`cordis.patch.yml`、`lib/index.js`、`package.json`、`pnpm-lock.yaml`、`skills/_templates/work-types.md`、`skills/dsh-trellis-sun-channel/SKILL.md`、`skills/dsh-trellis-sun-feat/SKILL.md`、`test/dsh-04-compat.test.js`）+ `git status --porcelain` 未跟踪的 `lib/subagent-models.js`、`test/subagent-models.test.js`、任务目录 `.trellis/tasks/feat-12-29-trellis-subagent-models/`。与上文覆盖清单逐文件对应，无遗漏文件。
- 终审命令与输出（本阶段重跑）：
  - `npm test`：exit 0，`# tests 472 / # pass 472 / # fail 0 / # skipped 0`（日志 `%TEMP%\dsh-subagent-models-check-npm.log`）。
  - `node --check lib/subagent-models.js lib/index.js test/subagent-models.test.js test/dsh-04-compat.test.js`：全部 exit 0。
  - `git diff --check`：exit 0（仅 git 的 LF→CRLF 提示，无空白错误）。
  - spec-delta 机械核对（`%TEMP%\check-subagent-models-specdelta.mjs`）：A1 锚点不存在、M1/M2 旧文本各命中 1 次且新文本尚未出现，`failed=0`。
  - 变异复跑（临时副本 `%TEMP%\dsh-subagent-models-mut`，日志 `%TEMP%\dsh-subagent-models-mutations3.log`）：基线 10/10 pass；(a) 忽略角色槽 → 3 fail（4、5、9）；(b) 删除 route==parent 省略分支 → 5 fail（1、3、4、5、9）；(c) 只注册前两个角色工具 → 7 fail；(d) 槽解析失败改为重抛 → 2 fail（6、9）；副本已恢复。
- AC1–AC6 对照：AC1（3 工具/3 槽/参数/输出/`isConcurrencySafe`/`host: 'independent'`/共享 guidance —— `lib/subagent-models.js:17-50,55-69,128-174`，测试 1、2）；AC2（默认/显式 primary/无辅助服务/槽解析失败均省略 `agentOptions`、解析失败回退由测试 6 与直接单测 9/10 覆盖、`subagents` 缺失不注册角色工具、顶层 `inject` 未改、父模型缺失由官方 `MODEL_UNAVAILABLE` 原样传播已写入 PRD/design/spec-delta —— 测试 3、6、7、9、10）；AC3（auxiliary 自动命中仅该角色带 agentOptions、固定模型+effort、共享 effort 继承、偏好每次调用重新读取 —— 测试 4、5、9、10）；AC4（startActivation 字段、无 agent 错误前缀且不启动、错误原样传播、`maxDepth` 取 `resolveMaxDepth(undefined)`、取消不吞 —— 测试 1、6、8）；AC5（`cordis.patch.yml` 3 行 slot 无固定 config、peer/dev/meta、compat 列表、锁文件 frozen 校验 —— 测试 9 与 compat 6/6、`npx pnpm@10.20.0 install --frozen-lockfile --ignore-scripts` exit 0）；AC6（feat/work-types/channel 三技能与 README/EN/CHANGELOG 同步、无旧派发句 —— 测试 9 与独立文案检索）。
- R1–R4：R1 fixed（`host: 'independent'` + 测试断言）；R2 fixed（共享 `tool:subagent` guidance + 断言）/ 深度 `systemPrompt.context` 子项 wontfix（仅提示层，官方 `startActivation` 仍按 maxDepth 拒绝并原样报错；已写入 spec-delta 与 review round 2）；R3 fixed（task.json s1–s4 completed + verified）；R4 fixed（新增第 10 条直接单测并在父模型存在下验证回退/取消；AC2 措辞收紧）。文档小审 S1–S4 三份文档全通过，无未处理 S1/S2/S3 命中。
- 结论：**check 全绿**，无待修项；可进入 finish（spec-delta 机械合并 → 业务提交 → 完成 → 归档 → 日志）。
- 残余人工验证项（未重启真实宿主）：真实桌面/Web 的 插件 → dsh-trellis-sun → 设置 中三个任务槽的渲染与切换、“设置 → 模型”共享辅助模型行保存；切换后实际角色委派的子会话 `model/selection` 路由；发布 profile 安装形态下 `@deepseek-ai/dsh-auxiliary-model` 静态 import 的可解析性与设置行随 bundle patch 生效。mock 测试只证槽声明、解析/回退契约与官方 `startActivation` 请求，不证明真实设置页与宿主重启行为。
