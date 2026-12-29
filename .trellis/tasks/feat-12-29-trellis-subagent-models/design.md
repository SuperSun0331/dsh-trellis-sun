# Feature Design

status: approved   # draft | approved
execution_lane: standard   # quick | standard | deadline

## 目标与非目标

### 目标（Goals）

- 用 DSH 0.4 官方 `@deepseek-ai/dsh-auxiliary-model` 机制，让用户在 **设置 → 模型（共享辅助模型）** 与 **插件 → dsh-trellis-sun → 设置（三个任务各自的选择）** 中指定 Trellis 三个子代理角色（code review / doc review / impl）使用的模型：默认跟随主模型；可改为跟随共享辅助模型或固定 `{ provider, model }`（可选推理等级）。
- Trellis 技能改为按角色调用三个命名的子代理工具；模型解析在每次委派时动态进行，缺 `auxiliaryModel` 服务、无偏好或解析失败时回退父会话模型继承（与官方 `subagent` 默认一致），不阻塞工作流。
- 默认行为、既有 `subagent`/`subagent_fork` 工具与非 Trellis 角色不受影响；不新增 Trellis 自有配置项或 UI 代码。

### 非目标（Non-goals）

- 不改官方 `dsh-auxiliary-model`、`dsh-tool-subagent`、`dsh-subagent` 代码，不新写子代理运行时（激活、通知、深度限制、模型校验沿用官方 `ctx.subagents.startActivation`）。
- 不替换官方 `subagent` / `subagent_fork`；不给角色工具暴露 `provider`/`model`/`reasoning_effort` 参数；不覆盖 `subagent_fork`（官方不支持模型选择）。
- 不做按角色自动选模型、费用估算、会话标题/翻译/时间线/自动审查任务的改动；不改 `lib/index.js` 顶层 `inject`（保持 `['fs', 'skills', 'tools']`）。
- 不改客户端代码，不做真实宿主重启；真实设置页渲染与切换为残余人工验证项。

## 需求拆解与实现方案

### 涉及模块与边界

- **`lib/subagent-models.js`（新增，角色模型与角色工具适配层）**
  - 角色表 `SUBAGENT_ROLES`（taskId / toolName / label / description）：
    - `trellis-code-review` → `dsh_trellis_sun_subagent_review` → label `{ en: 'Trellis code review subagent', zh: 'Trellis 代码评审子代理' }`
    - `trellis-doc-review` → `dsh_trellis_sun_subagent_doc_review` → label `{ en: 'Trellis document review subagent', zh: 'Trellis 文档审阅子代理' }`
    - `trellis-impl` → `dsh_trellis_sun_subagent_impl` → label `{ en: 'Trellis implementation subagent', zh: 'Trellis 实现子代理' }`
  - `declareRoleSlots(ctx)`：对三个角色调用 `AuxiliaryModel.bindSlot(ctx, { id, label, defaultModel: 'primary', defaultEffort: 'inherit' })`，返回 `taskId → slot` 映射。`bindSlot` 本身在没有 `auxiliaryModel` 服务时仍可用（`resolve` 走 `capture(descriptor, primary)` 或注入等待）。
  - `parentRoute(agent)`：读取 `agent?.model?.current?.()`，仅当 `provider` 与 `model` 是非空字符串时返回 `{ provider, model }`。
  - `resolveRoleAgentOptions(agent, slot, signal)`（核心纯逻辑，可单测）：
    1. `const parent = parentRoute(agent)`。
    2. `try { selection = await slot.resolve(parent === undefined ? undefined : () => Promise.resolve(parent), signal) } catch (error) { if (signal?.aborted) throw error; return undefined }`。
    3. 取 `selection.route` 与 `selection.requestedEffort`；若 `parent` 存在且 `route.provider === parent.provider && route.model === parent.model && requestedEffort === undefined` → 返回 `undefined`（不传 `agentOptions`，走官方继承，效果与默认 `subagent` 完全一致）。
    4. 否则返回 `{ provider: route.provider, model: route.model, ...(requestedEffort === undefined ? {} : { reasoningEffort: requestedEffort }) }`。
  - `createRoleTool(role, slot, subagents)`：`defineTool({ name: role.toolName, host: 'independent', guidance: { section: 'tool:subagent', order: 'TOOL_SUBAGENT', ... }, description, parameters: { description (required), name, prompt (required) }, output: { schema: { kind: const 'activation' (required), name (required) }, render: 'started subagent <name>', presentationMeta }, isConcurrencySafe: () => true, execute })`；`description` 用英文说明角色用途、模型由对应辅助任务设置决定且默认主模型、与官方 `subagent` 一样的独立上下文与完成通知；参数描述与官方 spawn 工具一致（`description` 短描述、`name` 可选小写字母/数字/连字符 ≤32 且 `lead` 保留、`prompt` 自包含任务说明）。
  - `execute(args, exec)`：
    - `const parent = exec.agent`；缺失 → `throw new Error(`[trellis/subagent_model] ${role.toolName} requires a calling agent (exec.agent was undefined)`)`（不调用 `startActivation`）。
    - `exec.signal?.throwIfAborted?.()`。
    - `const agentOptions = await resolveRoleAgentOptions(parent, slot, exec.signal)`；再 `exec.signal?.throwIfAborted?.()`。
    - `const maxDepth = typeof subagents.resolveMaxDepth === 'function' ? subagents.resolveMaxDepth(undefined) : undefined`。
    - `const started = await subagents.startActivation({ provider: 'spawn', label: args.description, ...(args.name === undefined ? {} : { name: args.name }), prompt: [{ type: 'text', text: args.prompt }], parent, ...(agentOptions === undefined ? {} : { agentOptions }), ...(maxDepth === undefined ? {} : { maxDepth }), signal: exec.signal, delivery: 'parent' })`。
    - 返回 `{ kind: 'activation', name: started.name }`。
    - `startActivation` 的错误（含无模型/不支持强度/深度超限等）原样传播；不 catch。
  - `registerSubagentRoleTools(sub, slots)`（在 `ctx.inject(['subagents'], ...)` 子 fiber 上调用）：对三个角色 `const dispose = sub.tools.register(createRoleTool(role, slots[role.taskId], sub.subagents))` 并 `sub.effect(() => dispose)`，使工具随子 fiber（`subagents` 服务消失/插件卸载）注销。
- **`lib/index.js`**：新增 `import { declareRoleSlots, registerSubagentRoleTools } from './subagent-models.js'`；在 `apply` 主 fiber 上 `const roleSlots = declareRoleSlots(ctx)`（使 `AuxiliaryModel.bindSlot(ctx, ...)` 的 `rowId` 取到 `dsh-trellis-sun` 插件行、任务控件出现在该插件页；槽声明本身不依赖 `subagents`），再在 `apply` 内（`artifactTool` 注册之后、`ctx.inject(['webServer','sessions'], ...)` 附近）调用 `ctx.inject(['subagents'], (sub) => { registerSubagentRoleTools(sub, roleSlots) })`；不改顶层 `inject` 与现有工具定义。
- **`cordis.patch.yml`**：`- insert:` 列表追加（保留既有 `dsh-trellis-sun` 行）：
  ```yaml
    - id: auxiliary-model-trellis-code-review
      name: '@deepseek-ai/dsh-auxiliary-model/slot'
    - id: auxiliary-model-trellis-doc-review
      name: '@deepseek-ai/dsh-auxiliary-model/slot'
    - id: auxiliary-model-trellis-impl
      name: '@deepseek-ai/dsh-auxiliary-model/slot'
  ```
  不写 `config` → 由任务描述符默认（`primary`、`inherit`）生效；用户在设置页保存后官方把覆盖值写入 profile 的偏好行。
- **`package.json`**：`peerDependencies` 加 `@deepseek-ai/dsh-auxiliary-model: ">=0.4.0-rc.1 <0.5.0-0"`，`peerDependenciesMeta` 加 `optional: true`，`devDependencies` 加 `"@deepseek-ai/dsh-auxiliary-model": "0.4.0-rc.1"`；用 `npx pnpm@10.20.0 install` 同步 `pnpm-lock.yaml` 与 `node_modules`（`lib/subagent-models.js` 静态 `import { AuxiliaryModel } from '@deepseek-ai/dsh-auxiliary-model'`）。
- **`test/dsh-04-compat.test.js`**：`DSH_PACKAGES` 数组加入 `'@deepseek-ai/dsh-auxiliary-model'`（peers 仍是 `>=0.4.0-rc.1 <0.5.0-0`）。
- **`skills/dsh-trellis-sun-feat/SKILL.md`**：code review 小节与「子代理调度」表改为 `dsh_trellis_sun_subagent_review`（review 阶段独立 code review）、`dsh_trellis_sun_subagent_doc_review`（文档小审子代理路径与文档大审 D1–D7）、`dsh_trellis_sun_subagent_impl`（实现子代理）；写明角色工具不可用时回退官方 `subagent`，模型默认跟随主模型、可在 插件 → dsh-trellis-sun → 设置 按角色改。
- **`skills/_templates/work-types.md`**：「子代理」表同上；派发协议补一句角色工具/回退。
- **`skills/dsh-trellis-sun-channel/SKILL.md`**：「规范派发」与派单说明补：实现/交付类子代理用 `dsh_trellis_sun_subagent_impl`，评审类用对应角色工具，不可用时回退官方 `subagent`。
- **`README.md` / `README_EN.md` / `CHANGELOG.md`（Unreleased，中英）**：说明三个角色工具、设置入口（设置 → 模型 的共享辅助模型；插件 → dsh-trellis-sun → 设置 的按任务选择）、默认主模型与回退、依赖 `@deepseek-ai/dsh-auxiliary-model`（DSH 0.4）。
- **`spec-delta.md`**：A1 新增常驻 task-engine spec 的「Trellis 子代理角色模型」节；M1 把兼容基线里的“六个 DSH peer 同”改为“七个 DSH peer 同（含 `@deepseek-ai/dsh-auxiliary-model`）”；M2 从“0.4 新变化但不涉及本插件”清单移除“辅助模型”并指向新节。
- **图查询（codebase-memory，`get_architecture`）**：`lib/index.js` 是插件入口（`apply` 在 ~477 行，工具注册经 `ctx.tools.register` 并 `ctx.effect`，已有 `ctx.inject(['webServer','sessions'], ...)` 子 fiber 先例在 ~1445 行）；`lib/breadcrumb.js`/`lib/state.js`/`lib/task.js` 不被本次改动触及；技能层仅文案；无既有 `ctx.subagents` 或 `ctx.llm` 调用。波及面：`lib/index.js`、新增 `lib/subagent-models.js`、`cordis.patch.yml`、`package.json`、`test/dsh-04-compat.test.js`、新增测试、`skills/**` 3 个文件、README/EN、CHANGELOG。客户端 `lib/client.js` 不改。

### 核心数据流与逻辑拆解

```text
用户设置：设置→模型 共享 auxiliary-model（automatic/固定，可选 reasoningEffort）
        插件→dsh-trellis-sun→设置 每任务偏好行（primary / auxiliary / {provider, model}，可选 effort）
        （偏好行伴随 bundle patch 插入；AuxiliaryModel 服务维护 task 描述符与偏好）
        │
主会话按技能选择角色工具（review / doc_review / impl），传 description、name?、prompt
        │
execute(args, exec)
  ├─ parent = exec.agent（缺失 → 错误）
  ├─ slot = SUBAGENT_ROLES[role].slot（bindSlot 声明，defaultModel=primary，defaultEffort=inherit）
  ├─ selection = await slot.resolve(parentRoute(agent) 或 lazy reader, exec.signal)
  │      异常：signal 中止 → 重新抛出；其它（如 AUXILIARY_MODEL_UNAVAILABLE）→ 回退 undefined
  ├─ 若 route 与 parent 相同且无 requestedEffort → agentOptions = undefined（继承父模型/强度）
  │  否则 agentOptions = { provider, model, reasoningEffort? }
  ├─ maxDepth = subagents.resolveMaxDepth(undefined)（若有该方法）
  └─ await ctx.subagents.startActivation({ provider:'spawn', delivery:'parent', label, name?, prompt:[text], parent, signal, agentOptions?, maxDepth? })
        │
        ├─ 官方子代理运行时：子 Agent 启动、继承父 preset、完成通知交付父会话
        └─ 工具返回 { kind: 'activation', name }
```

### 契约变更

- **新模型侧工具（3 个）**：`dsh_trellis_sun_subagent_review`、`dsh_trellis_sun_subagent_doc_review`、`dsh_trellis_sun_subagent_impl`；参数 `{ description: string (required), name?: string, prompt: string (required) }`；输出 `{ kind: 'activation', name: string }`；文本渲染 `started subagent <name>`；`isConcurrencySafe` 真。
- **新辅助模型任务（3 个）**：id `trellis-code-review` / `trellis-doc-review` / `trellis-impl`；`defaultModel: 'primary'`；`defaultEffort: 'inherit'`；label 为 `LocalizedText`（`{ en, zh }`）。
- **新 bundle patch 行（3 个）**：`auxiliary-model-trellis-code-review` / `auxiliary-model-trellis-doc-review` / `auxiliary-model-trellis-impl`，name 为 `@deepseek-ai/dsh-auxiliary-model/slot`，无固定 `config`。
- **包声明**：新增 optional peer + devDependency `@deepseek-ai/dsh-auxiliary-model`（版本范围同上）。
- **不改**：现有工具名/参数/输出、`task.json` 数据、Trellis 配置 schema（`SCHEMA`）、HTTP 路由、客户端、官方 `subagent`/`subagent_fork`。

### 关键技术选型与取舍

- **为何不用“再挂一个官方 `tool-subagent` 实例”**：该插件的 `agentOptions` 是挂载时静态配置；而槽的 `primary`/`automatic` 回退需要跟随当前会话主模型（`slot.resolve(primary)` 每次操作取一次）。全局挂载拿不到每会话主模型，按 `auxiliary-model/changed` 重挂也解决不了。改为角色薄工具在 `execute` 内 resolve，再调用与官方工具相同的公开服务 `ctx.subagents.startActivation`；运行时语义仍由官方服务负责，不复制。角色薄工具的参数/输出/渲染与官方 spawn 工具对齐，便于模型和调用方迁移。
- **默认省略 `agentOptions`**：槽默认 `primary` 时解析出的路由就是父模型；比较 `route` 与父路由且无 effort 后省略，确保与官方 `subagent` 的“继承父 Agent 模型与 maxTokens”语义逐字一致，避免显式路由校验/路由组别名带来的行为漂移。
- **解析失败回退继承父模型**：`slot.resolve` 可能因 `AUXILIARY_MODEL_UNAVAILABLE`（无主模型/候选全未命中）抛错；模型偏好只是路由优化，不应让工作流失败；角色工具只负责省略 `agentOptions` 并继续调用官方 `startActivation`，若父 Agent 本身没有模型，官方启动校验会以 `MODEL_UNAVAILABLE` 拒绝并原样传播（不吞）。固定路由写错时不在此列——`resolve` 对固定对象直接返回，由官方启动校验报错，保留可诊断性。取消（`signal.aborted`）不吞，避免把已取消的委派当作父模型委派继续执行。
- **推理等级**：`defaultEffort: 'inherit'`——跟随辅助模型且未设任务级 effort 时，槽把共享 `reasoningEffort` 作为 `requestedEffort`，本工具把它传给子级；任务级显式 effort 覆盖同理；未指定时子级使用所选模型默认强度（不从父级强搬强度）。不计算 “lowest”，因为子代理默认继承模型默认强度更符合官方 `subagent` 行为。
- **只在 `subagents` 可用时注册角色工具**：用 `ctx.inject(['subagents'], (sub) => ...)`；不把 `subagents` 加入顶层 `inject`（现有 compat 测试与无 subagent 的 profile 保持不变）。工具随子 fiber 卸载自动注销。
- **槽声明放在 `subagent-models.js`**：所有与角色模型相关的常量（taskId、toolName、label、描述）集中一处，避免 index.js 继续膨胀；测试可直接挂载 `AuxiliaryModel` 服务观察三个描述符。
- **YAGNI**：固定三个角色槽与工具；不新增 `subagentModels` 配置字段（与官方辅助模型设置双重来源会造成歧义）；不提供角色工具的参数级模型覆盖；不做模型自动选择与费用预估。

## 验证计划

- 可执行命令：
  1. `npm test`（全量）→ AC1–AC6。
  2. `node --check lib/subagent-models.js && node --check lib/index.js` → 语法。
  3. `npx pnpm@10.20.0 install --frozen-lockfile`（依赖变更后确认锁文件一致；若安装器路径不同按仓库既有方式核对）→ 依赖/锁文件一致。
  4. `git diff --check` → 空白/冲突检查。
  5. 变异验证（check 阶段在临时副本进行，不触碰仓库，证据写入 `review.md`）：(a) 把 `resolveRoleAgentOptions` 恒返回 `undefined`（忽略角色槽）→ AC3 用例转红；(b) 删掉“与父路由相同且无 effort → 省略 agentOptions”分支 → AC2 默认继承用例转红；(c) 只注册 2 个角色工具/错映射 → AC1/AC4 用例转红；(d) 槽解析失败改为抛出（不 fallback）→ AC2 回退用例转红。
- 新增测试（`test/subagent-models.test.js`，mount 级：`ctx.provide` fs/skills/tools/sessions/webServer/subagents/llm，必要时以真实 `AuxiliaryModel` 服务挂载；`test/human-gate-approval.test.js` 的 `mount`/memoryFs 为模板）：
  1. **工具注册**：提供 `subagents` 时恰好注册 3 个角色工具名（走真实插件 mount 后的 tools 定义表），参数 schema 含 `description`（required）、`name`（可选）、`prompt`（required），输出 schema 为 `{ kind:'activation', name }`，`render` 文本为 `started subagent <name>`，`isConcurrencySafe()` 为真；`host === 'independent'`、`guidance.section === 'tool:subagent'` 且 `guidance.order === 'TOOL_SUBAGENT'`（与官方 spawn 工具一致）；其它 Trellis 工具仍在。
  2. **无 `subagents` 服务**：插件 mount 成功、3 个角色工具均未注册、其它工具仍注册；顶层 `inject` 仍为 `['fs', 'skills', 'tools']`。
  3. **槽声明**：以真实 `AuxiliaryModel` 服务挂载后 `auxiliaryModel.list()` 含且仅含 3 个任务：id 正确、label 含 `en` 与 `zh`、`defaultModel === 'primary'`、`defaultEffort === 'inherit'`、`settingsNs` 为 `auxiliary-model-<task>`。
  4. **默认（无偏好行 / 无 auxiliaryModel 服务）**：调用 `dsh_trellis_sun_subagent_review` → `startActivation` 收到 `provider:'spawn'`、`delivery:'parent'`、`label: args.description`、`prompt: [{type:'text', text: args.prompt}]`、`parent: exec.agent`、`signal: exec.signal`，**无** `agentOptions`；`name` 给出时传入、省略时不带；返回 `{kind:'activation', name}`。
  5. **显式 primary**：用 `auxiliaryModel.registerPreference('trellis-code-review', () => ({ model: 'primary' }))` 且父 agent 有 `model.current()` → 请求仍不带 `agentOptions`（父路由相等且无 effort）。
  6. **跟随共享辅助模型**：共享配置 `{ model: 'automatic', candidates: [{ provider:'deepseek-official', model:'deepseek-flash' }] }`，假 `llm.isModelInCatalog` 对该候选返回 true；仅 `trellis-code-review` 偏好 `auxiliary` → 该工具请求带 `agentOptions:{provider:'deepseek-official', model:'deepseek-flash'}`；`trellis-doc-review` / `trellis-impl` 请求不带 `agentOptions`。
  7. **推理等级继承与任务覆盖**：共享配置设 `reasoningEffort:'low'` 且角色偏好 `auxiliary` → `agentOptions` 含 `reasoningEffort:'low'`；固定模型 + 任务级 effort（如 `'high'`）→ 含三项；改偏好变量后下一次调用体现新值（每次调用重新 resolve）。
  8. **解析失败回退**：父 agent 无 `model.current()` 且偏好 `auxiliary`（候选都不在目录）导致 `AUXILIARY_MODEL_UNAVAILABLE` → 角色工具不阻断、`startActivation` 请求不带 `agentOptions`（假 subagents 接受；真实宿主父模型缺失时由官方启动校验以 `MODEL_UNAVAILABLE` 拒绝并原样传播）；直接调用 `resolveRoleAgentOptions(parent, throwingSlot)` 断言返回 `undefined`；`signal` 已中止 → 拒绝且 `startActivation` 0 次（中止错误传播）。
  9. **无调用 agent**：`execute(args, {})` 直接失败（错误包含工具名与 calling agent 说明），`startActivation` 0 次。
  10. **错误传播**：`startActivation` 抛带 code 的 `LlmError`/任意 Error → 同一错误从工具调用冒出（不被吞、不改写）。
  11. **`maxDepth` 默认**：假 `subagents.resolveMaxDepth(undefined)` 返回 2 → 请求带 `maxDepth: 2`；无该方法时不带该字段。
  12. **manifest / patch 断言**：`cordis.patch.yml` 三个 slot 行 id 与 name 正确且无 `config`；`package.json` peers/devDeps 含 `@deepseek-ai/dsh-auxiliary-model` 且范围正确；`test/dsh-04-compat.test.js` 列表含它；技能与 README/CHANGELOG 含三个工具名、设置入口与“默认主模型/回退官方 subagent”措辞。
- 残余人工验证项：重启 DSH 宿主后在真实 Web/Desktop 的 插件 → dsh-trellis-sun → 设置 中看到三个任务的模型/强度控件，切换后发起一次角色委派并在会话日志/子会话模型投影中确认实际路由；mock 测试不证明官方设置页的渲染与保存交互。

## 风险与回滚

- **风险点**：
  1. 官方 `auxiliary-model` 包在 DSH 0.4.0-rc.1 中由 `dsh-base` 挂载并随装配可用；若某 profile 缺失该服务包，静态 import 会使插件加载失败（与现有 DSH peers 的导入策略一致）。因此声明 optional peer + devDependency 并与官方版本范围对齐，风险登记在 README/CHANGELOG。
  2. 子代理模型若被设为不支持工具调用的模型，会在官方启动/路由校验处失败；这不是静默回退路径（用户显式固定），错误原样呈现，文档提示选择支持工具调用的模型。
  3. 用户把角色切到外部提供方后，任务内容会发给该提供方并计费；沿用官方设置页提示，不额外复制。
  4. 真实设置页行只在 bundle patch 生效且宿主重启后出现；当前宿主未重启时只验证 mock 与清单，残余项已列明。
  5. 并发委派期间用户切换角色模型：每次 `execute` 开头 resolve 一次，调用之间可见不同路由属于预期（同一操作内一致）。
- **回滚策略**：`git revert` 本次提交即可移除角色工具/槽/设置行与技能改动；无数据/配置迁移，用户已有的 `task.json`、任务绑定与官方 `subagent` 行为不受影响；回滚后技能恢复为调用官方 `subagent`。

## 人审检查点

- [ ] 需求拆解完整，实现方案清晰
- [ ] 设计已获用户确认（status=approved）后再进入实现
