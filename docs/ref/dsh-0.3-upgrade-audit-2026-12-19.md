# dsh-trellis-sun 现状梳理与 DSH 0.3 更新适配

日期：2026-12-19　｜　本次只做只读审计，未改代码。

## 0. 对比基线与取证口径

| 项 | 值 |
| --- | --- |
| 本仓 | `main` @ `7d7d4f5`，`package.json` 版本 `1.3.2` |
| 分叉点 | `d30f232` = 上游 `@banana-peeljj12/dsh-trellis` v0.5.1（2026-11-03） |
| 上游最新 | 仓库 HEAD `c291554`，`package.json` 已到 `0.6.0`（npm `latest` 仍是 `0.5.1`） |
| 运行中的 DSH | **0.3.0-rc.4**（`DeepSeek Harness.exe` FileVersion 与 app.asar 内 `@deepseek-ai/dsh` 一致） |
| 运行中的宿主依赖 | Cordis `~4.2.1`、Schemastery `~3.20.1`、Node 要求 `^24.22.3 \|\| >=26.13.1` |
| 本仓实际 devDependencies | DSH `0.2.2-rc.5`、Cordis `4.1.0`、Schemastery `3.19.0`（**落后一个 minor，Cordis/Schemastery 也各差一个小版本线**） |

> 口径说明：本文的“官方/上游”指本仓 `FORK.md` 声明的分叉来源 `@banana-peeljj12/dsh-trellis`。
> 生态里另有一个平台侧的 `dsh-trellis`（SajoLuo，`0.1.27`，2026-12-11 发布），不是本仓上游，
> 且其 `engines.dsh` 目前也只声明到 `<0.2.4`，不是本次对比对象。

## 1. 相对上游，本仓魔改了哪些部分

`git diff d30f232..HEAD` 共 86 个本仓独有提交。按功能归为五类：

### 1.1 身份、分发与仓库工程

| 项 | 上游 v0.5.1 | 本仓 |
| --- | --- | --- |
| 包名 | `@banana-peeljj12/dsh-trellis` | `dsh-trellis-sun` |
| 技能 | 15 个 `trellis-*` | 16 个 `dsh-trellis-sun-*`（新增 `doc-review`） |
| 工具 | `trellis_*` | `dsh_trellis_sun_*`（7 个） |
| CLI | `trellis-install` | `dsh-trellis-sun-install` |
| 额外文件 | — | `FORK.md`、`CHANGELOG.md`、`mirror-to-gitee.yml`、`package-meta.test.js` 身份守卫 |

- `ensureProjectSkills` 覆写技能目录时不会再把项目里真正的 Trellis 技能（`trellis-*`）替换掉，
  两套技能可以并存（`lib/skills.js`）。
- `release.yml` 的 `npm publish` 改为仅在仓库变量 `PUBLISH_TO_NPM=true` 时执行。
- 身份守卫测试防止 live 文档/包元数据再次漂移回旧 owner。

### 1.2 已经做过的 DSH 接口适配

| 项 | 改动 | 位置 |
| --- | --- | --- |
| DSH 0.2.2-rc.5：`system-prompt/assemble` 不再携带 `tools` | 上游的 `applyReadonlyPolicy(assembled.tools)` 恒为空操作；本仓改走 `agent.ctx.tools.restrict({ deny })` 注册表掩码 | `lib/index.js` `applyReadonlyRestriction` |
| Cordis 4.1.0：`waterfall` fallback 尾参语义变化 | 测试 fixture 从 `(base) => base` 改为返回空 presentation | `test/doc-config-route.test.js` |
| peer/runtime 声明 | `engines.dsh`、全部 DSH peers 显式声明并标 optional；`devDependencies` 抬到 0.2.2-rc.5 / Cordis 4.1.0 | `package.json` |
| **DSH 0.3：`AssembledSection.order` 必填** | 修复两个注入点缺 `order` 导致 `system/message` lossless-JSON 校验失败（见 v1.3.2） | `lib/spec.js`（950）、`lib/readonly.js`（500） |
| DSH 0.3：版本上界 | `engines.dsh` 与六个 DSH peer 的上界放宽到 `<0.4.0-0` | `package.json` |

### 1.3 任务引擎 / 工作流语义（本仓主要业务魔改）

- **`deadline` 执行模式**（v1.3.0）：三条轨道都能选 `mode: "deadline"`，创建即落在可写阶段
  （feat→impl / issue→fix / refactor→apply），规划产物事后补；`review` / `check` / steps 验证 / 归档门禁不降级。
  模式白名单按轨道集中在 `MODE_BY_TRACK` / `modesFor` / `modeError`（`lib/task.js`），
  看板、摘要、徽标、只读授权都通过 `stagePhase` 派生，不新增相位旁路。
- **写入路径门禁加固**（v1.1.3）：slug 越界写（`..`）、`completionGate` 读持久化的
  `verification` 而非同一次调用的入参、`steps` 整体替换不再能洗白全部步骤；
  产物白名单拆分为 `CURRENT_ARTIFACTS`（10 个）与 `LEGACY_ARTIFACTS`（4 个历史名）。
- **spec-delta 增量**（v1.1.0）：feat 的 design 阶段新增 `spec-delta.md`，
  与 `design.md` 同时 approved 才进入 impl；`finish-work` 归档前逐条机械合并进常驻 spec，
  旧文本不匹配就停下询问，禁止静默合并。
- **两级 review / 文档审查**（v1.1.0、v1.2.0）：
  - feat 的 check 阶段加入 code review 机制（从 `git diff` 确定性算改动集、覆盖清单、fail-closed）；
  - review 阶段改为证据型工作流（固定快照、证据三要素、稳定编号、3 轮不收敛转人工）；
  - 新增第 16 个技能 `dsh-trellis-sun-doc-review`：小审 S1–S4 随任务，
    大审 D1–D7 在版本冻结时产出 `.trellis/reviews/<date>-doc-review.md`；
  - 新增共享模板 `doc-review.md`、`feat/spec-delta.md`、`graph-queries.md`。
- **allowlist 解析与诊断**（v1.3.1）：
  - `matchAllowlist` 改为取「能覆盖 cwd 的最深登记根」，不再按配置顺序取首个前缀命中；
  - 漏登记的嵌套根（cwd 自带 `.trellis` 却未在 allowlist）每 cwd 提示一次，不改变归属；
  - `dsh_trellis_sun_state` 返回新增 `allowlist: { total, missing, untracked, suggestion }` 体检字段；
  - 清理了 `lib/resolve.js` 两个零调用的死导出。
- **技能正文全面改写**：feat / check / issue / refactor / finish-work / start / before-dev 等
  16 个 skill 以中文为主、写入上述新工作流与边界（`skills/**` 改动量最大的一块之一）。
- **安装器 / 发版**：
  - `scripts/install.mjs` 修复 Windows 路径 YAML 转义（此前 `\U` 让 profile 解析失败）；
  - 新增 `--reseed` / `--project` / `--dry-run`；
  - 新增版本号与 CHANGELOG 必须一致的一致测试（`test/package-meta.test.js`）。
- **Web UI**：popover 走 portal、no-match 不再当失败态、deadline 标签/看板展示、
  skin-safe 表面等（`lib/client.js`）。

### 1.4 上游在分叉点之后新做、而本仓还没有的三件事

上游在 `d30f232` 之后还有 3 个实质功能提交（本仓 `git log` 里没有）：

| 上游提交 | 内容 | 对本仓的含义 |
| --- | --- | --- |
| `b8e76fe` feat(trellis): add model-facing task bind and unbind tools | 给模型新增 `trellis_task_bind` / `trellis_task_unbind` 两个工具，并把它们并入只读拒绝集合 | 本仓目前只有 Web 端 `/dsh-trellis-sun/api/bind` 路由和 `bindTaskPointer` 函数，模型侧没有显式绑定/解绑工具 |
| `555d547` feat: serve trellis skills via built-in provider, stop workspace copy | 改用 `ctx.skills.registerProvider` 直接从包内 `skills/` 提供技能；不再往项目 `.agents/skills/` 复制；带旧副本自愈清理 | **本仓仍是「复制到每个项目 + `.trellis-version` 版本号触发覆写」**。我们此前诊断过的 “Skill discovery is incomplete” 正是复制与技能快照并发导致；且已看到多个项目因复制产生未提交改动 |
| `95599a2` feat(trellis): 增强父子任务支持（parentSlug 解析 + UI 链式折叠） | `task.js` / `board.js` / `client.js` 增加父子任务解析与看板链式折叠，附大量测试 | 本仓看板/任务 UI 有自己的定制，合并时需要手工处理冲突，不是整块 cherry-pick 能完成的 |

注意：上游 HEAD 的 `package.json` 仍写着 `^0.2.0-rc.2` / Cordis `^4.0.4`，**上游自身也还没有做 DSH 0.3 适配**；
不能把上游 HEAD 直接当“0.3 兼容版本”拉过来。

### 1.5 文档漂移提醒

`FORK.md` 只记录了 v1.0.0 阶段的差异（身份、0.2.2-rc.5 适配、不做子智能体），
没有覆盖 v1.1.0–v1.3.2 的 spec-delta / docs review / deadline / allowlist /
write-gate 加固等改动；更新时建议一并刷新。

## 2. DSH 0.3.0-rc.4 适配清单（按优先级）

### P0：会静默失效 / 已经对不上的行为

#### P0-1 Read-only 工具掩码在 0.3 上静默变成空操作

- 证据：`lib/index.js:1447` 仍写
  `const visible = typeof ctx.tools.definitions === 'function' ? ctx.tools.definitions() : []`。
- DSH 0.3 的 `dsh-tools` 已删除 `definitions()`（upgrade guide
  `v0.2.3-alpha.2/tool-registry-roots` 明确列出 `definitions()` 已移除；实际导入 0.3.0-rc.4 的
  `ToolsService.prototype` 也只有 `getAll` 没有 `definitions`）。
- 后果：`visible = []` → `known = empty` → `deny = []` →
  `applyReadonlyRestriction` 永远 `return`，即使打开 `enforceReadonlyPlanning`，
  `write` / `edit` / trellis 写工具也不会被 `restrict({ deny })` 掩掉。
- 当前 profile 没显式打开 `enforceReadonlyPlanning`（默认 `false`），所以这一刀现在不会在
  本机当前会话显形；**一旦在设置面板勾选就会静默失效**。
- 0.3 修复方向：`restrict({ deny })` 现在**接受任意 deny 名（包括尚未提供的工具名）**，
  可以不再做 `definitions()` 求交，直接把 `restrictDenyFor(...)` 传给 `restrict({ deny })`；
  若仍想求交，改用 `agent.ctx.tools.getAll()` / `ctx.tools.getAll(agent)`。

#### P0-2 只读拒绝集合漏了 `apply_patch`

- 证据：`lib/readonly.js:37` 的 `UNDECIDED_TRIM` 与 `lib/readonly.js:53` 的 `PLANNING_TRIM`
  都只有 `write` / `edit`，没有 `apply_patch`。
- DSH 从 `0.2.2-alpha.2` 起 `tool-fs.applyPatch` 默认取 `edit` 的值，Web 标准 preset 已带
  `apply_patch`（upgrade guide `v0.2.2-alpha.2/apply-patch-default-on`）；
  当前 0.3 会话的工具表里也确实有 `apply_patch`。
- 后果：即使 P0-1 修好，规划期模型仍可用 `apply_patch` 直接改产品代码，绕过 Trellis
  只读写入门禁。需要把 `apply_patch` 加入两个 deny 集（以及只读 section 的 `tool:apply_patch` 裁剪）。

#### P0-3 `agent/pre-step` 重写 decision 时丢弃 `startsRequestSeries`

- 证据：`lib/index.js:1707-1710` 返回 `{ kind: 'enter', messages: ... }`，没有展开
  `decision` 的其余字段。
- 0.3 的 `PreStepDecision` 明确带可选 `startsRequestSeries?: true`
  （`dsh-agent/src/runtime-types.ts:139`），并且 `dsh-goal-round-driver` 会返回
  `{ ...decision, startsRequestSeries: true }`；我们位于 `await next()` 之后，返回新对象会
  把它丢掉，goal round 等依赖请求系列边界的场景会异常。
- 修复：改为 `return { ...decision, kind: 'enter', messages: decision.messages.toSpliced(...) }`
  （保持 `kind: 'enter'` 与 `decision` 的其余字段）。

### P1：应一起适配，避免下一轮再漂移

#### P1-1 `system-prompt/assemble` 优先用 0.3 的显式 `context.agent` / `context.session`

- `lib/index.js:1504` 仍靠 `ctx.agents.currentInitiator()` 反推 agent。
- 0.3 的 `AssembleContext` 由 `dsh-agent` 合并扩展出 `agent?: Agent`、`session: Session`、
  `scope`、`signal`（`dsh-agent/src/runtime-types.ts` / `assembleContextFor` 实际传入
  `{ agent, session: agent.session, scope: agent }`），并且 `dsh-system-prompt` 现在把它作为
  正式字段文档化。
- 当前 driver 在 `withInitiator(agent, ...)` 内运行，所以正常前置回合还能工作；但在
  agentless / preview / 未来由宿主发起的 assembly 中 `currentInitiator()` 可能返回
  `undefined`，面包屑或 spec 索引就会静默不注入。
- 修复：`const agent = context.agent ?? (ctx.agents?.currentInitiator?.() || undefined)`；
  sessionId 也优先 `context.session?.id`。

#### P1-2 开发依赖、CI 与 engines 声明跟上 0.3

- `package.json:78-85` 的 devDependencies 仍是 `0.2.2-rc.5` / Cordis `4.1.0` /
  Schemastery `3.19.0`；CI 用 Node 22（`.github/workflows/ci.yml`）；而 0.3.0-rc.4 对应
  Cordis `~4.2.1`、Schemastery `~3.20.1`，DSH 自身要求 Node `^24.22.3 || >=26.13.1`。
- 我在临时副本里把 DSH 相关 devDeps 换到 `0.3.0-rc.4`、Cordis `4.2.1`、Schemastery `3.20.1`
  跑完整测试：**421 pass / 0 fail / 1 skipped**。这恰恰说明现有测试大量依赖 mock，
  **没有覆盖真实 0.3 的 `ctx.tools` 契约**，所以 P0-1/P0-3 都漏过去了。
- 建议：
  1. devDependencies 抬到 `0.3.0-rc.4` / Cordis `4.2.1` / Schemastery `3.20.1`；
  2. `engines.node` 与 CI Node 版本对齐 DSH 0.3 的 Node 24 要求；
  3. 补真实契约测试：`tools.definitions` 不存在时 deny 仍下发、`apply_patch` 在 deny 集内、
     `agent/pre-step` 返回保留 `startsRequestSeries`。

#### P1-3 建议把上游 `555d547` 的内置 skill provider 合并进来

- 本仓仍靠 `lib/skills.js` 的 `ensureProjectSkills` 把 16 个技能复制到每个项目的
  `.agents/skills/`；版本变化时在首轮会话覆写。这既导致多个项目产生未提交改动，
  也是此前 “Skill discovery is incomplete” 的并发写入根因。
- 0.3 的 `@deepseek-ai/dsh-skill` 仍提供 `ctx.skills.registerProvider`（签名仍是
  `registerProvider(create: (control) => SkillProvider)`，`list()` 可返回
  `{ candidates, complete }`）；上游 `lib/skills.js` 的 provider 实现可直接借鉴。
- 合并时要做本仓化：provider 名称/技能名保持一致 `dsh-trellis-sun-*`；
  旧副本清理要针对本仓的 `dsh-trellis-sun-*` 目录与 `.agents/skills/_templates` /
  `.trellis-version`，而不是上游的 `trellis-*`；`--reseed`、`version = 内容指纹`
  的文档与安装器测试需要同步调整。

#### P1-4 上游另外两项功能按需合并

- `b8e76fe` 的 task bind/unbind 模型工具：与现有 Web `/bind` 路径语义一致，
  合并后记得改名为 `dsh_trellis_sun_task_bind` / `_unbind`，并更新 `lib/readonly.js` 的
  deny 集合、工具描述和只读测试。
- `95599a2` 的父子任务：会与我们的 `lib/client.js` 看板定制冲突，建议最后单独拿一个任务做，
  不要跟 DSH 0.3 适配混在一起。

### P2：核对过、目前不需要强制改的客户端接口

按 0.3.0-rc.4 的 app.asar 逐项核对，本仓客户端 `lib/client.js` 用到的公开面仍在：

- `ctx.slots.inject` / `ctx.slots.register` 的 `key` / `id` / `order` / `locale` / `label` /
  `inject` 选项仍是 0.3 形态；
- `conversation.view`、`conversation.session.header.utilities`、`conversation.input.dock`、
  `plugins.bundle.config` 四个 slot 名仍存在；
- `configForms.describe()/get()`、`SettingsFormModel`、`settingsNumberField`、
  `uiWorkspace.pickDirectory()`、`sidebarRight.openResource()` 仍在；
- React 19 运行：客户端没有用被移除的 `ReactDOM.render` / `findDOMNode` / `defaultProps` /
  旧 context / 字符串 ref 等 API，使用 `createElement` + `useRef(null)` + `createPortal`，兼容；
- 可选的现代化：`require('@deepseek-ai/dsh-client-ui-primitives')` 的包根写法在 0.3 仍保证浏览器
  可加载，但 guide 推荐 `<package>/client`；可顺手迁移，不是阻塞项。

仍建议实机点一遍设置页/任务芯片/看板/文档配置页，特别确认 0.3 下 portal 与 popover 定位正常。

## 3. 建议的落地顺序

1. **先做 P0 三项**（小改动、高收益）：
   - `lib/index.js`：read-only 掩码改 `restrict({ deny })` 直接用或 `getAll(agent)`；
   - `lib/readonly.js`：两个 deny 集加入 `apply_patch`；
   - `lib/index.js:1707`：pre-step 返回改为 `{ ...decision, messages: ... }`。
   各补一条测试；再用一个 allowlist 内、开启 `enforceReadonlyPlanning` 的试验会话实机确认
   `write` / `edit` / `apply_patch` 都从工具表消失。
2. **再做 P1-1 / P1-2**：`context.agent` 优先、devDeps/CI Node 升级、补 0.3 契约测试。
3. **按需合并上游**：skill provider（优先，直接消除复制污染与不完整提示）、
   task bind/unbind、父子任务（单独排期）。
4. **顺手更新 `FORK.md`**，把 v1.1–v1.3.2 的差异与这次 0.3 适配记进去。

## 4. 本次取证命令/来源（可复核）

- 本仓：`git log d30f232..HEAD`、`git diff --stat d30f232 HEAD`、
  `lib/index.js:1447/1504/1707-1710`、`lib/readonly.js:37-60`、`package.json:63-85`。

## 5. 落地状态（2026-12-19 后续更新）

清单已在本日全部落地并归档（`main` 未 push，包版本未抬）：

- P0 三项：`issue-12-19-dsh-03-readonly-fixes`（`af8aec8`）——0.3 `restrict({ deny })` 直发、
  `apply_patch` 入 deny 集、pre-step 展开 decision；新增 `test/dsh-03-compat.test.js`。
- P1-1 / P1-2：`feat-12-19-dsh-03-host-adapt`（`65d800d`）——`system-prompt/assemble` 优先
  `context.agent/context.session`；devDependencies 0.3.0-rc.4 / Cordis 4.2.1 / Schemastery 3.20.1；
  engines.node 与 CI/release Node 24.22.3。
- P1-3：`feat-12-19-skill-provider`（`02b1a03`）——16 个 `dsh-trellis-sun-*` 技能改由
  `ctx.skills.registerProvider` 内置提供；旧 `.trellis-version` 项目自动清理官方副本并保留自定义技能；
  `--reseed` 保留为兼容清理入口；新增 `test/skill-provider.test.js`。
- P1-4：`feat-12-19-task-bind-tools`（`ca9f166`）新增 `dsh_trellis_sun_task_bind/unbind`；
  `feat-12-19-parent-child-tasks`（`606dcaa`）合并 `parentSlug`、看板归一化、状态级联与 Web 折叠树，
  新增 `test/parent-child.test.js`。
- 最终验证：`npm test` → **446 pass / 0 fail**；锁定 `pnpm install --frozen-lockfile` 通过。
- P2 客户端核对仍属"无需强制改"；本次未做 `<package>/client` 现代化迁移，也未重启用户桌面宿主。
- 上游：`https://github.com/1264459640/dsh-trellis` 本地浅克隆的 `c291554`（0.6.0）与 `d30f232`（0.5.1）。
- DSH 0.3.0-rc.4：
  `app.asar/dsh/node_modules/@deepseek-ai/dsh/package.json`（version 0.3.0-rc.4，engines.node），
  `dsh-tools/src/index.ts`（`definitions` 不存在，`restrict` deny 任意名，`getAll`），
  `dsh-agent/src/runtime-types.ts`（`PreStepDecision.startsRequestSeries`、`AssembleContext.agent`），
  `dsh-system-prompt/src/index.ts`（`AssembledSection.order`），
  `docs/upgrade-guide/` 对应 guide。
- 临时副本 `C:\Users\sun\AppData\Local\Temp\trellis-03-audit`：把 6 个 DSH devDeps 换到
  `0.3.0-rc.4` 后 `node --test` 结果 421 pass / 1 skipped / 0 fail（仅用于验证当前测试盲区）。
