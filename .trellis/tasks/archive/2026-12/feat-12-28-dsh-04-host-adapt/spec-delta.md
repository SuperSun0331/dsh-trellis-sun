# Spec Delta

status: approved   # draft | approved（与 design.md 同一套批准标记，owner 批准后才进 impl）

> 本文件记录**本次改动本身对常驻 spec 的增量**：事前写好、随 design 一起评审、归档时机械合并。
> 它与 `dsh-trellis-sun-update-spec` 不是一回事——那里沉淀的是实施中复盘出的教训（事后判断），
> 这里是改动的契约增量（事前提案）。

## ADDED

### A1
- 目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`
- 章节定位：文件末尾，新增二级章节 `## DSH 0.4 兼容基线（feat-12-28-dsh-04-host-adapt 沉淀）`
- 新文本：
```text
## DSH 0.4 兼容基线（feat-12-28-dsh-04-host-adapt 沉淀）

- **版本声明与 devDependencies 同步**：`engines.dsh` 与六个 DSH peer 保持 `>=0.2.2-rc.5 <0.5.0-0`；devDependencies 对齐 DSH `0.4.0-rc.1`、Cordis `4.3.0`、Schemastery `3.21.0`。升级 DSH 时先对照官方 `docs/upgrade-guide` 命中插件使用面，再更新 `package.json` / `pnpm-lock.yaml`；不要用版本豁免冒充兼容。
- **0.3 → 0.4 已知无破坏的接触面**：`system-prompt/assemble` 仍以 `context.agent` / `context.session` 提供上下文；`agent/pre-step` 仍允许展开 `decision` 保留 `startsRequestSeries`；`ctx.tools.restrict({ deny })` 仍接受尚未注册的工具名；`ctx.skills.registerProvider` 仍用 `list` / `get`；客户端 `plugins.bundle.config` / `conversation.session.header.utilities` / `conversation.input.dock` / `conversation.view` slot 与 `uiWorkspace.pickDirectory` / `sidebarRight.openResource` 仍在。不要为追版本删除这些兼容分支。
- **0.4 新变化但不涉及本插件**：`agent/request-finish` 取代 `agent/request-error`、`ctx.agents.create` 取代 `ctx.agentLoop.create`、Workspace 环境 v3、辅助模型、`client-commands` / `input-trigger` 组合迁移、`@deepseek-ai/dsh-llm/types` 模块声明迁移（本包纯 JS，无 TS augmentation）。只有插件实际使用相关面时才迁移。
```
- 依据：本任务 AC1/AC3；官方指南核对结论见 `design.md`，实际代码接触面见 `FORK.md` 与 `lib/index.js` / `lib/client.js`。

## MODIFIED

无。

## REMOVED

无。

## 合并记录（由 `dsh-trellis-sun-finish-work` 归档时填写，实施者不要预填）

| 条目 | 结果 | 说明 |
|------|------|------|
| A1 | applied | 已把 `DSH 0.4 兼容基线（feat-12-28-dsh-04-host-adapt 沉淀）` 追加到 `.trellis/spec/trellis-workflow/task-engine/index.md` 末尾；旧锚点唯一、文本逐字合并。 |
