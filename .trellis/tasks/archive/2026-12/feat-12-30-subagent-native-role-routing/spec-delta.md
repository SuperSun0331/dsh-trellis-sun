# Spec Delta

status: approved

## ADDED

（无）

## MODIFIED

### M1
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：`## Trellis 子代理角色模型（feat-12-29-trellis-subagent-models 沉淀）` 整节（文末，第 310–319 行）
- 旧文本：
```text
## Trellis 子代理角色模型（feat-12-29-trellis-subagent-models 沉淀）

- **角色槽与工具一一对应**：`trellis-code-review` ↔ `dsh_trellis_sun_subagent_review`（证据型 code review）；`trellis-doc-review` ↔ `dsh_trellis_sun_subagent_doc_review`（文档小审子代理路径 / 文档大审 D1–D7）；`trellis-impl` ↔ `dsh_trellis_sun_subagent_impl`（实现/交付子代理）。技能按角色派发时必须调用对应工具；角色工具不可用时回退官方 `subagent`；`subagent_fork` 官方不支持模型选择，不覆盖。
- **官方辅助模型槽是唯一模型来源**：`lib/subagent-models.js` 对每个角色调用 `AuxiliaryModel.bindSlot(ctx, { id, label, defaultModel: 'primary', defaultEffort: 'inherit' })`（label 为 `LocalizedText`，含 `en` 与 `zh`）；bundle `cordis.patch.yml` 必须同时插入 `auxiliary-model-trellis-code-review` / `auxiliary-model-trellis-doc-review` / `auxiliary-model-trellis-impl` 三行（name `@deepseek-ai/dsh-auxiliary-model/slot`，无固定 `config`，默认主模型）。用户可在 设置 → 模型 配共享辅助模型、在 插件 → dsh-trellis-sun → 设置 配各角色。**禁止**为角色新增 Trellis 自有模型配置字段，或让角色工具暴露 `provider`/`model`/`reasoning_effort` 参数。
- **每次委派动态 resolve，禁止在挂载时固化**：官方 `dsh-tool-subagent` 的 `agentOptions` 在挂载时静态固定且不读辅助模型槽，不能通过再挂它的实例实现本机制；角色工具在 `execute` 内调用 `slot.resolve(parentRoute 或 lazy reader, signal)`，把 `selection.route` 的 `provider`/`model` 与 `selection.requestedEffort`（若有）组成 `agentOptions` 传给 `ctx.subagents.startActivation({ provider: 'spawn', delivery: 'parent', label, name?, prompt: [{ type: 'text', text }], parent, signal, agentOptions?, maxDepth? })`；`maxDepth` 取 `ctx.subagents.resolveMaxDepth(undefined)` 的结果，不硬编码。
- **默认与回退语义**：槽解析出的 `provider`/`model` 与父 agent 的 `model.current()` 相同且无 `requestedEffort` 时，**省略** `agentOptions`（与官方 `subagent` 继承父模型/强度一致）；没有 `auxiliaryModel` 服务或 `slot.resolve` 抛错（`AUXILIARY_MODEL_UNAVAILABLE` 等）时同样省略并继续委派（父 Agent 无模型时由官方启动校验以 `MODEL_UNAVAILABLE` 拒绝，插件不吞、不阻断）；`signal` 中止不吞、重新抛出；固定路由无效或模型不支持工具调用/强度时由官方 `startActivation` 报错并原样传播，不静默回退。
- **工具声明对齐官方 spawn 工具**：角色工具必须声明 `host: 'independent'`（否则在显式 exec-host 选择非本机执行主机的会话里于策略前以 `HOST_UNSUPPORTED` 失败），并共享官方委托 `guidance`（section `tool:subagent`、order `TOOL_SUBAGENT`），让角色工具进入 DSH 委托指引列表；不额外注册深度系统提示（超出深度时官方 `startActivation` 仍按 maxDepth 拒绝并原样报错）。
- **注册与失败边界**：角色工具只在 `ctx.inject(['subagents'], ...)` 子 fiber 注册并在卸载时注销；`subagents` 缺失时 3 个工具不出现、其它功能照旧；`lib/index.js` 顶层 `inject` 保持 `['fs', 'skills', 'tools']`；无调用 agent（`exec.agent` 缺失）时抛带 `[trellis/subagent_model]` 前缀的可操作错误且不调用 `startActivation`。
- **依赖与清单**：`@deepseek-ai/dsh-auxiliary-model` 为 optional peer（`>=0.4.0-rc.1 <0.5.0-0`）+ devDependency `0.4.0-rc.1`；`test/dsh-04-compat.test.js` 的 DSH 包列表同步；`pnpm-lock.yaml` 同批更新。
- 回归锚点：`test/subagent-models.test.js`（3 工具与 3 槽声明、`host: 'independent'`/共享 guidance、无 subagents 不注册、默认为主模型不带 agentOptions、auxiliary 自动命中/固定模型/推理等级、偏好变更即生效、解析失败回退与直接单测、中止、无 agent、错误传播、maxDepth、manifest/patch/技能/README 断言）。
```
- 新文本：
```text
## Trellis 子代理角色路由（原生 subagent）

- **不再有自定义角色工具**：`dsh_trellis_sun_subagent`（及旧三个角色工具名）必须不注册、不进入 `TRELLIS_TOOL_NAMES`；三个 official `@deepseek-ai/dsh-auxiliary-model` 槽（`trellis-code-review` / `trellis-doc-review` / `trellis-impl`）与设置 UI 保留。
- **注入边界与契约**：只对 allowlist 命中的 Trellis agent，且 `ctx.get('subagents')` 可用时，`system-prompt/assemble` 在 spec 指令之后追加 section `trellis:subagent-roles`（有限数值 `order`，同名先去重，string `text`，不得含 `undefined`）。内容列三个角色、适用阶段/产物、当前解析路由，并明确要求用原生 `subagent` 的 `provider` / `model` / `reasoning_effort` 参数；跟随主模型时省略三者；`subagent_fork` 不支持模型选择。
- **路由解析同源与回退**：每次 assembly 用 `parentRoute(agent)` 与 `slot.resolve(primary, signal)` 解析；路由等于父模型且无 `requestedEffort` 时视为继承（省略参数）；`auxiliaryModel` 缺失/解析失败回退“跟随主模型”；取消按现有约定传播；失败不得中断 assembly。
- **已知限制**：原生 `subagent` 允许模型自行传任意 allowed route；仅靠提示引导，不能代码级强制角色槽路由。该限制必须写进 README/CHANGELOG 与 fix-note；`subagent` 的模型选择参数依赖 Host 的 `subagentModelSelection` 开启（当前 desktop profile 已实测暴露 `provider/model/reasoning_effort` 与 `list_subagent_models`）。
- 回归锚点：`test/subagent-models.test.js`（路由提示生成/回退/动态偏好、allowlist 注入边界与有限 order）、`test/trellis-tool-gate.test.js`（9 个工具、无 `dsh_trellis_sun_subagent`）与技能/README 契约断言。
```
- 依据：issue #13 验收标准“提示注入反映当前路由 / 只注入 allowlist agent / 删除自定义角色工具 / 记录提示引导限制”。

## REMOVED

（无）

## 合并记录

| 条目 | 结果 | 说明 |
|------|------|------|
| M1 | applied | 已按旧文本逐字匹配并替换为「Trellis 子代理角色路由（原生 subagent）」节 |
