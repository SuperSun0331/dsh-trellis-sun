# Spec Delta

status: approved   # draft | approved（与 design.md 同一套批准标记，owner 批准后才进 impl）

> 本文件记录**本次改动本身对常驻 spec 的增量**：事前写好、随 design 一起评审、归档时机械合并。

## ADDED

### A1
- 目标文件：`.trellis/spec/trellis-workflow/web-ui/index.md`
- 章节定位：文件末尾，新增二级章节 `## 官方能力优先（feat-12-28-dsh-04-official-first 沉淀）`
- 新文本：
```text
## 官方能力优先（feat-12-28-dsh-04-official-first 沉淀）

- **目标宿主只有 DSH 0.4+**：`engines.dsh` 与六个 DSH peer 只声明 `>=0.4.0-rc.1 <0.5.0-0`；不再保留 0.2/0.3 的 API 回退（`ctx.tools.definitions()`、`ctx.agents.currentInitiator()`、旧 `agents` 注入等）。
- **走官方 Web 鉴权边界**：浏览器 API 路由显式声明 `auth: 'required'`，由 DSH 自带的 `dsh-client-connection` 的 `webserver/authorize` 监听器完成 Host/Origin 来源检查与凭据认证；插件不再复制 `isTrustedApiRequest` 或维护 `lib/trust.js`。
- **官方 primitives 优先**：客户端从 `@deepseek-ai/dsh-client-ui-primitives/client` 取组件；通用控件（`Modal`、`Button`、`Checkbox`、`Tag`、`ShortcutKeys`、`Input`、`SegmentedControl`）不得再写手搓副本，任务列表/浮层/步骤清单等 Trellis 专有交互才保留自有组件。第一批迁移范围与后续延展项见归档任务 `feat-12-28-dsh-04-official-first`。
- **迁移官方控件不能丢业务信息**：替换前先盘点旧控件承载的业务数据与交互（如筛选计数、快捷键、折叠状态）；官方 API 只收纯文本或更少字段时，把数据并入允许的字段或包裹层并用行为测试锁定，不得以“官方化”为由删减原有可见信息（证据：本任务 review R1）。
- **官方 `Modal` 的尺寸约束**：`Modal` 的根节点是带 `--dsh-frame-overlay-top` 内边距的视口容器，消费方的 `height`/`width` 必须同时受 `max-height: 100%`/`max-width: 100%` 夹紧，不能只用 `100vh` 计算（否则桌面窗口顶部 inset 较大时会溢出）。
- **官方 `SegmentedControl` 的 tabpanel**：每个 tab 的 `aria-controls` 指向 `<id>-<value>-panel`；消费方至少为当前选中值渲染 `role="tabpanel"` 且用 `aria-labelledby` 回指 `<id>-<value>` 的面板，避免可访问性引用悬空。
```
- 依据：本任务 AC1–AC4；审计表与官方 0.4.0-rc.1 组件目录见 `design.md`；尺寸约束与 tabpanel 约定来自 review R4 与官方 `Modal.module.css` / `SegmentedControl.tsx`。

## MODIFIED

### M1
- 目标文件：`.trellis/spec/trellis-workflow/web-ui/index.md`
- 章节定位：`## Web UI 扩展约定` 第 4 条第一个子项
- 旧文本：
```text
   - 本地 trust-fence 在前（`lib/trust.js`，dsh-client-connection 的 `isTrustedApiRequest`
     未从包公共入口导出，需本地重实现 ~40 行；**Node `URL.hostname` 对 IPv6 返回带括号的
     `[::1]`**，环回判断须同时含 `'::1'` 与 `'[::1]'`）；
```
- 新文本：
```text
   - 路由显式声明 `auth: 'required'`，由 DSH 官方 `dsh-client-connection` 的 `webserver/authorize`
     监听器完成 Host/Origin 来源检查与凭据认证；不再在插件内复制 `isTrustedApiRequest` 或维护本地 trust-fence；
```

### M2
- 目标文件：`.trellis/spec/trellis-workflow/web-ui/index.md`
- 章节定位：`## Mini 任务看板约定` 第 8 条
- 旧文本：
```text
8. **看板 API**：`POST /dsh-trellis-sun/api/board`（读取，trust-fence + 会话存活 +
```
- 新文本：
```text
8. **看板 API**：`POST /dsh-trellis-sun/api/board`（读取，官方 webserver auth + 会话存活 +
```

### M3
- 目标文件：`.trellis/spec/trellis-workflow/web-ui/index.md`
- 章节定位：第 40 条 `doc-config` 写接口契约
- 旧文本：
```text
      先过 `isTrustedApiRequest`；sandbox 拒绝返回 403；
```
- 新文本：
```text
      由官方 `auth: 'required'` / `dsh-client-connection` 校验来源与凭据；sandbox 拒绝返回 403；
```

### M4
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：`## 已知坑（防复发）` 的只读工具掩码条目
- 旧文本：
```text
- **只读工具掩码不要依赖 `ctx.tools.definitions()`**（DSH 0.3 起）：0.3 的 `dsh-tools` 已移除
  `definitions()`，改用 `getAll(scope?)`；但 0.2.3 起 `restrict({ deny })` 接受任意名称（包括尚未
  注册的工具），因此 0.3 上直接把 `restrictDenyFor(...)` 的 deny 列表传给 `agent.ctx.tools.restrict`，
  不要用 `definitions()` 求交后得到空数组而静默跳过（证据：`test/dsh-03-compat.test.js`）。
  DSH 0.2.2-alpha.2 起 `apply_patch` 默认启用，两个裁剪集合都必须包含它，否则可绕过只读门禁。
```
- 新文本：
```text
- **只读工具掩码只走 `restrict({ deny })`**（DSH 0.4+）：`ctx.tools.definitions()` 已移除，`restrict({ deny })`
  接受任意名称（包括尚未注册的工具）；直接把 `restrictDenyFor(...)` 的 deny 列表传给 `agent.ctx.tools.restrict`，
  不要再加 `definitions()` 求交或旧宿主回退（证据：`test/dsh-03-compat.test.js`、`test/dsh-04-compat.test.js`）。
  `apply_patch` 已纳入两个只读 deny 集，否则可绕过只读门禁。
```

### M5
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：`## 已知坑（防复发）` 的 `system-prompt/assemble` 条目
- 旧文本：
```text
- **`system-prompt/assemble` 先读 0.3 的 `context.agent` / `context.session`**：DSH 0.3 的
  `AssembleContext`（由 `dsh-agent` 合并扩展）显式携带 `agent?: Agent` 与 `session`；仅当 context
  缺失时才回退 `ctx.agents.currentInitiator()`。不要把 `currentInitiator()` 当成唯一来源——在
  agentless/preview 或未来由宿主发起的 assembly 中它会返回 `undefined`，导致 section 静默不注入
  （证据：`test/assemble.test.js` 的 `currentInitiator is unavailable` 用例）。
```
- 新文本：
```text
- **`system-prompt/assemble` 只读 0.4 官方 `context.agent` / `context.session`**：DSH 0.4 的
  `AssembleContext`（由 `dsh-agent` 合并扩展）显式携带 `agent?: Agent` 与 `session`，插件直接使用；
  不再回退 `ctx.agents.currentInitiator()`，也不再注入 `agents` 服务（证据：`test/assemble.test.js`
  的显式 context 用例；agentless/preview 由宿主传入 `session`）。
```

### M6
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：`## DSH 0.4 兼容基线` 第一条版本范围
- 旧文本：
```text
- **版本声明与 devDependencies 同步**：`engines.dsh` 与六个 DSH peer 保持 `>=0.2.2-rc.5 <0.5.0-0`；devDependencies 对齐 DSH `0.4.0-rc.1`、Cordis `4.3.0`、Schemastery `3.21.0`。升级 DSH 时先对照官方 `docs/upgrade-guide` 命中插件使用面，再更新 `package.json` / `pnpm-lock.yaml`；不要用版本豁免冒充兼容。
```
- 新文本：
```text
- **版本声明与 devDependencies 同步**：自 2026-12-28 官方优先收敛起，插件只面向 DSH `>=0.4.0-rc.1 <0.5.0-0`（六个 DSH peer 同）；devDependencies 对齐 DSH `0.4.0-rc.1`、Cordis `4.3.0`、Schemastery `3.21.0`。升级 DSH 时先对照官方 `docs/upgrade-guide` 命中插件使用面，再更新 `package.json` / `pnpm-lock.yaml`；不要用版本豁免冒充兼容。
```

### M7
- 目标文件：`.trellis/spec/trellis-workflow/web-ui/index.md`
- 章节定位：`## 展开看板的宿主布局隔离` 第 32 条 expanded modal 子项
- 旧文本：
```text
    - **expanded modal**：经 `renderExpandedModal` / `react-dom.createPortal` 挂到 `document.body`。
```
- 新文本：
```text
    - **expanded modal**：由官方 `primitives.Modal`（`headless`）负责 `document.body` portal、遮罩、Escape 与焦点管理；插件只保留自有内容与 `onClose`。
```

### M8
- 目标文件：`.trellis/spec/trellis-workflow/web-ui/index.md`
- 章节定位：`## 展开看板的宿主布局隔离` 第 32 条最后一项
- 旧文本：
```text
    - 浮层自带 `isolation: isolate` 与 `backdrop-filter: blur(20px)`：宿主 token
      `--dsw-alias-bg-layer-1` 会随皮肤壁纸强度变半透明，模糊背景让"背后那一层"不可读，
      而不是让两层文字叠加。与大看板 overlay 是同一套做法。
```
- 新文本：
```text
    - popover 自带 `isolation: isolate` 与 `backdrop-filter: blur(20px)`：宿主 token
      `--dsw-alias-bg-layer-1` 会随皮肤壁纸强度变半透明，模糊背景让"背后那一层"不可读，
      而不是让两层文字叠加。
```

### M9
- 目标文件：`.trellis/spec/trellis-workflow/web-ui/index.md`
- 章节定位：`## 展开看板的宿主布局隔离` 第 33 条
- 旧文本：
```text
33. **使用宿主 React 实例与能力守卫**：当前 Web shell 的 `staticModules` 已提供 `react-dom`
    平台 seed，无需插件 inject 或额外安装。最小 carrier 可能缺少它，同步 require 失败可捕获；
    portal 或 `document.body` 缺失时只保留旧的 inline 渲染（防崩溃降级，**不保证修复该 carrier
    的祖先定位问题**）。主题颜色仍通过 body 继承的全局 token 读取，不复制主题状态。
```
- 新文本：
```text
33. **使用宿主 React 实例与能力守卫**：当前 Web shell 的 `staticModules` 已提供 `react-dom`
    平台 seed，无需插件 inject 或额外安装。popover 的最小 carrier 可能缺少它，同步 require 失败可捕获；
    portal 或 `document.body` 缺失时只保留旧的 inline 渲染（防崩溃降级，**不保证修复该 carrier
    的祖先定位问题**）；展开看板直接委托官方 `Modal`，不再维护自有 portal/fallback 分支。
    主题颜色仍通过 body 继承的全局 token 读取，不复制主题状态。
```

### M10
- 目标文件：`.trellis/spec/trellis-workflow/web-ui/index.md`
- 章节定位：`## 展开看板的宿主布局隔离` 第 34 条
- 旧文本：
```text
34. **颜色单测不能代替布局回归**：`test/client-portal.test.js` 覆盖 portal/fallback 和两座位
    的真实调用点；`scripts/verify-modal-browser.mjs` 是 opt-in Chromium 检查，需设置
    `DSH_BROWSER_TEST_TOOLS`（包含 playwright/esbuild/react/react-dom 的 package.json）和可选
    `DSH_BROWSER_EXECUTABLE`。断言 overlay 的 viewport 几何、modal 居中、点击命中、关闭交互、
    transform/overflow/contain 隔离。离线 fixture 通过不等于用户现有 GUI 已加载新版本或人工验收。
```
- 新文本：
```text
34. **颜色单测不能代替布局回归**：`test/client-portal.test.js` 覆盖 popover 的 portal/fallback
    与两座位的真实调用点，并验证展开看板委托官方 `Modal`（open/onClose/title/headless）；
    官方组件的遮罩、Escape、焦点与视觉仍需真实浏览器验证。原 `scripts/verify-modal-browser.mjs`
    按旧自造 Modal 的 DOM 编写，迁移官方 primitives 后尚未重写，不能作为当前回归结果。
```

## REMOVED

无。

## 合并记录（由 `dsh-trellis-sun-finish-work` 归档时填写，实施者不要预填）

| 条目 | 结果 | 说明 |
|------|------|------|
| A1 | applied | `web-ui/index.md` 末尾新增“官方能力优先”章节（5 条，含 Modal 尺寸与 SegmentedControl tabpanel 约定） |
| M1 | applied | `web-ui/index.md` Web UI 约定 4：trust-fence → 官方 `auth: 'required'` |
| M2 | applied | `web-ui/index.md` 看板 API 第 8 条：trust-fence → 官方 webserver auth |
| M3 | applied | `web-ui/index.md` doc-config 第 40 条来源校验 → 官方 auth |
| M4 | applied | `task-engine/index.md` 只读掩码条目改为只走 `restrict({ deny })` |
| M5 | applied | `task-engine/index.md` assemble 条目改为只读 0.4 context |
| M6 | applied | `task-engine/index.md` 兼容基线版本范围收紧到 0.4.x |
| M7 | applied | `web-ui/index.md` 第 32 条 expanded modal 改由官方 Modal |
| M8 | applied | `web-ui/index.md` 第 32 条 popover 措辞（不再称与大看板 overlay 同一做法） |
| M9 | applied | `web-ui/index.md` 第 33 条仅 popover 保留 fallback；modal 委托官方 |
| M10 | applied | `web-ui/index.md` 第 34 条更新测试/旧 browser fixture 说明 |
