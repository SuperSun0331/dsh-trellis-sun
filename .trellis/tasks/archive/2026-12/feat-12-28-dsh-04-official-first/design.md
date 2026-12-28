# Feature Design

status: approved   # draft | approved
execution_lane: standard

## 目标与非目标

### 目标（Goals）

- 把“只面向当前 DSH 0.4+”做成真契约：删掉 0.2/0.3 的兼容回退，收紧版本声明，依赖真实官方 API。
- 停止复制官方已有控件：第一批把通用 UI 控件收敛到官方 `@deepseek-ai/dsh-client-ui-primitives/client`；把 Web 鉴权退回官方 `dsh-client-connection` + `webServer`。
- 保持 Trellis 的工作流、任务数据、工具名/参数、步骤门禁与专有交互不变。

### 非目标（Non-goals）

- 不改 `.trellis/**` 协议、`task.json` 形状、状态机、board payload、工具命名与业务规则。
- 不引入官方 todo/goal/plan mode 作为第二任务状态源。
- 不本批迁移 Trellis 专有富 popover、任务行、步骤清单、ProgressBar、phase Dot、Toast、Tooltip、DisclosureRow、自定义图标；不新增 0.4 新能力。

## 审计清单（官方已有 / 插件自造 / 必须保留）

| 面 | 当前自造点（文件:行号） | 官方 0.4 能力（依据） | 本批决定 |
| --- | --- | --- | --- |
| 版本与旧宿主回退 | `package.json:65,69-75` 仍写 `>=0.2.2-rc.5`；`lib/index.js:1654` `ctx.tools.definitions()` 回退；`:1715` `currentInitiator()` 回退；`:480` 注入 `agents` | 当前 DSH 0.4.0-rc.1 `restrict({ deny })` 接受任意 deny 名；`AssembleContext` 由 `dsh-agent` 显式扩展 `agent?: Agent`，`context.session` 保留 | **替换**：下界抬到 DSH 0.4.0-rc.1，删除回退与 `agents` 注入 |
| Web 来源/鉴权 | `lib/index.js:61,1365` 使用 `lib/trust.js` 复制的 `isTrustedApiRequest`（约 40 行） | `dsh-host-webserver` 路由 `auth` 默认/显式 `required`；`dsh-client-connection@0.4.0-rc.1` `HostConnectionService` 注册 `webserver/authorize`，先做 Host/Origin 来源检查再认证；`isTrustedApiRequest` 不在公共入口导出 | **替换**：路由显式 `auth:'required'`；删除 `lib/trust.js` 与本地检查，依赖官方连接层 fail-closed |
| primitives 入口 | `lib/client.js:36` 用裸包名 `@deepseek-ai/dsh-client-ui-primitives` | 0.4 官方组件为 `/client` 子路径导出；`dsh-client-modules` 也会把 `<pkg>/client` 归一到 registry id | **替换**：改为 `@deepseek-ai/dsh-client-ui-primitives/client`，测试 stub 同步 |
| 展开看板 Modal | `lib/client.js:2349` `renderExpandedModal` + `:2363` `renderPopover` 都手写 `react-dom.createPortal`；`KanbanExpandedModal:2816` 自造 overlay、mask、`role=dialog`、`:2845` document Escape 监听、`:2854` frame | `dsh-client-ui-primitives/client` 的 `Modal`：body portal、mask、`role=dialog`/`aria-modal`/`aria-label`、Escape/遮罩关闭、focus 与 modal layer；`headless` 可保留自有内容 | **替换**：`KanbanExpandedModal` 用 `primitives.Modal`（`open`/`onClose`/`title`/`headless`），删除自造 overlay frame/Esc 监听/`renderExpandedModal`；富任务 popover 仍需自绘位置，保留 `renderPopover` |
| 通用按钮 | `IconButton:1378`、`TextButton:1410` 手写按钮样式；`lib/client.js` 约 22 处原始 `button`（浏览目录、关闭、激活/取消激活、完成组折叠、保存/放弃/添加、复制等） | `Button`（`primary`/`ghost`/`outline`/`toolbar`，`sm`/`md`，icon）；`Pill`（可选/过滤胶囊）；`MenuItemButton`（仅菜单行） | **第一批替换通用动作按钮**：`IconButton`/`TextButton` 改为对 `Button` 的薄适配；通用动作按钮改为 `Button`/`Pill`。整行可选任务容器（`KanbanTaskItem`）保持自定义行布局（行业务容器，不是通用按钮副本），其内部动作改用官方 `Button` |
| 复选框行 | `BooleanRow:680` 原生 `input type=checkbox` + 手写 label | `Checkbox`（label 必填、controlled、disabled/keyboard） | **替换**：`BooleanRow` 改为 `Checkbox` + 既有 hint 布局 |
| 类型/模式/文档状态标签 | `TypeBadge:1167`、`ModeBadge:1206`、`DocStatePill:3928` 手写胶囊 + 固定颜色 | `Tag`（`outline`/`neutral`/`info`/`success`/`warning`/`danger` 等只读胶囊；可包含 ReactNode） | **替换**：用 `Tag` 承载文字/图标；保留 data-* 包装供测试/样式定位，不再复制胶囊外观 |
| 快捷键提示 | `Kbd:1451` 自造 keycap | `ShortcutKeys`（`keys` + `plain`/`tooltip`） | **替换**：`Kbd` 的调用改为 `ShortcutKeys({keys: ..., variant:'plain'})`，移除自造 keycap |
| 文本输入 | `lib/client.js:3119` 看板搜索、`:4398/:4430/:4462` 文档编辑的原始 `<input>` | `Input`（可选 leading icon，透传 HTML input attributes） | **替换**：四个输入框改用 `Input`，保留 id/aria-label/placeholder/onChange 等行为 |
| 分段筛选 | `lib/client.js:3102-3114` 自造 `role=group` + `aria-pressed` 按钮组 | `SegmentedControl`（受控 tablist、`id`/`value`/`options`/`onChange`/`label`、方向键） | **替换**：`filter` 的四个选项改用 `SegmentedControl` 并更新 ARIA 测试 |
| 设置表单 | `TrellisConfigCard:714` 已用 `SettingsForm`/`SettingsValueField`/`SettingsFormModel`；另有自造 BooleanRow/按钮 | 官方设置表单 primitives 已存在 | **已有官方**：保留核心，只替换其中重复控件 |
| 客户端 slot / skill / tool | 4 个官方 slot、`ctx.skills.registerProvider`、`defineTool`、`ctx.tools.register/restrict` | 官方公共 API | **保留**：已经是官方机制，不改 |
| Trellis 专有 UI | `renderPopover`/`computePopoverPosition`、`KanbanBoard`/`CurrentTaskCard`/`StepList`/`ProgressBar`、`Dot`（phase + live halo + hollow）、`SectionLabel`、`EmptyState`、`AnomalyFlag` 等 | 官方无等价（Menu 是命令菜单、HoverCard 只读预览，均不承载富任务选择 popover；StateDot 无 live halo/hollow phase 语义） | **保留（业务特有）**：记录理由，后续单独评估；不在本批硬套官方组件 |
| 后续批次 | Toast 提示、Tooltip、DisclosureRow、自定义图标集、phase Dot、popover 位置 | 官方有 Toast/Tooltip/DisclosureRow/icons/StateDot 等 | **延后**：本轮不做，避免同时改变交互与布局风险 |

结论：本批是“清退旧兼容 + 官方权威边界 + 低歧义通用控件替换”。Trellis 业务 UI 继续保留自有组件，避免把官方 `Menu`/`HoverCard` 硬塞进任务选择器造成错误语义。

## 需求拆解与实现方案

### 涉及模块与边界

- **Manifest / 依赖**：`package.json` 收紧 engines/peers；`pnpm-lock.yaml` 在 devDeps 不变时无需变更（若 peer 变化不触发 lock 修改，则保持锁文件不动）。现有 devDeps 已是 DSH 0.4.0-rc.1 / Cordis 4.3.0 / Schemastery 3.21.0。
- **Host `lib/index.js`**：
  - `inject: ['fs','skills','tools','agents']` → 去掉 `agents`（先确认无其他使用）。
  - `applyReadonlyRestriction` 删除 `legacyVisible`/`definitions()` 求交，所有受支持宿主都直接 `restrict({ deny: desired })`；保留已有 mask key/release 逻辑。
  - `system-prompt/assemble` 用 `context.agent` 与 `context.session`（顺序：`context.agent` / `context.session ?? agent.session`），不再调用 `ctx.agents.currentInitiator()`。
  - `web.webServer.register({ kind:'prefix', path: API_PREFIX, auth:'required', handler })`；删除 `isTrustedApiRequest` import 与 handler 的第一个检查。官方 connection listener 在路由 auth 之后/之前做来源与凭据决策；缺连接的 profile 按默认 required fail-closed。
  - 删除 `lib/trust.js`。`lib/index.js` 不再有本地来源检查。
- **Client `lib/client.js`**：
  - `require('@deepseek-ai/dsh-client-ui-primitives/client')`；把 `primitives` 作为厂内唯一官方 primitives 引用；调用点使用 `primitives.Button`、`primitives.Modal`、`primitives.Checkbox`、`primitives.Tag`、`primitives.ShortcutKeys`、`primitives.Input`、`primitives.SegmentedControl`。
  - `KanbanExpandedModal`: 使用 `primitives.Modal`（`headless: true` 保留自绘内容头/布局）。移除 `renderExpandedModal`、`KANBAN_MODAL_OVERLAY_STYLE`、`KANBAN_MODAL_STYLE` 的 overlay/frame/mask 复制、自建 Escape 监听和遮罩 `onMouseDown`；`onClose` 交给 Modal；`title={t('kanbanTitle')}`（Modal 必需）。
  - `IconButton` / `TextButton` 仍是本地 API 名，但内部只做 variant/size/icon 映射到 `primitives.Button`；不写自有颜色/圆角/字体 token（仅保留布局/类名钩子）。
  - 原始通用按钮逐点改写：配置页 browse/保存等、Modal 内关闭、任务行激活/取消激活、done group toggle、details CTA、文档编辑 add/remove/save/discard/reload 等用 `primitives.Button` 或 `primitives.Pill`；`doneToggle` 保留 `aria-expanded`/`aria-controls` 等语义。
  - `BooleanRow` → `primitives.Checkbox`（保持 label/checked/disabled 行为；hint 样式保留）。
  - `TypeBadge` / `ModeBadge` / `DocStatePill` → `primitives.Tag`（TypeBadge 的 `data-work-type` 在包装节点保留；图标作为 Tag children 或前置节点）；不改变 label 文本与颜色语义（使用 Tag tone）。
  - `Kbd` 调用改 `primitives.ShortcutKeys`；删除手写 keycap 样式 helper。
  - 四个原始文本输入换 `primitives.Input`（保留 id / aria-label / placeholder / value / onChange 等；按需用 className/包装做宽度布局）。
  - filter 四段换 `primitives.SegmentedControl`（id/value/options/onChange/label；保留原 `onFilterChange` 行为）；测试改用 tablist/tab/aria-selected 断言。
  - **不改** Trellis popover 定位/内容、任务行业务组件、步骤清单、Dot、ProgressBar、Toast/Tooltip/DisclosureRow 等。
- **测试**：
  - 抽出/shared `test/helpers/client-primitives.js`（或内嵌于两处 loader）的官方 primitives stub：`Button`（返回 native button，保留 props/children/disabled）、`Modal`（返回代表 dialog+children；必要时模拟 portal 标记）、`Checkbox`（label+input）、`Tag`、`ShortcutKeys`、`Input`、`SegmentedControl`（tablist/tab 按钮 + onChange），并在 `client.test.js` 与 `test/helpers/client-theme.js` 的 `require` 分派里匹配 `/client`。stub 只模拟用于树断言的 DOM，不复制视觉实现。
  - 更新 `client-portal.test.js`：不再断言自造 `renderExpandedModal`/overlay；改为断言 `KanbanExpandedModal` 返回/使用 `primitives.Modal`（open/onClose/title/headless）且由官方 Modal 承担 portal；保留 popover portal 的独立测试。
  - 更新 `client-polish` / `client-theme` / `client.test` / `client-doc-config` 中对自造按钮内联样式、`aria-pressed`、自造 checkbox/input/kbd 形状的断言，改为断言官方组件调用/ARIA/行为；不要为了旧断言给官方组件加自定义样式。
  - 删除 `test/index.test.js` 中 `isTrustedApiRequest` 直接单测及 `trust.js` import；`doc-config-route.test.js` 等改为断言注册定义 `auth === 'required'`，不再通过伪造未受信任 header 声称插件层处理；去除 `agents` stub（若 Cordis 未使用则清理，减少噪声）。
  - `dsh-04-compat.test.js` 更新声明区间、下界与无旧回退断言；可新增 source 层断言：无 `tools.definitions`、`currentInitiator`、`trust.js`、`agents` inject。
- **文档 / spec**：README/README_EN（目录去掉 `trust.js`、版本/结构说明同步）；FORK 记录官方优先调整；CHANGELOG 未发布追加本批；`web-ui/index.md` 替换 trust-fence 段落并追加“官方能力优先（0.4+）”约定；`task-engine/index.md` 把 definitions/currentInitiator 两处坑改为只面向 0.4 的规则并更新兼容基线版本范围。spec-delta 提供逐字旧/新文本，归档时机械合并。

### 核心数据流与实现逻辑

```text
browser fetch /dsh-trellis-sun/api/*
  -> official webServer route auth='required'
  -> official dsh-client-connection webserver/authorize (Host/Origin + auth)
  -> plugin handler only: method/body/session/allowlist/sandbox checks
  -> existing task/board/doc-config logic unchanged

plugin pre-step/assemble
  -> official 0.4 agent/session context
  -> restrict({ deny }) direct to official tools service
  -> existing breadcrumb/readonly/spec logic unchanged

client slot render
  -> primitives/client Modal/Button/Checkbox/Tag/ShortcutKeys/Input/SegmentedControl
  -> Trellis feature-specific panels/rows/steps remain
```

### 契约变更

- `engines.dsh` 与六个 DSH peer：`>=0.2.2-rc.5 <0.5.0-0` → `>=0.4.0-rc.1 <0.5.0-0`；Cordis peer 下限 `4.3.0`、Schemastery peer 下限 `3.21.0`。不再宣称支持 0.2/0.3。
- 删除 `lib/trust.js`（不再导出本地 `isTrustedApiRequest`）；路由显式 `auth: 'required'`。
- 删除 `agents` 注入；`assemble` 不再回退 `currentInitiator`；`restrict` 不再求交 `definitions`。
- 客户端 primitives 入口改为 `/client`；通用控件行为依赖官方组件 API，部分 DOM/ARIA 从自造按钮组/`aria-pressed` 转为官方 Button/SegmentedControl 语义。
- 不变：工具名、输入输出 schema、`.trellis` 存储布局、`task.json`、board payload、slot id、i18n key、HTTP 路径与业务错误码。

### 关键技术选型与取舍

- **全量清退旧兼容而不是继续分支**：用户确认只面向当前 0.4+；删除的回退不再保留，避免死分支与错误承诺。代价：0.2/0.3 环境不再加载，需要回滚到上一提交才能支持。
- **Web 来源检查用官方层，不复制私有函数**：`isTrustedApiRequest` 是官方内部模块，不通过 deep import 偷取；路由用公开的 `auth:'required'`，来源检查由官方 `dsh-client-connection` 的 `webserver/authorize` 完成。这是官方公共契约，且官方默认 fail-closed。
- **只迁低歧义控件**：Modal/Button/Checkbox/Tag/ShortcutKeys/Input/SegmentedControl 与官方 catalog 一一对应；富任务 popover、phase Dot、步骤清单等没有等价组件，硬套 `Menu`/`HoverCard` 会改变交互语义，保留自有实现并在审计表说明。
- **测试用行为/官方组件 prop 断言**：去掉对旧手写颜色/圆角的锁定，避免把旧实现当规范；保留 Trellis 业务不变量测试（只读门禁、pre-step、文档编辑、看板选择、键盘导航、父子树、持久化）。对官方 Modal/Button 的视觉与焦点行为，能运行浏览器冒烟时补验，VM stub 只保证调用契约。

## 验证计划

1. `npm test` 全绿（0 fail / 0 skipped）；`node --check lib/index.js lib/client.js` 与改动测试文件；`git diff --check` 通过。
2. 源码扫描：无 `ctx.tools.definitions`、`ctx.agents.currentInitiator`、`from './trust.js'`/`isTrustedApiRequest`、`agents` 注入声明；`lib/trust.js` 删除；路由字面带 `auth:'required'`。
3. 测试中官方 primitives stub 仅接收 `/client` 入口；验证通用控件确实通过 `primitives.Modal/Button/Checkbox/Tag/ShortcutKeys/Input/SegmentedControl` 创建，原有业务断言（只读 deny 集、assemble、board/父子树、doc-config 校验、popover 定位等）全部通过。
4. 声明测试：`dsh-04-compat.test.js` 断言新版本区间且拒绝旧 0.2/0.3；`npm test` 覆盖真实 0.4 包工厂探针。
5. 可选真实宿主/浏览器冒烟：本机桌面运行时为 DSH 0.4.0-rc.1，profile 的插件目录通过 junction 指向本工作树；本任务不重启宿主、不改 profile，因此不能以当前 GUI 进程冒充已验证。`scripts/verify-modal-browser.mjs` 仍按旧自造 Modal 的 DOM/入口编写，迁移官方 primitives 后尚未重写，本轮不执行真实浏览器视觉冒烟，按残余人工验证项记录，不宣称已视觉验收。

## 风险与回滚

- 风险：删除本地 trust 的 403 直接单测后，安全边界依赖官方 connection 注册；若 profile 缺 `dsh-client-connection`，默认 `required` 会 fail-closed（503），不会匿名通过。需在文档/spec 明示。
- 风险：官方 `Modal`/`Button`/`SegmentedControl` 的视觉与 DOM 结构和旧手写样式不同；VM 测试不等于真实浏览器。实现后尽可能做浏览器/真实模态验证，至少完整运行现有行为测试并更新明确的 ARIA 断言。
- 风险：`KanbanExpandedModal` 内部有列表键盘导航与 Cmd/Ctrl+K 搜索聚焦；官方 Modal 自己监听 Escape/focus，本组件内部自定义键盘逻辑必须避免重复监听冲突；保留搜索快捷键（或在 Modal 内容内处理）并加测试。
- 回滚：本批无数据/配置迁移；可 revert 业务提交恢复旧版本。若删除 trust 发现特定部署不兼容，可恢复 `lib/trust.js` 与 handler 检查并回到旧提交；`.trellis` 数据无需迁移。

## 人审检查点

- [x] 需求拆解完整，实现方案清晰
- [x] 设计已获用户确认（status=approved）后再进入实现
