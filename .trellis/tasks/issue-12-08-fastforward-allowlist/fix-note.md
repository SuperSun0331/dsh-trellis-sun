# Fix Note

## 结论（先说重点）

本缺陷**已由 `feat-12-08-deadline-mode` 一并修复**，本任务无需再改代码。
修复随该 feat 的三个提交落库：`b5a96d3`（主体）、`3214da7`、`34c2d79`；
feat 任务已归档至 `.trellis/tasks/archive/2026-12/feat-12-08-deadline-mode/`。

## 缺陷事实

- **现象**：`refactor` 轨道的 `mode=fastforward` 无法设置。文档（`skills/_templates/work-types.md`、
  `skills/dsh-trellis-sun-refactor/SKILL.md`）与模板（`refactor/refactor-design.md`）都写着它，
  但 `dsh_trellis_sun_task_create` / `dsh_trellis_sun_task_update` 直接返回
  「mode 必须是 quick | standard（当前：fastforward）」。
- **根因**：模式白名单被硬编码成**全局**集合 `['quick','standard']`，出现在两处
  ——创建路径的 `validateCreateArgs` 与更新路径的 `validateUpdateArgs`。
  「全局集合」这个建模本身就是错的：任一轨道的专属模式，都会被其余轨道的校验判为非法。
- **为什么长期没被发现**：`refactor` 的 fastforward 只有文档级声明，没有任何测试断言它可创建，
  于是「文档写了 / 代码不让」的落差可以长期共存而不报错。

## 修复方式（在 feat 中完成）

1. `lib/task.js` 新增单表 `MODE_BY_TRACK` + `modesFor(workType)` + `modeError(workType, mode)`：
   `feat`/`issue` = `quick | standard | deadline`；`refactor` = `standard | fastforward | deadline`。
2. **按轨道判定落在能读到 task.json 的那一层**：创建路径 `validateCreateArgs` 直接查表；
   更新路径的 `validateUpdateArgs` 是纯形态校验（读不到 task.json），只校验并集 `ALL_MODES`，
   真正的按轨道复核在 `updateTaskRecord` 读盘之后。
3. 错误文案由同一张表生成并注明轨道，杜绝「两处各写一份判断」。

## 验证证据

- 新增用例（`test/task-mode.test.js`）直接断言本缺陷的消失：
  - `validateCreateArgs({ workType: 'refactor', mode: 'fastforward' }).ok === true`（修复前必然 false）；
  - 反向断言 `validateCreateArgs({ workType: 'feat', mode: 'fastforward' }).ok === false`（不越轨道）；
  - 全矩阵用例遍历三轨道 × 四个模式取值，逐格断言合法性与错误文案中的轨道名；
  - `updateTaskRecord` 侧断言 `refactor + quick` 被拒、`refactor + fastforward` 放行。
- `node --test test/task-mode.test.js` → 15/15 通过。
- `node --test` 全量 → 378 项 / 376 通过；2 个失败为 `test/install.test.js` 的
  `--reseed CLI path` 与 `--project with no value`，已在 `git stash` 的干净树上复现同样失败
  （改动前既有，与本缺陷无关）。
- 文档同步：`skills/_templates/work-types.md` 的模式表、`refactor` 与 `start` 的 SKILL 参数表、
  `README.md` / `README_EN.md` 的执行模式表，均已与实现一致。

## 流程图/时序（无需）

纯校验逻辑替换，无跨进程时序变化，无数据迁移。

## 遗留与不做的部分

- 不新增「按轨道校验」的第三处实现：任何后续模式扩展只改 `MODE_BY_TRACK` 一处表。
- 项目级模板副本（`.trellis/templates/work-types.md`）与打包副本已手工同步；
  `.agents/skills/` 下的旧副本受 `lib/skills.js` 的版本门控保护，只有包版本 bump 时才会自愈覆盖
  ——这是既有机制，不在本缺陷范围内。
- 未处理新增的一处 **nit**：已完成任务显式传 `stage` 仍可改写展示用 stage（改动前既有行为、
  与模式无关），已在 feat 的 `review.md` 第三轮记为「不改」。
