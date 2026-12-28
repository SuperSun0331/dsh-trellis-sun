# Feature Design

status: approved   # draft | approved
execution_lane: standard   # quick | standard | deadline

## 目标与非目标

### 目标（Goals）

- 让 `dsh-trellis-sun` 在当前发布版 DSH `0.4.0-rc.1` 上通过 manifest 兼容门禁，并在 0.4 的真实依赖上通过全量测试与契约核对。
- 保留既有 0.2.2-rc.5+ / 0.3.x 兼容声明与兼容代码，不借升级删除旧分支。
- 用测试和文档固定本次核对结论，避免下次靠记忆重复排查。

### 非目标（Non-goals）

- 不升本机桌面 DSH，不改 profile、不发版、不 push。
- 不改工作流、工具语义、看板/技能/文案；不引入 0.4 新能力。
- 不为纯类型迁移、未使用服务或未来扩展改客户端/宿主代码。

## 需求拆解与实现方案

### 涉及模块与边界

- **Manifest / 依赖**：`package.json` 的 `engines.dsh`、六个 DSH peer、`devDependencies`；`pnpm-lock.yaml`。这是本次唯一影响运行时边界的改动。
- **宿主代码（预期不改）**：`lib/index.js` 使用 `context.agent` / `context.session`、`ctx.on('system-prompt/assemble')`、`ctx.on('agent/pre-step')`、`ctx.tools.register/restrict`、`ctx.skills.registerProvider`、`ctx.inject(['webServer','sessions'])`、`web.on('session/disposed')`、`ctx.fs`、`ctx.get('sandboxPolicy')`。0.3 已做防御：pre-step 展开 `decision` 保留 `startsRequestSeries`；0.4 无 `definitions()` 时直接下发 `restrict({ deny })`。0.4 类型仍保留这些契约。图查询（`get_architecture` / `detect_changes`）确认高扇入模块为 `lib/index.js`、`lib/client.js`、`lib/task.js`、`lib/state.js`、`lib/resolve.js`、`lib/readonly.js`；本次只改 manifest 时不触发这些模块的代码改动。
- **客户端（预期不改）**：`lib/client.js` 使用 slot `plugins.bundle.config` / `conversation.session.header.utilities` / `conversation.input.dock` / `conversation.view`，服务 `slots` / `locale` / `configForms` / `uiWorkspace` / `sidebarRight`，以及 `@deepseek-ai/dsh-client-ui-primitives` 的 `SettingsFormModel` / `SettingsForm` / `SettingsValueField` / `settingsNumberField`。0.4 发布包中四类 slot、`uiWorkspace.pickDirectory()`、`sidebarRight.openResource()`、`ConfigForms.describe()/get()` 与导出仍在；`dsh-client-modules` 会把 `<pkg>/client` 与裸包名归一到同一模块 id，因此保留现有裸包名 require 不会破坏 0.4（也避免无意义改动测试 fixture）。
- **测试**：新增 `test/dsh-04-compat.test.js`，只做 manifest 与真实包契约断言；现有 32 个 test 文件全部继续跑。
- **文档/规范**：`README.md`、`README_EN.md`、`FORK.md`、`CHANGELOG.md`（未发布条目）；`.trellis/spec/trellis-workflow/task-engine/index.md` 通过 spec-delta 增补兼容基线。

### 0.3 → 0.4 官方指南命中判定

已阅读 `@deepseek-ai/dsh@0.4.0-rc.1` 包内 `docs/upgrade-guide` 的 `v0.3.0-rc.4`、`v0.4.0-alpha.1`、`v0.4.0-alpha.2`、`v0.4.0-alpha.3` 全部条目摘要，并对可疑条目读正文：

| 指南 | 判定 | 依据 |
| --- | --- | --- |
| `agent/request-finish` 替代 `agent/request-error` | 不命中 | 插件不监听 `agent/request-error` / 请求错误恢复事件。 |
| `tool-registry-selector` / `setRoot` 变更 | 不命中 | 插件只用 `ctx.tools.register/restrict`，不挂载工具选择器或根注册表。 |
| `agent-factory-start` / `agent-loop-create` | 不命中 | 插件不创建/启动 Agent，不使用 `ctx.agentLoop`；`ctx.agents.currentInitiator` 仍保留作 fallback。 |
| `cordis-event-options` | 不命中 | 所有 `ctx.on`、`ctx.once` 均为两参数调用；没有布尔值 prepend 简写。 |
| `cordis-associate-colon` | 不命中 | 注入键只有 `fs/skills/tools/agents/webServer/sessions/sandboxPolicy` 及客户端服务名，无带 `.` 的关联服务键。 |
| `workspace-environment` / `workspace-client-environments` / `workspace-identity-by-id` | 不命中 | 插件不读写 Workspace 记录，不调用 `workspace.path/status()`；项目根来自仍存在的 `session.header.cwd`。 |
| `client-commands` / `input-trigger` | 不命中 | 插件不自建自定义 Web 组合，只借用标准 `dsh-web-app` 的 slot；未引用被拆出的命令/输入触发服务。 |
| `transcript-width-variables` | 不命中（不在本轮信息适配范围） | 只影响正文宽度继承，不是本轮宿主契约破坏；后续信息/UI 适配再处理。 |
| `llm-type-map-declarations` | 不命中 | 插件是纯 JS，无 `declare module '@deepseek-ai/dsh-llm'`；运行时 `createUserMessage` 仍从包根导出。 |
| 其余辅助模型、compaction、session search、forge、CUA、office 等 | 不命中 | 插件不导入或不订阅这些 surface。 |

真实包核对（`@deepseek-ai/dsh-tools@0.4.0-rc.1`、`dsh-llm@0.4.0-rc.1`、`dsh-agent@0.4.0-rc.1`、`dsh-session@0.4.0-rc.1`、`dsh-skill@0.4.0-rc.1`、`cordis@4.3.0`）确认：`defineTool` 参数映射与输出 schema、`createUserMessage`、`AssembleContext`（`agent`/`session`）、`agent/pre-step` 的 `PreStepDecision`、`session/disposed`、`ToolsService.restrict` 的“`deny` 可命名尚未注册工具”、`skill provider.list/get` 均保留。故无生产代码改动。

### 核心数据流与逻辑拆解

```text
package.json 的 engines/peer/devDeps
  -> DSH 0.4 app-boot 兼容门禁（semver includePrerelease）
  -> pnpm-lock 安装 0.4 依赖
  -> npm test 在真实 0.4 d.ts/Context/工具/消息实现上运行
  -> README/FORK/CHANGELOG/常驻 spec 记录当前兼容基线
```

### 契约变更

- `engines.dsh` 与六个 `@deepseek-ai/dsh-*` peer：`>=0.2.2-rc.5 <0.4.0-0` → `>=0.2.2-rc.5 <0.5.0-0`。
- devDependencies：DSH 六个包 `0.3.0-rc.4` → `0.4.0-rc.1`；Cordis `4.2.1` → `4.3.0`；Schemastery `3.20.1` → `3.21.0`（0.4 的 `dsh-settings` peer 与 `dsh-llm`/`dsh-tools` 依赖都要求 `~3.21.0`，避免测试时出现双版本）。
- 无新增/改名工具、配置项、事件、slot、存储结构或 API。

### 关键技术选型与取舍

- **采用最小兼容改动**：0.4 指南没有命中本插件实际代码面，真实包契约也保留；不做“顺手重构”或把 0.3 防御分支删掉。若实施中因 Schemastery 或真实依赖暴露问题，再按失败面做最小修复。
- **保留低版本下界、仅放宽上界**：维持已有对 `0.2.2-rc.5+` / `0.3.x` 的承诺与分支；上界取 `<0.5.0-0`，与同仓其他自研插件的 0.4 兼容处理保持统一，且不申请版本豁免。
- **Schemastery 也升到 3.21.0**：只在测试里用 0.3 的 Schemastery 不能代表 0.4 运行时；3.21.0 是 0.4 的真实要求。若 `volatile()` / 设置投影测试失败，按实际故障修复后再继续。
- **不动客户端模块导入名**：0.4 模块加载器对 `<pkg>/client` 与裸包名归一（`stripClientSuffix`），现有导入在 0.4 仍有效；换成 `/client` 只会扩大测试 fixture 改动面，不带来兼容收益。

## 验证计划

- 每项验收对应的可执行验证：
  1. `corepack pnpm install --frozen-lockfile`（或本机可用的 pnpm 同版本执行）退出 0；确认 lock 中 devDependencies 与 `package.json` 一致。
  2. `npm test` 全量通过（现有 446 + 新增 0.4 用例，0 fail / 0 skipped）。
  3. `node --check test/dsh-04-compat.test.js`、`git diff --check`。
  4. `npm view @deepseek-ai/dsh version` 复核目标 `0.4.0-rc.1`；新增测试断言 `engines.dsh` 与六 peer 接受 0.4.0-rc.1 且保留 `<0.5.0-0`，并实际 import 0.4 `defineTool` / `createUserMessage` 做行为探针。
  5. 按官方指南逐项结论对照 `FORK.md` 与 spec-delta；确认无未解释的 0.4 命中面。
- 需独立验证的步骤均已在 `task.json.steps` 标记 `verification: 'ai'`；如没有需要人工的操作卡点，仍由用户确认设计后进入 impl。

## 风险与回滚

- 风险：0.4.0-rc.1 是预发布版，未来 RC/正式版可能再变；本机没有升级宿主，真实 0.4 桌面启动/浏览器 UI 冒烟仍需在实验场补做；Schemastery 升级可能影响设置表单序列化（由 `settings.test.js` / `settings-projection.test.js` / 全量测试覆盖）。
- 回滚：本次变更只在 Manifests、锁文件和文档/测试；可 `git revert` 单个实现提交或恢复原版本声明；不涉及数据迁移、配置迁移或线上服务。
- 不在本轮验证：真实 0.4 Desktop 加载、真实浏览器设置页/看板点击；只记录为残余验证项，不声称已验收。

## 人审检查点

- [x] 需求拆解完整，实现方案清晰
- [x] 设计已获用户确认（status=approved）后再进入实现
