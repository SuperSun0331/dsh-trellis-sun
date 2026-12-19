# Analysis — DSH 0.3 三项 P0 根因

根因均为 DSH 0.3 公开契约变化后，本插件仍按旧的 0.2.2-rc.5 接口/词表运行；三条路径
互相独立，均可由 `test/dsh-03-compat.test.js` 的接缝测试单独证伪。

## 1. 只读工具掩码空转

- 数据流：`agent/pre-step` → `applyReadonlyRestriction(agent, st)` →
  `restrictDenyFor(st.phase, st.skipState)` → 与 `ctx.tools.definitions()` 求交 →
  `agent.ctx.tools.restrict({ deny })`。
- 0.3 的 `@deepseek-ai/dsh-tools` 删除了 `definitions()`（`v0.2.3-alpha.2/tool-registry-roots`
  guide 明确列出；0.3.0-rc.4 的 `ToolsService.prototype` 只有 `getAll` 没有 `definitions`）。
- `lib/index.js:1447` 对不存在的方法用 `typeof === 'function'` 兜底为 `[]`，于是 `known` 为空，
  `deny = []`，循环体内直接 `return`，从不调用 `restrict()`。这不是 `restrict()` 拒绝，
  而是我们根本没发请求，所以没有任何报错或日志。
- 0.3 的 `restrict()` 语义进一步说明：`deny` 可以点名尚未提供的工具（`v0.2.3-alpha.2` guide
  + `dsh-tools/src/index.ts` 的 `restrict` 注释），因此不需要用当前可见工具做交集；
  直接传 `restrictDenyFor(...)` 即可（`allow` 才要求是 inherited known 名称）。

## 2. apply_patch 漏网

- `lib/readonly.js:37` / `:53` 的 `UNDECIDED_TRIM` / `PLANNING_TRIM` 只枚举了
  `write`、`edit` 与任务工具。
- DSH 0.2.2-alpha.2 起 `tool-fs.applyPatch` 默认取 `edit` 值，Web 标准 preset 默认带
  `apply_patch`；当前 0.3 会话工具表也实际存在 `apply_patch`。
- 即使掩码正常生效，deny 不含 `apply_patch`，模型仍可在规划期通过 `apply_patch` 修改文件。
  对应的 system-prompt guidance section 默认名为 `tool:apply_patch`，`applyReadonlySections`
  基于同一 trim 集过滤，因此加入 trim 集后 section 裁剪也会同步生效。

## 3. pre-step decision 字段丢失

- `lib/index.js:1707-1710` 在 `next()` 返回 `{ kind: 'enter', messages, ... }` 后构造全新的
  `{ kind: 'enter', messages: ... }`，把 `startsRequestSeries` 等其它字段丢掉了。
- `dsh-agent/src/runtime-types.ts:139` 明确定义 `startsRequestSeries?: true`；
  `dsh-goal-round-driver/src/index.ts:451` 会设置它（`return { ...decision, startsRequestSeries: true }`）。
- 我们的监听器位于 `await next()` 之后，正好覆盖了它的返回；应使用
  `{ ...decision, kind: 'enter', messages: decision.messages.toSpliced(...) }` 保留原字段。

## 为什么跳过复杂假说分支
- 三条均有 0.3 app.asar 源码/类型定义与实际 API 原型核对（无 `definitions`、默认
  `apply_patch`、`PreStepDecision` 字段），不存在需要多轮猜测的未知根因；按 issue 技能
  “根因一眼可确认”条款直接进入 fix，但先写接缝测试制造红灯。
