# Feature Design

status: approved
execution_lane: standard

## 目标与非目标
### 目标（Goals）
- 删除自定义角色工具 `dsh_trellis_sun_subagent`，把 Trellis 子代理委托统一到官方 `subagent`。
- 保留三个官方 `@deepseek-ai/dsh-auxiliary-model` 任务槽与设置 UI，改为通过 `system-prompt/assemble` 的角色路由提示把当前路由告诉模型。
- 同步技能、文档、测试，记录 schema 与提示字符数的前后对比。

### 非目标（Non-goals）
- 不改 DSH 核心、官方 `dsh-tool-subagent` 或向上游申请新扩展点。
- 不做代码级路由强约束；不改三个槽默认/设置 UI；不改 `trellis-tool-gate` / codebase-memory on-demand 的现有行为；不新增配置项。

## 需求拆解与实现方案
### 涉及模块与边界
- `lib/subagent-models.js`：保留 `SUBAGENT_ROLES`、`declareRoleSlots`、`parentRoute`；删除 `createSubagentTool` / `registerSubagentRoleTools` / `SUBAGENT_TOOL_NAME` 的模型工具定义；新增纯路由描述与提示文本生成（复用现有 `resolveRoleAgentOptions` 的解析语义）。
- `lib/index.js`：保留 `roleSlots = declareRoleSlots(ctx)`；删除 `ctx.inject(['subagents'], ... registerSubagentRoleTools ...)`；在现有 `system-prompt/assemble` 处理器的 allowlist 段落追加 `trellis:subagent-roles` section。
- `lib/trellis-tool-gate.js`：`TRELLIS_TOOL_NAMES` 去掉 `dsh_trellis_sun_subagent`（10 → 9）。
- `skills/dsh-trellis-sun-feat/SKILL.md`、`skills/dsh-trellis-sun-channel/SKILL.md`、`skills/_templates/work-types.md`：全部 `dsh_trellis_sun_subagent` 改为原生 `subagent`，按提示注入的当前角色路由传参。
- 文档：`README.md` / `README_EN.md` / `FORK.md` / `CHANGELOG.md`；常驻 spec：`.trellis/spec/trellis-workflow/task-engine/index.md`（见 spec-delta）。

### 核心数据流与逻辑拆解
```text
system-prompt/assemble（context.agent/session，allowlist 命中 root，ctx.get('subagents') 可用）
  → for role in SUBAGENT_ROLES（review / doc-review / impl）:
       parentRoute(agent) → slot.resolve(primary, signal) → selection.route / selection.requestedEffort
       → 路由描述：无值=跟随主模型（省略三者）｜{provider, model}｜{provider, model, reasoning_effort}
  → 追加 section { name:'trellis:subagent-roles', order:960, text }（同名先过滤，text 字符串，无 undefined）
  → 模型按提示调用官方 subagent（provider / model / reasoning_effort 可选）
  → dsh-tool-subagent 按 subagentModelSelection.allowedRoutes() 校验 → ctx.subagents.startActivation（官方保持）
```

### 契约变更
- 新增 section：`trellis:subagent-roles`，有限数值 `order`（960，位于 `trellis:spec-index` 950 之后、工具描述 1000 之前），追加前过滤同名；`text` 为字符串，不得有 `undefined`。
- `lib/subagent-models.js` 导出（命名可在实现细调，测试锁定）：路由描述/提示文本的纯函数（如 `resolveRoleRouting`、`buildRoleRoutingPrompt`）；移除 `SUBAGENT_TOOL_NAME`、`registerSubagentRoleTools`、`createSubagentTool` 导出。
- 工具名契约：不再注册 `dsh_trellis_sun_subagent`（旧三名称也不得残留）；`TRELLIS_TOOL_NAMES` 为 9 项。`cordis.patch.yml` 的三个 `auxiliary-model-trellis-*` 行与 `declareRoleSlots` 不变，无新增配置字段。
- 技能/文档契约：三处技能不再出现 `dsh_trellis_sun_subagent`，写“按当前系统提示的角色路由调用官方 `subagent`”。

### 关键技术选型与取舍
- **复用现有解析语义**：`resolveRoleAgentOptions` 已处理“等于父模型且无 effort → 省略”“auxiliaryModel 缺失/解析失败 → 继承”“取消重抛”。提示文本复用同一判定，避免两套语义漂移；返回 undefined 即文本说“跟随主模型（省略 provider/model/reasoning_effort）”，有值则列 `provider`/`model`/`reasoning_effort`（工具参数是 snake_case）。
- **注入边界**：现有 assemble hook 已在非 allowlist 提前 return；新 section 只在 `root` 命中且 `ctx.get('subagents')` 可用时追加（没有官方 subagent 工具就不误导模型）。`auxiliaryModel` 缺失仍注入“跟随主模型”文本。无 `agent` 时按继承/省略处理，不抛错。
- **热路径**：每次 assembly 按当前偏好 `slot.resolve`（settings volatile，不做跨请求旧缓存；AuxiliaryModel 自己做 lookup 缓存）；每个角色单独 try/catch 回退，取消信号按既有约定传播；单个 slot 失败不影响其他角色和 assembly。
- **提示文本**：短小中文段落，列出三个角色及阶段/产物（review→`review.md`；doc-review→小审 S1–S4 的 `review.md` 节 / 大审 `.trellis/reviews/`；impl→按 prd/design 实现），并写“仅通过原生 `subagent` 派发、把当前角色路由作为 `provider`/`model`/`reasoning_effort` 传入；跟随主模型省略三者；`reasoning_effort` 必须与 `provider`+`model` 同传；`subagent_fork` 不支持模型选择”。
- **不做**：不新增配置项、不改 `panel` UI、不在 `tools/pre-execute` 加路由白名单（非 issue 要求，且 `subagent` 没有 role 参数无法区分角色）。

## 验证计划
1. `node --test test/subagent-models.test.js`：路由提示纯函数（主模型继承/辅助模型/固定 provider+model+effort/等值省略/服务缺失或 resolve 失败回退/取消/动态偏好变化）+ 槽声明与 patch 行断言。
2. `node --test test/subagent-models.test.js test/trellis-tool-gate.test.js`：allowlist 才注入、无 `subagents` 不注入、`trellis:subagent-roles` 有有限 order/字符串 text；`TRELLIS_TOOL_NAMES` 9 项且无 `dsh_trellis_sun_subagent`；`tools.has('dsh_trellis_sun_subagent') === false`，仅官方 `subagent`。
3. `node --test`（全量基线 482 pass；更新后记录新总数）。
4. 工具 schema 实测：用 `cordis_inspect` → `Tool.listTools` 捕获 `dsh_trellis_sun_subagent` 的 JSON 字符数（issue 记 2,834，重新测量记 fix-note）与移除后的工具表；用 assemble 测试/脚本记录新 section 文本字符数，计算净收益。
5. 真实流程验证：在 allowlist 项目创建/使用一个 Trellis feat 任务，按注入提示用原生 `subagent` 派 review、impl（可选）、doc-review（小审/大审），确认 `review.md`、blocking 停阶段、S1–S3 阻断、大审 `.trellis/reviews/` 路径不回归；确认实时工具表无旧工具。
6. `git diff --check`；只暂存当前工作区相关文件与 `.trellis/tasks/feat-12-30-subagent-native-role-routing/**`。

## 风险与回滚
- 风险：提示引导非代码强约束（模型可自选 allowed route）；Host 未开 `subagentModelSelection` 时 `subagent` 不暴露路由字段；assembly 热路径 `slot.resolve` 成本/失败；旧测试与 README 引用 `dsh_trellis_sun_subagent` 引发断言失败。
- 缓解：README 写明前提与限制；resolve 每角色 try/catch 回退、取消按约定；单测锁住边界与有限 order；一次性完成文档/测试引用更新。
- 回滚：单次 commit 的 `git revert` 即可；无数据迁移、无配置存储变更（三个辅助槽与 patch 行保持不变）。

## 人审检查点
- [x] 需求拆解完整，实现方案清晰
- [x] 设计已获用户确认（status=approved）后再进入实现
