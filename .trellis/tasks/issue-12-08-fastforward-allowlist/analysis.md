# Analysis

## 剖析结论（本任务按「根因一眼确定」通道，压缩分析）

**根因（单点）**：执行模式的允许取值被写成**全局**硬编码集合 `['quick','standard']`，且该集合在两个校验点各写了一份：

| 位置 | 作用 | 缺陷形态 |
|---|---|---|
| `lib/task.js` `validateCreateArgs` | 创建期的模式校验 | 只认 quick/standard ⇒ `refactor` 不能以 fastforward 创建 |
| `lib/task.js` `validateUpdateArgs` | 更新期的模式校验 | 同上 ⇒ 已存在的任务也无法改成 fastforward |

**为什么这是「建模错误」而非「漏了一个值」**：`fastforward` 是 `refactor` 轨道的专属模式，语义上只在
「行为等价重构」场景成立；把它塞进全局白名单等于承认「任何轨道都能用任何模式」，与
`skills/_templates/work-types.md` 的轨道定义冲突。反过来，若当时直接把 `fastforward` 加进全局集合，
`feat` 轨道就会获得一个语义不成立的模式——所以正确的修法是**按轨道分表**，而不是补一个字符串。

## 影响面

- 仅影响模式校验；不涉及相位、授权、产物白名单或归档逻辑。
- 受影响入口：`dsh_trellis_sun_task_create`、`dsh_trellis_sun_task_update`（唯一调用方 `lib.execute`）。
- 无数据迁移：既有任务的 `work.mode` 无需改写（读取路径本来就不校验取值）。

## 与另一任务的关系

本缺陷在 `feat-12-08-deadline-mode`（新增第 4 种模式 `deadline`）的实现过程中被**同一处改造**修好：
该 feat 必须把全局白名单换成「轨道 → 模式集合」表才能加入 deadline，于是 fastforward 顺带可用。
因此本任务**不另写实现**，只留复盘与验证证据，见 `fix-note.md`。

## 未采纳的方案

| 方案 | 未采纳原因 |
|---|---|
| 把 `fastforward` 加入全局白名单 | 让 `feat`/`issue` 也能选到一个语义不成立的模式，属「用放宽面换绿灯」 |
| 只在 `validateCreateArgs` 查表、更新路径沿用旧集合 | 会留下「能创建不能改」的不对称，且两处判断继续各写一份 |
| 在 `validateUpdateArgs` 内查轨道表 | 该函数是纯形态校验、读不到 `task.json`，拿不到轨道；强行读盘会破坏它的可测性 |
