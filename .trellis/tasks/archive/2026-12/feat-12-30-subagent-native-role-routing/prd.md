# Feature PRD

## 背景
GitHub issue #13（enhancement）：`dsh-trellis-sun` 目前注册一个自定义角色工具 `dsh_trellis_sun_subagent`（`role`: `review` / `doc-review` / `impl`）。它通过三个官方 `@deepseek-ai/dsh-auxiliary-model` 槽按角色选模型，但重复了官方 `subagent` 的生命周期/并发/取消/完成通知，并额外占用 2,834 字符工具 schema。当前基线（已同步 DSH 主仓最新快照）另有 `trellis-tool-gate` 项目级门控与 `codebase-memory` on-demand。角色约束（阶段、产物、门禁）本来就写在 skills/提示词里；官方 `subagent` 0.4.0-rc.1 已自带 `provider` / `model` / `reasoning_effort` 与 `list_subagent_models`。目标：统一到原生 `subagent`，保留三个 auxiliary-model 槽与设置 UI，把角色路由改为 `system-prompt/assemble` 注入的提示，删除自定义角色工具。

## 范围
### In Scope
- 保留 `declareRoleSlots`、`SUBAGENT_ROLES` 元数据、三个 `auxiliary-model-trellis-*` 槽与设置 UI（不改 `cordis.patch.yml` 三行）。
- `system-prompt/assemble` 对 allowlist 命中的 Trellis agent 注入角色路由提示：三个角色及适用阶段/产物要求、当前解析路由、明确要求通过官方 `subagent` 派发并传 `provider` / `model` / `reasoning_effort`。
- 更新 `skills/dsh-trellis-sun-feat/SKILL.md`、`skills/dsh-trellis-sun-channel/SKILL.md`、`skills/_templates/work-types.md` 的派发文本，保留现有 review blocking、S1–S3 阻断、大审不卡门禁、impl 按 prd/design 等契约。
- 删除 `dsh_trellis_sun_subagent` 的注册与 `TRELLIS_TOOL_NAMES` 中的名字（并清掉旧三个 `dsh_trellis_sun_subagent_*` 名称残留）；工具门控名单 10 → 9。
- 更新 README/README_EN/FORK/CHANGELOG 与 `.trellis/spec`；新增/改单测；跑全量测试并记录工具 schema 前后字符数。
### Out of Scope
- 不向上游申请或修改 DSH 核心 / 官方 `dsh-tool-subagent`。
- 不做代码级角色路由强约束（仅提示引导；按 issue #13 记录已知限制）。
- 不改三个 auxiliary 槽默认值/设置 UI；不改项目级 Trellis 工具门控与 codebase-memory on-demand 的现有行为；不新增配置项。

## 验收标准
- [ ] 工具表中不再有 `dsh_trellis_sun_subagent`（以及旧三个角色工具名）；子代理唯一入口是原生 `subagent`。
- [ ] 三个 auxiliary-model 槽仍可在插件设置中配置，且提示注入能反映当前路由（主模型继承、辅助模型、固定 provider+model+effort）。
- [ ] 路由提示只注入 Trellis allowlist 命中的 agent；非 allowlist 与无 `subagents` 服务不注入；`auxiliaryModel` 缺失或 `slot.resolve` 失败回退“跟随主模型（省略路由参数）”。
- [ ] `feat` / `channel` / `work-types` 等技能与 README/EN/CHANGELOG/FORK 同步。
- [ ] 角色在工作流中的阶段、产物路径、blocking 门禁、fallback 行为经测试/真实任务验证无回归。
- [ ] 记录“角色模型路由由提示引导而非代码强约束”的已知限制；记录 `subagent` modelSelection 是 Host setting 的前提。
- [ ] 全量 `node --test` 通过；记录旧工具 schema（2,834 字符）与提示注入新增字符数的前后对比。

## 约束与风险
- 原生 `subagent` 的 `provider/model/reasoning_effort` 只在 Host 的 `subagentModelSelection` 开启时出现在工具参数中；当前 desktop profile 实测已暴露（并有 `list_subagent_models`）。需在 README 写清该前提。
- 纯提示无法阻止模型自行传其他 allowed route；按 issue #13 接受并记录已知限制，不向 DSH 上游申请 role/route resolver。
- 当前工作区基线（`2bfc52b`）已含 `trellis-tool-gate`、单一 `dsh_trellis_sun_subagent(role)`、`codebase-memory` on-demand，全量 482 pass；不要回退这些能力。
- 路由解析在 `system-prompt/assemble` 热路径；不得引入无界 fs/网络开销；解析失败不能抛错中断 assembly，取消信号按既有约定处理。

## 相关代码/文档
- `lib/subagent-models.js`（`SUBAGENT_ROLES` / `declareRoleSlots` / `resolveRoleAgentOptions` / `registerSubagentRoleTools`）
- `lib/index.js`（`system-prompt/assemble` 在 1846–1888 附近；角色槽声明处）
- `lib/trellis-tool-gate.js`（`TRELLIS_TOOL_NAMES`）
- `skills/dsh-trellis-sun-feat/SKILL.md`、`skills/dsh-trellis-sun-channel/SKILL.md`、`skills/_templates/work-types.md`
- `test/subagent-models.test.js`、`test/trellis-tool-gate.test.js`、`test/assemble.test.js`
- `.trellis/spec/trellis-workflow/task-engine/index.md`
- GitHub issue #13：https://github.com/SuperSun0331/dsh-trellis-sun/issues/13
