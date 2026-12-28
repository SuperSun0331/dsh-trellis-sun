# PRD — 按 DSH 0.4 官方能力收敛插件

## 背景

- 本机桌面运行时与 npm `latest` 均为 `@deepseek-ai/dsh@0.4.0-rc.1`。上一任务（`feat-12-28-dsh-04-host-adapt`）完成了版本声明与依赖兼容，但本插件仍保留 0.2/0.3 的兼容回退，以及多处复制官方已有控件的自造实现。
- 具体重复：`lib/index.js` 的 `ctx.tools.definitions()` 与 `ctx.agents.currentInitiator()` 旧回退；`lib/trust.js` 对 `dsh-client-connection` 私有 `isTrustedApiRequest` 的本地复制；`lib/client.js` 中的 `IconButton` / `TextButton` / 展开看板自造 overlay+Modal / `BooleanRow` / `TypeBadge` / `ModeBadge` / `DocStatePill` / `Kbd` / 搜索与文档编辑输入框 / 自定义分段筛选。
- 官方 `@deepseek-ai/dsh-client-ui-primitives@0.4.0-rc.1` 的组件目录明确要求插件先查目录、不要复制已有控件；`@deepseek-ai/dsh-client-connection@0.4.0-rc.1` 的 `HostConnectionService` 已通过 `webserver/authorize` 做 Host/Origin 来源检查与凭据认证。当前只面向 0.4+，通用能力应退回官方。

## 范围

### In Scope

- **只面向 DSH 0.4+**：`engines.dsh` 与六个 DSH peer 收紧到 `>=0.4.0-rc.1 <0.5.0-0`；Cordis peer 下限抬到 `>=4.3.0`，Schemastery peer 下限抬到 `>=3.21.0`；删除 0.2/0.3 的运行时回退。
- **官方 Web 鉴权边界**：删除 `lib/trust.js` 与处理函数内的本地 Host/Origin 检查；路由显式声明 `auth: 'required'`，由官方 `webServer` + `dsh-client-connection` 完成来源检查与凭据认证。
- **官方 UI primitives 第一批**：从 `@deepseek-ai/dsh-client-ui-primitives/client` 导入，迁移 `Modal`、`Button`、`Checkbox`、`Tag`、`ShortcutKeys`、`Input`、`SegmentedControl` 的重复实现；保留 Trellis 专有面板与交互。
- 同步测试 harness、测试断言、README/EN、FORK、CHANGELOG 与常驻 spec。

### Out of Scope

- 不改 Trellis 工作流、`task.json`、`.trellis` 协议、工具名/参数、步骤验证门禁、看板数据模型与排序/级联语义。
- 不把官方 `todo_write` / `goal` / plan mode 接成第二套任务状态源。
- 不迁移 Trellis 专有的富任务 popover、任务行布局、步骤清单、ProgressBar、phase Dot（含 live halo / hollow 语义）、Toast、Tooltip、DisclosureRow 与自定义图标集到后续批次；本批明确不做。
- 不升级/重启本机宿主、不改 profile、不发版、不 push。

## 验收标准

- [ ] AC1：`package.json` 的 `engines.dsh` 与六个 DSH peer 均为 `>=0.4.0-rc.1 <0.5.0-0`；Cordis peer `>=4.3.0 <5.0.0-0`、Schemastery peer `>=3.21.0 <4.0.0-0`，不再宣称支持 0.2/0.3；相关声明测试更新并通过。
- [ ] AC2：生产代码不再出现 `ctx.tools.definitions`、`ctx.agents.currentInitiator`，插件不再注入 `agents`；只读掩码直接 `restrict({ deny })`，`assemble` 直接消费 0.4 的 `context.agent` / `context.session`。
- [ ] AC3：`lib/trust.js` 被删除，HTTP handler 内无本地 Host/Origin 检查；注册路由显式带 `auth: 'required'`；由官方 `dsh-client-connection` 的 `webserver/authorize` 负责来源检查与认证，测试覆盖路由声明与旧 trust 测试的移除。
- [ ] AC4：`lib/client.js` 经 `@deepseek-ai/dsh-client-ui-primitives/client` 使用官方 `Modal`、`Button`、`Checkbox`、`Tag`、`ShortcutKeys`、`Input`、`SegmentedControl`；对应通用控件不再有手写外观副本；Trellis 专有交互与数据行为保持不变。
- [ ] AC5：全量 `npm test` 通过（0 fail / 0 skipped），语法与 `git diff --check` 通过；测试断言对准官方组件使用与真实业务行为，不是迁就旧手写样式。
- [ ] AC6：README/EN、FORK、CHANGELOG 与 spec-delta 同步，明确本轮范围与后续批次；无 `.trellis` 协议/工具语义改动。

## 约束与风险

- 官方 `Modal` 自己负责 body portal、mask、Escape 与 focus 管理，测试中必须有能代表官方组件的 stub，并保留行为断言；真实浏览器视觉效果需在可执行的冒烟环境补验，不能仅凭 VM 测试宣称视觉验收。
- 删除本地 trust 依赖官方 `dsh-client-connection` 在本 profile 中激活；缺该服务的自定义 Web 组合会按官方 `auth: 'required'` fail-closed（503/拒绝），不会退化成匿名访问。
- 替换官方 Button/SegmentedControl 会改变部分 DOM/ARIA/视觉（如 `aria-pressed` → tab 语义），需要更新并加强测试，而不是保留手写样式常量。
- Trellis 核心仍以 `.trellis/tasks/**` 为单源；不要顺手引入官方 todo/goal 状态。

## 相关代码/文档

- `package.json`、`pnpm-lock.yaml`、`lib/index.js`、`lib/trust.js`（删除）、`lib/client.js`
- `test/client.test.js`、`test/helpers/client-theme.js`、`test/client-portal.test.js`、`test/client-polish.test.js`、`test/client-theme.test.js`、`test/client-doc-config.test.js`、`test/index.test.js`、`test/doc-config-route.test.js`、`test/assemble.test.js`、`test/dsh-03-compat.test.js`、`test/dsh-04-compat.test.js`
- `README.md`、`README_EN.md`、`FORK.md`、`CHANGELOG.md`
- `.trellis/spec/trellis-workflow/web-ui/index.md`、`.trellis/spec/trellis-workflow/task-engine/index.md`
- 官方参考：`@deepseek-ai/dsh@0.4.0-rc.1`、`@deepseek-ai/dsh-client-ui-primitives@0.4.0-rc.1`（README 组件目录、`src/client/Modal.tsx`、各组件 d.ts）、`@deepseek-ai/dsh-client-connection@0.4.0-rc.1`（`src/rpc-host.ts`、`src/index.ts`）、`@deepseek-ai/dsh-host-webserver@0.4.0-rc.1`（README 路由 auth）
