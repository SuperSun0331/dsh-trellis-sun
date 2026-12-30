# Feature Code Review

status: passed
snapshot: f172dc1653550db5d8729bcf568026ffe5cc71c6
base: 2bfc52b5d95e0c997df3fb9c7cecc1c6ee53dc21
round: 2   # round 1 = 1d6f804 (通过 blocking 0, 3 条非阻断), round 2 = f172dc1 复核

## Diff 范围

- 快照：`f172dc1653550db5d8729bcf568026ffe5cc71c6`
- base：`2bfc52b5d95e0c997df3fb9c7cecc1c6ee53dc21`
- 改动文件（`git diff --name-only 2bfc52b..HEAD` 的 13 个文件；任务产物为未跟踪目录 `.trellis/tasks/feat-12-30-subagent-native-role-routing/`）：
  - CHANGELOG.md
  - FORK.md
  - README.md
  - README_EN.md
  - lib/index.js
  - lib/subagent-models.js
  - lib/trellis-tool-gate.js
  - skills/_templates/work-types.md
  - skills/dsh-trellis-sun-channel/SKILL.md
  - skills/dsh-trellis-sun-feat/SKILL.md
  - test/codebase-memory.test.js
  - test/subagent-models.test.js
  - test/trellis-tool-gate.test.js

## 覆盖清单（改动集里每个文件都要有结论）

| 文件 | 结论 | 依据 |
|------|------|------|
| lib/subagent-models.js | 通过 | 删除 createSubagentTool/registerSubagentRoleTools/SUBAGENT_TOOL_NAME；新增 `SUBAGENT_ROLE_ROUTING_SECTION`/960、`buildSubagentRoleRoutingPrompt`、`appendSubagentRoleRoutingSection`；`node --test test/subagent-models.test.js` 10 pass |
| lib/index.js | 通过 | `system-prompt/assemble` 在 `if (!root) return assembled` 之后且 `ctx.get('subagents') !== undefined && !== null` 时才注入；mount 级 test 覆盖 allowlist 有、非 allowlist 无、无 subagents 无 |
| lib/trellis-tool-gate.js | 通过 | `TRELLIS_TOOL_NAMES.length === 9` 且不含 `dsh_trellis_sun_subagent`（node 实测 `9 false`）；trellis-tool-gate.test 23-24 pass |
| skills/dsh-trellis-sun-feat/SKILL.md | 通过 | 7 处旧工具名全部改为官方 `subagent` + 当前角色路由传参；`dsh_trellis_sun_subagent` 0 命中 |
| skills/dsh-trellis-sun-channel/SKILL.md | 通过 | 同上，旧名 0 命中 |
| skills/_templates/work-types.md | 通过 | 角色表 4 行与派发协议改为官方 `subagent` + 角色路由；旧名 0 命中 |
| README.md | 通过 | 第 40 行更新为提示注入 + `subagentModelSelection` 前置，第 284 行改为无自定义工具说明；`trellis:subagent-roles` 存在 |
| README_EN.md | 通过 | 对应英文段落同步（含 `subagentModelSelection` Prerequisite） |
| FORK.md | 通过 | 子代理角色模型段改为 2026-12-30 提示注入版；保留仓库身份链接 |
| CHANGELOG.md | 通过 | 顶部新增 GitHub #13 中文/英文条目（含 482 pass 数字）；历史旧条目保留 |
| test/subagent-models.test.js | 通过 | 10 tests pass：路由提示生成/固定路由/失败回退/动态偏好/取消/append/assemble 注入边界/槽声明与元数据/skills+README 契约 |
| test/trellis-tool-gate.test.js | 通过 | 3 tests pass：`TRELLIS_TOOL_NAMES` 9 项、无旧名 |
| test/codebase-memory.test.js | 通过 | trellis mask deny length 10→9 期望修正；全量 482 pass |

## 发现

| 编号 | 级别 | 问题 | 文件:行号 | 引用原文 | 证据（命令/输出） | 状态 |
|------|------|------|-----------|----------|------------------|------|
| R1 | P2 | README 未记录 `subagentModelSelection` Host 前置，PRD 验收未闭合 | README.md:40 / README_EN.md:40 | 「路由由提示引导而非代码强约束；`subagent_fork` 不支持模型选择。」 | 首轮 `Select-String README*.md -Pattern subagentModelSelection` → 0；f172dc1 后 2 命中（README.md:40、README_EN.md:40） | fixed |
| R2 | P3 | 文档把 allowlist 注入回归锚点指到无相关断言的 `test/assemble.test.js` | design.md:50 / spec-delta.md:35 | 「`node --test test/assemble.test.js test/trellis-tool-gate.test.js`」 | 首轮 `Select-String test/assemble.test.js -Pattern subagent` → 0；f172dc1 后改为 `test/subagent-models.test.js` | fixed |
| R3 | P3 | 三个 auxiliary-model 槽的 `defaultModel/defaultEffort/settingsNs/label` 元数据断言被删，新测试只剩键名/函数存在 | test/subagent-models.test.js:221 | 「assert.equal(task.defaultModel, 'primary'); …」 | 首轮旧版 2bfc52b:179-187 的断言缺失；f172dc1 新增 test 第 221-238 行，定向 10 pass（原 9） | fixed |

- 证据三要素（文件:行号 + 引用原文 + 复现命令/输出）缺一不可；证据不足的结论写「疑似 / 未验证」，**不许把猜测写成发现**。
- round 2 复核：blocking 0；F1/F2/F3 均 fixed；无新增 blocking 发现。

## 验证证据

- `dsh-trellis-sun-check`：通过（检查矩阵：`package.json` 无 type-check/lint script，仅 `test: node --test`；`npm test` 482 tests / 482 pass / 0 fail / 0 skipped；`git diff --check` exit 0；`node --input-type=module -e "import {TRELLIS_TOOL_NAMES} from './lib/trellis-tool-gate.js'; console.log(TRELLIS_TOOL_NAMES.length, ...)"` → `9 false`；README/EN `subagentModelSelection` 2 命中）
- 项目质量门（`skills`/`README`/测试按 `.trellis/spec/trellis-workflow/task-engine/index.md`）：通过；无类型/编译门（纯 JS 项目）
- PRD 验收：AC1 工具表无旧工具（9 项/无旧名/无注册）、AC2 三槽与路由（metadata 10 tests）、AC3 注入边界与回退（mount 级 test）、AC4 技能 README 同步（grep+契约测试）、AC5 工作流契约（技能文内保留）、AC6 已知限制与前置（README/CHANGELOG）、AC7 全量 482 pass
- 实测 schema：旧 `dsh_trellis_sun_subagent` definition `name+description+parameters` JSON **2,886 字符**（issue 记 2,834，同量级；完整 definition JSON 3,256）；新 prompt 全继承 **693 字符** / 固定路由 **726 字符**，净减约 **2,160 字符**

## 文档审查（小审 S1–S4）

| 文档 | S1 引用能落地 | S2 无占位与空洞 | S3 验收可测 | S4 文内自洽 | 结论 |
|------|---------------|-----------------|-------------|-------------|------|
| `prd.md` | 通过（修后） | 通过 | 通过 | 通过（修后） | 通过 |
| `design.md` | 通过（修后） | 通过 | 通过 | 通过 | 通过 |
| `spec-delta.md` | 通过（修后） | 通过 | 通过 | 通过 | 通过 |

| 编号 | 维度 | 级别 | 问题 | 位置 | 引用原文 | 处理 |
|------|------|------|------|------|----------|------|
| DR1 | S1 | P1 | 回归锚点指向无断言的 test/assemble.test.js | `design.md:50`、`spec-delta.md:35` | 「`test/assemble.test.js`」 | fixed（f172dc1 改为 `test/subagent-models.test.js`，并去重 spec-delta 重复） |
| DR2 | S4 | P2 | PRD 要求 README 记录 `subagentModelSelection` 前置未落 | `prd.md:24` / `README.md:40` | 「记录 `subagent` modelSelection 是 Host setting 的前提」 | fixed（f172dc1 README/EN 已补） |

- 首轮 S1 命中 2 处（同 DR1），S4 命中 1 处（同 DR2）；均已在 f172dc1 修复。S2 无占位（扫 TBD/TODO/待补 无命中）；S3 逐条可测；无未处理 S1/S2/S3 命中 → review passed。

## 结论

- [x] 通过（含 `dsh-trellis-sun-check` 与任务要求的验证）
- [ ] 需修复后重审
- 历轮状态（编号稳定，保留 open / fixed / wontfix）：R1 fixed、R2 fixed、R3 fixed；round 1 (1d6f804) passed blocking 0，round 2 (f172dc1) 复核 blocking 0。
