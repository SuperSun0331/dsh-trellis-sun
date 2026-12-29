# Feature PRD

## 背景

Trellis 的子代理角色（证据型 code review、文档小审/大审、实现子代理）目前由主会话按技能说明直接调用官方 `subagent`（spawn）；子代理默认继承父会话模型，无法按角色区分模型。用户希望用 DSH 0.4 的**辅助模型机制**为部分 Trellis 子代理指定模型（例如文档审阅用较便宜的模型、code review 保留主模型）。

DSH 0.4.0-rc.1 官方 `@deepseek-ai/dsh-auxiliary-model` 已提供按任务的模型偏好：插件用 `AuxiliaryModel.bindSlot(ctx, { id, label, defaultModel, defaultEffort })` 声明任务槽，并在组合包中提供一行 `auxiliary-model-<task>`（`@deepseek-ai/dsh-auxiliary-model/slot`）；用户在 设置 → 模型 配置共享辅助模型（默认自动：优先账号 Flash → API 密钥 Flash → 主模型），在 插件 → 对应组合包 → 设置 中按任务选择“跟随主模型 / 跟随辅助模型 / 固定 provider+model”，可另设推理等级。官方内置任务只有 `session-title`、`timeline-report`、`translation`、`auto-review`；官方 `subagent` 工具**不读**辅助模型任务槽（它只认 `provider`/`model`/`reasoning_effort` 参数或工具级 `agentOptions`），所以单靠配置无法让 Trellis 子代理按角色取模型。

## 范围

### In Scope

- 新增三个 Trellis 辅助任务槽与按角色命名的模型侧子代理工具：
  - `trellis-code-review` → `dsh_trellis_sun_subagent_review`（证据型 code review）
  - `trellis-doc-review` → `dsh_trellis_sun_subagent_doc_review`（文档小审子代理路径、文档大审 D1–D7）
  - `trellis-impl` → `dsh_trellis_sun_subagent_impl`（实现/交付子代理）
- `lib/subagent-models.js`（新增）+ `lib/index.js` 接线：为三个角色注册工具；每次调用时 resolve 对应辅助任务槽，把解析出的 `provider`/`model`/`reasoningEffort` 作为子级 `agentOptions` 传给官方 `ctx.subagents.startActivation`（`provider: 'spawn'`、`delivery: 'parent'`）；默认（槽偏好=主模型、无 `auxiliaryModel` 服务或槽解析失败）不传 `agentOptions`，与官方 `subagent` 的父模型继承一致。
- `cordis.patch.yml`：bundle insert 列表追加三行 `auxiliary-model-trellis-*`（`@deepseek-ai/dsh-auxiliary-model/slot`，不写固定 config，沿用任务默认=主模型）。
- 技能/文档：`skills/dsh-trellis-sun-feat/SKILL.md`、`skills/_templates/work-types.md`、`skills/dsh-trellis-sun-channel/SKILL.md` 的按角色派发说明改为调用对应角色工具，并写明角色工具不可用时回退官方 `subagent`；README/README_EN、CHANGELOG 说明设置入口与默认行为。
- 依赖：`package.json` 新增 peerDependency（optional）`@deepseek-ai/dsh-auxiliary-model >=0.4.0-rc.1 <0.5.0-0` 与 devDependency `0.4.0-rc.1`，更新锁文件；`test/dsh-04-compat.test.js` 的 DSH 包列表同步。
- 测试：新增 `test/subagent-models.test.js`（mount 级 + 真实 `AuxiliaryModel` 服务 + 假 `subagents` 服务）覆盖 AC1–AC6。

### Out of Scope

- 不改官方 `@deepseek-ai/dsh-auxiliary-model` / `dsh-tool-subagent` 代码，不新增 Trellis 自有模型设置字段或客户端 UI（复用官方设置页对任务槽的自动发现）。
- 不替换/移除官方 `subagent` / `subagent_fork` 工具；非 Trellis 角色的子代理不受影响。
- 不做按角色自动选模型/自动降级/费用估算；不改标题、翻译、时间线、自动审查等其它 auxiliary 任务。
- 不修改 `lib/index.js` 顶层 `inject`（保持 `['fs', 'skills', 'tools']`）；不重启用户当前宿主做验证。
- 不提供模型选择参数给角色工具（模型统一由设置页按角色配置）；`subagent_fork` 官方不支持模型选择，不覆盖。

## 验收标准

- [ ] AC1 角色工具与任务槽：`subagents` 服务可用时，插件注册恰好 3 个模型侧工具 `dsh_trellis_sun_subagent_review` / `dsh_trellis_sun_subagent_doc_review` / `dsh_trellis_sun_subagent_impl`，参数为 `description`（必填）、`name`（可选）、`prompt`（必填），输出与呈现同官方 spawn 子代理（`{ kind: 'activation', name }`；文本 `started subagent <name>`），`isConcurrencySafe` 为真；`auxiliaryModel` 可用时 `AuxiliaryModel.bindSlot` 声明 3 个任务 id `trellis-code-review` / `trellis-doc-review` / `trellis-impl`，label 为中英双语（含 `en`、`zh`）、`defaultModel: 'primary'`、`defaultEffort: 'inherit'`。
- [ ] AC2 默认与回退：任务槽为默认（无偏好行/跟随主模型）或偏好为 `primary` 时，`startActivation` 请求**不带** `agentOptions`；没有 `auxiliaryModel` 服务或槽解析抛错（如 `AUXILIARY_MODEL_UNAVAILABLE`）时同样不带 `agentOptions` 并继续调用 `startActivation`（插件不阻断；真实宿主在父 Agent 无模型时由官方启动校验返回 `MODEL_UNAVAILABLE`，该错误原样传播）；`subagents` 服务缺失时这 3 个工具不注册、其余插件功能照旧；顶层 `inject` 仍为 `['fs', 'skills', 'tools']`。
- [ ] AC3 按角色路由：某角色偏好设为 `auxiliary` 且共享辅助模型自动命中候选（如 `deepseek-official` / `deepseek-flash`）时，该角色工具请求带 `agentOptions: { provider, model }`（共享配置设了推理等级时含 `reasoningEffort`），其它角色请求不带 `agentOptions`；某角色固定为 `{ provider, model }` 并可带 `reasoningEffort` 时该角色请求带相应字段，另外两个角色不受影响；偏好每次调用重新读取，变更后下一次调用即生效。
- [ ] AC4 委派请求契约：每次调用以 `provider: 'spawn'`、`delivery: 'parent'`、`label: description`、`prompt: [{ type: 'text', text: prompt }]`、`parent: exec.agent`、`signal: exec.signal` 启动；`name` 仅在提供时传入；无调用 agent 时返回明确错误且不调用 `startActivation`；`startActivation` 抛出的错误原样传播；`maxDepth` 按官方默认取 `ctx.subagents.resolveMaxDepth(undefined)` 的结果（服务提供该方法时），不硬编码深度。
- [ ] AC5 设置行与包声明：`cordis.patch.yml` 的 insert 列表新增 3 个 `@deepseek-ai/dsh-auxiliary-model/slot` 行，id 为 `auxiliary-model-trellis-code-review` / `auxiliary-model-trellis-doc-review` / `auxiliary-model-trellis-impl` 且不带固定 `model` 配置；`package.json` 的 peer/dev 依赖与 `test/dsh-04-compat.test.js` 的 DSH 包列表同步；`npm test` 全绿。
- [ ] AC6 技能与文档：feat、work-types、channel 的按角色派发说明改为对应角色工具并写明回退官方 `subagent`；README/README_EN/CHANGELOG 说明三任务的设置入口与默认主模型；测试断言技能/README/CHANGELOG 文本与 `cordis.patch.yml` 行。

## 约束与风险

- 官方 `dsh-tool-subagent` 不读辅助模型槽；本插件用角色薄工具调用同一官方 `ctx.subagents.startActivation` 服务，不重写子代理运行时（激活、通知、深度、模型校验仍归官方）。
- 实现接缝相对口述方案的调整：曾考虑为每个角色再挂一个官方 `tool-subagent` 实例并用槽解析结果填 `agentOptions`；核对源码后该配置在挂载时静态固定，而槽的“跟随主模型/自动回退”依赖当前会话的主模型，只能在每次委派时 resolve。故改为薄角色工具在 `execute` 中 resolve 后调用官方服务。对外契约（三个命名工具、三个设置任务、默认主模型）不变。
- 选到外部 provider 时，子代理的任务内容会发给该 provider 并可能产生费用；官方设置页已有提示；模型必须支持工具调用与所需强度，否则由官方启动/路由校验报错（不静默回退；固定路由无效时同样报错）。
- 三个设置任务行随 bundle 补丁生效；当前宿主已加载的旧进程需要重启后才出现新工具与新设置行。真实 Web/Desktop 设置页的渲染/切换为残余人工验证项（mock 测试只证请求契约与回退语义）。
- 默认全部跟随主模型，升级不改变现有行为与费用；不做自动模型选择。

## 相关代码/文档

- 插件：`lib/index.js`（`apply`、工具注册、`ctx.inject(['subagents'], ...)` 子 fiber 模式）、`lib/meta.js`（不改）、`lib/settings.js`、`lib/breadcrumb.js`（不改）
- 包/配置：`cordis.patch.yml`、`package.json`（peer/dev 依赖）、`test/dsh-04-compat.test.js`
- 测试风格参考：`test/human-gate-approval.test.js`（mount + 假服务）、`test/mount.test.js`
- 技能：`skills/dsh-trellis-sun-feat/SKILL.md`、`skills/_templates/work-types.md`、`skills/dsh-trellis-sun-channel/SKILL.md`
- 官方依据（DSH 0.4.0-rc.1）：`@deepseek-ai/dsh-auxiliary-model`（`README.zh.md`、`src/index.ts`：`bindSlot`/`resolve`/`select`/`registerPreference`；`src/slot.ts`、`src/types.ts`）；`@deepseek-ai/dsh-tool-subagent`（`README.zh.md`、`src/index.ts` 的配置与执行体）；`@deepseek-ai/dsh-subagent`（`README.zh.md` 的 `startActivation`/子级模型选择）；`@deepseek-ai/dsh-client-ui-settings-models`（`README.zh.md`：按任务设置入口）；`dsh-base/cordis.patch.yml`（`auxiliary-model*` 行）
- 常驻规范：`.trellis/spec/trellis-workflow/task-engine/index.md`（DSH 0.4 兼容基线节）
