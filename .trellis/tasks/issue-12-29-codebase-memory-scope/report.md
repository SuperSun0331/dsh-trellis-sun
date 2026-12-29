# Issue Report

## 现象
- DSH 0.4.0-rc.1 桌面 profile 中，`codebase-memory-mcp` 以 `@deepseek-ai/dsh-mcp-client` 的 **profile 级全局** 行挂载（`id: codebase-memory-mcp`、`serverName: codebase_memory`、`cwd: C:/Code/projects/dsh-trellis-sun`）。`dsh-trellis-sun` 的 package / cordis.patch.yml / lib 中没有任何 MCP 挂载或门控逻辑（全仓仅 `skills/_templates/graph-queries.md` 提到 `mcp__`）。
- 所有会话（含没有 `.trellis`、不在 allowlist 中的项目）都暴露 17 个 `mcp__codebase_memory__*` 工具（本宿主 `Tool.listTools` 实测 17 个：index_repository、search_graph、query_graph、trace_path、get_code_snippet、get_file_outline、get_graph_schema、compare_graphs、get_architecture、search_code、list_projects、delete_project、index_status、check_index_coverage、detect_changes、manage_adr、ingest_traces）。
- MCP server 的 `cwd` 固定为 `dsh-trellis-sun` 仓库，自动监视/索引只有该仓库；有 `.trellis` 且在 allowlist 中的 `C:/Code/DSH` 调用 `index_status`/`search_code` 返回 `project not found or not indexed`，图查询不可用。

## 复现步骤
1. 查看桌面 profile 的 `C:\SoftWare\DSH\config\profiles\desktop\cordis.patch.yml`：存在 `- insert: - id: codebase-memory-mcp name: '@deepseek-ai/dsh-mcp-client'`，config 含 `serverName: codebase_memory`、`cwd: 'C:/Code/projects/dsh-trellis-sun'`。
2. 在本会话观察 `Tool.listTools`：17 个 `mcp__codebase_memory__*` 工具，不区分项目。
3. 调 `mcp__codebase_memory__list_projects`：仅返回 `C-Code-projects-dsh-trellis-sun` 与 `C-Code-QC-Trio-.worktree-infer-train-1.0` 两个项目（后者为手工建立）。
4. 对 `C:/Code/DSH`（`Test-Path C:/Code/DSH/.trellis` = True，profile allowlist 第 249 行登记）调用 `index_status`：`{"error":"project not found or not indexed", ... "count":2}`。
5. 独立探针（`%TEMP%\cbm-cwd-probe.cjs` / `cbm-cwd-probe2.cjs`）：把 codebase-memory-mcp 0.12.1 以 `cwd=<新建临时 git 仓库>` 启动并完成 MCP initialize，3–10 秒后 `index_status` 仍报未索引（说明仅换 cwd 不会自动建索引）；在隔离 profile 中把 `auto_index` 设为 `true` 后同一探针约 2 秒内出现 `status: ready`（`C-Code-...` 索引，5 nodes）。

## 期望 vs 实际
- 期望：只有 `.trellis` 项目 / Trellis allowlist 中的会话按当前 workspace 获得 codebase-memory 图查询工具，并由该 workspace 自己的索引服务；非 Trellis 项目不暴露这些工具；未索引时给出可操作诊断或自动建索引；失败时按 `graph-queries.md` 退回 grep / glob / read。
- 实际：MCP 全局挂载、17 个工具对所有会话可见；唯一被自动监视的目录是 `dsh-trellis-sun`；其他 Trellis 项目没有索引；插件没有门控、没有按 workspace 绑定、没有诊断。

## 影响范围
- 所有 DSH 会话（工具 schema 开销：issue #12 记录 17 个工具约 18,666 字符 schema，粗估 ~4.7k token/请求；本机其他插件同样受全局工具面影响）。
- 所有在 allowlist 中但并非 `dsh-trellis-sun` 的 Trellis 项目（图查询不可用；`before-dev` / `design` / `check` 的图查询降级）。
- 与 `dsh-trellis-sun` 的"自包含插件"定位不符：图查询是可选外部依赖，但启用逻辑落在 profile 手写配置里，不在插件生命周期内。

## 证据
- GitHub issue #12（`dsh-plugin-agent[bot]`，2026-12-29，label bug）：标题、复现环境与期望行为（`https://github.com/SuperSun0331/dsh-trellis-sun/issues/12`）。
- 本任务只读实测（2026-12-29）：`mcp__codebase_memory__list_projects` 输出 2 个项目；`Tool.listTools` 计数 17 个 `mcp__codebase_memory__*`；`codebase-memory-mcp 0.12.1 cli index_status --project C:/Code/DSH` → `project not found or not indexed`；profile MCP 行（见复现步骤 1）；`Select-String` 显示本仓 lib/skills 只有 `skills/_templates/graph-queries.md` 提及 `mcp__`。
- profile 注释自证（`cordis.patch.yml` MCP 行上方）：`cwd` 决定"哪个项目被自动监视"；`cwd 指向别处 ⇒ watched:false / not_session_project`。
- `cbm config list`（隔离前读 cbm-home profile）：`auto_index = false`、`auto_watch = true`、`watcher_enabled = true`；隔离 profile 探针确认 `auto_index=true` 时 cwd 项目会在 ~2s 内自动 `ready`。
