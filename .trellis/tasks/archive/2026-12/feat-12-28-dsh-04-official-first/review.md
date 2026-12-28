# Feature Code Review

status: passed
snapshot: working tree on base fc696f38bfc03761840f8f087ceb9423c65cb7e9 (HEAD; all changes uncommitted; round 2)
base: fc696f38bfc03761840f8f087ceb9423c65cb7e9
round: 2

## Diff 范围

- `git rev-parse HEAD` → `fc696f38bfc03761840f8f087ceb9423c65cb7e9`；`base` 取 HEAD，以下全部是工作树相对 HEAD 的未提交改动。
- `git diff --name-only HEAD`（19 条，含删除）：
  - `.trellis/spec/trellis-workflow/task-engine/index.md`
  - `.trellis/spec/trellis-workflow/web-ui/index.md`
  - `CHANGELOG.md`
  - `FORK.md`
  - `README.md`
  - `README_EN.md`
  - `lib/client.js`
  - `lib/index.js`
  - `lib/trust.js`（D）
  - `package.json`
  - `test/assemble.test.js`
  - `test/client-polish.test.js`
  - `test/client-portal.test.js`
  - `test/client-theme.test.js`
  - `test/client.test.js`
  - `test/doc-config-route.test.js`
  - `test/dsh-04-compat.test.js`
  - `test/helpers/client-theme.js`
  - `test/index.test.js`
- `git status --porcelain` 未跟踪新增：
  - `test/helpers/client-primitives.js`
  - `.trellis/tasks/feat-12-28-dsh-04-official-first/`（`prd.md` / `design.md` / `spec-delta.md` / `task.json` / `review.md`）
- round 2 之后的 check 阶段仅补强测试断言（R6/R7，未改生产代码）；主代理已复跑完整测试与检查，证据见下方“验证证据 / `dsh-trellis-sun-check`”。
- 相比 round 1，文件集合无增减（仍为 19 个 tracked 改动 + 2 个未跟踪路径）；本轮内容变化集中在：`lib/client.js`（R1 计数恢复、R4 tabpanel 占位、Modal `max-width/max-height:100%`）、`test/client-polish.test.js`（R1/R3/R4 回归测试）、`test/client-theme.test.js`（筛选计数标签期望）、`CHANGELOG.md` / `FORK.md` / `design.md`（R2 修正）、`web-ui/index.md` 与 `spec-delta.md`（M7–M10 与 A1 补充）。

## 覆盖清单（改动集里每个文件都要有结论）

| 文件 | 结论 | 适用规则 | 依据 |
|------|------|----------|------|
| `.trellis/spec/trellis-workflow/task-engine/index.md` | 通过 | spec-delta M4–M6；task-engine 约定 2/7、已知坑 | HEAD 239/248/296 行旧文本已替换为当前 239/247/294 行；M4–M6 用独立脚本核对 oldInHead/newInCurrent 均 true。 |
| `.trellis/spec/trellis-workflow/web-ui/index.md` | 通过 | spec-delta M1–M3、M7–M10 + A1；web-ui 4/8/32–34/40 | 旧文本 33/77/351 行替换为 33/76/350 行；第 32–34 条旧自造 Modal/portal/fixture 描述已替换为官方 Modal 说明；A1 新章节（含 Modal 尺寸与 SegmentedControl tabpanel 约定）在 389–395 行；本轮 11/11 规范核对通过。 |
| `CHANGELOG.md` | 通过（R2 fixed） | PRD AC6、文档事实一致 | 28/45 行已改为「本机 DSH 运行时为 0.4.0-rc.1；本轮未重启现有宿主，未做真实桌面/浏览器视觉冒烟」（英文对应一致）；与 `dsh --version` = `0.4.0-rc.1` 实测一致。 |
| `FORK.md` | 通过（R2 fixed） | PRD AC6、文档事实一致 | 61 行改为「本机 DSH 运行时已为 0.4.0-rc.1；本轮未重启现有宿主，也未做真实桌面/浏览器视觉冒烟」；其余官方优先说明与代码一致。 |
| `README.md` | 通过 | PRD AC6 | 版本说明仅支持 DSH 0.4.x；结构树已删除 `trust.js`；无残留旧引用（历史 CHANGELOG 条目除外）。 |
| `README_EN.md` | 通过 | PRD AC6 | 与 README 同步：仅支持 0.4.x；`trust.js` 条目删除。 |
| `lib/client.js` | 通过（R1/R4 fixed；R5 wontfix） | PRD AC4；web-ui 17–20a、25、31、32–34 | 已用 `/client` 与 7 个官方 primitives；R1：2703–2710 行恢复 `count` 并把计数拼入 `option.label`；R4：2909–2917/3027–3039 行当前面板 + 非激活 hidden tabpanel；1211 行 `.tw-modal` 增加 `max-width/max-height:100% !important` 遵守官方 Modal padding-box 约束。 |
| `lib/index.js` | 通过 | PRD AC2/AC3；task-engine 已知坑；web-ui 4/8/40 | `inject` 479 行去掉 `agents`；1363 行 `auth: 'required'`；1646 行直接 `const deny = desired ?? []`；1701–1702 行消费 `context.agent/session`；无 trust import；官方 0.4 路由/授权契约已核对（见 round 1 证据，本轮该文件无新变化）。 |
| `lib/trust.js`（D） | 通过 | PRD AC3 | 文件已删除（`git status` 显示 `D`）；生产代码无引用；`test/dsh-04-compat.test.js:45` 断言文件不存在。 |
| `package.json` | 通过 | PRD AC1 | `engines.dsh`（65 行）与六个 DSH peer（69–74 行）均为 `>=0.4.0-rc.1 <0.5.0-0`；Cordis（68 行）`>=4.3.0 <5.0.0-0`；Schemastery（75 行）`>=3.21.0 <4.0.0-0`。 |
| `test/assemble.test.js` | 通过 | PRD AC2/AC5 | 移除 `agents` stub；新增显式 `context.agent/session` 用例；全套测试通过。 |
| `test/client-polish.test.js` | 通过（R1/R3/R4 fixed；R6/R7 minor open） | PRD AC5；design 117 | 182–193 行断言四段计数；197–204 行断言四个 tab 的 `aria-controls` 都能解析到 tabpanel 且激活面板可见；212–251 行新增 `Cmd/Ctrl+K` 聚焦/阻止默认/无关键/卸载清理测试；变异验证见 R1/R3/R4/R6/R7。 |
| `test/client-portal.test.js` | 通过（R5 wontfix） | PRD AC5、PRD 36；web-ui 34 | 断言官方 Modal 调用契约（`data-official-modal`/`data-open`/`role=dialog`/`aria-label`/`headless`/`className`/`onClose`）与加载态；不复制官方 Modal 内部行为，真实遮罩/Escape/焦点由官方包承担并留作残余人工/浏览器验证。 |
| `test/client-theme.test.js` | 通过 | PRD AC5；web-ui 22–26、35 | 类型徽标断言官方 `Tag` 的 `data-tone=outline`；`readable` 规则接受 `全部|功能|缺陷|重构 \d+`；对比度矩阵覆盖 `全部 ${tasks.length}`（115 行）。 |
| `test/client.test.js` | 通过 | PRD AC4/AC5 | `loadBundle` require 分派匹配 `/client` 并注入共享 stub；`renderIcon('play', { color: 'currentColor' })` 源码断言与实现一致。 |
| `test/doc-config-route.test.js` | 通过 | PRD AC3/AC5；web-ui 40 | 断言注册定义 `auth === 'required'`；移除旧 cross-site 本地 403 用例（来源检查归官方）；assemble 调用改为显式 `assembleContext`。 |
| `test/dsh-04-compat.test.js` | 通过 | PRD AC1–AC4 | 断言新版本区间、无 `definitions/currentInitiator/trust.js/agents`、`auth: 'required'`、`/client` 与 7 个官方组件、无原始 `<input>`/Kbd/`renderExpandedModal`。 |
| `test/helpers/client-theme.js` | 通过 | PRD AC5 | require 分派改为 `/client` + 共享 stub；`themeTest` 移除 `renderExpandedModal` 导出。 |
| `test/index.test.js` | 通过 | PRD AC3 | 删除 `trust.js` import 与两条 `isTrustedApiRequest` 单测。 |
| `test/helpers/client-primitives.js`（新增） | 通过（R5 wontfix） | PRD AC5；design 64 | stub 的 Button/Modal/Checkbox/Tag/ShortcutKeys/Input/SegmentedControl 已对照官方 0.4.0-rc.1 真实签名；Modal stub 只保留调用契约，未复制官方 portal/mask/Escape/focus（R5 残余验证说明）。 |
| `.trellis/tasks/feat-12-28-dsh-04-official-first/prd.md` | 通过 | 小审 S1–S4 | 引用路径/测试/官方包存在；AC1–AC6 可测；版本与范围自洽。 |
| `.trellis/tasks/feat-12-28-dsh-04-official-first/design.md` | 通过 | 小审 S1–S4 | 目标文件与官方 API 名存在；111 行的 profile junction 声明经实测为真，旧 browser fixture 未重写声明与 `scripts/verify-modal-browser.mjs` 现状一致；无占位。 |
| `.trellis/tasks/feat-12-28-dsh-04-official-first/spec-delta.md` | 通过 | 小审 S1–S4 | A1 + M1–M10 目标文件/章节存在；独立脚本核对 11/11（oldInHead + newInCurrent）；合并记录表按模板留空。 |
| `.trellis/tasks/feat-12-28-dsh-04-official-first/task.json` | 通过 | feat 工作流；task-engine 2 | `status: in_progress`、`work.stage: review`、步骤 1–3 completed、步骤 4 in_progress 且 `verification: ai`，与 review 阶段一致。 |
| `.trellis/tasks/feat-12-28-dsh-04-official-first/review.md` | 不适用（本报告） | 评审产物 | 由本次评审写入；不纳入被审改动。 |

已核对无问题面：

- `lib/index.js` 的 0.4 宿主契约：官方 `dsh-host-webserver@0.4.0-rc.1` 的 `WebRoute.auth` 支持 `'anonymous' | 'required' | 'deny'`（默认 `required`）；`dsh-client-connection@0.4.0-rc.1` 注册 `webserver/authorize`；插件去掉 `lib/trust.js` 后仍保留 method/body/session/allowlist/sandbox 等业务检查与原有错误码，缺授权 listener 时按 `required` fail-closed（503）。
- `lib/client.js` 的官方组件用法：`Modal` 使用 `open/onClose/title/headless/className`；`Button` 使用 `primary/ghost/outline/toolbar` 与 `sm`、`icon`；`Checkbox`、`Tag`、`ShortcutKeys`、`Input`、`SegmentedControl` 的 prop 签名均与官方 0.4.0-rc.1 源码匹配；`/client` 同时导出 `SettingsForm*` / `settings*`，设置面板未丢导出。
- Trellis 专有交互保留：`renderPopover`（portal + 位置计算 + outside-click/Escape 归还焦点）、`KanbanTaskItem` 行布局、`StepList`、`ProgressBar`、`Dot`、`Toast/Tooltip/DisclosureRow` 未在本批迁移。
- 本轮修复未改动 `lib/index.js`、`package.json`、`lib/trust.js` 删除等 round 1 已核对项；相关官方源码核对在 round 1 完成，本轮环境/文档/测试复核与之一致。

## 发现

| 编号 | 级别 | 问题 | 文件:行号 | 引用原文 | 证据（命令/输出） | 状态 |
|------|------|------|-----------|----------|------------------|------|
| R1 | blocking（round 1）→ 已修复 | 展开看板筛选四段丢失每类任务计数。本轮恢复 `const count = ...` 并把计数拼进官方 `SegmentedControl` 的 `option.label`；测试改为断言四段计数（并在 `client-theme` 同步可读文本期望）。**残余 R7**：测试未设置搜索 query，搜索范围计数未被实际覆盖，见 R7（check 阶段已补齐，见 R7 fixed）。 | `lib/client.js:2703-2710`；`test/client-polish.test.js:182-193`；`test/client-theme.test.js:101,115` | 2704 行：`const count = (wt) => searched.filter((task) => wt === 'all' || task.workType === wt).length;`；2706 行：`{ value: 'all', label: t('filterAll') + ' ' + count('all') },`；test:192：`'each filter keeps its search-scoped task count'` | 当前 `npm test` → 446 pass / 0 fail / 0 skipped（exit 0）；临时副本变异（去掉 label 计数）→ `exit=1 # pass 21 # fail 1`（clean baseline 22 pass / 0 fail）；`test/client-theme.test.js:115` 断言 `'全部 ' + tasks.length`。 | fixed |
| R2 | blocking（round 1）→ 已修复 | CHANGELOG 中英与 FORK 仍声称本机宿主为 0.3.0-rc.5。本轮三处改为「本机 DSH 运行时为 0.4.0-rc.1；未重启现有宿主，未做真实桌面/浏览器视觉冒烟」；design:111 说明 profile 插件目录为指向本工作树的 junction、旧 browser fixture 未重写。 | `CHANGELOG.md:28`、`CHANGELOG.md:45`、`FORK.md:61`、`design.md:111` | CHANGELOG:28：`本机 DSH 运行时为 0.4.0-rc.1；本轮未重启现有宿主，未做真实桌面/浏览器视觉冒烟。`；CHANGELOG:45：`The local DSH runtime is 0.4.0-rc.1; the existing host was not restarted and no live desktop or browser visual smoke test was performed.`；FORK:61：`本机 DSH 运行时已为 0.4.0-rc.1；本轮未重启现有宿主，也未做真实桌面/浏览器视觉冒烟。`；design:111：`profile 的插件目录通过 junction 指向本工作树` | 本轮核验：`dsh --version` → `0.4.0-rc.1`（exit 0）；`C:\SoftWare\DSH\config\profiles\desktop\node_modules\dsh-trellis-sun` 的 `LinkType=Junction`、`Target=C:\Code\projects\dsh-trellis-sun`；`scripts/verify-modal-browser.mjs:85,89,127,158` 仍含 `.tw-overlay`/`.tw-modal` 旧标记，支持「尚未重写」声明；当前文档中 0.3.0-rc.5 仅剩历史版本标题（CHANGELOG:1029）等历史条目。 | fixed |
| R3 | minor（round 1）→ 已修复 | 设计要求的 `Cmd/Ctrl+K` 搜索聚焦快捷键此前无测试。本轮新增真实 client bundle 测试，捕获 document `keydown` listener，断言 Ctrl+K / Cmd+K 触发 focus 与 preventDefault、无关键不触发、卸载调用 removeEventListener。**残余 R6**：未断言无修饰键的 `k` 不触发，见 R6（check 阶段已补齐，见 R6 fixed）。 | `test/client-polish.test.js:212-251`；`lib/client.js:2656`；`design.md:117` | test:212：`test('Cmd/Ctrl+K focuses the expanded board search input', () => {`；test:246：`press({ key: 'x', ctrlKey: true })`；test:250：`assert.equal(removed.length, 1, 'the listener is removed with the board')` | 当前 `npm test` → 446 pass / 0 fail；新增测试在 full suite 中通过；临时副本 baseline 为 22 pass / 0 fail（该文件），测试文件本身包含新用例。 | fixed |
| R4 | minor（round 1）→ 已修复 | 官方 `SegmentedControl` 的 `aria-controls="<id>-<value>-panel"` 此前指向不存在的面板。本轮为当前筛选值渲染可见 `role="tabpanel"` 主体（`id=trellis-kanban-filter-<active>-panel`、`aria-labelledby` 回指 tab），并为其余三个值渲染 hidden 空 tabpanel；测试断言四个 tab 的 `aria-controls` 都能解析到 tabpanel。 | `lib/client.js:2909-2917`、`lib/client.js:3027-3039`；`test/client-polish.test.js:197-204`；web-ui `index.md:395` | client:2913：`id: 'trellis-kanban-filter-' + activeFilter + '-panel',`；client:3037：`hidden: true,`；test:199：`assert.ok(panel, `tab ${tab.props.id} controls a rendered panel`)`；spec A1:395：`每个 tab 的 aria-controls 指向 <id>-<value>-panel` | 临时副本变异（把非激活 panel id 改成 `trellis-kanban-filter-broken-...`）→ `exit=1 # pass 21 # fail 1`（clean baseline 22 pass / 0 fail）；full `npm test` → 446 pass / 0 fail。 | fixed |
| R5 | minor（round 1）→ wontfix（intentional） | 官方 Modal 的 portal/mask/Escape/focus 由官方包承担；VM stub 只做调用契约，不复制其内部行为。审查确认这是有意取舍：测试现值保留 Modal 调用契约与加载/关闭回调，残余的真实遮罩/Escape/焦点/视觉行为未在 VM 测试覆盖，转真实浏览器/人工验收。 | `test/helpers/client-primitives.js:34-51`；`test/client-portal.test.js:112-122`；`design.md:111`；web-ui `index.md:283-285` | spec:284：`官方组件的遮罩、Escape、焦点与视觉仍需真实浏览器验证。`；spec:285：`原 scripts/verify-modal-browser.mjs 按旧自造 Modal 的 DOM 编写，迁移官方 primitives 后尚未重写，不能作为当前回归结果。`；design:111：`本轮不执行真实浏览器视觉冒烟，按残余人工验证项记录，不宣称已视觉验收。` | `test/client-portal.test.js:112-122` 仍只断言官方 Modal 包装 + loading + `tree.props.onClose()`；`test/helpers/client-primitives.js:34-51` 的 Modal stub 未模拟 portal/mask/Escape/focus；`scripts/verify-modal-browser.mjs` 仍含旧 `.tw-overlay` 标记（见 R2 证据）。 | wontfix（残余验证：真实浏览器遮罩/Escape/焦点/视觉未做，不宣称已验收） |
| R6 | minor（新发现，open） | R3 新测试未覆盖「无修饰键的 `k` 不触发」：测试只按 Ctrl+K、Cmd+K、Ctrl+X 三种输入断言；代码当前条件含 `(e.metaKey \|\| e.ctrlKey)`，但去掉修饰键判断后现有断言仍全绿，属于测试有效性缺口（当前实现正确）。 | `test/client-polish.test.js:239-248`；`lib/client.js:2656` | test:246：`press({ key: 'x', ctrlKey: true })`；client:2656：`if ((e.metaKey \|\| e.ctrlKey) && e.key === 'k') {` | 临时副本变异（把条件改为 `if (e.key === 'k') {`）→ `exit=0 # pass 22 # fail 0`（clean baseline 22 pass / 0 fail），说明现有断言抓不住修饰键守卫丢失；check 阶段已补 `press({ key: 'k' })` 断言 focused/prevented 均不变，`node --test test/client-polish.test.js` → 22 pass / 0 fail。 | fixed（check 阶段补齐） |
| R7 | minor（新发现，open） | R1 计数测试的断言文案称「search-scoped」，但 `modal()` 未设置搜索 query，计数实际只用全量 `tasks` 校验；把 `count` 从 `searched` 改为 `tasksAll` 现有断言仍全绿，属于搜索范围行为的测试缺口（当前实现正确）。 | `test/client-polish.test.js:127-131,176-192`；`lib/client.js:2704` | test:192：`'each filter keeps its search-scoped task count'`；test:127-131 `modal` 默认 fixture 无 query；client:2704：`const count = (wt) => searched.filter((task) => wt === 'all' || task.workType === wt).length;` | 临时副本变异（`searched.filter` → `tasksAll.filter`）→ `exit=0 # pass 22 # fail 0`（clean baseline 22 pass / 0 fail）；check 阶段已加 query=`theme-issue` 的非空搜索计数断言（`1/0/1/0`），`node --test test/client-polish.test.js` → 22 pass / 0 fail。 | fixed（check 阶段补齐） |

## 验证证据

- `npm test` → **exit 0**；输出末段：`# tests 446` / `# pass 446` / `# fail 0` / `# cancelled 0` / `# skipped 0` / `# todo 0`（duration ≈ 10.9s）。与 CHANGELOG 声明的 446 pass / 0 fail / 0 skipped 一致。
- `node --check lib/index.js` → exit 0；`node --check lib/client.js` → exit 0；`node --check test/helpers/client-primitives.js` → exit 0；`node --check test/client-polish.test.js` → exit 0。
- `git diff --check` → exit 0（stderr 仅有 `FORK.md`、`test/dsh-04-compat.test.js` 的 LF→CRLF 提示，无 whitespace error）。
- 快照/改动集命令：`git rev-parse HEAD` → `fc696f38bfc03761840f8f087ceb9423c65cb7e9`；`git diff --name-only HEAD` → 19 条（含 `D lib/trust.js`）；`git status --porcelain` → 19 条改动 + `?? test/helpers/client-primitives.js` + `?? .trellis/tasks/feat-12-28-dsh-04-official-first/`。
- 规范核对：临时 Node 脚本解析 `spec-delta.md`，对 A1 + M1–M10 逐条检查 `oldInHead`（`git show HEAD:<target>`）与 `newInCurrent`（规范化为 LF 后当前文件包含）；结果为 **11/11 PASS**，`exit 0`。注意：当前 spec 文件为 CRLF、spec-delta 为 LF，未做行尾归一化时首次检查显示 1/11，归一化后 11/11，文本本身完整落地（不是缺失）。
- 环境/文档核对：`dsh --version` → `0.4.0-rc.1`（exit 0）；`C:\SoftWare\DSH\config\profiles\desktop\node_modules\dsh-trellis-sun` 为 Junction，Target=`C:\Code\projects\dsh-trellis-sun`；`scripts/verify-modal-browser.mjs` 仍含 `.tw-overlay`/`.tw-modal` 旧标记，与 design:111/spec 34 的「未重写」说明一致。
- 测试有效性变异（在 `%TEMP%\trellis-r2-mut-40496` 临时副本上执行，未修改仓库工作树；baseline `client-polish.test.js` = 22 pass / 0 fail）：
  - 去掉 `filterOptions` 计数 → `exit=1`，21 pass / 1 fail（R1 测试有效）。
  - 破坏非激活 tabpanel id → `exit=1`，21 pass / 1 fail（R4 测试有效）。
  - 把 `Cmd/Ctrl+K` 条件改为 `if (e.key === 'k')` → `exit=0`，22 pass / 0 fail（R6 缺口证实）。
  - 把 `count` 数据源从 `searched` 改为 `tasksAll` → `exit=0`，22 pass / 0 fail（R7 缺口证实）。
- 官方 0.4.0-rc.1 源码核对（延续 round 1，本轮相关源码未变）：`@deepseek-ai/dsh-client-ui-primitives` 的 `exports["./client"]` 指向 `./lib/client.js`；`src/client/index.ts` 导出 Modal/Button/Checkbox/Tag/ShortcutKeys/Input/SegmentedControl/Pill/SettingsForm*/settings*；`Modal.tsx:50-96`、`Button.tsx:27-35`、`Checkbox.tsx:20-42`、`Tag.tsx:34-41`、`ShortcutKeys.tsx:10-11`、`Input.tsx:14-23`、`SegmentedControl.tsx:70-139` 签名与客户端使用一致；`SegmentedControl.tsx:126` 的 `aria-controls` 形态与 R4 修复对应；`Modal.module.css` 的 `.dialog` 使用 `width: min(380px, 100%)` 与 `max-height` 约束，支持 `lib/client.js:1211` 的 `max-width/max-height:100%` 修复。
- 源码扫描（当前工作树）：`lib/index.js` 无 `ctx.tools.definitions`、`currentInitiator`、`./trust.js` import；`inject: ['fs', 'skills', 'tools']`（479 行）；`auth: 'required'`（1363 行）；`const deny = desired ?? []`（1646 行）；`context.session` / `agent.session`（1702 行）；`lib/client.js` 无 `createElement('input')`、`function Kbd`、`renderExpandedModal`、`KANBAN_MODAL_STYLE`；`lib/trust.js` 已删且无生产代码引用。
- 三份任务文档检索 `TODO`、`待补`、`（略）` 仅命中业务文本中的 `todo_write` / `todo/goal`（非占位）；`finish-work` 阶段已从 HEAD 机械应用 `spec-delta` 的 A1/M1–M10，合并结果与当前 spec 逐字一致，并为合并记录表填入 11 条 `applied`。
- `dsh-trellis-sun-check`（主代理 check 阶段，2026-12-28）：
  - 改动集：`git rev-parse --show-toplevel` → `C:/Code/projects/dsh-trellis-sun`；`git rev-parse HEAD` → `fc696f38bfc03761840f8f087ceb9423c65cb7e9`；`git diff --name-only HEAD` → 19 条（含 `D lib/trust.js`）；`git status --porcelain` → 19 条 tracked 改动 + `?? test/helpers/client-primitives.js` + `?? .trellis/tasks/feat-12-28-dsh-04-official-first/`。
- 规范：`.trellis/doc.json` 不存在，按默认目录读取 `.trellis/spec/trellis-workflow/task-engine/index.md` 与 `web-ui/index.md`；`spec-delta` A1/M1–M10 的 `oldInHead`/`newInCurrent` 核对 **11/11 PASS**（exit 0）。
- 合并：`finish-work` 用临时 Node 脚本从 `git show HEAD:<target>` 重新机械应用 spec-delta 并逐字比对当前 spec；`web-ui` 与 `task-engine` 均 `merged-equals-current=true`（exit 0），随后在 `spec-delta.md` 合并记录表登记 A1/M1–M10 全部 `applied`。
  - 类型/语法：无 TS 工程与 type-check 脚本（纯 JS），`node --check lib/index.js lib/client.js test/helpers/client-primitives.js test/client-polish.test.js test/client-theme.test.js test/dsh-04-compat.test.js` 全部 exit 0。
  - 风格/测试：无 lint 脚本；`git diff --check` exit 0（仅 LF→CRLF 提示）；`npm test` → **tests 446 / pass 446 / fail 0 / cancelled 0 / skipped 0 / todo 0，exit 0**；`node --test test/client-polish.test.js` → 22 pass / 0 fail（含 R6/R7 补强断言）。
  - PRD 验收：AC1 `package.json:65,69-75` + `test/dsh-04-compat.test.js:29-36`；AC2 无 `definitions`/`currentInitiator`/`agents` 注入 + `test/assemble.test.js:118` + 只读掩码用例；AC3 `lib/trust.js` 已删、`auth: 'required'`（`lib/index.js:1363`）+ `test/doc-config-route.test.js:130` + 删除 trust 单测；AC4 官方 `/client` 入口与 7 个控件 + 计数/搜索/面板/键盘/Cmd+K 回归（全部测试通过）；AC5 446 pass / 0 fail / 0 skipped + 语法/空白检查；AC6 README/README_EN/FORK/CHANGELOG/spec-delta 同步，`.trellis` 协议、工具名/参数与步骤门禁未改。
  - 覆盖清单：见上方逐文件表；新增 helper 与任务目录也在表内，`lib/trust.js` 删除后生产代码与测试无残留引用（仅 `dsh-04-compat` 断言不存在）。
  - 残余（不阻断）：真实桌面/浏览器中的遮罩、Escape、焦点与视觉未验证；`scripts/verify-modal-browser.mjs` 仍是旧自造 Modal 的 fixture（design:111 与 web-ui spec 34 已明示），本轮不宣称视觉验收。

## 文档审查（小审 S1–S4）

| 文档 | S1 引用能落地 | S2 无占位与空洞 | S3 验收可测 | S4 文内自洽 | 结论 |
|------|---------------|-----------------|-------------|-------------|------|
| `prd.md` | 通过 | 通过 | 通过 | 通过 | 通过 |
| `design.md` | 通过 | 通过 | 通过 | 通过 | 通过 |
| `spec-delta.md` | 通过 | 通过 | 通过 | 通过 | 通过 |

依据：
- S1：`prd.md` 引用的 `package.json`、`lib/index.js`、`lib/client.js`、`test/client-doc-config.test.js`、`test/dsh-03-compat.test.js`、`test/helpers/client-theme.js`、`scripts/verify-modal-browser.mjs`、官方 0.4.0-rc.1 包及 `rpc-host.ts`/primitives README 均存在；`design.md:111` 的 profile junction 经文件系统实查为真、旧 browser fixture 未重写说明经旧标记核对为真；`spec-delta.md` 的 A1/M1–M10 目标文件、章节与 old/new 文本经独立脚本 11/11 核对通过。
- S2：三份文档检索 `TODO`、`待补`、`（略）` 仅命中业务关键词（`todo_write`/`todo/goal`），无占位章节；`spec-delta.md` 合并记录表已由 `finish-work` 填入 11 条 `applied`；PRD 的未勾选 AC 是待验收清单而非未填占位。
- S3：PRD AC1–AC6 均可映射到可执行验证入口（package.json/源码扫描/`npm test`/`node --check`/`git diff --check`/文档 diff）；design 的验证计划（107–111 行）列出可执行步骤与残余人工验证边界；spec-delta 每条有目标文件+章节+新旧文本+依据，可由 diff/脚本核对。
- S4：三份文档内 DSH 版本区间均为 `>=0.4.0-rc.1 <0.5.0-0`、六个 DSH peer、Cordis `>=4.3.0`、Schemastery `>=3.21.0`；spec-delta 的 A1、M1–M10 编号与目标文件一一对应；PRD:36 的「测试行为断言 + 真实浏览器视觉补验」与 design:103/111 及 web-ui spec 34 的「VM stub 只保证调用契约、官方 Modal 遮罩/Escape/焦点留真实浏览器验证」一致，未出现互相矛盾的通过声明。
- 无 S1/S2/S3/S4 命中问题；本任务三份被审文档无需修复项（R2 属文档事实一致性发现，已在代码评审中修复并复核）。

## 结论

- [x] 通过（含 `dsh-trellis-sun-check` 与任务要求的验证）
- [ ] 需修复后重审
- 历轮状态：R1 **fixed**；R2 **fixed**；R3 **fixed**；R4 **fixed**；R5 **wontfix**（真实浏览器遮罩/Escape/焦点/视觉留作残余人工验证，不宣称已视觉验收）；R6 **fixed**（check 阶段补齐无修饰键 `k` 断言）；R7 **fixed**（check 阶段补齐非空搜索 query 的计数断言）。R1–R4 已通过当前测试与临时副本变异复核，R6/R7 已由 check 阶段全量测试复核；无 blocking/open 阻断项，第 4 步可收尾。
