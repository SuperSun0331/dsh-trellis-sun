# Spec Delta — v1.3.0 发布与副本重播

## 结论

**无增量。**

## 理由

本次改动只涉及三处，均不改变常驻规范（`.trellis/spec/trellis-workflow/{task-engine,web-ui}`）描述的契约：

1. `package.json` 版本号 1.2.0 → 1.3.0：版本值是发布事实，规范文本未对"具体版本号"作约定；
2. `CHANGELOG.md` 新增条目：遵循文件内既有模板，不引入新格式约定；
3. 各项目 `.agents/skills/**` 副本重播：属于既有机制的常规使用，本次**不改代码**。

## 更正（审查 R7）

早稿称「版本判定在 task-engine 规范已有描述」，**不成立**：`.trellis/spec/trellis-workflow/task-engine/index.md`
只写了「废弃模板自动修剪」（约定 6，`index.md:83-86`），**没有**描述 `.trellis-version` 判定；
该行为的唯一说明在 `lib/skills.js:151-158` 的注释与 README「升级或改动了技能之后」一节。

## 待观察（不构成本次 delta）

1. `ensureProjectSkills` 在"技能文本变了但版本没抬"时静默跳过，是本次事故的根因。是否改成内容哈希比对
   或增加启动期轻量校验，属于代码变更，需独立任务与设计。
2. 宿主在**导入期**缓存 `PACKAGE_VERSION`（`lib/skills.js:23-34`），导致旧宿主会把 marker 回写成旧版本
   （本次实测：审查会话把本仓库 marker 从 1.3.0 改回 1.2.0）。这同样是代码层问题，属下一次机制的候选。
3. 若上述两条最终定稿为规范（例如"播种必须有版本或内容断言""marker 只能由与包同版本的进程写入"），
   应在那个任务里写入 task-engine 规范，而不是在本任务补写。
4. `matchAllowlist`（`lib/resolve.js:59-73`）**按列表顺序取首个前缀命中**，导致工作树内嵌套根
   （`<worktree>/app`、`<worktree>/Collection`）既不进 allowlist、也不会被自动播种。补条目只是顺序敏感的
   缓解；根治是最长前缀匹配。属代码层问题，未在本任务改动，记为下一次机制的候选。
