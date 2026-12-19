# Issue Fix Note — DSH 0.3 三项 P0

## 改动摘要

| 文件 | 改动 |
| --- | --- |
| `lib/index.js` | `applyReadonlyRestriction` 不再依赖 `ctx.tools.definitions()`：仅当旧宿主提供 `definitions()` 时才与可见工具求交；DSH 0.3（无 `definitions`，`restrict({ deny })` 接受任意名）直接下发 `restrictDenyFor()` 的 deny 列表。`agent/pre-step` 返回改为 `{ ...decision, kind: 'enter', messages: ... }`，保留 `startsRequestSeries` 等字段。同步更新授权注释。 |
| `lib/readonly.js` | `UNDECIDED_TRIM` 与 `PLANNING_TRIM` 加入 `apply_patch`，并更新注释。 |
| `lib/client.js` | 中英文 `enforceReadonlyPlanningHint` 同步列出 `write/edit/apply_patch`。 |
| `lib/meta.js` | `enforceReadonlyPlanning` 注释同步补 `apply_patch`。 |
| `.trellis/spec/trellis-workflow/task-engine/index.md` | 只读裁剪集合补 `apply_patch`；新增「0.3 移除 definitions / deny 任意名」「pre-step decision 必须展开」两条已知坑。 |
| `test/dsh-03-compat.test.js`（新增） | 3 条契约测试：0.3 形状 tools（无 `definitions`）仍调用 `restrict({ deny })` 且含全部 deny 工具；`apply_patch` 在三个只读相位 deny 集内、authorized 为 null；`agent/pre-step` 保留 `startsRequestSeries` 且仍注入面包屑。 |

未改：`lib/skills.js`、devDependencies、server 端 `system-prompt/assemble` 的 agent 解析（属 P1，留待下一任务）。

## 根因对应
- P0-1：`ctx.tools.definitions` 在 0.3 被移除，旧代码 `visible=[] → deny=[]` 静默跳过 `restrict`。修复方式同时兼容 0.2.2-rc.5（有 definitions 时仍求交）。
- P0-2：0.2.2-alpha.2 起 `apply_patch` 默认启用且等价于 `edit`，旧 deny 集漏项。
- P0-3：pre-step 监听器重写 decision 时丢弃非 `kind/messages` 字段，影响 `startsRequestSeries`。

## 验证
- **红灯（改动前）**：`node --test test/dsh-03-compat.test.js` → 3/3 fail
  （分别报 `restrict` 未被调用 / deny 不含 `apply_patch` / `startsRequestSeries` 为 `undefined`）。
- **绿灯（改动后）**：`node --test test/dsh-03-compat.test.js` → 3 pass / 0 fail。
- **仓库全量**：`npm test` → `# tests 425 / # pass 425 / # fail 0`。
- **换 DSH 0.3 依赖后复验**：在临时副本（devDependencies 换 `0.3.0-rc.4` / Cordis `4.2.1` /
  Schemastery `3.20.1`）拷贝改动后运行 `node --test` → `424 pass / 1 skipped / 0 fail`
  （1 skipped 是原仓库无 remote 环境下的既有 skip）。
- **语法检查**：`node --check` 对 5 个 JS 改动/新增文件均通过。
- **项目未配置 lint / typecheck**（`package.json` scripts 只有 `test`）；不做不存在的门禁。

## Diff 范围（任务基线）
- base = `7d7d4f5`（任务创建时 HEAD，工作区干净）；当前 HEAD 仍为 `7d7d4f5`，改动均在未提交工作区。
- `git status --porcelain`：
  - `M .trellis/spec/trellis-workflow/task-engine/index.md`
  - `M lib/client.js`
  - `M lib/index.js`
  - `M lib/meta.js`
  - `M lib/readonly.js`
  - `?? .trellis/tasks/issue-12-19-dsh-03-readonly-fixes/`（report/analysis/fix-note/task.json）
  - `?? docs/ref/dsh-0.3-upgrade-audit-2026-12-19.md`（上一轮审计报告，原本未跟踪，本次一并入库）
  - `?? test/dsh-03-compat.test.js`
- 图服务未调用，影响面按文本搜索确认：只涉及本包 `lib/index.js` / `lib/readonly.js` / 文案注释与契约测试，无跨包/依赖变更。

## 覆盖清单

| 文件 | 适用规则 | 结论 | 依据 |
| --- | --- | --- | --- |
| `lib/index.js` | task-engine 约定 4/已知坑（readonly/pre-step） | 通过 | 红灯测试 1/3 转绿；`node --check`；全量 425 pass |
| `lib/readonly.js` | task-engine 约定 4 | 通过 | 红灯测试 2 转绿；`node --check`；全量 425 pass |
| `lib/client.js` | web-ui 约定 2 文案同步（只改 hint 字符串） | 通过 | 中英文 hint 均含 apply_patch；`node --check`；全量 425 pass |
| `lib/meta.js` | 注释/配置说明 | 通过 | 注释与集合一致；`node --check` |
| `.trellis/spec/trellis-workflow/task-engine/index.md` | 任务引擎规范 | 通过 | 裁剪集合与两条已知坑落盘；与实现一致 |
| `test/dsh-03-compat.test.js` | 接缝测试要求 | 通过 | 3 条直接驱动 `agent/pre-step` waterfall 与 0.3 形状 tools；先红后绿 |
| `docs/ref/dsh-0.3-upgrade-audit-2026-12-19.md` | 无（调研报告） | 无适用规范 | 上一轮审计交付，未改内容 |
| `.trellis/tasks/issue-12-19-dsh-03-readonly-fixes/*` | 无（流程产物） | 无适用规范 | report / analysis / fix-note / task.json 记录完整 |

## 文档小审（S1–S4）
- S1 引用可落地：`lib/index.js`、`lib/readonly.js`、`test/dsh-03-compat.test.js` 路径与行号可核对。
- S2 无占位/空洞：改动摘要与验证均有具体命令与结果。
- S3 验收可测：三条根因各有对应失败断言，红灯→绿灯可复现。
- S4 文内自洽：与 `analysis.md` / `report.md` 的 P0 编号一致；P1 明确标为未做。

## 后续债务
- P1-1：`system-prompt/assemble` 优先使用 `context.agent` / `context.session`。
- P1-2：devDependencies 0.3.0-rc.4 / Cordis 4.2.1 / Schemastery 3.20.1 + CI Node 版本对齐。
- P1-3/P1-4：上游内置 skill provider、task bind/unbind、父子任务合并。
- `docs/ref/dsh-0.3-upgrade-audit-2026-12-19.md` 中 P0-1/P0-2/P0-3 的“未修复”叙述是审计当时状态；
  本任务已修复，后续若继续编辑审计报告可更新状态标注。
