# Changelog

dsh-trellis-sun 各版本发布日志汇总（v0.5.1 及以前为上游 `@banana-peeljj12/dsh-trellis` 的历史），同时作为后续 Release Notes 的**格式模板**。

## 格式约定（Release Notes 模板）

- **语言**：中文 + 英文双语，中文在上、英文在下，之间以 `---` 分隔。
- **分组标题**：中文 `## 功能` / `## 修复` / `## 文档`（按需补充 `## 性能` / `## 构建` / `## 兼容性` 等）；英文对应 `## Features` / `## Fixed` / `## Docs`。
- **条目**：`- **要点**：说明`——要点加粗，说明陈述变更价值、影响范围与关键行为。
- **代码标识**：工具名 / 函数名 / 路径等用反引号包裹。
- **同步**：tag 推送后 GitHub Release 的 body 由管道自动提取本文件对应条目（`scripts/extract-changelog.mjs <tag>`，见 `.github/workflows/release.yml`）；未找到条目时回退到 GitHub 自动生成。每个版本发布前，先在文件头部新增 `## <tag> — <日期>` 条目。

---

## 未发布（Unreleased） — 2026-12-28

按 **DSH 0.4 官方能力优先** 收敛，并把支持范围收紧为 **DSH `>=0.4.0-rc.1 <0.5.0-0`**（Cordis `>=4.3.0`、Schemastery `>=3.21.0`）。Trellis 工作流、`.trellis` 数据、工具名与步骤门禁保持不变。

## 功能

- **子代理角色路由改由原生 `subagent` 与提示注入（GitHub #13）**：删除自定义角色工具 `dsh_trellis_sun_subagent` 的注册（`TRELLIS_TOOL_NAMES` 10→9）；`system-prompt/assemble` 对所有 allowlist 命中的 Trellis agent 注入 `trellis:subagent-roles` 段（有限 order 960），列出 `review` / `doc-review` / `impl` 三个角色、阶段/产物与当前 `provider` / `model` / `reasoning_effort` 路由（跟随主模型时省略三者）；三个 `@deepseek-ai/dsh-auxiliary-model` 任务槽与设置 UI 保留，每轮按 `slot.resolve` 解析。技能与 README 改调官方 `subagent`；记录“提示引导而非代码强约束”的已知限制与 `subagentModelSelection` 前置。全量 `npm test` **482 pass / 0 fail**。

- **人工验收签收走 DSH 官方问答审批（`verification: 'human'`）**：`dsh_trellis_sun_task_update` / `dsh_trellis_sun_task_create` 引入新增人工签收（effective verification 为 `human` 且持久化前同 id 步骤没有 `verified: true` + `verifiedBy: 'human'`）时，先经官方 `ctx.get('userQuestions').ask()` 以 `intent: { kind: 'approval' }` 发起单个阻塞式问答（`确认通过 / Approve`、`驳回 / Reject`，中英双语 question/detail/labels；DSH 0.4.0-rc.1 的 Web 按通用问答卡呈现，不依赖 `intent.display`）；用户批准后才落盘，且审批发生在全部校验与完成/Git 门禁之后、首次写盘之前。无调用 agent、无 `userQuestions` 服务、子智能体来源（官方 `DELEGATED_CALLER`）、headless 无应答者（`NO_PROVIDER`）、驳回/跳过/关闭/中止/应答者异常（`PROVIDER_ERROR`）一律 fail-closed：返回 `[trellis/human_gate]` 错误、零写入（`task_create` 被拒时不产生目录/模板/runtime pointer）。已签收后的完成调用与重复签收不再询问；子智能体交回父会话/用户处理；保留两阶段门禁。审批不进入 `userQuestions` 投影、不产生额外审计。

- **Trellis 子代理按角色接入官方辅助模型（`auxiliary-model`）**：新增按角色选择的工具 `dsh_trellis_sun_subagent`（`role`: `review` 证据型 code review / `doc-review` 文档小审子代理路径与文档大审 D1–D7 / `impl` 实现子代理），以及三个官方 `@deepseek-ai/dsh-auxiliary-model` 任务槽 `trellis-code-review` / `trellis-doc-review` / `trellis-impl`（`cordis.patch.yml` 同步插入 `auxiliary-model-trellis-*` 偏好行）。默认全部跟随主模型（`primary`、`inherit`）；在 设置 → 模型 配共享辅助模型、在 插件 → dsh-trellis-sun → 设置 按角色选择“跟随主模型 / 跟随辅助模型 / 固定 provider+model”（可设推理等级）。角色工具在每次委派时动态 `slot.resolve`，把 `provider`/`model`/`reasoningEffort` 作为 `agentOptions` 传给官方 `ctx.subagents.startActivation`（`spawn`、`delivery: 'parent'`）；路由等于父模型且无强度覆盖、无 `auxiliaryModel` 服务或解析失败时不传 `agentOptions`（继承父模型）；取消与官方启动错误原样传播；`subagents` 缺失时不注册角色工具且不影响其它功能。技能（feat/work-types/channel）改为按角色派发并写明回退官方 `subagent`；`subagent_fork` 不支持模型选择，不覆盖。新增 optional peer + devDependency `@deepseek-ai/dsh-auxiliary-model`（`0.4.0-rc.1`）；`npm test` **472 pass / 0 fail / 0 skipped**（新增 `test/subagent-models.test.js` 10 条）；角色工具声明 `host: 'independent'` 并共享官方 `tool:subagent` guidance。

- **子代理角色工具合并与 Trellis 工具项目级门控**：把 `dsh_trellis_sun_subagent_review` / `dsh_trellis_sun_subagent_doc_review` / `dsh_trellis_sun_subagent_impl` 合并为单一 `dsh_trellis_sun_subagent`（`role: review | doc-review | impl`），三个辅助模型槽与模型路由语义不变，减少两个常驻工具 schema；新增 per-agent 门控，在非 allowlist 项目会话中用 `ctx.tools.restrict({ deny })` 遮蔽全部 `dsh_trellis_sun_*` 工具（含运行时发现的同前缀工具），cwd 进入 allowlist 后解除。新增 `test/trellis-tool-gate.test.js`；全量 **482 pass / 0 fail**。

- **图查询随 Trellis 项目按需启用并按当前 workspace 建索引（GitHub #12）**：新增 `lib/codebase-memory.js` 与 `codebaseMemory` 配置（`enabled` / `command` / `args` / `env` / `startupTimeoutMs` / `toolCallTimeoutMs`）。插件在 `agent/created` 与每轮 `agent/pre-step` 按当前会话 `cwd` 对账：allowlist 命中的 Trellis 会话经官方 `@deepseek-ai/dsh-scope` 在该 agent 作用域下挂载一个 `@deepseek-ai/dsh-mcp-client` stdio 实例，`cwd` 为命中项目根（因此自动监视/索引当前 workspace）；所有会话用 `agent.ctx.tools.restrict({ deny })` 遮蔽从 profile 全局继承的 `mcp__codebase_memory__*` 工具（17 个已知 + 运行时发现的同前缀工具），非 Trellis 会话不启动 MCP 进程、零图工具暴露。离开项目、切换 `cwd`、关闭 `codebaseMemory.enabled` 或 dispose 时拆除挂载，保留 `grep`/`glob`/`read` 降级与 `skills/_templates/graph-queries.md` 的索引/诊断口径（新项目用 `index_repository` 传 `repo_path` 建立索引）。新增 optional peers + devDependencies `@deepseek-ai/dsh-mcp-client` 与 `@deepseek-ai/dsh-scope`（`0.4.0-rc.1`）；`npm test` **479 pass / 0 fail / 0 skipped**（新增 `test/codebase-memory.test.js` 7 条）。真实 DSH 0.4.0-rc.1 上以官方 `ToolsService` + `NativeToolRegistry` + `mcp-client` 实测：全局 17 个图工具时非 Trellis agent 看到 0 个、Trellis agent 看到按项目挂载的 17 个；无全局挂载时 Trellis agent 仍由插件挂载，临时项目 `index_repository` 后 `index_status status=ready`。本机 profile 已移除全局 `codebase-memory-mcp` 行并在 `dsh-trellis-sun.config.codebaseMemory` 写入硬化 `env`。

- **图查询工具按需加载**：Trellis 动态挂载的 `codebase_memory` MCP 客户端启用 `toolLoading: 'on-demand'`，17 个图工具不再常驻模型工具表；系统提示只列原始短名，模型按需调用 `mcp__codebase_memory__load_tools` 加载所需工具（仅当前 agent 生效）。同步更新 `README.md` / `README_EN.md` 与 `skills/_templates/graph-queries.md`。

## 兼容性

- **仅支持 DSH 0.4.x**：`engines.dsh` 与七个 DSH peer（含 `@deepseek-ai/dsh-auxiliary-model`）下界抬到 `0.4.0-rc.1`，不再兼容 0.2.2 / 0.3.x；删除 `ctx.tools.definitions()`、`currentInitiator()` 旧宿主回退与 `agents` 注入。
- **Web 鉴权退回官方**：路由显式 `auth: 'required'`，Host/Origin 与凭据由官方 `dsh-client-connection` 的 `webserver/authorize` 校验；删除 `lib/trust.js` 与 `isTrustedApiRequest` 本地副本，缺连接服务时 fail-closed。
- **客户端走官方 primitives**：入口改为 `@deepseek-ai/dsh-client-ui-primitives/client`；展开看板改用官方 `Modal`，通用按钮、复选框、标签、快捷键、输入框与分段筛选改用官方 `Button` / `Checkbox` / `Tag` / `ShortcutKeys` / `Input` / `SegmentedControl`，保留 Trellis 看板专有交互。
- **测试依赖对齐**：devDependencies 保持 DSH `0.4.0-rc.1`、Cordis `4.3.0`、Schemastery `3.21.0`。

## 测试

- `test/dsh-04-compat.test.js` 扩充版本声明、无旧回退、官方 primitives 入口与控件契约断言；同步客户端测试 stub 与 auth/路由断言，移除 trust-fence 单测，并补筛选计数与 `Cmd/Ctrl+K` 聚焦回归断言；全量 **446 pass / 0 fail / 0 skipped**。本机 DSH 运行时为 0.4.0-rc.1；本轮未重启现有宿主，未做真实桌面/浏览器视觉冒烟。

---

## Unreleased — 2026-12-28

Converge on **official DSH 0.4 capabilities first** and tighten support to **DSH `>=0.4.0-rc.1 <0.5.0-0`** (Cordis `>=4.3.0`, Schemastery `>=3.21.0`). Trellis workflows, `.trellis` data, tool names, and step gates are unchanged.

## Features

- **Subagent role routing via native `subagent` and prompt injection (GitHub #13)**: removed the custom role tool registration (`dsh_trellis_sun_subagent`, `TRELLIS_TOOL_NAMES` 10→9); `system-prompt/assemble` injects a `trellis:subagent-roles` section for allowlisted Trellis agents, listing the `review` / `doc-review` / `impl` roles, stage/output, and the current `provider` / `model` / `reasoning_effort` route (omit all three when following the primary model). The three `@deepseek-ai/dsh-auxiliary-model` task slots and settings UI remain; skills and READMEs dispatch through the official `subagent`; the prompt-guided (not code-enforced) limitation and the `subagentModelSelection` prerequisite are recorded. Full `npm test` **482 pass / 0 fail**.

- **Human verification sign-off goes through DSH's official user-questions approval**: when `dsh_trellis_sun_task_update` / `dsh_trellis_sun_task_create` introduces a NEW human sign-off (effective verification `human` with `verified: true` + `verifiedBy: 'human'` not already persisted for that step id), the plugin first asks the user through `ctx.get('userQuestions').ask()` with `intent: { kind: 'approval' }` — one blocking question with `确认通过 / Approve` and `驳回 / Reject` labels and bilingual question/detail/labels (the DSH 0.4.0-rc.1 Web renders it as the generic question card; `intent.display` is not relied upon). Only user approval writes the sign-off, and the request happens after all validation plus completion/Git gates and before the first write. Missing calling agent, missing `userQuestions` service, delegated-subagent origin (`DELEGATED_CALLER`), headless/no answerer (`NO_PROVIDER`), reject/skip/dismiss/abort, `PROVIDER_ERROR`, or any unknown error fails closed: `[trellis/human_gate]` error, zero writes (a refused `task_create` leaves no task directory, templates, or runtime pointer). Completing after sign-off and repeated sign-offs never re-ask; subagents return the human step to their parent session/user; the two-phase gate remains. Approval writes nothing to the user-questions projection and adds no extra audit record.

- **Per-role Trellis subagents on the official auxiliary model**: new role-selecting tool `dsh_trellis_sun_subagent` (`role`: `review` evidence-based code review, `doc-review` delegated small review and big review D1–D7, `impl` implementation), backed by three official `@deepseek-ai/dsh-auxiliary-model` task slots `trellis-code-review` / `trellis-doc-review` / `trellis-impl` (the bundle patch inserts the matching `auxiliary-model-trellis-*` preference rows). All roles follow the primary model by default (`primary`, `inherit`); configure the shared auxiliary model under Settings → Models and each role under Plugins → dsh-trellis-sun → Settings (follow primary / follow auxiliary / pin provider+model, optional reasoning effort). Every delegation resolves its slot and passes `provider`/`model`/`reasoningEffort` as `agentOptions` to the official `ctx.subagents.startActivation` (`spawn`, `delivery: 'parent'`); when the route equals the parent route without an effort override, when the `auxiliaryModel` service is absent, or when resolution fails, `agentOptions` is omitted (parent inheritance); cancellation and official activation errors propagate unchanged; without the `subagents` service the role tools are not registered and everything else stays available. The feat/work-types/channel skills dispatch by role and fall back to the official `subagent`; `subagent_fork` has no model selection and is not covered. Adds the optional peer + devDependency `@deepseek-ai/dsh-auxiliary-model` (`0.4.0-rc.1`); `npm test` **472 pass / 0 fail / 0 skipped** (new `test/subagent-models.test.js` with 10 tests); the role tools declare `host: 'independent'` and share the official `tool:subagent` guidance.

## Compatibility

- **DSH 0.4.x only**: `engines.dsh` and the seven DSH peers (including `@deepseek-ai/dsh-auxiliary-model`) now start at `0.4.0-rc.1`; 0.2.2 / 0.3.x are no longer supported. Removed the `ctx.tools.definitions()` and `currentInitiator()` host fallbacks plus the `agents` injection.
- **Route auth back to official DSH**: routes declare `auth: 'required'`; Host/Origin and credential checks are owned by the official `dsh-client-connection` `webserver/authorize` listener. Deleted `lib/trust.js` and the local `isTrustedApiRequest` copy; a missing connection service fails closed.
- **Official client primitives**: the entry moves to `@deepseek-ai/dsh-client-ui-primitives/client`; the expanded board uses the official `Modal`, and shared buttons, checkboxes, tags, shortcuts, inputs, and segmented filters use the official `Button` / `Checkbox` / `Tag` / `ShortcutKeys` / `Input` / `SegmentedControl`. Trellis-specific board interactions remain local.
- **Test dependency alignment**: devDependencies remain DSH `0.4.0-rc.1`, Cordis `4.3.0`, Schemastery `3.21.0`.

## Tests

- `test/dsh-04-compat.test.js` now covers declarations, legacy-fallback removal, the official primitives entry, and component usage; client stubs and auth/route assertions were updated, trust-fence unit tests removed, and filter counts plus `Cmd/Ctrl+K` focus regained regression assertions. Full suite: **446 pass / 0 fail / 0 skipped**. The local DSH runtime is 0.4.0-rc.1; the existing host was not restarted and no live desktop or browser visual smoke test was performed.

---

## v1.3.2 — 2026-12-14

面向 **DSH 0.3** 的兼容补丁：0.3 起 `AssembledSection.order` 变成必填项，且宿主**不再补默认值**，插件注入的两个 section 没带该字段，于是 `order: undefined` 一路写进 `SystemMessage.source.sections[]`，被会话的 lossless-JSON 校验拒掉——**带 Trellis 的项目在 0.3 上首轮就报错**。本版补上 `order`、把版本上界放宽到 `<0.4.0-0`，并给这两个注入点补了会真正转红的回归测试。**升级后每个已播种项目会在首轮会话重播技能副本**（版本号即内容指纹）。

## 修复

- **注入 section 补 `order`，修 DSH 0.3 下 `system/message` 无法序列化**：`lib/spec.js` 的 spec 索引（`order: 950`，落在 `FILE_REFERENCE` 900 与首个工具描述 `TOOL_BASH` 1000 之间）与 `lib/readonly.js` 的只读规划指令（`order: 500`，与 `PLAN_POLICY` 同档）现在都显式给 `order`。机制是 `dsh-system-prompt` 的 `appendSection()` 无条件把 `order: section.order` 写进 `source.sections[]`，缺省即变成**显式 `order: undefined`**，被 `dsh-session` 的 `snapshotJsonValue` 拒绝并抛 `session event "system/message" carries non-JSON-serializable data`。触发范围只限 allowlist 命中的项目（`system-prompt/assemble` 第一步就按项目根过滤），所以症状是"带 Trellis 的工作区新会话第一轮报错、其他工作区正常"；与 09-05 面包屑（`user/message`）是同一根因。

## 兼容性

- **版本上界放宽到 `<0.4.0-0`**：`engines.dsh` 与六个 `@deepseek-ai/dsh-*` peer 依赖的下界不变（`>=0.2.2-rc.5`），上界由 `<0.3.0-0` 放宽到 `<0.4.0-0`。0.2.x 上行为不变（`order` 在 0.2 时可省），0.3.x 由上面的 `order` 修复支撑。
- **提示词里的段落位置有变化**：此前 section 没有 `order`，排序比较器得 `NaN`、等价于"保持追加顺序"（永远排在最后）；现在只读指令固定在 500、spec 索引固定在 950，即落在策略区与引用区。工具面与只读授权不受影响。

## 测试

- **两个注入点各补一条 `order` 断言**：断言 `order` 是有限数值、且没有任何属性值为 `undefined`。此前 420 个用例全绿也漏掉了这个缺陷——原测试只看 `name`/`text`。已用变异验证：去掉 `order` 时恰好这 2 条转红、其余不动。420 → **422** 全过。

---

## Fixed

- **Injected sections now carry `order`, fixing unserializable `system/message` on DSH 0.3**: the spec index in `lib/spec.js` (`order: 950`, between `FILE_REFERENCE` 900 and the first tool section `TOOL_BASH` 1000) and the read-only planning instruction in `lib/readonly.js` (`order: 500`, alongside `PLAN_POLICY`) both state it explicitly. `dsh-system-prompt`'s `appendSection()` writes `order: section.order` into `source.sections[]` unconditionally, so a missing field becomes an **explicit `order: undefined`**, which `dsh-session`'s `snapshotJsonValue` rejects with `session event "system/message" carries non-JSON-serializable data`. Only allowlist-matched projects are affected (`system-prompt/assemble` filters by project root first), which is why the symptom was "Trellis workspaces fail on the first turn, everything else is fine" — the same root cause as the 09-05 breadcrumb (`user/message`) defect.

## Compatibility

- **Upper bound widened to `<0.4.0-0`**: `engines.dsh` and six `@deepseek-ai/dsh-*` peers keep their `>=0.2.2-rc.5` floor and move from `<0.3.0-0` to `<0.4.0-0`. Behaviour on 0.2.x is unchanged (`order` was optional there); 0.3.x support rests on the `order` fix above.
- **Prompt section positions moved**: with no `order` the sort comparator yielded `NaN`, effectively "keep append order" (always last); the read-only instruction is now pinned at 500 and the spec index at 950, i.e. inside the policy and reference regions. The tool surface and read-only authorization are unaffected.

## Tests

- **One `order` assertion per injection point**: each asserts a finite numeric `order` and that no property value is `undefined`. All 420 tests stayed green with the defect present — the older assertions only looked at `name`/`text`. Verified by mutation: removing `order` turns exactly these 2 red and leaves the rest untouched. 420 → **422** passing.

## v1.3.1 — 2026-12-10

补丁级发版，把 GitHub #7–#10 的四笔账一起收口：项目根解析改取「最深登记根」（不再依赖配置顺序）、漏登记嵌套根时给出一次性诊断、清掉两个零调用的死导出、allowlist 有了体检入口并能给出可直接粘贴的登记片段。**升级后每个已播种项目会在首轮会话重播技能副本**（版本号即内容指纹）。

## 功能

- **allowlist 体检与登记片段**：`dsh_trellis_sun_state` 的返回新增 `allowlist: { total, missing, untracked, suggestion }`——`missing` 是目录已不存在的死条目，`untracked` 是目录存在但没有 `.trellis`；当前 cwd 若是**未登记**的 Trellis 项目，`suggestion` 直接给出可粘贴的配置片段（`      - 'C:/path'`）。插件挂载时对这两类各打一条 `console.warn`，只警告、不阻塞启动、不自动清理，也**不会**替你写配置或自动发现新根（[#10](https://github.com/SuperSun0331/dsh-trellis-sun/issues/10)）。

## 文档

- 两份 README 补「配置在仓库外，记得迁移」与「失效条目与体检」；补齐英文 README 一直缺失的嵌套项目登记说明。

## 修复

- **项目根解析取「最深登记根」**：`matchAllowlist` 改为返回能覆盖 cwd 的**最深**登记根（等长时取先声明者），不再"按配置顺序返回首个前缀命中"。此前父根排在嵌套项目前面时会**静默接管**会话（读到父项目的 `.trellis`、技能也播种到父根），工作树下的 `app`/`Collection` 也因此永远拿不到技能副本，只能靠 `--reseed` 手工补（[#7](https://github.com/SuperSun0331/dsh-trellis-sun/issues/7)）。
- **白名单登记要求写进文档**：README 的安装步骤与 `allowlist` 配置项说明补"嵌套子项目必须各自登记一条，否则归到父根"，修复主工作树有 `app` 条目、三个工作树里没有的不对称。
- **漏登记嵌套根时给出诊断**：`cwd` 自带 `.trellis` 却未登记在 `allowlist` 时，插件不再静默把会话归给父根——pre-step 记一条 `console.warn` 并在面包屑追加一行，写明 cwd、当前归属根以及"把它加进 `dsh-trellis-sun.allowlist`"的指引。**同一个 cwd 只提示一次**，且**不改变归属**（自动登记是 [#10](https://github.com/SuperSun0331/dsh-trellis-sun/issues/10) 的范围，见 [#9](https://github.com/SuperSun0331/dsh-trellis-sun/issues/9)）。

## 维护

- **移除两个未使用的内部导出**：`lib/resolve.js` 的 `candidateProjectRoots` 与 `sessionKeyFromPath` 一并删除。前者输出形状与 `normalizePath` 不兼容（对 `C:/Code/x` 产出 `/C:/Code/x`，多一个前导斜杠），盘符根分支不可达，JSDoc 还文档化了一个不存在的 `allowDriveRoot` 参数；后者对应的会话指针现在由 `lib/task.js` 直接按文件路径判定。二者全仓零调用点、未进 `package.json` 的 `exports`，属**行为等价清理**，不改任何可观察行为（[#8](https://github.com/SuperSun0331/dsh-trellis-sun/issues/8)）。

---

## Features

- **Allowlist audit and a paste-ready entry**: `dsh_trellis_sun_state` now reports `allowlist: { total, missing, untracked, suggestion }` — `missing` are entries whose directory is gone, `untracked` are directories without a `.trellis`. When the current cwd is an **unregistered** Trellis project, `suggestion` hands over a paste-ready config line (`      - 'C:/path'`). The plugin warns once per kind at mount: warn only — mounting is never blocked, nothing is cleaned up automatically, and it never writes your config or discovers roots on its own ([#10](https://github.com/SuperSun0331/dsh-trellis-sun/issues/10)).

## Docs

- Both READMEs document "the list lives outside the repository — remember to migrate it" and the audit; the English README gains the nested-project registration paragraph it had been missing.

## Fixed

- **Deepest registered root wins**: `matchAllowlist` now returns the deepest configured root that covers the session cwd (ties keep the first declaration) instead of the first prefix hit. Ordering the allowlist is no longer a correctness requirement; before this, a parent root listed above a nested project silently owned the session and provisioning wrote the parent's tree.
- **Nested roots must be registered**: README and the profile allowlist comments now state explicitly that a nested sub-project needs its own entry, otherwise the parent root wins.
- **Unregistered nested roots are diagnosed**: when a cwd carries its own `.trellis` but has no allowlist entry, the plugin no longer silently hands the session to an ancestor root — the per-turn pre-step logs a `console.warn` and appends one breadcrumb line naming the cwd, the root that currently owns the session and the fix (register it in `dsh-trellis-sun.allowlist`). The hint fires **once per cwd** and **never changes ownership** (auto-registration is [#10](https://github.com/SuperSun0331/dsh-trellis-sun/issues/10); see [#9](https://github.com/SuperSun0331/dsh-trellis-sun/issues/9)).

## Chores

- **Two unused internal exports removed**: `candidateProjectRoots` and `sessionKeyFromPath` are gone from `lib/resolve.js`. The former never produced paths compatible with `normalizePath` (`C:/Code/x` came back as `/C:/Code/x`, with a spurious leading slash), its drive-root branch was unreachable, and its JSDoc documented an `allowDriveRoot` parameter that never existed; the latter is obsolete because session pointers are now handled by direct file paths in `lib/task.js`. Both had zero call sites and were absent from `package.json`'s `exports`, so this is **behaviour-equivalent cleanup** ([#8](https://github.com/SuperSun0331/dsh-trellis-sun/issues/8)).

## v1.3.0 — 2026-12-10

给三条轨道补一个「紧急模式」：**deadline 只砍规划门禁，不砍验收门禁**。同时收口上一次「技能文本改了、版本号没抬」造成的漂移——本机 20 个引用项目的技能副本随本版重播到 1.3.0，此后「版本 = 内容」可以自证。

## 功能

- **deadline 执行模式**：`task.json.work.mode` 新增 `deadline`（feat / issue / refactor 三条轨道均可）。创建即落在可写阶段——feat → `impl`、issue → `fix`、refactor → `apply`，`status=in_progress`；prd / design / report / scan 改为**事后补写**，记录「做了什么、为什么急、放弃了什么、遗留什么」。`review` / `check` / 步骤验证 / 归档门禁**零降级**，不得以「任务紧急」为由跳过 check 或放宽步骤验证。
- **模式按轨道声明，单一真源**：`lib/task.js` 的 `MODE_BY_TRACK` / `modesFor` / `modeError` 一处给出「轨道 → 模式集合」；创建路径直接查表，更新路径先做纯形态校验、读盘后再按轨道复核。错误文案由该表生成并注明轨道——顺带修掉全局白名单把 `refactor` 的 `fastforward` 永久挡掉的旧问题。
- **相位与徽标同步**：`breadcrumb` / `board` / `state` / `client` 识别 deadline 的可写阶段，deadline 任务不再在 Web 端被显示成规划中；`system-prompt` 的只读指令与工具面裁剪沿用 `stagePhase` 派生，**不新增相位旁路**。

## 文档

- `skills/_templates/work-types.md`：模式表补 deadline 行与红线，阶段表、路由表同步更新，通用约定补一条「起跑即可写、规划事后补」。
- `dsh-trellis-sun-feat` / `-issue` / `-refactor` / `-start` 四个 `SKILL.md`：写明 deadline 的起跑阶段、事后补产物的要求，以及「验收门禁不放松」的边界。
- `_templates/feat/design.md`、`_templates/refactor/refactor-design.md`：标注 deadline 下的填写要求。
- 两份 README 与 `FORK.md`：升级说明补「抬版本号后由 `ensureProjectSkills` 覆写」这条路径，与 `--reseed` 并列。

## 升级说明

- 项目内技能副本按 `.agents/skills/.trellis-version` 判定：**版本号相同即整体跳过**。这是本版把版本号从 1.2.0 抬到 1.3.0 的直接原因——只改技能文本而不抬版本，会让已播种项目永远停在旧副本，且没有任何信号。
- 抬版本后，已播种项目在下一次会话自动进入覆写分支；也可以显式执行 `node scripts/install.mjs --reseed --project <项目根>`。
- 本机 20 个引用项目已重播到 1.3.0：18 个现代项目 force 重播；`C:\work\Code\TOOLS\SunHandEye` 与 `SunSimulator` 从旧插件的 `trellis-*` 命名迁移到 `dsh-trellis-sun-*`。

## 测试

- 新增 `test/task-mode.test.js`（25 条）：按轨道放行 / 拒绝模式、deadline 创建即 `impl`、拒绝「deadline + planning」的状态漂移、错误文案含轨道名、看板与摘要不把 mode 写成 `undefined`。356 → **381** 全过。

---

The three tracks gain an emergency mode: **deadline cuts the planning gate, never the acceptance gates**. This release also closes the drift left by the previous round — skill text changed while the version did not — by re-provisioning the skill copies of all 20 projects on this machine to 1.3.0, so "version = content" becomes self-evident again.

## Features

- **Deadline execution mode**: `task.json.work.mode` accepts `deadline` on all three tracks. A deadline task starts already writable — feat → `impl`, issue → `fix`, refactor → `apply`, with `status=in_progress` — and the planning artifacts (prd / design / report / scan) are written **afterwards**, recording what was done, why it was urgent, what was given up and what was left over. `review` / `check` / step verification / archive gates are **not relaxed**; "the task is urgent" is never a reason to skip the check or water down step verification.
- **Modes declared per track, one source of truth**: `MODE_BY_TRACK` / `modesFor` / `modeError` in `lib/task.js` hold the track-to-modes table. The create path consults it directly; the update path validates shape first and re-checks against the track after reading `task.json`. Error messages are generated from that table and name the track — which also fixes the old global whitelist that made `refactor`'s `fastforward` unreachable.
- **Phase and badge follow**: `breadcrumb` / `board` / `state` / `client` recognise the writable deadline stage, so a deadline task is no longer rendered as planning in the Web UI. The read-only instruction and the tool-surface trim still derive from `stagePhase`; **no new phase bypass**.

## Docs

- `skills/_templates/work-types.md`: a deadline row plus its red line in the mode table, matching updates to the stage and routing tables, and a new general convention for "start writable, plan afterwards".
- Four skill files (`dsh-trellis-sun-feat` / `-issue` / `-refactor` / `-start`) state the starting stage, the after-the-fact artifacts and the "acceptance gates stay" boundary.
- `_templates/feat/design.md` and `_templates/refactor/refactor-design.md` mark what a deadline task must still fill in.
- Both READMEs and `FORK.md` document the "bump the version and let `ensureProjectSkills` overwrite" path next to `--reseed`.

## Upgrade Notes

- Project skill copies are gated by `.agents/skills/.trellis-version`: **an unchanged version skips the whole copy**. That is exactly why this release moves the version from 1.2.0 to 1.3.0 — editing skill text without bumping the version leaves every seeded project on the old copy with no signal at all.
- After the bump, seeded projects take the overwrite branch on their next session; alternatively run `node scripts/install.mjs --reseed --project <root>`.
- All 20 referencing projects on this machine are now on 1.3.0: 18 modern ones force-reseeded, and `SunHandEye` / `SunSimulator` migrated from the old plugin's `trellis-*` naming to `dsh-trellis-sun-*`.

## Tests

- New `test/task-mode.test.js` (25 cases): per-track mode acceptance and rejection, deadline creating directly in `impl`, rejection of the "deadline + planning" state drift, track names in error messages, and board/summary never serialising `mode` as `undefined`. 356 → **381**, all green.

## v1.2.0 — 2026-11-27

补上文档审查这条一直空着的通道，并按仓库已有的 code review 节奏把它拆成两级：**小审随任务、大审随版本冻结**。本版不新增任务产物名、不动产物白名单、不改任何既有门禁的语义——小审的结论落进现有阶段产物的一节，大审的结论不卡任何东西。

## 功能

- **小审 S1–S4（随任务）**：新增 `skills/_templates/doc-review.md`，作为「两把尺子」的唯一定义处（小审 S1–S4 / 大审 D1–D7 / 证据三要素 / 不采用项 / 取材出处），其他技能只交叉引用。feat 的 review 阶段与 code review 同轮跑：S1 引用能落地（路径、工具名、命令、版本号逐个核对）、S2 无占位与空洞、S3 验收可测、S4 文内自洽；结论写进 `_templates/feat/review.md` 新增的「文档审查（小审 S1–S4）」节，**不新建产物文件**。
- **大审 D1–D7（版本冻结）**：新增第 16 个技能 `dsh-trellis-sun-doc-review`。范围由 `.trellis/doc.json` 的 `files` 加文件树**算出**（不许凭印象列文件），六步执行（定范围 → 清点与 Diátaxis 定位 → 七维审查 → 自证伪 → 出报告 → journal 收尾），产出覆盖图 + 七维发现（每维带**默认级别**，起点非结论，判 P1 必须过自证伪）+ 需外部核对清单；报告落 `.trellis/reviews/<yyyy-mm-dd>-doc-review.md`，以 `status: draft` 开工，经人或 `dsh-trellis-sun-check` 复核才转 `confirmed`，**不卡任何门禁、不改被审文档正文**。
- **check 落定与边界**：`dsh-trellis-sun-check` 检查矩阵新增第 7 行「文档审查落定」（核对 S1/S2/S3 命中项是否已处理），并写明与第 5 行「PRD 验收标准逐条核对」的分工——5 核「实现是否**满足**标准」，S3 核「标准**本身**可不可测」。两者都跑才是重复劳动，所以边界写进文本。
- **issue / refactor 按需**：两个技能各加一条落法说明，小审结论追加进 `fix-note.md` / `apply-notes.md` 的同名节，同样不新建文件。
- **明确不采用**：PDF / DOCX / OCR 管线（本插件没有文档读取工具）、多厂商评审团、批注 UI、机械一致性对账（doc-guard 方向）与口径钉扎（canon-keeper 方向），逐条写进协议文件，避免下一轮又有人往这些方向重做。

## 文档

- `skills/_templates/work-types.md`：新增「文档审查节奏（两级）」一节（含两级表与四条纪律），通用约定补第 14 条，路由表补大审入口（否则按路由表找不到第 16 个技能），Feature 阶段表 review 行与子代理表各补一行。
- `skills/dsh-trellis-sun-feat/SKILL.md`：review 阶段行、新增「文档 review（两级，与代码审查同构）」小节、人卡点第 3 条、子代理调度表、两条反模式。
- 两份 README 同步：核心特性各加一条、§6「review 与 check」补文档审查两级与不采用项、结构树技能数 15 → 16。
- `lib/skills.js` 与 `lib/index.js` 的技能计数注释同步为 16，`SKILL_DIRS` 登记新技能。

## 测试

- 新增 7 个用例（5 条契约 + 2 条播种 seam），349 → **356** 全过。
- seam 2 **双向**钉住 `SKILL_DIRS` 与磁盘技能目录：新增了目录却忘了登记（永远不会播种），或登记了目录却已不存在（播种到空气），两种都会红。
- 契约测试额外钉住「小审不新增产物」：`CURRENT_ARTIFACTS` 仍为 10、`doc-review.md` 不在放行集合里——将来想改成独立产物，必须先改测试而不是偷偷加一个白名单条目。
- 契约测试还把 11 个维度编号（S1–S4、D1–D7）、证据三要素、`draft`/`confirmed`、`.trellis/reviews/`、不采用项与两个取材 URL 逐个钉死，防止技能文本被改写时悄悄丢维度。

---

The documentation-review channel has been missing all along. This release adds it and splits it the same way the repository already splits code review: **a small review per task, a big review at version freeze**. No new artifact names, no change to the artifact whitelist, no change to the semantics of any existing gate — the small tier lands in a section of the existing stage artifacts, and the big tier gates nothing.

## Features

- **Small review S1–S4 (per task)**: `skills/_templates/doc-review.md` is now the single definition of both rulers (S1–S4 / D1–D7 / the evidence triple / the deliberately rejected approaches / the sources), and other skills only cross-reference it. The feat review stage runs it in the same round as the code review: S1 references resolve (paths, tool names, commands and version numbers checked one by one), S2 no placeholders or hollow sections, S3 acceptance criteria are testable, S4 the reviewed set is internally consistent. Conclusions go into the new "documentation review (small review S1–S4)" section of `_templates/feat/review.md` — **no new artifact file**.
- **Big review D1–D7 (version freeze)**: a new 16th skill, `dsh-trellis-sun-doc-review`. Its scope is **computed** from the `.trellis/doc.json` `files` list plus the file tree (never listed from memory), it runs six steps (scope → inventory and Diátaxis classification → seven dimensions → self-refutation → report → journal note), and it produces a coverage map, seven-dimension findings (each dimension carries a **default severity** — a starting point, not a verdict, and anything graded P1 must survive self-refutation) and a needs-external-verification list. The report lands in `.trellis/reviews/<yyyy-mm-dd>-doc-review.md`, opens as `status: draft`, becomes `confirmed` only after a human or `dsh-trellis-sun-check` reviews it, and **gates nothing and never edits the reviewed documents**.
- **Check settles it, with an explicit boundary**: the `dsh-trellis-sun-check` matrix gains a seventh row, "documentation review settlement" (are the S1/S2/S3 hits resolved?), and states the split against its own fifth row ("PRD acceptance criteria, item by item") — row 5 asks whether the implementation **meets** the criteria, S3 asks whether the criteria **themselves** are testable. Running both blindly is duplicated work, so the boundary lives in the text.
- **Issue / refactor on demand**: both skills gain a line describing where the conclusions go (`fix-note.md` / `apply-notes.md`, same section name), again with no new file.
- **Deliberately rejected**: the PDF / DOCX / OCR pipeline (this plugin has no document-reading tools), multi-vendor review panels, annotation UI, mechanical cross-document reconciliation (the doc-guard direction) and canon-keeper pinning — each written down in the protocol file so nobody rebuilds them next round.

## Docs

- `skills/_templates/work-types.md`: a new "documentation review cadence (two tiers)" section (tier table plus four disciplines), a 14th general convention, and one row each in the feature stage table and the subagent table.
- `skills/dsh-trellis-sun-feat/SKILL.md`: the review stage row, a new "documentation review (two tiers, same shape as code review)" section, the third hard human gate, the dispatch table, and two anti-patterns.
- Both READMEs: one new core-feature bullet each, the §6 "review and check" section extended with both tiers and the rejected approaches, and the structure tree's skill count moved from 15 to 16.
- The skill-count comments in `lib/skills.js` and `lib/index.js` now say 16, and `SKILL_DIRS` registers the new skill.

## Tests

- 7 new cases (5 contract, 2 provisioning seams), 349 → **356**, all green.
- Seam 2 pins `SKILL_DIRS` against the on-disk skill directories **in both directions**: a directory added without an entry never reaches a project, and an entry whose directory is gone provisions nothing. Both fail the test.
- A contract test pins "the small review adds no artifact": `CURRENT_ARTIFACTS` stays at 10 and `doc-review.md` is not in the allowed set — turning it into a standalone artifact requires changing the test first instead of quietly adding a whitelist entry.
- Another contract test pins the 11 dimension ids (S1–S4, D1–D7), the evidence triple, `draft`/`confirmed`, `.trellis/reviews/`, the rejected approaches and both source URLs, so a rewrite of the skill text cannot silently drop a dimension.

---

## v1.1.3 — 2026-11-27

打板大 review 复核后修掉三条写入门禁漏洞，并解决一个更隐蔽的问题：产物白名单当着模型的面列出一批「写了也会被播种剪掉」的名字。本版不动 UI，只收紧写入路径、让工具描述说实话，并把两处失真的文档改对。

## 修复

- **slug 越界写（可越出任务根目录）**：`dsh_trellis_sun_task_update` 的更新路径此前只按文件名字符拼接，`..` 能穿出 `.trellis/tasks/` 写到项目里任何位置。现在 `SLUG_CHARSET` 在 `lib/state.js` 唯一定义（强制单个路径段、拒绝 `.` 与 `..`），`lib/archive.js` 改为再导出而非第二份拷贝，`lib/index.js` 去掉第三份内联正则；`validateSlug` 先判段安全再判命名规范，于是**创建路径**也一并堵上（`feat-01-01-../../evil` 过去能通过 `(.+)$` 的名字段）。
- **完成卡点判的是旧值**：新增 `completionGate(current, next)`，读**已持久化**的 `verification`——同一次调用里先降级再加完成不再能给自己放行；`verified` 必须持久化前为真**且**本次更新后仍为真（同调用写入或清除都不算数）；`human` 档另需两侧 `verifiedBy: 'human'`。`verified: true` 的自证护栏同样改判持久化值。
- **`steps` 整体替换绕过卡点**：`{status:'completed', steps: []}` 曾经一次调用就能洗白所有步骤。现在完成时若同时提交 `steps`，**持久化列表**也必须先过期门禁；单步推进不受影响，最后一步一次调用完结仍然合法。
- **产物白名单不再列出注定失效的名字**：`implement.md` / `checklist.yaml` / `check.md` / `design-review.md` 被工具描述当作可写目标，但当前流程不产出它们、播种还会主动剪掉对应模板，写进去等于白写。白名单拆成 `CURRENT_ARTIFACTS`（10 个，每个都有随包模板）与 `LEGACY_ARTIFACTS`（4 个历史名，保留可写以免存量任务变只读），并集仍是沙箱放行集合；工具描述只把当前档列为目标，历史档标「仅用于更新老任务」。
- **`design-review` 只是遗留阶段**：确认其历史身份（`lib/state.js` 已按 planning 兼容旧任务），`check` 阶段的产物本来就是 `review.md`；README 两处把它写成 `check.md` 的示例已改。

## 文档

- **`_templates/work-types.md` 编号修正**：「通用约定」13 条却编到 11 号、`5.` 与 `6.` 各出现两次，改为连续的 1..13；全仓核对过没有按编号交叉引用的位置。
- **`_templates/graph-queries.md` 连接方式改对**：第三方薄桥 `princeofdream/dsh-codebase-memory-mcp` 在 0.2.x 上失配（按命名导出加载 vs 只给 `export default`），且 `failOnStartupError: true` 会让 spawn 失败抛进宿主启动路径、表现是白屏；改为只用内置 `@deepseek-ai/dsh-mcp-client` 原生挂载，并把这条死路写进文档。新增「服务装没装」第 0 步（`codebase-memory-mcp --version`），Qt 口径收敛为「只有本仓验证过，Qt 层未实测」。
- **两份 README 同步补齐**：spec-delta 提案与归档合并、check 四步与证据型 review 的两级节奏、图查询作外部依赖、产物白名单分层，以及「升级或改动 `skills/**` 后项目副本不会自动更新」的 `--reseed` 说明；项目结构树补上此前漏掉的 `git.js` / `meta.js` / `resolve.js` / `settings.js` / `trust.js` 与 `scripts/`。

## 测试

- 新增 5 个用例（三条门禁回归 + 白名单分层契约 + 图查询断言），344 → **349** 全过。
- 白名单契约双向钉住：当前档每个名字必须随包带模板，历史档每个名字必须无模板且仍在放行清单里——把 `check.md` 挪回当前档会让它立刻变红。

---

The board-level review's verification pass closed three write-path gate holes and one subtler problem: the artifact whitelist was advertising names that seeding deletes, so a model could follow the tool description and write a document that immediately vanished. No UI changes; this release tightens write paths, makes the tool description tell the truth, and fixes two documents that had drifted.

## Fixed

- **Slug traversal could escape the task root**: the update path of `dsh_trellis_sun_task_update` joined the slug straight into a path, so `..` could climb out of `.trellis/tasks/` and write anywhere in the project. `SLUG_CHARSET` is now defined once in `lib/state.js` (a single path segment; `.` and `..` rejected), `lib/archive.js` re-exports it instead of keeping a second copy, and `lib/index.js` drops its inline third copy. `validateSlug` checks the segment charset before the naming pattern, which closes the **create** path too (`feat-01-01-../../evil` used to slip past the `(.+)$` name segment).
- **The completion gate read stale values**: the new `completionGate(current, next)` reads the **persisted** `verification`, so downgrading the gate and completing in one call no longer waives itself. `verified` must be true before the update **and** remain true after it (writing or clearing it in the same call does not count), and `human` mode needs `verifiedBy: 'human'` on both sides. The `verified: true` self-sign guard now keys off the persisted flag as well.
- **Wholesale `steps` replacement bypassed the gate**: `{status:'completed', steps: []}` could whitewash every step in one call. When `completed` arrives together with `steps`, the **persisted** list must pass the gate first; single-step updates are untouched, so closing the last step in one call stays legal.
- **The whitelist stopped advertising dead ends**: `implement.md` / `checklist.yaml` / `check.md` / `design-review.md` were presented as writable targets, yet no current workflow produces them and seeding prunes their templates, so writing them was pointless. The whitelist is split into `CURRENT_ARTIFACTS` (10 names, each with a shipped template) and `LEGACY_ARTIFACTS` (4 retired names kept writable so historical tasks stay updateable); the union is still the sandbox's accept set. The tool description only lists the current tier as targets and marks the rest compatibility-only.
- **`design-review` is a legacy stage**: its historical status is now explicit (`lib/state.js` already treats it as planning for old tasks) and the `check` stage's artifact really is `review.md`; the two README spots that used `check.md` as an example were corrected.

## Docs

- **`_templates/work-types.md` numbering fixed**: the convention list had 13 entries numbered up to 11, with `5.` and `6.` each appearing twice; now a continuous 1..13, and nothing in the repo cites those numbers.
- **`_templates/graph-queries.md` connection method corrected**: the third-party thin bridge `princeofdream/dsh-codebase-memory-mcp` does not load on 0.2.x (named exports vs its default-only export), and `failOnStartupError: true` turns a spawn failure into an exception on the host startup path — the symptom is a blank window. The document now prescribes DSH's built-in `@deepseek-ai/dsh-mcp-client` mounted natively and records that dead end. A step-0 "is the service even installed" check (`codebase-memory-mcp --version`) was added, and the Qt gate was narrowed to "verified in this repo only; Qt untested".
- **Both READMEs caught up**: spec-delta proposals and the archive-time merge, check's four steps and the evidence-based review with its two-level cadence, graph queries as an external dependency, the tiered artifact whitelist, and the "project copies do not update themselves after `skills/**` changes" note with `--reseed`; the structure tree gained the five missing `lib/` modules (`git.js`, `meta.js`, `resolve.js`, `settings.js`, `trust.js`) and `scripts/`.

## Tests

- Five new cases (three gate regressions, the whitelist-tier contract, and the graph-query assertions): 344 → **349**, all passing.
- The whitelist contract is pinned in both directions: every current name ships a template, every retired name ships none and stays accepted. Moving `check.md` back into the current tier turns it red immediately.

---

## v1.1.2 — 2026-11-26

图查询行为层第一次在真机上跑通 POC，随即暴露三处「写得很像真的、其实是编的」引用：一个不存在的工具名、一个不存在的探针二进制，以及缺少「服务根本起不来」这条最常见的前提。本版只修文本与自检口径，不动行为。

## 修复

- **`impact` 工具不存在**：0.12.1 二进制自报的 17 个工具里没有 `impact`，`cli impact` 直接返回 `unknown tool`。波及面统一改为 `detect_changes --scope impact`（`--direction inbound` 走调用者），`graph-queries.md`、`sun-trellis-before-dev`、`sun-trellis-feat`、`sun-trellis-check` 四处同步更正，并在文档里显式标注「没有名为 `impact` 的工具」，避免下个会话再被同一个名字带偏。
- **删掉虚构的 `cbm-mcp-preflight` 探针**：桥接仓库 `princeofdream/dsh-codebase-memory-mcp` 只有 8 个文件（`lib/`、`cordis.patch.yml`、`package.json`），没有 `bin/`，该探针从未存在。改为三条可观察的自检：`cli list_projects` 能返回项目、`index_status --project` 的 `status`/`indexed_at`、重建索引后 `indexed_at` 是否前移。测试也从「断言文档里出现这个词」改成「断言文档里**不**出现这个词」。
- **补上「环境前置」一节**：0.12.1 把 daemon 端点钉在 `%LOCALAPPDATA%\cbm-daemon-<hash>\`，创建前检查祖先目录 DACL。只要 `C:\Users\<你>\AppData` 上有 ACE 把 Modify 授予其它身份（沙箱组或孤儿 SID 都算），服务就直接退出（`secure daemon endpoint could not be created`），`install` 也被同一条检查拒绝。这类失败以前会被误读成「没索引」。文档现在把它单列为前置检查，并给出不改系统 ACL 的绕法（硬化 home + `USERPROFILE`/`APPDATA`/`LOCALAPPDATA`/`TEMP` 重定向）。

## 文档

- **POC 实测数据进文档**：对 `dsh-trellis-sun` 自身建索引 3469 节点 / 6644 边、14 秒；`trace_path` 对 `ensureProjectSkills` 返回 3 个调用者（`reseedProjectSkills`、`main`、`lib.apply`），与真实代码一致——图可作为依据，不再只是「按 README 抄的约定」。
- **工具名全部改为二进制自报值**：`get_architecture`（`--aspects`）、`search_graph`、`trace_path`（`--direction`、`--depth`）、`detect_changes`（`--scope`），并注明裸 JSON 参数已 deprecated、应改用 `--args-file` 或管道。

## 测试

- `test/skill-contract.test.js` 的图查询契约改为可证伪的断言：必须出现 `daemon` / `indexed_at` / `DACL` / `detect_changes`，且**不得**出现 `cbm-mcp-preflight` 与 `` `impact` ``。

---

The graph-query behaviour layer got its first real-machine POC, which immediately exposed three references that read as authoritative but were invented: a tool name that does not exist, a probe binary that does not exist, and a missing description of the most common precondition — the service refusing to start at all. This release only corrects text and the self-check contract; behaviour is unchanged.

## Fixed

- **The `impact` tool does not exist**: the 17 tools that the 0.12.1 binary lists in `--help` do not include `impact`; `cli impact` answers `unknown tool`. Blast-radius queries now use `detect_changes --scope impact` (`--direction inbound` walks callers), corrected in `graph-queries.md`, `sun-trellis-before-dev`, `sun-trellis-feat` and `sun-trellis-check`, with an explicit note that no tool by that name exists so the next session is not misled twice.
- **Removed the invented `cbm-mcp-preflight` probe**: the bridge repository `princeofdream/dsh-codebase-memory-mcp` holds eight files (`lib/`, `cordis.patch.yml`, `package.json`) and no `bin/`; the probe never existed. It is replaced by three observable self-checks — `cli list_projects` returning projects, `index_status --project` reporting `status`/`indexed_at`, and whether `indexed_at` advances after a re-index. The test now asserts the document does **not** mention the probe instead of asserting that it does.
- **New "environment prerequisite" section**: 0.12.1 pins its daemon endpoint under `%LOCALAPPDATA%\cbm-daemon-<hash>\` and inspects the DACL of its ancestors before creating it. If `C:\Users\<you>\AppData` carries an ACE granting Modify to another identity — a sandbox group or an orphan SID both count — the service exits immediately (`secure daemon endpoint could not be created`) and `install` is refused by the same check. That failure used to be misread as "no index"; the document now treats it as a precondition and gives the workaround that leaves system ACLs untouched (a hardened home plus `USERPROFILE`/`APPDATA`/`LOCALAPPDATA`/`TEMP` redirection).

## Docs

- **POC measurements recorded**: indexing `dsh-trellis-sun` itself produced 3469 nodes / 6644 edges in 14 seconds, and `trace_path` on `ensureProjectSkills` returned three callers (`reseedProjectSkills`, `main`, `lib.apply`) matching the real code — the graph is now something to rely on rather than an agreement copied from a README.
- **Tool names taken from the binary**: `get_architecture` (`--aspects`), `search_graph`, `trace_path` (`--direction`, `--depth`) and `detect_changes` (`--scope`), with a note that bare JSON arguments are deprecated in favour of `--args-file` or a pipe.

## Tests

- The graph-query contract in `test/skill-contract.test.js` is now falsifiable: the document must mention `daemon` / `indexed_at` / `DACL` / `detect_changes` and must **not** mention `cbm-mcp-preflight` or `` `impact` ``.

---

## v1.1.1 — 2026-11-26

修掉一批「改了但送不到」的缺陷：技能正文的修补因为没有抬版本号而对已装项目失效，安装器也没有强制重播种入口，大 review 停在名词层。

## 修复

- **抬版本让技能补给真正送达**：1.1.0 之后改过 `skills/**`（收尾时「没有 `spec-delta.md` 就继续」的保护）却没动 `package.json`，而播种按 `.trellis-version` 判定、同版本直接跳过，已播种 1.1.0 的项目永远收不到该修复。版本抬到 1.1.1 后，这些项目下次运行即进入覆写分支。
- **安装器不再写出非法 YAML**：`cordis.patch.yml` 行内字符串改为双引号标量并转义，`C:\Users\...` 里的 `\U` 不再是非法转义——此前整个 profile overlay 解析失败，Windows 上直接起不来。安装器此前零测试覆盖，本次补上 4 个用例。
- **安装器新增 `--reseed` / `--project`**：强制把包内技能重新播种到项目 `.agents/skills` 并更新标记；内部复用 `lib/skills.js` 的 `ensureProjectSkills`（经 `node:fs` 适配器），不复制第二套播种逻辑。`--dry-run` 只预览不写盘；`--reseed` 在 profile 解析之前处理，因此不依赖 profile。
- **大 review 从名词变成可执行定义**：`_templates/work-types.md` 补上入口检查（`npx --yes @alibaba-group/open-code-review --version`）、`delegate` 模式的取值与执行口径（`ocr delegate rule <改动文件...>` 取规则、由会话模型逐条执行）、`native` 模式需用户显式授权并记录，以及工具缺失时的 5 项固定降级清单与「未执行 + 未覆盖范围」的记录要求。
- **纠正误导性注释**：安装器头部声称「包内 `postinstall` 会自动接线」，实际 `package.json` 没有 `postinstall`，现改为明确要求手动执行 `sun-trellis-install`。
- **`--dry-run` 不会误删文件**：废弃模板清理走的是裸 `fs.unlinkSync`，写入适配器拦不住，`ensureProjectSkills` 因此新增 `dryRun` 参数（预览时只报告、不删除），`--reseed` 会透传；结果里也补上了过去被丢弃的 `pruned` 列表。
- **`CHANGELOG.md` 进 `files` 白名单**：此前 `FORK.md` 与两个 README 随包分发，唯独发布记录不进包。

## 测试

- 新增 15 个安装器测试（4 个 YAML 转义 + 11 个 `--reseed` / CLI 接缝）：覆写陈旧技能正文并更新标记、`--dry-run` 零写入、`--dry-run` 不误删废弃模板、全新项目补齐、项目根缺失 / 不是目录时拒绝、`--reseed` / `--project` 参数解析、适配器对缺失路径返回 `null`，以及三条**真正启动脚本**的接缝用例（`--reseed` 不需要 profile、`--project` 缺值不回落 cwd、一次只能用一模式）。`node --test` 329 → 344 全绿。
- 真机验证：对已播种的演练项目跑 `--reseed`，15 个技能目录全部进入覆写分支，`.trellis-version` 由 `1.1.0` 变为 `1.1.1`，新的大 review 文本出现在播种后的 `_templates/work-types.md`。

---

Fixes a batch of "changed but never delivered" defects: the skill-text patch never reached installed projects for lack of a version bump, the installer had no forced re-provisioning entry point, and the big review stopped at being a noun.

## Fixed

- **Version bump so skill patches actually land**: skill text under `skills/**` was changed after 1.1.0 (the "no `spec-delta.md`, keep closing" protection) without touching `package.json`; provisioning is version-gated and skips on an equal version, so a project already stamped 1.1.0 would never receive it. Raising the version to 1.1.1 puts those projects on the overwrite path at their next run.
- **The installer no longer emits invalid YAML**: strings in the `cordis.patch.yml` row are emitted as double-quoted scalars with escaping, so the `\U` inside `C:\Users\...` is not read as an illegal YAML escape — previously the whole profile overlay failed to parse and the profile would not boot on Windows. The installer had no test coverage at all; four cases now cover it.
- **Installer gains `--reseed` / `--project`**: force re-provision the bundled skills into a project's `.agents/skills` and refresh the marker. It reuses `lib/skills.js` `ensureProjectSkills` through a `node:fs` adapter instead of growing a second provisioning logic. `--dry-run` previews only; `--reseed` is handled before profile resolution, so it does not need a profile.
- **The big review is now executable**: `_templates/work-types.md` documents the availability check (`npx --yes @alibaba-group/open-code-review --version`), how to obtain rules in `delegate` mode (`ocr delegate rule <changed files...>`, executed item by item by the session model), that `native` mode needs explicit user authorisation plus a record, and the five-item fixed checklist plus "not executed + uncovered scope" record required when the tool is missing.
- **Corrected a misleading comment**: the installer header claimed a bundled `postinstall` hook wires everything automatically; `package.json` has none. It now states the step is explicit (`sun-trellis-install`).
- **`--dry-run` never deletes by accident**: the deprecated-template prune is a bare `fs.unlinkSync`, which a write-suppressing adapter cannot intercept, so `ensureProjectSkills` gained a `dryRun` option (preview reports, never deletes) which `--reseed` forwards; the result now also carries the `pruned` list that used to be discarded.
- **`CHANGELOG.md` is in the `files` allowlist**: `FORK.md` and both READMEs shipped before, but the release record did not.

## Tests

- Fifteen new installer tests (four YAML-escaping, eleven `--reseed` / CLI-seam): overwriting stale skill text and refreshing the marker, zero writes under `--dry-run`, `--dry-run` leaving deprecated templates alone, provisioning a project that has no `.agents/skills` yet, refusing a missing or non-directory project root, parsing `--reseed` / `--project`, the `node:fs` adapter returning `null` for a missing path, plus three cases that **spawn the real script** (reseed needs no profile, a valueless `--project` does not fall back to cwd, one mode per invocation). `node --test` goes from 329 to 344, all green.
- Verified on a real project: running `--reseed` against an already-seeded drill project put all fifteen skill directories on the overwrite path, moved `.trellis-version` from `1.1.0` to `1.1.1`, and the new big-review text appeared in the provisioned `_templates/work-types.md`.

---

## v1.1.0 — 2026-11-25

把外部工具的三套机制抄进 skill 文本（spec-delta / code review / 图查询），并补齐它们与既有流程的接缝：行为层进 skill，外部依赖不进包。

## 功能

- **feat 轨道引入 `spec-delta`**：design 阶段与 `design.md` 同批产出 `spec-delta.md`（`ADDED` / `MODIFIED` / `REMOVED`，逐条写明目标文件、章节定位与旧文本），**两者同时 approved 才进 impl**；`sun-trellis-finish-work` 归档前逐条机械合并进常驻 spec——旧文本必须与目标文件逐字一致、锚点必须存在且不重复，否则**停下询问，禁止静默合并**；合并记录写回产物并随业务代码同批提交。与 `sun-trellis-update-spec` 的「实施教训」明确分工：delta 是改动本身的契约增量，lesson 是事后复盘。
- **check 阶段补齐 code review 机制**：改动集由 `git diff` / `git status` **确定性算出**（不许模型凭印象列文件）、按路径解析适用规则、逐文件「覆盖清单」（漏一个不许收工）、工具失败一律 **fail-closed**（非零退出 / 空输出 / 截断 / 取消都算错误，不得报「干净」）。受影响包用图查询枚举，不靠 grep 猜范围。
- **review 阶段改为证据型工作流**：固定 git 快照后再评审、证据三要素（文件:行号 + 引用原文 + 复现输出）、证据不足降级为「疑似 / 未验证」、增量复查只扫新增变化且问题用稳定编号（R1、R2…）保留历轮状态、3 轮不收敛转人工。
- **两级 review 节奏**：开发中走小 review（管深，随任务），版本冻结时跑 OCR 打板大 review（管广；OCR 不进包，`delegate` 模式由会话模型审、代码不外发，`native` 模式要先配 OCR 侧 provider、代码会外发，仅在用户显式授权时使用）。
- **图查询行为层接入 `codebase-memory-mcp`**：design 阶段先查分层与波及面再写方案、`sun-trellis-before-dev` 用图上下文（相关文件与调用边）替代 grep 枚举、check 用 `trace_path` / `impact` 枚举受影响包；新增共享协议 `skills/_templates/graph-queries.md`（索引纪律、换参重试上限 2 次、升级后旧 daemon 锁写的坑、Qt 仓库门禁、服务缺失时的降级口径）。

## 兼容性

- **`spec-delta.md` 进入 `sun_trellis_artifact_update` 白名单**：规划期 `write` 被只读守卫遮蔽，产物工具是唯一可写通道，不加白名单 delta 根本写不进去。
- **新模板随包分发并随版本重新播种**：`skills/_templates/feat/spec-delta.md` 与 `skills/_templates/graph-queries.md` 均已进 `files` 白名单（`npm pack` 验证）；版本号抬到 1.1.0，已装项目按 `.trellis-version` 标记重新播种技能与模板，避免 skill 文本停留旧版。
- **不新增依赖**：图服务与 OCR 都作外部依赖，插件仍零运行时依赖。
- **升级进行中的老任务不会被 `spec-delta` 卡住**：1.1.0 之前创建的任务目录里没有 `spec-delta.md`，收尾第 0 步对「文件不存在」明确按无增量继续（并禁止凭记忆补写），只有「文件存在但未 approved」才停下询问；`work.type` 为空的历史任务同样适用。

## 测试

- 新增 11 个测试：`spec-delta` 播种与产物工具写入、技能契约（delta 批准门 / check 定范围与 fail-closed / 证据型 review / 图协议引用）、5 个接缝断言（只读窗口放行产物工具、归档保留 delta 与合并记录、技能播种带上共享协议、真实工具面走完 create → spec-delta 写入、**1.1.0 之前没有 delta 的任务照样能归档**）。`node --test` 318 → 329 全绿。

---

Ports three external mechanisms into the skill text (spec-delta / code review / graph queries) and closes the seams they open with the existing flow: behaviour lands in the skills, external dependencies stay out of the package.

## Features

- **`spec-delta` on the feat track**: the design stage now produces `spec-delta.md` alongside `design.md` (`ADDED` / `MODIFIED` / `REMOVED`, each naming its target file, section anchor and old text), and **both must be approved** before impl. `sun-trellis-finish-work` merges the approved delta into the resident specs verbatim — the old text must match byte-for-byte and anchors must exist without duplication, otherwise it **stops and asks instead of merging silently**; the merge record is written back and committed together with the business code. It is explicitly distinct from `sun-trellis-update-spec`: a delta is the contract increment of the change itself, a lesson is post-hoc reflection.
- **Code review mechanics on the check side**: the change set is computed deterministically from `git diff` / `git status` (never listed from memory), rules are resolved by path, every changed file needs a verdict in the coverage list (no gaps allowed), and tool failures are **fail-closed** (non-zero exit / empty output / truncation / cancellation are errors, never "clean"). Affected packages are enumerated from the graph, not guessed with grep.
- **Review stage is now evidence-based**: review against a pinned git snapshot, the three-part evidence rule (file:line + quoted source + reproducing output), weak evidence downgraded to "suspected / unverified", incremental re-reviews limited to new changes with stable issue numbers (R1, R2…) carrying their state across rounds, and escalation to a human after 3 non-converging rounds.
- **Two-level review cadence**: a small in-flight review (deep, per task) plus an OCR sweep at version freeze (broad; OCR is not bundled — its `delegate` mode is reviewed by the session model and keeps code on the machine, while `native` mode requires a provider configured inside OCR and therefore sends code out, so it is used only with explicit user authorisation).
- **Graph query behaviour layer for `codebase-memory-mcp`**: design queries layering and blast radius before writing the plan, `sun-trellis-before-dev` hands the implementation a graph context instead of grep enumeration, and check enumerates affected packages via `trace_path` / `impact`. A shared protocol `skills/_templates/graph-queries.md` documents index hygiene, the 2-retry parameter-switch budget, the stale-daemon write-lock trap, the Qt gate and the degradation path.

## Compatibility

- **`spec-delta.md` added to the `sun_trellis_artifact_update` whitelist**: the planning window masks `write`, so the artifact tool is the only writable channel — without the whitelist the delta could never be authored.
- **New templates ship with the package and are re-provisioned on upgrade**: `skills/_templates/feat/spec-delta.md` and `skills/_templates/graph-queries.md` are in the `files` allowlist (verified with `npm pack`); the version is raised to 1.1.0 so installed projects re-seed their skills and templates through the `.trellis-version` marker instead of keeping stale skill text.
- **No new dependencies**: both the graph service and OCR stay external; the plugin still has zero runtime dependencies.
- **Tasks already in flight are not blocked by a missing delta after the upgrade**: a task directory created before 1.1.0 has no `spec-delta.md` at all, so finish step 0 treats a missing file as "no increment" and continues (fabricating one from memory is forbidden) — only a file that exists but is not approved stops to ask. Legacy tasks with an empty `work.type` are covered by the same branch.

## Tests

- Eleven new tests: `spec-delta` seeding and artifact-tool authoring, skill contracts (delta gate / check scope + fail-closed / evidence-based review / graph protocol citations) and five seam assertions (the planning window keeps the artifact tool, archiving preserves the delta and its merge record, provisioning ships the shared protocol, the real tool surface drives create → spec-delta write, and a pre-1.1.0 task with no delta still archives). `node --test` goes from 318 to 329, all green.

---

## v1.0.0 — 2026-11-25

sun-Trellis 首个版本。分叉基线：上游 `@banana-peeljj12/dsh-trellis` v0.5.1；与上游的逐项差异见 [FORK.md](./FORK.md)。

## 兼容性

- **对接 DSH 0.2.2-rc.5 / Cordis 4.1.0**：`devDependencies` 全部抬到 0.2.2-rc.5、Cordis 显式钉 4.1.0；`peerDependencies` 由隐式基线改为显式 `>=0.2.2-rc.5 <0.3.0-0`；新增上游缺失的 `engines.dsh` 与 `engines.node >=20`。
- **修复只读保护在 0.2.2-rc.5 上静默空转**：`system-prompt/assemble` 的载荷已不含 `tools`（只剩 `sections` / `contexts` / `variables`），上游"裁剪 `assembled.tools`"的做法恒为空操作——开了 `enforceReadonlyPlanning` 也拦不住 `write`。改用注册表按 agent 的 `ctx.tools.restrict({ deny })` 掩码，每轮按授权状态重新推导并先撤旧掩码；`restrict()` 会拒绝未知 / scope-local 工具名，故 deny 列表先与全局可见工具求交。实测：只读状态下模型的工具列表里不再有 `write` / `edit` / `sun_trellis_task_update`，落盘被阻止；关闭开关后 `write` 恢复。
- **修复 Cordis 4.1.0 的 `waterfall` 尾参语义变更**：4.1.0 起 fallback 被裸调用、不再收到 dispatch 参数，`test/doc-config-route.test.js` 中 6 处 `(base) => base` 恒返回 `undefined`，改为 `() => ({ tools: [], sections: [] })`。生产代码不受影响。

## 功能

- **身份改造**：包名改为 `dsh-trellis-sun`；15 个内置技能改为 `sun-trellis-*`，7 个内置工具改为 `sun_trellis_*`，CLI 改为 `sun-trellis-install`。
- **技能前缀不是纯命名问题**：`ensureProjectSkills` 在版本变化时会覆盖它负责的技能目录，上游的 `trellis-*` 命名会把项目里已有的 Trellis 技能替换掉；改前缀后两套技能可并存。

## 文档

- **新增 `FORK.md`**：逐项记录与上游的差异、刻意不改的部分，以及"不做子智能体机制 / 不做 `trellis_wait`"的范围边界。

## 构建

- **发布管道改为按需发布 npm**：本分支通过 git / `dsh plugin add` 分发，`release.yml` 的 `npm publish` 改为仅在仓库显式设置 `PUBLISH_TO_NPM` 变量时执行（光有 `NPM_TOKEN` 不再触发，否则 token 失效会把整条 Release 拖挂）；推 `v*` tag 仍会按 `CHANGELOG.md` 自动生成 GitHub Release。

---

The first sun-Trellis release. Fork baseline: upstream `@banana-peeljj12/dsh-trellis` v0.5.1; see [FORK.md](./FORK.md) for the item-by-item divergence.

## Compatibility

- **Aligned with DSH 0.2.2-rc.5 / Cordis 4.1.0**: every `devDependencies` entry is raised to 0.2.2-rc.5 and Cordis is pinned explicitly at 4.1.0; `peerDependencies` move from an implicit baseline to an explicit `>=0.2.2-rc.5 <0.3.0-0`; the missing `engines.dsh` and `engines.node >=20` fields are added.
- **Fixed the read-only guard being a silent no-op on 0.2.2-rc.5**: the `system-prompt/assemble` payload no longer carries `tools` (only `sections` / `contexts` / `variables`), so upstream's "trim `assembled.tools`" step did nothing — `enforceReadonlyPlanning` could not stop `write`. The fork masks the registry instead via `ctx.tools.restrict({ deny })` on the agent scope, re-deriving the deny list each turn and lifting the previous mask first; `restrict()` rejects unknown / scope-local names, so the list is intersected with the globally visible tools. Verified live: with read-only on, the model's tool list no longer contains `write` / `edit` / `sun_trellis_task_update` and no file is written; with the switch off, `write` is back.
- **Fixed the Cordis 4.1.0 `waterfall` tail-argument change**: from 4.1.0 the fallback is called bare and no longer receives the dispatch argument, so the six `(base) => base` fixtures in `test/doc-config-route.test.js` always returned `undefined`; they now return `() => ({ tools: [], sections: [] })`. Production code is unaffected.

## Features

- **Identity change**: the package is now `dsh-trellis-sun`; the 15 bundled skills become `sun-trellis-*`, the 7 bundled tools `sun_trellis_*`, and the CLI `sun-trellis-install`.
- **The skill prefix is not cosmetic**: `ensureProjectSkills` overwrites the skill directories it owns whenever the version changes, so the upstream `trellis-*` names would have replaced a project's real Trellis skills. With the new prefix both sets coexist.

## Docs

- **Added `FORK.md`**: a per-item record of the divergence from upstream, what is deliberately left untouched, and the scope boundary of "no sub-agent mechanism / no `trellis_wait`".

## Build

- **Release pipeline publishes to npm only on demand**: this fork is distributed through git / `dsh plugin add`, so the `npm publish` step in `release.yml` now runs only when the repository sets the `PUBLISH_TO_NPM` variable (an `NPM_TOKEN` secret alone no longer triggers it — a stale token would otherwise take the whole Release down); pushing a `v*` tag still builds the GitHub Release body from `CHANGELOG.md`.

---

## v0.5.1 — 2026-11-03

## 功能

- **规范文档注入预算支持自定义配置**：
  - 原先规范文档注入模型的上限是写死的（单文件 8KB、总计 32KB），较长的文档会被截断；
  - 现在允许在插件设置或「项目规范」界面中自由设置大小（单位为 KB），并设有安全上下限，防止内容过长撑爆上下文；
  - 界面会直观展示预算占用情况，修改保存后即时生效。

---

## Features

- **Configurable Spec Document Injection Budget**:
  - Replaced the hardcoded injection limits (8KB per file / 32KB total) with user-configurable settings;
  - Budget can now be adjusted in settings or the Project Specs view, with built-in min/max limits to prevent context overflow;
  - Displays real-time budget usage and applies changes immediately upon saving.

---

## v0.5.0 — 2026-11-03

## 功能

- **支持自定义工程规范文档路径，正文按预算直接注入提示词**（feat-11-03-doc-body-injection / feat-11-02-custom-doc-index-setup-spec）：
  - **打破目录限制**：针对旧版必须将规范存放在固定内置目录、无法直接复用项目既有架构文档与开发指南的痛点，新增自定义规范文档路径能力，项目可自由指定已有文档作为工程规范；
  - **正文直接感知**：改变旧版仅向模型提供路径索引、模型容易跳过查阅导致规范失效的问题，将自定义规范的正文直接装配至上下文提示词中，让模型在编写代码前无需手动查阅即可直观遵循规约；
  - **双层预算与安全兜底**：避免长文档无节制注入冲垮上下文或造成 Token 浪费，设置单文件 8KB、总计 32KB 的预算上限，按行边界安全截断并保留补读指引；未配置自定义路径时平滑兼容原内置目录扫描。

- **新增项目级工程规范可视化编辑视图**（feat-11-03-doc-config-ui）：
  - **降低配置门槛**：针对自定义规范路径手动编辑配置文件易出错、写错路径或格式时缺乏即时反馈的痛点，在会话顶栏新增“项目规范”独立一级视图（与对话、轨迹、Git 并列）；
  - **预算与状态透明化**：可视化展示各文档的实际读取状态与预算占用进度条，清晰呈现完整、截断、超限等状态，消除注入黑盒；
  - **就地校验与即时生效**：提供文档相对路径的即时合法性检查（拦截非法路径与不存在的文件），支持一键导入既有规范初稿；保存后即时生效无需重启。

## 修复

- **跨平台任务产物保存异常修复**（issue-artifact-path-join）：
  - **多平台路径兼容**：修复 Windows 与跨盘符等特殊环境下，路径拼接逻辑可能将相对路径误解析到驱动器根目录、导致安全检查误判“越权”并阻断保存的问题，确保任务产物在所有操作系统下稳定落盘。

---

## Features

- **Custom Spec Document Paths with Budgeted Content Injection** (feat-11-03-doc-body-injection / feat-11-02-custom-doc-index-setup-spec):
  - **Eliminate directory lock-in**: Overcame the limitation where specs were forced into a fixed internal directory; projects can now designate their own existing documentation, style guides, and architecture files as governing specs;
  - **Direct prompt-level awareness**: Addressed the issue where models frequently skipped checking path-only indexes; document bodies are now directly assembled into the prompt context so models adhere to conventions without manual tool calls;
  - **Two-tier budget caps**: Prevented context blowup and token waste by enforcing hard caps (8KB per file, 32KB total) with safe line-boundary truncation and follow-up read notes; cleanly falls back to legacy directory scanning when unconfigured.

- **Project-Level Spec Configuration Visual View** (feat-11-03-doc-config-ui):
  - **Streamlined configuration workflow**: Solved the pain point of hand-editing config files without validation feedback by adding a top-level "Project Specs" view in the conversation header alongside Chat, Trajectory, and Git;
  - **Transparent budget and status metering**: Displays live budget usage progress bars and file resolution statuses (full, truncated, over-budget, missing), eliminating opacity around prompt injection;
  - **In-place validation and instant reload**: Validates path syntax and file existence on the fly with one-click migration from legacy specs; changes take effect immediately upon saving without requiring a reload.

## Fixed

- **Cross-Platform Task Artifact Resolution** (issue-artifact-path-join):
  - **Multi-platform path compatibility**: Fixed an issue where path resolution on Windows or multi-drive setups could inadvertently reset relative paths back to the drive root, triggering false-positive directory escape security checks and failing artifact writes.

---

## v0.4.7 — 2026-10-25

## 修复

- **兼容宿主工具调用上下文中的会话 ID，避免产物写入错误任务**（issue-10-25-artifact-task-binding）：
  - 修复 `trellis_artifact_update` 在缺省 `slug` 时的目标任务解析逻辑：除底层直接调用的 `exec.sessionId` 外，增加对宿主原生工具执行上下文 `exec.agent.session.id` 的提取兼容；
  - 杜绝在有当前活动会话时因参数层级不同而误判定为“无会话”，进而错误回退至项目级 canonical 任务指针并覆盖历史旧任务产物（如 `prd.md`）；
  - 补全基于真实注册工具调用的确定性回归测试，严格断言新任务生成产物目标目录准确、显式 `slug` 不受影响且会话绑定保持不变。

---

## Fixed

- **Support Host Tool Execution Context for Session ID Resolution in Artifact Updates** (issue-10-25-artifact-task-binding):
  - Fixed default target task resolution in `trellis_artifact_update` when `slug` is omitted: in addition to low-level `exec.sessionId`, now properly extracts the session ID from the host's native tool execution context (`exec.agent.session.id`);
  - Prevents erroneously falling back to the project-level canonical task pointer and overwriting an older task's artifacts (e.g. `prd.md`) when an active session is present;
  - Added deterministic regression tests using registered tool mounts, strictly asserting that artifacts write to the newly created task directory, explicit `slug` overrides remain honored, and session bindings stay intact.

---

## v0.4.6 — 2026-10-24

## 功能

- **看板与任务选择浮层质感重构（Polish UI）**（feat-10-24-task-picker-kanban-polish）：
  - **设计系统阶梯统一**：字号全面收敛为 11/12/13/15（`TB.T`），圆角收敛为 5 档（`TB.R`），阴影精简为 1px 细线描边 + 双层浅投影，杜绝零散字号与裸数字样式；
  - **当前卡片去嵌套（不叠卡）**：当前任务卡精简为单一连续表面，步骤清单与操作按钮通过 1px 细分隔线区分，消除卡内嵌卡；头部 Chip 增加静止细描边；
  - **色彩克制与降噪**：状态点、图标与步骤环改用降饱和色调（`successSoft` / `warnSoft` / `dangerSoft`），完成进度条改用中性底色，仅状态点与勾选保留纯绿；
  - **动效稳重化**：绑定任务取消无限循环呼吸灯，改为 2px 静态光环 + 仅播一次的 0.6s 入场微脉冲；弹窗仅保留淡入与 ≤4px 微位移，严禁 `scale()` 缩放；
  - **大看板交互与无障碍对齐**：大看板增加严格对齐的表头（共用 `GRID_COLUMNS` 常量），新增分段式类型筛选控件，支持键盘上下方向键行导航与 `aria-activedescendant` 无障碍读屏播报；
  - **焦点契约完善**：浮层打开时焦点自动移入列表（或主操作卡片），按 Esc 关闭时主动归还焦点至 Chip，外部点击关闭不抢焦点。

## 修复

- **移除组件设置页，配置只保留插件详情页外层入口**（feat-10-24-remove-component-settings）：
  - 删除 `plugins.row.config` 插槽注册与 `ROW_CONFIG_KEY`：0.4.5 起两个入口渲染同一张表单，用户会在「插件详情页」与「包含的组件 → trellis-workflow 行详情页」看到同一份设置出现两次，现已收敛为**仅外层单一入口**；
  - 配置项、`TrellisConfigController` 与保存通道完全不变，已有配置数据无需迁移；宿主未声明外层座位时**不回退**注册组件座位（单入口是产品决定，不做防御性兜底）；
  - 客户端行为测试改为单入口断言：外层座位恰好注册一次、组件座位注册数为 0（座位在 stub 中已声明且可用）、注入 face 的 `edit` / `resetField` / `save` / `discard` 齐全；变异测试确认用例可 falsify。

---

## Features

- **Task Picker Popover and Kanban Board UI Polish** (feat-10-24-task-picker-kanban-polish):
  - **Unified design system tokens**: Typography scale strictly unified to 11/12/13/15 (`TB.T`), radius to 5 tiers (`TB.R`), and shadows refined to a 1px hairline plus two subtle drops; eliminated unscaled font sizes and inline magic numbers;
  - **Un-nested current task card**: Simplified the active task card into a single continuous surface separated by 1px dividers rather than nested sub-cards; added a subtle resting border to the session chip;
  - **Desaturated and calmer color scheme**: Softened state dot, icon, and step ring colors (`successSoft` / `warnSoft` / `dangerSoft`); progress bar uses a neutral fill (`doneFill`), leaving green only for active success dots and checkmarks;
  - **Restrained animations**: Replaced infinite breathing loops on bound tasks with a static 2px halo and a one-time 0.6s entry pulse; modal transitions use fade and ≤4px nudges without `scale()`;
  - **Board grid alignment and accessibility**: Added strict column headers sharing the row grid (`GRID_COLUMNS`), segmented task type filter, keyboard arrow-key navigation, and `aria-activedescendant` accessibility announcements;
  - **Polished focus contract**: Focus moves into the list or CTA when the popover opens, Esc returns focus to the trigger chip, and outside clicks dismiss without stealing focus.

## Fixed

- **Removed the per-component settings page; configuration lives only on the bundle page** (feat-10-24-remove-component-settings):
  - Dropped the `plugins.row.config` registration and `ROW_CONFIG_KEY`. Since 0.4.5 both seats painted the same form, so the same settings appeared twice (bundle detail page and "Included Components → trellis-workflow" row detail page). The outer seat is now the single entry;
  - Configuration fields, `TrellisConfigController`, and the save path are untouched, and no stored configuration needs migration. When the host does not declare the bundle seat the plugin does **not** fall back to the component seat (single entry is a product decision, not a defensive default);
  - Client behaviour tests now assert the single entry: exactly one bundle-seat registration, zero component-seat registrations while that slot is declared and available, and a complete injected face (`edit` / `resetField` / `save` / `discard`). Mutation checks confirm the tests can fail.

---

## v0.4.5 — 2026-10-24

## 功能

- **插件配置面板提升至插件详情页外层**（feat-10-24-bundle-settings-ui）：
  - 新增 `plugins.bundle.config` 插槽注册（key 设为裸包名 `@banana-peeljj12/dsh-trellis`），将 Trellis 配置表单（生效白名单、注入步数、只读保护、跳过关键词等）直接呈现在插件详情页最外层（标题与图标下方），无需再展开「包含的组件 → trellis-workflow」；
  - 同步保留原 `plugins.row.config` 插槽，双入口共用同一个 `TrellisConfigController` 与单一 `store` 状态实例，无状态分叉与重复保存（该组件座位已在 v0.4.6 移除，见上）；
  - 完善客户端行为测试体系：引入基于真实 bundle 的 `loadBundle` 运行沙箱，严格断言双座位的精确 key、防单座重复注册、控制器 face 单例引用，并通过配置项 id 集合精确比对杜绝假绿灯。

---

## Features

- **Top-Level Bundle Settings Page** (feat-10-24-bundle-settings-ui):
  - Registered the `plugins.bundle.config` slot (keyed by bare package name `@banana-peeljj12/dsh-trellis`), rendering the Trellis configuration form (allowlist, inject step, readonly planning, skip keywords, etc.) directly on the bundle's top-level page under the header, eliminating the need to expand "Included Components → trellis-workflow";
  - Retained the existing `plugins.row.config` slot as a backward-compatible entry point, with both seats sharing a single `TrellisConfigController` and `store` instance to prevent state divergence (that component seat was removed in v0.4.6, above);
  - Hardened client test coverage: introduced a VM-based `loadBundle` test harness running real bundle code with shell-faithful slot mocks, asserting exact seat keys, single registration per slot, singleton controller faces, and exact configuration field ID set matching.

---

## v0.4.4 — 2026-10-22

## 功能

- **项目工程规范自适应注入（无 workflow.md 模式）**：实现了无需生成 `.trellis/workflow.md` 即可自动向模型系统提示词注入 `.trellis/spec/` 规范索引的能力。新增边界受控且 fail-open 的规范扫描模块（`lib/spec.js`），仅注入路径与“先读规范再改代码”约束，杜绝上下文膨胀；新增 `injectSpecIndex` 插件配置开关，同时在规划、实施阶段的面包屑中按步骤状态精准引导规范阅读。
- **大看板任务类型辨识度强化与已完成分组折叠**：
  - 任务类型列由纯文本升级为中性描边胶囊徽标，并为三类任务配备单色图标（feat=火花 / issue=虫子 / refactor=刷新），拓宽列宽防止英文截断，在严格保持单强调色约束的同时显著提升辨识度。
  - 「已完成 · 归档」任务分组默认折叠，减少长列表视觉噪点；支持一键展开/收起，并在有搜索关键字时自动展开。
- **工作流技能路由与问题排查模板优化**：完善了 `trellis-issue`、`trellis-break-loop` 与 `trellis-check` 等技能指引，强化缺陷分析模板规范与门禁阶段核验。

---

## Features

- **Project Spec Index Auto-Injection (Workflow-less Mode)**: automatically injects `.trellis/spec/` indices into the system prompt without requiring `.trellis/workflow.md`. Added a bounded, fail-open spec scanner (`lib/spec.js`) that injects only file paths and read-first constraints to prevent token bloat; added the `injectSpecIndex` plugin setting and step-state-aware spec guidance in breadcrumbs.
- **Enhanced Kanban Task Type Badges & Completed Group Folding**:
  - Replaced plain text type labels with neutral bordered badges paired with monochrome icons (feat=sparkles, issue=bug, refactor=refresh) and widened the column to prevent ellipsis truncation while respecting single-accent UI guidelines.
  - The "Completed / Archived" section is now collapsed by default to reduce visual clutter; supports manual expand/collapse and auto-expands when searching.
- **Skill Routing & Issue Analysis Workflow Optimization**: enhanced `trellis-issue`, `trellis-break-loop`, and `trellis-check` skills along with the issue analysis template for stricter spec adherence and verification gates.

---

## v0.4.3 — 2026-10-22

## 修复

- **修复 Claude 主题下已有对话看板展开位置与裁切异常**（issue-10-22-claude-board-expand）：定位发现 Claude 主题为已有对话头部区域增加了 `transform: translateY(-50%)`，导致嵌套在宿主 Header Seat 内部的大看板 `position: fixed` 脱离视口基准，从而被挤压至右上角并产生容器溢出裁切；新开对话因使用底部输入区 Seat 未受该样式影响。现通过宿主提供的 `react-dom.createPortal` 将展开大看板挂载至 `document.body`，彻底脱离宿主座位的定位上下文与裁切限制；紧凑看板保留原锚定与外部点击关闭交互；环境缺失 Portal 时安全回退至内联渲染。

## 测试

- **补充跨宿主挂载座位与 Portal 隔离测试**：新增 `test/client-portal.test.js`，覆盖 Header/Hero 真实调用点、Portal 挂载目标、无 DOM/无 Portal 时的安全降级回退以及遮罩层关闭行为；新增真实浏览器隔离验证脚本 `scripts/verify-modal-browser.mjs`，覆盖明暗主题、祖先 `transform`/`contain`/`overflow` 干扰下的视口居中与遮罩覆盖；全量 164 项自动化测试全部通过。

---

## Fixed

- **Fix expanded kanban layout and clipping under Claude theme** (issue-10-22-claude-board-expand): resolved an issue where Claude theme's `transform: translateY(-50%)` on the session header actions established an unwanted containing block for `position: fixed` elements, causing the expanded modal in existing sessions to misalign to the top-right and clip against the container. The expanded modal now renders via `react-dom.createPortal` directly to `document.body`, escaping transform, clipping, and stacking contexts from host seats; compact popovers remain anchored to their root, and carriers without portal support gracefully fall back to inline rendering.

## Tests

- **Add host mount seat and portal regression test suite**: added `test/client-portal.test.js` covering real Header/Hero call sites, portal target routing, safe inline fallback when DOM/portal APIs are missing, and backdrop dismissals; added standalone browser verification script `scripts/verify-modal-browser.mjs` verifying viewport centering and full coverage across light/dark themes and ancestor `transform`/`contain`/`overflow` styles; all 164 test cases pass.

---

## v0.4.2 — 2026-10-21

## 功能

- **看板和任务条界面大改版（视觉更清爽、突出当前任务）**：重新设计了顶栏和底栏的任务状态条（Chip）以及弹出看板。去掉了花花绿绿的彩色标签，改用干净的单色设计；红黄色仅在“任务卡住（blocked）”或“等人工确认”时才会出现；当前会话正在绑定的任务会有呼吸光圈和明确的“当前任务”标识。
- **当前任务置顶卡片与步骤清单**：正在做的任务直接固定在弹窗最顶部的焦点卡片里，卡片内自带清晰的步骤清单；当前步骤加粗显示，并直接展示完成条件或卡住原因；做完的步骤会自动折叠起来，不占空间；解绑任务的按钮也直接整合在卡片右上角，切换更顺手。
- **全屏看板改为清晰的三组分类与右侧详情面板**：展开的大看板按“进行中 / 规划中 / 已完成”分为三栏列表，点任意任务右侧直接滑出详情抽屉，能一屏看清整个任务的生命周期阶段、完整步骤清单和产物文档。

## 文档

- **更新使用文档与真实界面截图**：在 `README.md` 与 `README_EN.md` 中替换了旧版截图，展示了新版看板在明亮、暗色模式下的实际效果，并结合使用流程做了清晰说明。

## 测试

- **补充新界面的样式与文字清晰度测试**：针对新版界面的交互、置顶卡片、步骤展示逻辑补充了测试用例；增加了在明亮、暗色和默认环境下的文字对比度检查，确保文字一眼看得清、不刺眼；全部 152 项自动化测试均通过。

---

## Features

- **Cleaner Kanban and Task Chip UI (single accent & quiet list)**: redesigned the top/bottom task status chip and board popup. Replaced rainbow-colored badges with clean typography; reserved red/amber warnings strictly for blocked tasks and manual verification gates; active tasks bound to the current session now feature a gentle breathing halo and a distinct "current" badge.
- **Pinned Hero Card with Step Checklist**: the currently active task is now pinned in a prominent card at the very top of the popup, complete with a live step checklist that highlights what's being worked on, acceptance criteria, or blockers; completed steps fold away automatically, and the unbind button is built directly into the card.
- **Grouped Table and Details Drawer for Full Board**: reorganized the full-screen kanban into three clean sections (In Progress, Planning, Completed); clicking any task slides out a side drawer showing full lifecycle progress, all steps, and generated documents.

## Docs

- **Refreshed Screenshots and Documentation**: updated `README.md` and `README_EN.md` with new light and dark mode UI screenshots to match the real look and feel.

## Tests

- **Added UI and Theme Contrast Tests**: expanded test coverage for the new card layouts, step rendering rules, and theme contrast checks (light, dark, and default palettes); all 152 automated tests pass.

---

## v0.4.1 — 2026-10-21

## 功能

- **内置技能升级自动同步机制**：支持插件升级后自动将最新的官方技能与模板内容无损同步至项目的 `.agents/skills/` 目录，通过 `.trellis-version` 标记精确跟踪版本状态，并完整保留用户的自定义技能。
- **内置技能体系与工程规则全面精简与规范化**：对全部 14 个内置技能（`trellis-feat`、`trellis-issue`、`trellis-refactor`、`trellis-brainstorm`、`trellis-finish-work` 等）进行了提示词净化与规范精简，消除冗长啰嗦的套话，强化防过度工程、单轮提问、复现用例先行、严格行为等价以及硬性卡点。

## 修复

- **防止陈旧任务更新操作错误篡改当前会话绑定**（issue-10-21-fix-stale-task-binding）：将 `trellis_task_update` 工具与底层的会话绑定逻辑解耦，显式传入 `slug` 时只更新目标任务的元数据与状态，绝不改变当前会话的任务绑定；同步引入进程级变更轮次（mutation epoch）机制，防止异步旧读取覆盖较新的会话激活状态与看板摘要。

## 测试

- **新增技能自动同步升级与会话绑定并发隔离测试**：新增 `task-binding.test.js` 与 `native-steps.test.js` 中的版本升级同步用例，覆盖旧任务延迟写回、跨会话并发绑定隔离及版本递增同步全流程；全量 153 项测试全绿通过。

---

## Features

- **Automatic synchronization for bundled skills on upgrade**: automatically syncs updated bundled skills and templates to `.agents/skills/` during plugin upgrades using `.trellis-version` version tracking, while keeping custom user skills intact.
- **Refined and concise engineering guidance across skills**: streamlined all 14 bundled skills (`trellis-feat`, `trellis-issue`, `trellis-refactor`, `trellis-brainstorm`, `trellis-finish-work`, etc.) with cleaner prompts, anti-overengineering principles, strict behavior equivalence, and crisp phase gates.

## Fixed

- **Prevent stale task updates from overriding active session binding** (issue-10-21-fix-stale-task-binding): decoupled `trellis_task_update` from session pointer mutation so updating an explicit `slug` modifies only task data; added mutation epoch fencing to ensure delayed asynchronous reads cannot overwrite fresh session activations or board summaries.

## Tests

- **Add comprehensive binding concurrency and skill auto-upgrade tests**: added `test/task-binding.test.js` and upgrade regression tests covering delayed writes, session pointer isolation, and `.trellis-version` synchronization; all 153 tests pass.

---

## v0.4.0 — 2026-10-21

## 功能

- **紧凑看板支持行内快捷激活/取消激活**：在任务行右侧直接提供一键激活与取消激活按钮，无需下钻详情页即可快速流转任务状态；内置加载等待态防连击逻辑，并完全适配宿主明暗主题配色。
- **裁撤 `design-review` 冗余阶段并强化防过度工程规范**：精简标准 `feat` 任务生命周期，将架构与设计评审职责收敛至设计与实施前环节，消除形式化阻滞；同步确立简洁设计与最小必要实现守则。
- **Trellis 核心技能文档与提示词中文统一**：将全部内置技能说明、产物模板与指导原则统一为清晰易读的中文表述，降低多代理协作中的理解成本与术语分歧。

## 测试

- **新增看板行内交互与状态回归测试**：覆盖紧凑看板激活按钮渲染、禁用与点击触发逻辑，验证明暗主题兼容性；确保全量测试通过。

---

## Features

- **Inline activate/deactivate in compact kanban**: add one-click activate and deactivate actions directly to task rows for quick switching without opening task details; includes loading/debounce protection and seamless light/dark theme adaptation.
- **Prune `design-review` stage and enforce anti-overengineering**: streamline the standard `feat` workflow by pruning the separate design review phase, eliminating bureaucratic overhead while reinforcing minimalist design and single-purpose changes.
- **Unify Trellis skills and prompt templates in Chinese**: convert all bundled skill definitions, artifact templates, and guidance into consistent Chinese for reduced cognitive overhead and clearer multi-agent collaboration.

## Tests

- **Add board inline interaction and state tests**: cover rendering, disabled states, and action dispatch for the compact board activate button, ensuring full regression test suite passes.

---

## v0.3.7 — 2026-10-08

## 修复

- **修复暗色模式下任务看板浅底白字、标题与徽章难以辨认的问题**（[#2](https://github.com/1264459640/dsh-trellis/issues/2)）：将不存在的 `--dsw-alias-bg-layer-0` 改为宿主实际定义的 `--dsw-alias-bg-base`，并让选中行、类型徽章、步骤计数及阶段圆圈跟随宿主主题。区分强调填充色与文字色，保留深色按钮与白字的明确配对；紧凑看板、泳道、列表和详情在明暗主题间切换时均保持可读，不改变布局与任务交互。

## 测试

- **新增 28 项主题回归测试**：覆盖三类选中任务、三种看板视图及明亮、暗色、无宿主变量三种配色环境；全量 `node --test` 共 135 项通过。另以隔离浏览器验证真实 CSS 计算与同一 DOM 的明暗切换，受检文字最低对比度为 **5.19:1**，高于普通文本 4.5:1 标准。

---

## Fixed

- **Fix unreadable kanban titles and badges in dark mode** ([#2](https://github.com/1264459640/dsh-trellis/issues/2)): replace the nonexistent `--dsw-alias-bg-layer-0` with the host-defined `--dsw-alias-bg-base`, and make selected rows, type badges, step counts, and stage circles follow the host theme. Separate accent fills from readable text colors while keeping explicit dark-button/white-label pairs. The compact board, lanes, list, and details remain readable across light/dark switches without changing layout or task interactions.

## Tests

- **Add 28 theme regression tests**: cover three selected task types, three board views, and light, dark, and no-host-token palettes; all 135 `node --test` checks pass. Isolated-browser checks also verify computed CSS colors and theme switching on the same mounted DOM, with a minimum measured text contrast of **5.19:1**, above the 4.5:1 threshold for normal text.

---

## v0.3.6 — 2026-10-05

## 兼容性

- **适配 DSH 0.2.0-rc.2 运行时**：`peerDependencies` / `devDependencies` 的 6 个 `@deepseek-ai/dsh-*` 由 `^0.1.7-rc.1` 提升到 `^0.2.0-rc.2`（`@deepseek-ai/cordis` 仍 `^4.0.4`、`@deepseek-ai/schemastery` 仍 `^3.18.4`，两者在两版运行时间均未变）。这是本次适配的**承重改动**：DSH 会强制校验插件声明的 DSH peer 范围——`dsh-app-boot` 的 `evaluatePluginCompatibility()` 对每个 `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peer 执行 `semver.satisfies(运行时版本, 范围, { includePrerelease: true })`，不匹配时 `dsh-plugin-manager` 会在 pnpm 运行**之前**直接拒绝安装（`installation rejected`），并在 profile 启动时拒绝加载该插件。旧的 `^0.1.7-rc.1` 在 semver 上不覆盖 `0.2.0-rc.2`（`>=0.1.7-rc.1 <0.2.0-0`），因此 6 个 peer 全部不满足，插件在当前桌面版中**既装不上也起不来**；提升后恢复正常。
- **`lib/` 零改动：两版之间无破坏性 API 变更**（逐字节审计结论）。host 侧插件用到的全部 API 面——`agent/pre-step` 的 payload 与 `PreStepDecision`、`system-prompt/assemble` 的 3 参契约与 `AssembleContext`（仍不含 `agent`）、`ctx.fs` 全部成员（含 5 参 `writeText` 与 `sandboxMode`）、`ctx.tools.register`、`defineTool`/`ToolRunContext`、`ctx.skills`、`ctx.agents.currentInitiator`、`ctx.webServer.register`、`ctx.sessions.get`/`Session.header.cwd`/`session/disposed`、`ctx.get('sandboxPolicy')` + `resolve({ session })`、`createUserMessage` 与 `ContentBlock`、`dsh-settings` 的 `describe()`/`configure()`/volatile 语义、cordis 4.0.4 的 `effect`/`inject`/`on`/`fiber.config`——在两版之间**逐字节相同**。client 侧穷举全部外部标识符（6 个 `dsh.client.inject` 包、5 个服务名、3 个席位、4 个 primitive 导出、locale 命名空间、14 个 CSS token、`/trellis-workflow/api` 下的 3 条子路径、`dsh-resource://` 地址语法）后确认：`plugins.row.config` 席位的 `slot-contract.d.ts`、`configForms` 的 `dsh-client-ui-settings/lib/client.js`、`SettingsFormModel` 的 `form-model.d.ts`（214 行）等关键契约文件逐字节相同，`rowConfigKey(<包名>, <行 id>)` 的 key 格式与「`rowId` 取 patch 裸 id、`include:` 前缀只进 `entryId`」的分工均未变，主题 token **零删除**（377 → 408，仅新增 `--dsw-radius-*`、`--dsw-focus-ring-*` 等）。
- **真正有代码改动的 8 个包均为纯增量或插件不调用**：`dsh-tools`（`PreToolDecision.ask` 新增可选 `displayReason`）、`dsh-llm`（新增 `ToolUpdate` / `ToolHistory` / `projectToolUpdates` 与 `ACCOUNT_QUOTA_EXCEEDED_CODE`）、`dsh-session`（新增 `toolHistory()` 投影与失败路径的 `ToolCallRecovery`）、`dsh-agent-loop`（失败回合补记 `tool/result`；`startsSeries` 新增一道仅在路由声明 `toolUpdate` 时生效的门）、`dsh-sandbox`、`dsh-user-approval`、`dsh-util-values`（`hasIntrinsicConstructor` realm 加固；插件依赖的 `snapshotJsonValue` 未变）、`dsh-workspace`。其中唯一**破坏性签名变更**是 `dsh-workspace.WorkspaceRegistry.initializeDefault`（`resolveDirectory` 由 `Promise<{path,title}>` 收窄为 `Promise<string>`）——该服务属 host 包，本插件使用 client 包 `dsh-client-ui-workspace` 提供的 `uiWorkspace` 服务，**不受影响**。

## 文档

- **新增 `docs/ref/dsh-0.2.0-rc.2-audit.md`**：记录本次适配的双版本审计方法与证据（含包级变更面、逐字节比对清单、以及仍需真实 GUI 才能确认的运行期项）。
- **`README.md` / `README_EN.md` 补充安装与兼容性说明**：新增「桌面版请用自带 carrier CLI」一节（普通 `dsh` CLI 会以 `profile "desktop" is managed exclusively by the Electron application` 拒绝操作 desktop profile，须改用 `resources\runtime\cli\bin\dsh.cmd`，且安装后须完整退出并重启桌面版），并说明 DSH 会强校验 `@deepseek-ai/dsh-*` peer 范围、升级 DSH 后若插件失效应先核对 peer 声明。

---

## Compatibility

- **Adapt to the DSH 0.2.0-rc.2 runtime**: the six `@deepseek-ai/dsh-*` entries in `peerDependencies` / `devDependencies` move from `^0.1.7-rc.1` to `^0.2.0-rc.2` (`@deepseek-ai/cordis` stays `^4.0.4`, `@deepseek-ai/schemastery` stays `^3.18.4`; neither changed between the two runtimes). This is the **load-bearing change** of the adaptation: DSH enforces the DSH peer ranges a plugin declares — `dsh-app-boot`'s `evaluatePluginCompatibility()` runs `semver.satisfies(runtimeVersion, range, { includePrerelease: true })` for every `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peer, and on a mismatch `dsh-plugin-manager` rejects the installation **before pnpm runs** (`installation rejected`) and profile startup denies the plugin. The old `^0.1.7-rc.1` does not cover `0.2.0-rc.2` (`>=0.1.7-rc.1 <0.2.0-0`), so all six peers were unsatisfied and the plugin could neither install nor start on the current desktop build; raising the range restores both.
- **No `lib/` changes: no breaking API change between the two versions** (byte-level audit). On the host the complete API surface the plugin uses — the `agent/pre-step` payload and `PreStepDecision`, the 3-argument `system-prompt/assemble` contract and its `AssembleContext` (still without `agent`), every `ctx.fs` member (including the 5-argument `writeText` and `sandboxMode`), `ctx.tools.register`, `defineTool`/`ToolRunContext`, `ctx.skills`, `ctx.agents.currentInitiator`, `ctx.webServer.register`, `ctx.sessions.get`/`Session.header.cwd`/`session/disposed`, `ctx.get('sandboxPolicy')` + `resolve({ session })`, `createUserMessage` and `ContentBlock`, `dsh-settings`' `describe()`/`configure()`/volatile semantics, and cordis 4.0.4's `effect`/`inject`/`on`/`fiber.config` — is **byte-identical** across the two versions. On the client, after enumerating every external identifier (six `dsh.client.inject` packages, five service names, three slots, four primitive exports, the locale namespace, fourteen CSS tokens, the three sub-paths under `/trellis-workflow/api`, the `dsh-resource://` address syntax), the contracts that matter are byte-identical too: the `plugins.row.config` slot contract (`slot-contract.d.ts`), `configForms` (`dsh-client-ui-settings/lib/client.js`), `SettingsFormModel` (`form-model.d.ts`, 214 lines); `rowConfigKey(<package>, <row id>)` keeps its format and the split where `rowId` comes from the bare patch id while the `include:` prefix appears only in `entryId`; and theme tokens have **zero removals** (377 → 408, additions only, such as `--dsw-radius-*` and `--dsw-focus-ring-*`).
- **All eight packages with real code changes are additive or unreachable by this plugin**: `dsh-tools` (optional `displayReason` added to `PreToolDecision.ask`), `dsh-llm` (new `ToolUpdate` / `ToolHistory` / `projectToolUpdates` and `ACCOUNT_QUOTA_EXCEEDED_CODE`), `dsh-session` (new `toolHistory()` projection, plus `ToolCallRecovery` on failure paths), `dsh-agent-loop` (failed turns now record a conservative `tool/result`; `startsSeries` gained a gate that only applies when a route declares `toolUpdate`), `dsh-sandbox`, `dsh-user-approval`, `dsh-util-values` (`hasIntrinsicConstructor` realm hardening; the `snapshotJsonValue` this plugin relies on is unchanged), and `dsh-workspace`. The only **breaking signature change** is `dsh-workspace.WorkspaceRegistry.initializeDefault` (`resolveDirectory` narrows from `Promise<{path,title}>` to `Promise<string>`); that service belongs to the host package, while this plugin consumes the `uiWorkspace` service of the client package `dsh-client-ui-workspace`, so it is **unaffected**.

## Docs

- **Added `docs/ref/dsh-0.2.0-rc.2-audit.md`**: records the two-version audit method and evidence for this adaptation (package-level change surface, the byte-identical comparison list, and the runtime-only items that still need a real GUI to confirm).
- **Expanded `README.md` / `README_EN.md` with install and compatibility notes**: a new "desktop app — use the bundled carrier CLI" section (the ordinary `dsh` CLI refuses the `desktop` profile with `profile "desktop" is managed exclusively by the Electron application`, so use `resources\runtime\cli\bin\dsh.cmd`, and fully quit and relaunch the desktop app afterwards), plus an explanation that DSH strictly validates `@deepseek-ai/dsh-*` peer ranges and that a plugin failing right after a DSH upgrade should have its peer declarations checked first.

---

## v0.3.5 — 2026-09-24

## 兼容性

- **适配 DSH 0.1.7-rc.1 运行时**：settings 服务在 0.1.7 被重写为 Loader 条目驱动——`ctx.settings.register()` 移除、命名空间改为 Loader 条目 id、Web 表单由条目 `Config` schema 的 volatile 字段投影。host 侧 `lib/settings.js` 不再注册或 opt-in 任何命名空间（0.1.7 的 `autoGenerate` 默认即 `true`；且在 inject 回调里调 `configure()` 会报 `cannot create effect on inactive context`），live 值改读 `ctx.fiber.config`——`ctx.config` 被 cordis 的 inject 守卫拦截（`cannot get property "config" without inject`），原写法会让整个 entry 激活失败；`lib/meta.js` 给全部可配置字段加 `.volatile()` 并把解析出的 cosmokit volatile 包装解包为纯值（`unwrapVolatileConfig`）。
- **设置面板迁移到新的插件列表页**（`lib/client.js`）：原 `settings.plugins.tab` 页签（连同已删除的 `settingsScope` 服务）改为注册到插件列表页的 `plugins.row.config` 席位，key 为 `@banana-peeljj12/dsh-trellis#trellis-workflow`（即 `rowConfigKey(<包名>, <patch 行 id>)`）。表单改用官方 `@deepseek-ai/dsh-client-ui-primitives` 的 `SettingsFormModel` + `SettingsForm` + `SettingsValueField`，读写宿主共享的 `configForms`，条目 id 由 describe 镜像**动态解析**——bundle 的 `insert:` 行会被加载成 `include:trellis-workflow` 这类带前缀的 id，硬编码裸 id 会让门控永不开启、卡片渲染为空白（实测 `occupants: []`）；编辑暂存、单次保存、支持「已覆盖/恢复默认」。client 依赖改为真实存在的 0.1.7 包（移除已不存在的 `@deepseek-ai/dsh-client-runtime`，补 `dsh-client-ui-plugin-manager`/`dsh-client-ui-workspace`/`dsh-client-ui-sidebar-right`）。
- **插件配置 schema 必须以 `Config`（大写）声明**（`lib/index.js`）：cordis 只把插件 schema 暴露在 `runtime.Config`，而 dsh-settings 的 `describe()` 正是读 `entry.fiber.runtime.Config`。原先的小写 `config: SCHEMA` 使该条目**永远不会被 settings 收录**——插件其余功能全部正常，唯独插件列表页的配置表单静默消失（渲染为「暂不可配置」）。改为 `Config: SCHEMA` 后条目被正常收录，volatile 字段也真正参与解析（默认值生效；值以 cosmokit volatile 包装到达 `apply`，由 `unwrapVolatileConfig` 解包）。
- **`system-prompt/assemble` 取会话方式修正**：0.1.7 的 `AssembleContext` 不再携带 `agent`，`enforceReadonlyPlanning` 改从 `ctx.agents.currentInitiator()` 解析当前会话 cwd，只读规划强制恢复生效。
- **安装器去除过时 harness 白名单补丁**（`scripts/install.mjs`）：0.1.7 下 Web 设置经 `remote.settings` 到达，不再需要补丁 `dsh-host-apiproxy` 的 `WEB_SETTINGS_NAMESPACES`。
- **peer/dev 依赖对齐 0.1.7-rc.1**：`@deepseek-ai/dsh-*` 升至 `^0.1.7-rc.1`，`@deepseek-ai/cordis` 升至 `^4.0.4`，`@deepseek-ai/schemastery` 升至 `^3.18.4`。

## 修复

- **只读规划强制（`enforceReadonlyPlanning`）恢复生效**：此前因 `context.agent` 为空，cwd 解析恒失败、工具面裁剪从未执行；改为 `currentInitiator()` 后按授权状态正确裁剪 write/edit 与对应 trellis 工具。

---

## Compatibility

- **Adapt to the DSH 0.1.7-rc.1 runtime**: the settings service was rewritten to be Loader-entry driven in 0.1.7 — `ctx.settings.register()` is gone, namespaces are now loader entry ids, and the Web form auto-projects the volatile fields of the entry's `Config` schema. On the host, `lib/settings.js` registers/opt-ins nothing at all (0.1.7's `autoGenerate` defaults to `true`, and calling `configure()` from an inject callback fails with "cannot create effect on inactive context"), and reads live values from `ctx.fiber.config` — `ctx.config` is guard-blocked by cordis ("cannot get property \"config\" without inject") and the original read made the whole entry fail to activate; `lib/meta.js` marks every configurable field `.volatile()` and unwraps the cosmokit volatile wrappers into plain values (`unwrapVolatileConfig`).
- **The plugin config schema must be declared as `Config` (capital)** (`lib/index.js`): cordis only exposes a plugin's schema at `runtime.Config`, which is exactly what dsh-settings' `describe()` reads (`entry.fiber.runtime.Config`). With the original lowercase `config: SCHEMA` the entry was never listed by settings — every other feature kept working, and only the Plugins-page form silently vanished ("not available"). Declaring `Config: SCHEMA` makes the entry listable, and the volatile fields then really take part in resolution (defaults apply; values reach `apply` as cosmokit volatile wrappers, unwrapped by `unwrapVolatileConfig`).
- **Migrate the settings page into the new Plugins list** (`lib/client.js`): the former `settings.plugins.tab` tab (along with the removed `settingsScope` service) now registers into the plugin list page's `plugins.row.config` seat, keyed `@banana-peeljj12/dsh-trellis#trellis-workflow` (= `rowConfigKey(<package name>, <patch row id>)`). The form uses the official `@deepseek-ai/dsh-client-ui-primitives` `SettingsFormModel` + `SettingsForm` + `SettingsValueField`, reading and writing the shared `configForms`; the entry id is resolved dynamically from the describe mirror — a bundle-inserted row is loaded as `include:trellis-workflow`, so a hard-coded bare id left the gate permanently closed and the card rendered blank (observed `occupants: []`). Edits are staged, written on one save, with "overridden / reset to default" support. Client dependencies switch to real 0.1.7 packages (drop the non-existent `@deepseek-ai/dsh-client-runtime`; add `dsh-client-ui-plugin-manager` / `dsh-client-ui-workspace` / `dsh-client-ui-sidebar-right`).
- **Fix how `system-prompt/assemble` resolves the session**: the 0.1.7 `AssembleContext` no longer carries `agent`; `enforceReadonlyPlanning` now resolves the current session cwd from `ctx.agents.currentInitiator()`, restoring read-only planning enforcement.
- **Drop the obsolete harness allowlist patch from the installer** (`scripts/install.mjs`): on 0.1.7 the Web settings form is reached via `remote.settings`, so patching `dsh-host-apiproxy`'s `WEB_SETTINGS_NAMESPACES` is no longer required.
- **Align peer/dev dependencies to 0.1.7-rc.1**: `@deepseek-ai/dsh-*` to `^0.1.7-rc.1`, `@deepseek-ai/cordis` to `^4.0.4`, `@deepseek-ai/schemastery` to `^3.18.4`.

## Fixed

- **Read-only planning enforcement (`enforceReadonlyPlanning`) works again**: it previously never ran because `context.agent` was always undefined, so cwd resolution failed and the tool-surface trim never applied; with `currentInitiator()` it now trims write/edit and the matching trellis tools per authorization state.

---

## v0.3.4 — 2026-09-19

## 修复

- **设置面板「浏览…」文件夹选择器修复**（`lib/client.js`）：修复点击「浏览…」后提示「调用文件夹选择器失败，请手动输入路径」的问题。根因是客户端注入并调用了错误的宿主服务名 `workspaces`（该服务是工作区列表/会话存储，不含 `pickDirectory`），导致能力守卫 `typeof pickDirectory !== 'function'` 恒为真、原生目录对话框从未被唤起；现改为官方目录服务 `uiWorkspace`（与 `dsh-client-ui-directory-picker-native` 同款用法），并同步更正 `.trellis/spec/trellis-workflow/web-ui/index.md` 目录选择服务调用约定，消除笔误传播源。选中目录后仍按原逻辑归一化为正斜杠并去重写入白名单；取消（`null`）无副作用；手输路径 + 「添加」通路保持不变。

---

## Fixed

- **Fix the settings-panel "Browse…" folder picker** (`lib/client.js`): fixes the "Could not open the directory picker — enter the path manually" error when clicking "Browse…". The root cause was the client injecting and consuming the wrong host service name `workspaces` (a workspace-list/session-store service that has no `pickDirectory`), which made the capability guard `typeof pickDirectory !== 'function'` always true so the native directory dialog was never opened. It now uses the official `uiWorkspace` service (same usage as `dsh-client-ui-directory-picker-native`), and the directory-picker call convention in `.trellis/spec/trellis-workflow/web-ui/index.md` is corrected in sync to remove the typo propagation source. Picked directories are still normalized to forward slashes and deduped into the allowlist; cancel (`null`) stays a silent no-op; the manual input + "Add" path is unchanged.

---

## v0.3.3 — 2026-09-12

## 功能

- **设置面板白名单支持「浏览…」文件夹选择器**（`lib/client.js`）：注入白名单新增 **浏览…** 按钮，点击后经 DSH 官方目录服务 `ctx.workspaces.pickDirectory()` 唤起系统原生目录选择对话框（Windows 资源管理器风格），选中目录后自动归一化为正斜杠并直接加入白名单（去重，取消无副作用）；原生选择器不可用（如非 loopback 部署）时显示可读错误提示并保留手动输入通路，面板不崩、手输不受影响。

---

## Features

- **Allowlist "Browse…" folder picker in the settings panel** (`lib/client.js`): the injection allowlist gains a **Browse…** button that opens the Host's native directory picker via the official `ctx.workspaces.pickDirectory()` service (Explorer-style dialog on Windows); the picked directory is normalized to forward slashes and appended straight into the allowlist (deduped; cancelling is a silent no-op). When the native picker is unavailable (e.g. non-loopback deployment) a readable error surfaces and the manual input path stays fully functional.

---

## v0.3.2 — 2026-09-11

## 修复

- **看板产物「打开」改为 DSH 原生文档预览打开文件链接**（`lib/client.js`）：此前点击产物「打开」把 `@.trellis/tasks/...` 原生文件引用**回填进输入框**并聚焦，与「原生文件引用交给 DSH 原生查看」的设计约定相悖；现改为调用 `ctx.sidebarRight.openResource`（`dsh-resource://file/session/<sessionId>/<path>` 地址，与官方聊天客户端打开 `@file` 引用同机制），在右侧文档预览中原生打开，输入框不再被触碰；右侧栏服务不可用时降级为复制文件引用到剪贴板并提示。活动与归档任务路径均正确处理。

---

## Fixed

- **Kanban artifact "Open" now opens the file link in DSH's native document preview** (`lib/client.js`): clicking "Open" on an artifact previously backfilled the `@.trellis/tasks/...` native file reference into the composer input and focused it, contradicting the "hand the native file reference to DSH for native viewing" design convention. It now calls `ctx.sidebarRight.openResource` (a `dsh-resource://file/session/<sessionId>/<path>` address, the same mechanism the official chat client uses to open `@file` references), opening the file in the right-sidebar document preview without touching the input box; when the right-sidebar service is unavailable it falls back to copying the file reference to the clipboard with a notice. Active and archived task paths are both handled correctly.

---

## v0.3.1 — 2026-09-10

## 功能

- **任务看板 UI 三形态按效果图高保真还原**（`lib/client.js` 渲染层重写）：工作台看板（三泳道卡片）、工作台列表（高密度数据网格）、侧栏紧凑弹窗（紧凑列表）与右侧详情面板均逐区域对齐参考图——结构、配色、排版密度、间距与文案三层一致。
- **统一设计令牌（TB Token）并对齐效果图取色**：新增/校准选中蓝 `#185DDD`、进度蓝 `#216AE2`、弹窗强调蓝 `#146BFE`、黑胶囊 `#0B0C0D`、完成绿 `#3BAF62`/环 `#61BD7E`、选中浅蓝底 `#EFF6FE`/`#F2F6FC`、缺陷类型橙 `#F77032`；圆角 popover/modal 收敛为 16px。
- **顶栏与筛选控件重排**：筛选胶囊去除计数、形状由全圆胶囊改为 8px 圆角矩形（与效果图一致）、并左对齐紧跟搜索框；视图切换改为「工作台」静态标签 + 黑底当前模式钮（看板/列表可切）；关闭按钮去边框化。
- **看板卡片/列表行/弹窗行结构与选中态还原**：卡片四行结构（状态点+类型徽章 / 标题 / slug / 进度条+步骤同行）、完成卡满绿条+绿环勾；列表行阶段徽章显示「实现（impl）」；弹窗头部胶囊+展开/关闭图标、选中行左蓝竖条+右蓝点；footer「仅展示，不直接改状态」。
- **详情面板重构**：单一黑色主 CTA 状态机（未激活「激活任务」/已激活「推进任务」+轻量取消入口/归档只读）；阶段流水线改单色克制风（无外框、贯通轴线、白底圆节点+深色字形、当前节点蓝环→最终定稿为品牌蓝实心+白序号、节点放大至 20/24px）；产物区简化为图标+mono 文件名+打开按钮；执行步骤清单简行化并新增「已完成 n 个步骤，共 m 个步骤」说明。
- **死代码清理**：删除未引用的样式常量、locale 键与 `renderIcon` 无调用分支（`artifactMeta`/`phaseLabelOf`/`ensureAnimationStyles` 等），净减约 450 行。
- **首个稳定版**：版本号自 `0.3.0-rc.10` 升至 `0.3.1`，收敛此前多轮视觉还原迭代。

---

## Features

- **High-fidelity restoration of the task-board UI to the reference mockups** (`lib/client.js` render layer rework): the workbench kanban (three swimlanes), workbench list (dense data grid), sidebar compact popover, and the right-side details panel are each aligned region-by-region to the effect images — matching structure, colors, typography/density, spacing, and copy.
- **Unified design tokens (TB) aligned to sampled mockup colors**: added/calibrated selected blue `#185DDD`, progress blue `#216AE2`, popover accent blue `#146BFE`, ink `#0B0C0D`, completion green `#3BAF62`/ring `#61BD7E`, selected light-blue backgrounds `#EFF6FE`/`#F2F6FC`, and the orange issue badge `#F77032`; popover/modal radii converge to 16px.
- **Toolbar and filter controls reworked**: filter pills no longer show counts, their shape changed from stadium capsules to 8px rounded rectangles (matching the mockups), and they sit left-aligned right after the search box; the view switch became a static "Workbench" label plus a black current-mode button (Kanban/List); the close button is now borderless.
- **Kanban card / list-row / popover-row structure and selection states restored**: cards use a four-row layout (status dot + type badge / title / slug / progress bar with step text on the same row), completed cards show a full green bar with a green ring check; list stage badges display "实现（impl）"; the popover header holds pills plus expand/close icons and selected rows get a left blue accent bar and right blue dot; footer reads "Display only — no direct state changes".
- **Details panel rebuilt**: a single black primary-CTA state machine (not active → "Activate Task" / active → "Push Task" with a lightweight deactivate entry / archived → read-only); the stage pipeline uses a restrained monochrome style (no outer frame, through-axis line, white round nodes with dark glyphs, current node finally pinned as a brand-blue filled circle with a white index, nodes enlarged to 20/24px); artifacts simplified to icon + monospace filename + open button; the execution-step checklist flattened with a new "Completed n of m steps total" caption.
- **Dead-code cleanup**: removed unreferenced style constants, locale keys, and unused `renderIcon` branches (`artifactMeta`/`phaseLabelOf`/`ensureAnimationStyles`, etc.), netting ~450 fewer lines.
- **First stable release**: version bumped from `0.3.0-rc.10` to `0.3.1`, consolidating several rounds of visual-restoration iterations.

---

## 功能

- **澄清 `modified_files` 为调用期校验凭据（不落盘）**：`trellis_task_update`（任务完成）与 `trellis_task_archive`（任务归档）的 `modified_files` 参数描述明确其为一次性调用期 Git 校验凭据——仅供本次调用的局部干净度/提交校验使用，**不会写入 `task.json`、不改变任务元数据**，需在完成/归档时再次传入。
- **区分两类 Git 脏错误码**：声明清单内文件本身未提交时返回新错误码 `[trellis/git_declared_dirty]`（原与全局脏共用 `[trellis/git_dirty]`，现可程序化区分补救动作）；未传清单的工作区整体脏仍为 `[trellis/git_dirty]`；清单文件不在最近提交历史仍为 `[trellis/git_uncommitted]`。
- **失败报错按调用点定制措辞**：`trellis_task_update` 失败提示"完成任务前…"，`trellis_task_archive` 失败提示"归档任务前…"；未指定调用点时保持中性"完成或归档任务前"（向后兼容）。
- **全局脏失败追加引导段**：报错末尾提示——若未提交改动与任务无关，可传 `modified_files` 声明任务实际改动文件做局部校验（清单内须已提交、清单外放行并告警）；并重申该参数是调用期凭据、不写入 task.json、需再次传入。
- **成功返回回显 `gitCheck`**：两工具成功返回新增 `gitCheck: { scoped, warning }`，`scoped=true` 表示本次走了 `modified_files` 局部校验（清单外放行时 `warning` 非空），便于 Agent 确认校验结果。

---

## Features

- **`modified_files` clarified as a call-time credential (not persisted)**: the `modified_files` parameter descriptions of `trellis_task_update` (completing a task) and `trellis_task_archive` (archiving a task) now state it is a one-shot, call-time Git-check credential used only for this call — it is **NOT persisted into `task.json`** and does not alter task metadata; pass it again on each completing/archiving call that needs scoped relaxation.
- **Distinct dirty error codes**: when a declared file in `modified_files` is itself uncommitted, the new `[trellis/git_declared_dirty]` code is returned (previously shared `[trellis/git_dirty]` with the global case, making remedies indistinguishable programmatically); the no-list global-dirty case keeps `[trellis/git_dirty]`, and declared files missing from recent commit history keep `[trellis/git_uncommitted]`.
- **Call-site-specific failure wording**: `trellis_task_update` failures say "完成任务前…" while `trellis_task_archive` failures say "归档任务前…"; a neutral "完成或归档任务前" is used when no action is specified (backward compatible).
- **Scoped-relaxation guidance on global-dirty failures**: the error now appends a hint that unrelated uncommitted changes can be allowed by declaring the task's real files via `modified_files` (listed files must be committed; outside changes are allowed with a warning), and reiterates the credential is call-time, not persisted, and must be passed again.
- **`gitCheck` echoed on success**: both tools now return `gitCheck: { scoped, warning }` on success (`scoped=true` when `modified_files` was used; `warning` non-null when out-of-list changes were allowed), letting agents confirm the check outcome.

---

## v0.3.0-rc.9 — 2026-09-09

## 功能

- **提升 `modified_files` 局部校验的可发现性**：`trellis_task_update`（任务完成）与 `trellis_task_archive`（任务归档）的 `modified_files` 参数描述现明确说明其语义——传入后 Git 干净度校验限缩到清单内文件（清单内文件必须已提交），工作区中清单之外的其他未提交改动不再阻塞完成/归档，仅给出告警；省略该参数则保持全局严格校验（工作区必须整体干净）。收尾技能 `trellis-finish-work` 新增 "Scoped relaxation" 指引，推荐"先提交任务自身文件、再以 `modified_files` 声明以放行无关改动"，替代盲目 `git stash`；README / README_EN 的 Git 干净度校验条目同步补记该行为。

---

## Features

- **Improved discoverability of the scoped `modified_files` git check**: the `modified_files` parameter descriptions of `trellis_task_update` (completing a task) and `trellis_task_archive` (archiving a task) now spell out the semantics — providing the list scopes the Git cleanliness check to those files (the listed files must themselves be committed), and uncommitted changes outside the list no longer block completion or archival, only emitting a warning; omitting the parameter keeps the global strict check (fully clean working tree). The `trellis-finish-work` wrap-up skill adds a "Scoped relaxation" step recommending "commit the task's own files first, then declare them via `modified_files` to allow unrelated changes" instead of blind `git stash`; README / README_EN Git Cleanliness Check bullets are updated accordingly.

---

## v0.3.0-rc.8 — 2026-09-09

## 功能

- **看板工作台全面重构与视觉参考复原**：
  - **统一设计系统（TB Token）**：建立统一的变量与设计 Token 系统，适配浅色/深色主题，收敛颜色、圆角、阴影与排版规则。
  - **双模式工作台交互**：提供紧凑气泡列表模式（Popover）与全屏扩展工作台（Expanded Workbench），支持多泳道视图（Lanes View）与紧凑列表视图（List View）一键无缝切换。
  - **桌面级尺度还原**：全屏容器扩展至 `min(1450px, 100vw - 64px)`，采用深木炭半透明遮罩与 350px 宽度的任务详情抽屉（Inspector），高反差黑色推进 CTA 按钮；窄屏下泳道支持弹性横向平滑滚动。
  - **任务卡片与进度状态准确呈现**：已完成（completed）与已归档（archived）任务卡片强制展示 100% 绿色完成进度条，并保持准确的步骤计数；优化任务切换与过滤状态，避免切换视图时意外重置选中项。
  - **产物树与步骤追踪器**：详情抽屉中全面增强原生步骤追踪流水线（Step Tracker Pipeline）、任务产物树（Artifact Tree）及胶囊属性标签，支持一键将产物原生引用推入对话框。
- **支持基于 `modified_files` 的局部 Git 校验**：在 `trellis_task_update`（任务完成）与 `trellis_task_archive`（任务归档）中，当显式传入 `modified_files`（任务修改文件清单）时，系统只校验清单内文件的工作区干净度与提交历史；若工作区存在清单之外的其他未提交修改，予以放行并给出 warning 提示，避免因并行开发或无关未提交文件阻塞当前任务的正常交付与归档。未传 `modified_files` 时保持原有的全局纯净度严格校验。

## 构建

- **GitHub Release 发布日志自动提取**：新增 `scripts/extract-changelog.mjs`，CI 发布工作流（`.github/workflows/release.yml`）在推送 tag 时自动从 `CHANGELOG.md` 提取对应版本的双语 Release Notes 并生成 GitHub Release。

## 文档

- **建立标准化 CHANGELOG.md 体系**：汇编自 `v0.1.0-rc.3` 至 `v0.3.0-rc.7` 全部 16 个历史版本的发布日志，确立统一的双语 Release Notes 规范模板。

---

## Features

- **Kanban workbench redesign and reference visual restoration**:
  - **Unified design tokens (TB System)**: introduced a cohesive design token system for colors, radii, shadows, and elevation, seamlessly adapting to light/dark themes.
  - **Dual-mode workbench**: supports compact popover list mode and full expanded workbench with instant lane view / list view switching.
  - **Desktop-scale visual alignment**: modal expanded to `min(1450px, 100vw - 64px)` with deep charcoal translucent overlay, 350px task inspector drawer, and high-contrast black primary advance button; smooth horizontal scrolling for lane columns on narrower viewports.
  - **Truthful task progress and card states**: completed and archived task cards consistently render a 100% solid green progress bar with truthful step count metrics; selection state preserved without unexpected reset during filtering.
  - **Step tracker & artifact tree**: enhanced the native step tracker pipeline, artifact tree, and capsule metadata tags in the inspector drawer, with instant push-to-chat file references.
- **Scoped Git cleanliness check based on `modified_files`**: when `modified_files` is explicitly provided to `trellis_task_update` (completing a task) or `trellis_task_archive` (archiving a task), cleanliness verification is scoped to the declared files. Uncommitted changes outside `modified_files` no longer block completion or archival, emitting a warning instead. Global cleanliness check is preserved when `modified_files` is omitted.

## Build

- **Automated GitHub Release notes extraction**: added `scripts/extract-changelog.mjs`, enabling the release workflow (`.github/workflows/release.yml`) to automatically parse bilingual release notes from `CHANGELOG.md` upon pushing tags.

## Docs

- **Standardized CHANGELOG.md archive**: aggregated all historical release notes across 16 prior releases (`v0.1.0-rc.3` to `v0.3.0-rc.7`), formalizing the bilingual release format template.

---

## v0.3.0-rc.7 — 2026-09-07

## 功能

- **规划期只读保护注入显式指令**：`enforceReadonlyPlanning` 开启且命中 allowlist 时，`undecided`（无任务）与 `planning`（规划阶段）授权状态下，`system-prompt/assemble` 会向装配后的系统提示追加 `trellis:readonly` 指令段，让模型在提示词文本中明确读到"当前只读、方案获批前禁止修改源码或业务文件"，而不只是面对裁剪后的工具面；`authorized` 状态下行为与现状逐字节一致（零回归）。
- **规划产物写通道指引**：planning 指令文本显式指向 `trellis_artifact_update` 作为规划期唯一受控写通道，避免模型因"禁止修改任何文件"的字面禁令而不敢产出 prd/design。

## 修复

- **只读裁剪从白名单改为 denylist**：`applyReadonlyPolicy` / `applyReadonlySections` 原先使用白名单保留语义，会把其他插件注册的工具与 `tool:*` section（`web_search` / `generate_image` / `subagent` / `skill` 等）一并裁剪；改为 denylist 后仅裁剪 `write` / `edit` 与当前授权状态不适用的 trellis 工具，其余工具原样保留。

## 文档

- README / README_EN 更新为重构后看板 UI 截图（泳道视图 / 列表视图）。

---

## Features

- **Explicit read-only instruction injection during planning**: with `enforceReadonlyPlanning` enabled and the allowlist matched, the `system-prompt/assemble` handler now appends a `trellis:readonly` instruction section for `undecided` (no task) and `planning` authorization states, so the model explicitly reads "read-only, no source/business-file changes before approval" in the prompt text instead of facing only a pruned tool surface; `authorized` remains byte-identical to the previous behavior.
- **Planning artifact write-channel guidance**: the planning instruction text explicitly points to `trellis_artifact_update` as the only controlled write channel during planning, so the model is not deterred from producing prd/design artifacts by a literal "no file changes" ban.

## Fixed

- **Readonly trimming switched from allowlist to denylist**: `applyReadonlyPolicy` / `applyReadonlySections` previously used allowlist-keep semantics that swept away tools and `tool:*` sections registered by other plugins (`web_search` / `generate_image` / `subagent` / `skill`, ...); they now trim only `write` / `edit` plus the trellis tools invalid for the current authorization state, preserving everything else.

## Docs

- README / README_EN updated with the redesigned kanban UI screenshots (lanes view / list view).

---

## v0.3.0-rc.6 — 2026-09-06

## 功能

- **看板双模态布局**：小看板彻底解耦为高密度垂直任务列表（Master-Detail），消灭 400px 内双列看板导致的标题截断；大看板按工作流泳道专注展示，并智能折叠 0 任务泳道，消除三条原生横向滚动条并发问题；展开时自动选中第一个任务，并注入自定义细滚动条样式。
- **自包含内联 SVG 图标体系**：refresh / maximize / close / search / file / folder / check / clock / alert 等矢量图标全面替换 Emoji 与汉字按钮，展开/收起彻底纯图标化（保留 `title` 可访问性）。
- **详情面板升级**：横向 Step Tracker 流水线指示器、IDE 风格文件树产物行、胶囊化属性标签（类型/状态/阶段）、实心品牌色主按钮「推进任务」。
- **空列与空状态**：空列不再打印 `(空)` 汉字，改为微透留白插槽；弹窗锁定舒适比例。

## 修复

- **只读规划期 System Prompt 工具修剪**：Web 端开启 `enforceReadonlyPlanning` 后，调试栏工具列表虽已过滤，但发送给模型的自然语言 System Prompt 仍残留 `write`、`edit` 等写工具指南，诱发模型越权调用；现 `system-prompt/assemble` 钩子同步修剪各插件注册的 `tool:*` sections，并导出 `applyReadonlySections` 精准过滤白名单。
- **React Hooks 顺序修复**：`lib/client.js` 中 `closeExpanded` 的 `useCallback` 位于条件 return 之后导致 Hooks 顺序异常，已移至条件 return 之前。

## 文档

- `.trellis/spec/trellis-workflow/web-ui/index.md` 新增「看板双模态与对话联动约定」：泳道单一事实源（`board.tracks`）、steps 聚合字段、克制交互（禁止直接改状态，唯一推进方式为注入 Composer）、React 受控输入注入手法、异步数据空值守卫、`phase` 宿主端透传等 6 条约定。
- `.gitignore` 忽略 `npm pack` 产生的 tgz 构建产物。

---

## Features

- **Dual-mode kanban layout**: small boards are decoupled into a dense vertical task list (master–detail), eliminating the title truncation caused by dual-column boards within 400px; large boards focus on workflow lanes and smartly collapse lanes with zero tasks, removing the three concurrent native horizontal scrollbars; expanding auto-selects the first task and injects a custom slim scrollbar style.
- **Self-contained inline SVG icon system**: vector icons (refresh / maximize / close / search / file / folder / check / clock / alert) replace all Emoji and CJK-character buttons; expand/collapse is now purely icon-based while keeping `title` for accessibility.
- **Details inspector upgrade**: horizontal Step Tracker pipeline indicator, IDE-style file-tree artifact rows, capsule-style property tags (type / status / phase), and a solid brand-color primary button to advance the task via Composer.
- **Empty lane & empty states**: empty lanes no longer print `(空)` text, replaced by subtle blank slots; dialogs lock to a comfortable aspect ratio.

## Fixed

- **Readonly-planning System Prompt tool pruning**: with `enforceReadonlyPlanning` enabled, the debug-bar tool list was filtered but the natural-language System Prompt still contained `write` / `edit` write-tool guidance, tempting out-of-scope calls; the `system-prompt/assemble` hook now prunes `tool:*` sections registered by plugins, and `applyReadonlySections` is exported for precise whitelist filtering.
- **React Hooks order fix**: `closeExpanded`'s `useCallback` in `lib/client.js` sat after a conditional return, violating Hooks rules; it now sits before the conditional return.

## Docs

- `.trellis/spec/trellis-workflow/web-ui/index.md` gains a "dual-mode kanban & conversation-linking conventions" section: single source of truth for lanes (`board.tracks`), steps aggregation fields, restrained interaction (no direct state mutation; the only advance path is Composer injection), React controlled-input injection technique, async-data null guards, and host-side `phase` propagation.
- `.gitignore` now ignores `npm pack` tgz build artifacts.

---

## v0.3.0-rc.5 — 2026-09-06

## 功能

- **统一 5 态步骤引擎**：步骤状态机扩展为 `pending / in_progress / verifying / blocked / completed` 五态，新增验证模式 `none / ai / human`（`verify: true` 保留为 `ai` 的旧别名，兼容既有数据）。
- **AI 验证门禁**：标记步骤 `completed` 前必须先在独立调用中运行测试并录入 `verified: true` 与验证证据，禁止单次调用跳过验证。
- **人工验收卡点**：高风险步骤须用户明确确认并记录 `verifiedBy: 'human'` 才能完成，工具层阻止模型自证自签。
- **阻塞步骤约束**：步骤进入 `blocked` 必须提供 `blockedReason`。
- **完结审计**：任务完结/归档时校验所有步骤均已通过验证，并检查 Git 工作区干净度。
- **单一执行清单**：移除 `feat/implement.md` 与 `refactor/checklist.yaml` 模板，验证计划与风险/回滚预案归入 `design.md`；`task.json.steps` 成为跨工作流类型的唯一执行依据，历史项目中的废弃模板在初始化时自动清理（不触碰任务历史数据）。
- **焦点步骤提示**：面包屑按 `blocked > in_progress > verifying > pending` 优先级聚焦当前步骤，并区分 AI 验证与人工验收两种 `verifying` 状态。

## 修复

- **阶段感知的只读授权**：此前 refactor 任务处于 `scan`（规划类阶段）时，若任务状态漂移为 `in_progress` 会被误判为执行阶段并放开写工具；现按 `work.stage` 解析相位（`completed` 优先），并拒绝「规划类阶段 + `in_progress` 状态」的合并写入，确保规划期只读窗口不被状态漂移绕过。

## 文档

- 重写中英文 README，收敛为简洁、准确的工程规范说明，新增系统架构图 `docs/images/architecture.drawio.png`。

---

## Features

- **Unified 5-state step engine**: steps now support `pending / in_progress / verifying / blocked / completed`, with a new verification mode `none / ai / human` (`verify: true` remains a legacy alias for `ai`, keeping existing data compatible).
- **AI verification gate**: a step cannot be marked `completed` until tests have been run and `verified: true` with verification evidence is recorded in a separate call, preventing verification from being skipped in a single call.
- **Human approval gate**: steps requiring human sign-off can only complete after explicit user confirmation is persisted with `verifiedBy: 'human'`; the tool layer blocks model self-certification.
- **Blocked step constraint**: entering `blocked` requires a `blockedReason`.
- **Completion audit**: closing or archiving a task verifies that every step is verified, and checks the Git working tree is clean.
- **Single execution contract**: the `feat/implement.md` and `refactor/checklist.yaml` templates are removed; verification plans and risk/rollback guidance move into `design.md`; `task.json.steps` becomes the only execution list across work types, and deprecated templates in existing projects are pruned on initialization (never touching task history).
- **Focused step prompts**: breadcrumbs focus on the active step by `blocked > in_progress > verifying > pending` priority, and render `verifying` distinctly for AI verification vs. human approval.

## Fixed

- **Stage-aware read-only authorization**: a refactor task at `scan` (a planning stage) was previously treated as executing whenever its status drifted to `in_progress`, opening full write tools; phase is now derived from `work.stage` (`completed` wins), and writes merging a planning-type stage with `status: in_progress` are rejected, so the read-only planning window cannot be bypassed by status drift.

## Docs

- Rewrote the Chinese/English READMEs into concise, accurate engineering documentation and added the system architecture diagram `docs/images/architecture.drawio.png`.

---

## v0.3.0-rc.4 — 2026-09-05

## 新增

- 只读规划改为授权状态机（undecided / planning / authorized）：新会话默认只读，任务进入规划后放开规划工具，批准或显式跳过后恢复全部写入工具。
- `trellis_task_skip` 跳过工具：无参数、需用户确认，将会话从「未决定」移至「已授权」。

## Added

- Read-only planning is now driven by an authorization state machine (undecided / planning / authorized): a fresh conversation is read-only by default, planning tools open once a task enters planning, and full write tools return after approval or an explicit skip.
- The consent-driven, no-arg `trellis_task_skip` tool that moves the session from undecided to authorized.

---

## v0.3.0-rc.3 — 2026-09-05

## 修复

- 面包屑消息不再携带值为 undefined 的来源字段。

## Fixed

- Breadcrumb messages no longer carry undefined source fields.

---

## v0.3.0-rc.2 — 2026-09-05

## 修复

- 为原生 `step`/`steps` 工具参数声明 `additionalProperties`，使 DSH 能正确接受其 Schema。

## Fixed

- Declared `additionalProperties` for the native `step`/`steps` tool parameters so DSH accepts their schemas correctly.

---

## v0.3.0-rc.1 — 2026-09-05

## 新增

- Trellis 工作流原生执行步骤与验证关卡。
- 只读规划：规划路径获得授权前，写入工具保持不可用。

## Added

- Native execution steps and verification gates to the Trellis workflow.
- Read-only planning: write tools remain unavailable until the planning path is authorized.

---

## v0.2.2 — 2026-09-05

## 修复

- 空白新会话的任务徽标不再缺失：其显示条件此前引用了不存在的 `composerPhase` 字段。

## Fixed

- The missing task chip on blank new conversations: its predicate previously referenced a nonexistent `composerPhase` field.

---

## v0.2.1 — 2026-09-04

## 兼容性

- 移除已废弃的 `settingsNamespace` 导入，恢复对 DSH `0.1.2-rc.1` 的兼容。

## Compatibility

- Removed the retired `settingsNamespace` import to restore compatibility with DSH `0.1.2-rc.1`.

## 构建

- 依赖安装改用 Corepack；测试矩阵精简为受支持的 Node.js 版本。

## Build

- Switched dependency setup to Corepack and trimmed the test matrix to supported Node.js versions.

---

## v0.2.0 — 2026-08-30

## 修复

- 恢复空白新会话 Hero 区域中的 Trellis 任务徽标渲染。

## Fixed

- Restored the Trellis task chip rendering in the blank new-conversation hero area.

---

## v0.1.0-rc.9 — 2026-08-21

## 修改

- 移除任务更新与归档操作上的强制绕过参数，工作流保护不可绕过。

## Changed

- Removed the force-bypass parameter from task update and archive operations; workflow safeguards can no longer be bypassed.

---

## v0.1.0-rc.8 — 2026-08-21

## 新增

- 更新或归档任务时的 Git 工作区洁净性检查。

## Added

- Git-cleanliness checks when updating or archiving tasks.

## 修改

- `modified_files` 现在会与 Git 提交历史核对。

## Changed

- `modified_files` is now validated against Git commit history.

## 文档

- 优化 README 上手体验。

## Documentation

- Refreshed the README onboarding experience.

---

## v0.1.0-rc.6 — 2026-08-19

## 新增

- `trellis_task_update` 工具：更新任务状态并推进经校验的工作流阶段。

## Added

- The `trellis_task_update` tool for updating task status and advancing validated workflow stages.

---

## v0.1.0-rc.5 — 2026-08-19

## 修复

- 强制执行严格的会话级任务隔离，移除全局黑板回退，防止任务上下文跨会话泄漏。

## Fixed

- Enforced strict per-session task isolation and removed the global blackboard fallback to prevent task context from leaking across sessions.

---

## v0.1.0-rc.4 — 2026-08-18

## 性能

- 并行化看板任务 I/O，并为已归档任务引入内存缓存。

## Performance

- Parallelized kanban task I/O and introduced in-memory caching for archived tasks.

## 构建

- 修正测试命令，使其在受支持的 Node.js 版本间稳定运行。

## Build

- Fixed the test command to run consistently across supported Node.js versions.

---

## v0.1.0-rc.3 — 2026-08-18

## 新增

- Trellis 任务归档工具 `trellis_task_archive`，迷你看板支持归档树。
- 会话头部迷你看板，支持展开看板浮层。
- 自动化测试、npm 包 tarball 生成与 GitHub 发布工作流。

## Added

- The `trellis_task_archive` tool, with archive-tree support in the mini kanban.
- A session-header mini kanban with an expandable board overlay.
- Automated tests, package tarball generation, and a GitHub release workflow.

## 修复

- 看板徽标点击无响应、看板任务列表恒为空的问题。
- 重启后徽标点击再次无响应（no-summary 死状态）的问题。

## Fixed

- The kanban badge not responding to clicks and the task list always appearing empty.
- The badge becoming unresponsive again after restart (no-summary dead state).

## 改进

- 安装更可靠：提交锁文件、CI 改用 pnpm 安装依赖、移除不存在的 peer 依赖。

## Improved

- More reliable installation: committed the lockfile, switched CI installs to pnpm, and removed an unavailable peer dependency.

## 文档

- 新增 Web UI/看板截图，并将 README 重写为与项目无关的上手指南。

## Documentation

- Added Web UI/kanban screenshots and rewrote the README as a project-agnostic onboarding guide.
