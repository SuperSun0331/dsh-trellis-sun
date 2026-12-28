# sun-Trellis — 与上游的差异

- **上游**：`@banana-peeljj12/dsh-trellis` v0.5.1（[1264459640/dsh-trellis](https://github.com/1264459640/dsh-trellis)）
- **本仓库**：`dsh-trellis-sun`（[SuperSun0331/dsh-trellis-sun](https://github.com/SuperSun0331/dsh-trellis-sun)）

取 banana 为主线的原因：它是按 DSH 原生机制（loader 条目、pre-step 钩子、`configForms`、内置 skill provider）重写的一版，对现版本 DSH 的对接面最完整；上游 0.2.0-rc.2 的基线已抬到 DSH 0.4.0-rc.1 / Cordis 4.3.0（保留 0.2.2-rc.5+ 与 0.3.x 的兼容声明）。

本文只记录**分叉后**的改动；分叉前的历史见 `CHANGELOG.md` 与上游仓库。

## 1. 对齐 DSH 0.4.0-rc.1 / Cordis 4.3.0（兼容 0.3.x / 0.2.2-rc.5+）

| 项 | 上游 (v0.5.1) | 本仓库 |
| --- | --- | --- |
| `devDependencies` | `@deepseek-ai/dsh-*` 0.2.0-rc.2 | 0.4.0-rc.1 |
| Cordis | 隐含 4.0.x | 4.3.0（显式 devDep） |
| `peerDependencies` | 未声明 DSH（隐式为基线） | 显式 `>=0.2.2-rc.5 <0.5.0-0`（兼容 0.2.2+ 与 0.3.x） |
| `engines` | 无 `dsh` 字段 | `dsh: ">=0.2.2-rc.5 <0.5.0-0"` + `node: "^24.22.3 \|\| >=26.13.1"` |
| Schemastery | 3.18.4 | 3.21.0 |
| `peerDependenciesMeta` | 仅 `dsh-settings` optional | 8 条全部 optional（宿主提供） |

**DSH 0.4.0-rc.1 适配结论（2026-12-28）**：已逐条阅读
`@deepseek-ai/dsh@0.4.0-rc.1` 的 `docs/upgrade-guide`（`v0.3.0-rc.4`、`v0.4.0-alpha.1/.2/.3`）
并核对 npm 真实类型与源码。本插件实际使用的 `agent/pre-step`、`system-prompt/assemble`、
`ctx.tools.restrict({ deny })`、`ctx.skills.registerProvider`，以及客户端四个 slot、
`uiWorkspace.pickDirectory`、`sidebarRight.openResource`、`configForms` 与 primitives 导出在 0.4 均保留；
因此只更新版本声明、`devDependencies`、锁文件与文档，`lib/` 无改动。`agent/request-finish`、
`ctx.agents.create`、Workspace 环境 v3、辅助模型、`client-commands` / `input-trigger` 等 0.4 新面
未被本插件使用。真实 0.4.0-rc.1 桌面进程/浏览器冒烟留待升级后的实验场（本机宿主仍 0.3.0-rc.5）。

**唯一一处 breaking change**：Cordis 4.1.0 的 `waterfall` 改写了尾参语义——fallback 不再收到
dispatch 参数，而是被裸调用。`test/doc-config-route.test.js` 里的 6 处
`(base) => base` 因此恒返回 `undefined`，改为 `() => ({ tools: [], sections: [] })`。
生产代码不受影响（同一文件里 `test/assemble.test.js` 原本就是正确写法）。

**第二处对接缺失（更严重）——只读保护曾经是静默空转**：
上游靠 `system-prompt/assemble` 回调里裁剪 `assembled.tools` 来隐藏 `write` / `edit`。
0.2.2-rc.5 的这个回调载荷只有 `sections` / `contexts` / `variables`，**根本没有 `tools` 字段**
（实测打印：`keys=["sections","contexts","variables"] toolsIsArray=false`）。
于是 `applyReadonlyPolicy(undefined, …)` 恒返回 `null`，`enforceReadonlyPlanning` 打开也拦不住任何东西——
实测在只读状态下模型照样能调 `write` 并落盘。

本分支改用注册表的按 agent 掩码：`agent.ctx.tools.restrict({ deny })`
（`@deepseek-ai/dsh-tools` 0.2.2-rc.5 `lib/types/index.d.ts:58`），
每轮根据授权状态重新推导 deny 列表，先撤旧掩码再上新掩码；未知/scope-local 工具名会被过滤掉，
因为 `restrict()` 遇到不认识的全局工具名会直接抛错。`system-prompt/assemble` 仍保留 section 级裁剪与只读指令注入。

**DSH 0.3 适配补丁**：0.3 移除了 `ctx.tools.definitions()`，旧求交逻辑会得到空 deny 并静默跳过
`restrict()`；现改为旧宿主有 `definitions()` 才求交、0.3 直接下发 deny（0.3 `restrict({ deny })`
接受任意工具名）。0.2.2-alpha.2 起默认启用的 `apply_patch` 已纳入两个只读 deny 集；
`agent/pre-step` 展开原 decision 以保留 `startsRequestSeries`；`system-prompt/assemble` 优先读
`context.agent` / `context.session`，仅在缺失时回退 `currentInitiator()`。

**peer 全部标记 optional**：DSH 的 `@deepseek-ai/*` 由运行时宿主提供，profile 里通常
`autoInstallPeers: false`，因此上游那 8 条非 optional 的 peer 声明会让每次
`pnpm install` 都报一屏 `missing peer`。平台侧同类插件（`dsh-trellis` 0.1.25）把 peers
全标 optional 就是为了这个。实测：标完之后 `pnpm peers check` 输出
`No peer dependency issues found`。

证据：`pnpm install --frozen-lockfile` 通过；`npm test` 在 DSH 0.4.0-rc.1 / Cordis 4.3.0 /
Schemastery 3.21.0 上 **450 pass / 0 fail / 0 skipped**（含 0.4 版本声明与真实工具/消息工厂探针）。
0.2.2-rc.5 与 0.3.x 兼容声明保留，0.3 形状的只读/pre-step 回归用例继续通过；
当前未在本机启动 0.4 桌面宿主。

## 2. 身份

| 面 | 上游 | 本仓库 |
| --- | --- | --- |
| 包名 | `@banana-peeljj12/dsh-trellis` | `dsh-trellis-sun` |
| 内置技能（15） | `trellis-start` … `trellis-refactor` | `dsh-trellis-sun-start` … `dsh-trellis-sun-refactor` |
| 内置工具（7） | `trellis_state`、`trellis_task_create` 等 | `dsh_trellis_sun_state`、`dsh_trellis_sun_task_create` 等 |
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

**刻意不改**的部分：

- loader 条目 id `dsh-trellis-sun` —— 它同时是设置命名空间，改名会让已保存的配置失联；
- `.trellis/` 协议目录、`.trellis/doc.json`、`trellis:spec-index` 等 section 标记 —— 这些是和真实 Trellis 共用的协议面；
- 任务名 `trellis-right-phase-panel`、上游 CHANGELOG / 审计文档里的历史包名与旧工具名 —— 历史记录不重写。

## 3. 不做的部分

- **不引入子智能体机制，不做 `trellis_wait`**。该工具属于平台侧的 `dsh-trellis`
  （SajoLuo）插件；sun-Trellis 保持为单会话工作流层，不与它抢同一件事。
- 不 vendor 任何 Trellis AGPL 代码：工作流语义是重写的，本仓库保持 MIT。
