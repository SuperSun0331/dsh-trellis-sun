# sun-Trellis — 与上游的差异

- **上游**：`@banana-peeljj12/dsh-trellis` v0.5.1（[1264459640/dsh-trellis](https://github.com/1264459640/dsh-trellis)）
- **本仓库**：`dsh-trellis-sun`（[SuperSun0331/dsh-trellis-sun](https://github.com/SuperSun0331/dsh-trellis-sun)）

取 banana 为主线的原因：它是按 DSH 原生机制（loader 条目、pre-step 钩子、`configForms`、内置 skill provider）重写的一版，对现版本 DSH 的对接面最完整；本仓库基线为 DSH 0.4.0-rc.1 / Cordis 4.3.0，**只支持 DSH 0.4.x**。

本文只记录**分叉后**的改动；分叉前的历史见 `CHANGELOG.md` 与上游仓库。

## 1. 对齐 DSH 0.4.0-rc.1 / Cordis 4.3.0（仅支持 0.4.x，官方能力优先）

| 项 | 上游 (v0.5.1) | 本仓库 |
| --- | --- | --- |
| `devDependencies` | `@deepseek-ai/dsh-*` 0.2.0-rc.2 | 0.4.0-rc.1 |
| Cordis | 隐含 4.0.x | 4.3.0（显式 devDep） |
| `peerDependencies` | 未声明 DSH（隐式为基线） | 显式 `>=0.4.0-rc.1 <0.5.0-0`（仅 DSH 0.4.x） |
| `engines` | 无 `dsh` 字段 | `dsh: ">=0.4.0-rc.1 <0.5.0-0"` + `node: "^24.22.3 \|\| >=26.13.1"` |
| Schemastery | 3.18.4 | 3.21.0 |
| `peerDependenciesMeta` | 仅 `dsh-settings` optional | 11 条全部 optional（宿主提供） |

**DSH 0.4.0-rc.1 适配结论（2026-12-28）**：已逐条阅读
`@deepseek-ai/dsh@0.4.0-rc.1` 的 `docs/upgrade-guide`（`v0.3.0-rc.4`、`v0.4.0-alpha.1/.2/.3`）
并核对 npm 真实类型与源码。本插件实际使用的 `agent/pre-step`、`system-prompt/assemble`、
`ctx.tools.restrict({ deny })`、`ctx.skills.registerProvider`，以及客户端四个 slot、
`uiWorkspace.pickDirectory`、`sidebarRight.openResource`、`configForms` 与 primitives 导出在 0.4 均保留。
`agent/request-finish`、`ctx.agents.create`、Workspace 环境 v3、
`client-commands` / `input-trigger` 等 0.4 新面未被本插件使用；辅助模型已用于
按角色的子代理模型设置（见 §2“子代理角色模型”）。

**官方能力优先收敛（同日后续任务）**：只面向 0.4+ 后删掉了 0.2/0.3 的 API 回退，并把重复实现的
通用能力交还官方：

- **宿主 API**：`system-prompt/assemble` 只读 `context.agent` / `context.session`，不再回退
  `ctx.agents.currentInitiator()`，`agents` 注入已删除；只读掩码直接 `restrict({ deny })`，
  不再用 `ctx.tools.definitions()` 求交。`apply_patch` 仍包含在两个只读 deny 集中。
- **Web 来源与鉴权**：路由显式声明 `auth: 'required'`，Host/Origin 来源检查与凭据认证交给官方
  `dsh-client-connection` 的 `webserver/authorize` 监听器；删除本地 `lib/trust.js` / `isTrustedApiRequest`
  副本。缺少连接服务时按 `required` 默认 fail-closed，不会匿名放行。
- **客户端 primitives**：入口改为 `@deepseek-ai/dsh-client-ui-primitives/client`；展开看板使用官方
  `Modal`（Portal、Escape、遮罩与焦点归官方），通用动作按钮、复选框、标签、快捷键、输入框与分段筛选
  分别使用官方 `Button` / `Checkbox` / `Tag` / `ShortcutKeys` / `Input` / `SegmentedControl`。
  任务选择浮层、任务行、步骤清单、ProgressBar、状态点等 Trellis 专有交互保留自有实现。

**Cordis 4.1 的 `waterfall` 尾参语义**：fallback 不再收到
dispatch 参数，而是被裸调用。`test/doc-config-route.test.js` 里的 6 处
`(base) => base` 因此恒返回 `undefined`，改为 `() => ({ tools: [], sections: [] })`。
生产代码不受影响（同一文件里 `test/assemble.test.js` 原本就是正确写法）。

**只读保护必须走 `restrict({ deny })`**：`system-prompt/assemble` 的载荷没有 `tools` 字段，
在回调里裁剪工具面恒不生效；0.2 时代曾因此让只读开关静默空转。现每轮按授权状态推导 deny 列表，
先撤旧掩码再上新掩码（`agent.ctx.tools.restrict({ deny })`），`agent/pre-step` 展开原 decision
以保留 `startsRequestSeries`，`system-prompt/assemble` 保留 section 级裁剪与只读指令注入。

**peer 全部标记 optional**：DSH 的 `@deepseek-ai/*` 由运行时宿主提供，profile 里通常
`autoInstallPeers: false`，因此上游那 8 条非 optional 的 peer 声明会让每次
`pnpm install` 都报一屏 `missing peer`。平台侧同类插件（`dsh-trellis` 0.1.25）把 peers
全标 optional 就是为了这个。实测：标完之后 `pnpm peers check` 输出
`No peer dependency issues found`。

证据：`npm test` 在 DSH 0.4.0-rc.1 / Cordis 4.3.0 / Schemastery 3.21.0 上全绿；
0.4 版本声明与真实工具/消息工厂探针通过，装配/路由/看板/文档编辑/父子树的回归用例通过。
本机 DSH 运行时已为 0.4.0-rc.1；本轮未重启现有宿主，也未做真实桌面/浏览器视觉冒烟。

## 2. 身份

| 面 | 上游 | 本仓库 |
| --- | --- | --- |
| 包名 | `@banana-peeljj12/dsh-trellis` | `dsh-trellis-sun` |
| 内置技能（15） | `trellis-start` … `trellis-refactor` | `dsh-trellis-sun-start` … `dsh-trellis-sun-refactor` |
| 内置工具 | 上游 7 个：`trellis_state`、`trellis_task_create` 等 | 本仓库 12 个：`dsh_trellis_sun_state`、`dsh_trellis_sun_task_create` 等（含三个角色子代理工具） |
| CLI | `trellis-install` | `dsh-trellis-sun-install` |
| 仓库 | `1264459640/dsh-trellis` | `SuperSun0331/dsh-trellis-sun` |

**技能前缀仍保留独立命名空间**：合并上游 `555d547` 后，`lib/skills.js` 改为通过
`ctx.skills.registerProvider` 直接提供包内 16 个 `dsh-trellis-sun-*` 技能，不再向项目
`.agents/skills/` 复制；旧版复制且带 `.trellis-version` 标记的官方副本由
`migrateProjectSkillCopies` 自愈清理（保留用户技能），`--reseed` 保留为兼容清理入口。
前缀避免与项目既有 Trellis 技能同名冲突。

**任务绑定工具合并上游 `b8e76fe`**：新增模型侧 `dsh_trellis_sun_task_bind` / `dsh_trellis_sun_task_unbind`
（写前校验 slug 直接子段/存在性/合法 status/拒绝 completed，写后刷新摘要）；`PLANNING_TRIM` 裁剪
bind/unbind、`UNDECIDED_TRIM` 保留，README/EN 与 task-engine spec 同步。

**父子任务树合并上游 `95599a2`**：`task.json` 支持单父 `parentSlug`（create/update/read 全链路），
`buildBoard` 在宿主端归一化自引用/悬空/环链接并保留归档父链接；子任务 `task_update` 成功后
`cascadeParentStatus` 按兄弟状态回写父 `status`/steps（已完成父不重写、归档父跳过）。Web 浮层与
大看板按父子树链式折叠（默认折叠、搜索强制展开、隐藏行不参与键盘导航），UI 适配本分支 v2 看板。

**人工验收签收走官方问答审批（2026-12-29）**：`verification: 'human'` 步骤的
`verified: true` + `verifiedBy: 'human'` 写入改为经官方 `ctx.get('userQuestions').ask()`
以 `intent: { kind: 'approval' }` 向用户发起阻塞式审批，批准才落盘；无问答通道、无应答者、
subagent 来源、拒绝/关闭/中止一律 fail-closed（`[trellis/human_gate]`、零写入），子智能体把
人工步骤交回父会话/用户；`task_create` 初始 steps 与 `task_update` 的 `step`/`steps` 都覆盖，
已签收后的完成调用不重复弹卡。

**子代理角色模型（2026-12-29）**：新增三个按角色命名的子代理工具
`dsh_trellis_sun_subagent_review`（证据型 code review）、
`dsh_trellis_sun_subagent_doc_review`（文档小审/大审）、
`dsh_trellis_sun_subagent_impl`（实现子代理），以及官方 `@deepseek-ai/dsh-auxiliary-model`
的三个任务槽 `trellis-code-review` / `trellis-doc-review` / `trellis-impl`
（`cordis.patch.yml` 插入 `auxiliary-model-trellis-*` 偏好行）。默认全部跟随主模型；
在 设置 → 模型 配共享辅助模型、在 插件 → dsh-trellis-sun → 设置 按角色选择
“跟随主模型 / 跟随辅助模型 / 固定 provider+model”（可设推理等级）。每次委派时
`slot.resolve` 并把 `provider`/`model`/`reasoningEffort` 作为 `agentOptions` 传给官方
`ctx.subagents.startActivation`（`spawn`、`delivery: 'parent'`）；无 `auxiliaryModel`
服务或解析失败时回退父模型继承；角色工具声明 `host: 'independent'` 并共享官方
`tool:subagent` guidance。`subagent_fork` 不支持模型选择，不覆盖。

**图查询按会话/项目按需挂载（2026-12-29，GitHub #12）**：新增 `lib/codebase-memory.js` 与 `codebaseMemory` 配置
（`enabled` / `command` / `args` / `env` / `startupTimeoutMs` / `toolCallTimeoutMs`）。插件在 `agent/created`
与每轮 `agent/pre-step` 按会话 `cwd`  reconcile：allowlist 命中的 Trellis 会话通过官方
`@deepseek-ai/dsh-scope` 在 agent 作用域下挂载一个以项目根为 `cwd` 的 `@deepseek-ai/dsh-mcp-client`
stdio 实例；所有会话用 `agent.ctx.tools.restrict({ deny })` 遮蔽从 profile 全局继承的
`mcp__codebase_memory__*` 工具（17 个已知 + 运行时发现的同前缀工具）。离开项目、切换 `cwd`、
关闭 `codebaseMemory.enabled` 或 dispose 时拆除挂载；非 Trellis 会话不启动 MCP，保留
`grep`/`glob`/`read` 降级。授权来源判定只看 allowlist（不再依赖 profile 全局挂载）。新增 optional peers +
devDependencies `@deepseek-ai/dsh-mcp-client` 与 `@deepseek-ai/dsh-scope`（`0.4.0-rc.1`）。

**刻意不改**的部分：

- loader 条目 id `dsh-trellis-sun` —— 它同时是设置命名空间，改名会让已保存的配置失联；
- `.trellis/` 协议目录、`.trellis/doc.json`、`trellis:spec-index` 等 section 标记 —— 这些是和真实 Trellis 共用的协议面；
- 任务名 `trellis-right-phase-panel`、上游 CHANGELOG / 审计文档里的历史包名与旧工具名 —— 历史记录不重写。

## 3. 不做的部分

- **不引入自有子智能体运行时，不做 `trellis_wait`**。按角色的子代理工具只调用官方
  `ctx.subagents.startActivation`（模型取自官方 auxiliary-model 任务槽），不重写委派运行时；
  `trellis_wait` 属于平台侧的 `dsh-trellis`（SajoLuo）插件；sun-Trellis 保持为单会话工作流层，
  不与它抢同一件事。
- 不 vendor 任何 Trellis AGPL 代码：工作流语义是重写的，本仓库保持 MIT。
