# Spec Delta

status: approved   # draft | approved（与 design.md 同一套批准标记，owner 批准后才进 impl）

> 本文件记录**本次改动本身对常驻 spec 的增量**：事前写好、随 design 一起评审、归档时机械合并。
> 它与 `dsh-trellis-sun-update-spec` 不是一回事——那里沉淀的是实施中复盘出的教训（事后判断），
> 这里是改动的契约增量（事前提案）。
>
> 硬规则：
> - 目标文件必须是 `.trellis/doc.json` 的 `files` 列表里的文件，或 `$root` 文档下的文件；不要指向任务目录内的产物。
> - `MODIFIED` / `REMOVED` 的旧文本必须与目标文件**当前内容逐字一致**（含空白与标点）。
> - 无增量时不要留空：写「无增量：<原因>」，并同样走批准。
> - 规划期写入本文件必须走 `dsh_trellis_sun_artifact_update`（`write` 在只读守卫下不可用）。

## ADDED

### A1
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：文件末尾，新增二级章节 `## Trellis 子代理角色模型（feat-12-29-trellis-subagent-models 沉淀）`
- 新文本：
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
- 依据：本任务 AC1–AC6；官方 `@deepseek-ai/dsh-auxiliary-model` 0.4.0-rc.1 的 `bindSlot`/`resolve`/`select`（`src/index.ts`、`src/slot.ts`、`src/types.ts`）、`@deepseek-ai/dsh-tool-subagent` 的 `Config.agentOptions` 静态挂载与执行体、`@deepseek-ai/dsh-subagent` 的 `startActivation`/子级模型选择 README、`@deepseek-ai/dsh-client-ui-settings-models` 的按任务设置入口说明、`dsh-base/cordis.patch.yml` 的 `auxiliary-model*` 行。

## MODIFIED

### M1
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：`## DSH 0.4 兼容基线（feat-12-28-dsh-04-host-adapt 沉淀）` 节第 1 条“版本声明与 devDependencies 同步”
- 旧文本：
```text
- **版本声明与 devDependencies 同步**：自 2026-12-28 官方优先收敛起，插件只面向 DSH `>=0.4.0-rc.1 <0.5.0-0`（六个 DSH peer 同）；devDependencies 对齐 DSH `0.4.0-rc.1`、Cordis `4.3.0`、Schemastery `3.21.0`。升级 DSH 时先对照官方 `docs/upgrade-guide` 命中插件使用面，再更新 `package.json` / `pnpm-lock.yaml`；不要用版本豁免冒充兼容。
```
- 新文本：
```text
- **版本声明与 devDependencies 同步**：自 2026-12-28 官方优先收敛起，插件只面向 DSH `>=0.4.0-rc.1 <0.5.0-0`（七个 DSH peer 同，含 `@deepseek-ai/dsh-auxiliary-model`）；devDependencies 对齐 DSH `0.4.0-rc.1`、Cordis `4.3.0`、Schemastery `3.21.0`。升级 DSH 时先对照官方 `docs/upgrade-guide` 命中插件使用面，再更新 `package.json` / `pnpm-lock.yaml`；不要用版本豁免冒充兼容。
```

### M2
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：`## DSH 0.4 兼容基线（feat-12-28-dsh-04-host-adapt 沉淀）` 节第 3 条“0.4 新变化但不涉及本插件”
- 旧文本：
```text
- **0.4 新变化但不涉及本插件**：`agent/request-finish` 取代 `agent/request-error`、`ctx.agents.create` 取代 `ctx.agentLoop.create`、Workspace 环境 v3、辅助模型、`client-commands` / `input-trigger` 组合迁移、`@deepseek-ai/dsh-llm/types` 模块声明迁移（本包纯 JS，无 TS augmentation）。只有插件实际使用相关面时才迁移。
```
- 新文本：
```text
- **0.4 新变化但不涉及本插件**：`agent/request-finish` 取代 `agent/request-error`、`ctx.agents.create` 取代 `ctx.agentLoop.create`、Workspace 环境 v3、`client-commands` / `input-trigger` 组合迁移、`@deepseek-ai/dsh-llm/types` 模块声明迁移（本包纯 JS，无 TS augmentation）。只有插件实际使用相关面时才迁移；辅助模型已用于 Trellis 子代理角色模型（见文末“Trellis 子代理角色模型”节）。
```

## REMOVED

无。

## 合并记录（由 `dsh-trellis-sun-finish-work` 归档时填写，实施者不要预填）

| 条目 | 结果 | 说明 |
|------|------|------|
| A1 | applied | 2026-12-29 收尾机械合并：在 `.trellis/spec/trellis-workflow/task-engine/index.md` 末尾追加 `## Trellis 子代理角色模型（feat-12-29-trellis-subagent-models 沉淀）`（heading 合并前不存在）；含 R1/R2 round 2 修复后的 `host: 'independent'` 与共享 guidance 约定。 |
| M1 | applied | 2026-12-29：`## DSH 0.4 兼容基线` 第 1 条“版本声明与 devDependencies 同步”旧文本逐字命中 1 处并替换（六个→七个 DSH peer，含 `@deepseek-ai/dsh-auxiliary-model`）。 |
| M2 | applied | 2026-12-29：`## DSH 0.4 兼容基线` 第 3 条“0.4 新变化但不涉及本插件”旧文本逐字命中 1 处并替换（移除“辅助模型”并指向文末新节）。 |
