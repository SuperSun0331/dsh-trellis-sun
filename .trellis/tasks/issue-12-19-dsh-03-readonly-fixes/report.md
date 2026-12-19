# Issue Report — DSH 0.3 下只读保护失效与 pre-step 丢失字段

## 现象
- `enforceReadonlyPlanning: true` 开启后，DSH 0.3.0-rc.4 的规划期/未建任务会话不再被
  `agent.ctx.tools.restrict({ deny })` 裁掉 `write` / `edit` / 任务写工具；开关变成静默空转。
- 即使掩码生效，模型仍可用 DSH 0.3 默认提供的 `apply_patch` 改文件，绕过只读门禁。
- `agent/pre-step` 处理器返回的 decision 会丢掉 `decision.startsRequestSeries` 等非
  `kind/messages` 字段。

## 复现步骤
1. 在临时目录构造一个 allowlist 根（带 `.trellis/`）并以
   `enforceReadonlyPlanning: true` 挂载 `lib/index.js`；stub 的 `ctx.tools` 只提供
   DSH 0.3 契约（`register` / `getAll`，没有 `definitions`）。
2. 通过 `root.waterfall('agent/pre-step', payload, () => ({ kind: 'enter', messages: [user], startsRequestSeries: true }))`
   驱动一轮 pre-step（无活动任务 = undecided 授权态）。
3. 观察 `agent.ctx.tools.restrict` 的调用参数，以及返回值上的 `startsRequestSeries`。

单条红命令（新增的 `test/dsh-03-compat.test.js` 之后）：
`node --test test/dsh-03-compat.test.js`

## 期望 vs 实际
- 期望：undecided 状态下调用 `restrict({ deny: [...] })`，deny 至少包含
  `write`、`edit`、`apply_patch` 与任务写工具；pre-step 返回值保留
  `startsRequestSeries: true`。
- 实际：0.3 宿主没有 `ctx.tools.definitions`，`visible` 为空数组，deny 为空，
  `restrict` 根本没有被调用；`UNDECIDED_TRIM` / `PLANNING_TRIM` 没有 `apply_patch`；
  pre-step 返回全新对象 `{ kind: 'enter', messages }`，`startsRequestSeries` 丢失。

## 影响范围
- 所有在 DSH 0.3.x 上开启 `enforceReadonlyPlanning` 的 allowlist 命中项目。
- 依赖 `agent/pre-step` decision 字段的其它插件（如 `dsh-goal-round-driver`）在命中本插件
  allowlist 的工作区中受影响。
- 未改变 `system-prompt/assemble` 的 `order` 修复（v1.3.2 已覆盖）。

## 证据
- `lib/index.js:1447`：`typeof ctx.tools.definitions === 'function' ? ctx.tools.definitions() : []`。
- DSH 0.3.0-rc.4 `@deepseek-ai/dsh-tools` 的 `ToolsService.prototype` 没有 `definitions`，
  只有 `getAll`；upgrade guide `v0.2.3-alpha.2/tool-registry-roots` 明确移除 `definitions()`。
- `lib/readonly.js:37-60`：两个 Trim 集只有 `write` / `edit`。
- DSH 0.3.0-rc.4 `dsh-agent/src/runtime-types.ts:139` 的 `PreStepDecision` 带
  `startsRequestSeries?: true`，`dsh-goal-round-driver` 会写这个字段。
