# Issue Analysis

status: confirmed

## 最小复现命令（Feedback Loop）
- 单命令调用（几秒内稳定运行）：`node --test test/codebase-memory.test.js`
- 跑红证据（Red Run 输出摘要，严禁盲改代码）：实现前运行该命令 → `ERR_MODULE_NOT_FOUND`（`lib/codebase-memory.js` 尚不存在），7 条回归用例 0 pass / 1 fail；未改业务代码前已拿到红灯。
- 真实接缝复现（实现后、修前行为对照）：官方 `ToolsService` + `NativeToolRegistry` + `@deepseek-ai/dsh-mcp-client` 0.4.0-rc.1 组合里，profile 全局挂载 17 个 `mcp__codebase_memory__*`；`mcp__codebase_memory__list_projects` 仅列出 `dsh-trellis-sun` 与手工 `QC-Trio` 两项，`C:/Code/DSH` 的 `index_status` 报 `project not found or not indexed`。

## 可证伪假说矩阵
1. **假说 1（profile 级全局挂载是唯一来源）**：如果把 `codebase-memory-mcp` 从 profile 的 `cordis.patch.yml` 移除，那么非 Trellis 会话的 `mcp__codebase_memory__*` 工具应全部消失；如果仍有插件在全局挂载，则工具仍在。**验证**：移除后系统 MCP 资源列表不再包含 codebase_memory（后由插件按会话重新挂载才恢复）。
2. **假说 2（`cwd` 固定导致单项目监视）**：如果同一 server 二进制以 `cwd=<当前项目根>` 启动，那么 `index_repository({repo_path})` 后该项目应 `status: ready`；若 `cwd` 仍指向 `dsh-trellis-sun`，则临时项目仍不可索引。**验证**：真实 mcp-client 探针下 `cwd=临时 git 仓库` 时 `index_repository` 返回该项目名，`index_status` 为 `status: ready`、`root_path` 指向临时仓库。
3. **假说 3（工具面需要按作用域门控，而非禁止 server）**：如果 `agent.ctx.tools.restrict({ deny })` 在 agent 作用域生效且 allowlist agent 在自身作用域挂载 MCP，那么未命中的 agent 应看到 0 个图工具、命中的 agent 看到 17 个图工具且全局 unscoped 视图仍为 17。**验证**：真实 harness 输出 `global=17 / outside=0 / allowed=17`。
4. **假说 4（DSH 0.4 是否原生按 agent 挂载）**：检查 `dsh-mcp-client` 0.4.0-rc.1 源码，`McpClientHost.mount` 只挂在 host 的 ownerContext 下（全局），不会随 agent 作用域变化；必须由管理插件在 agent 作用域下调用官方 `@deepseek-ai/dsh-scope` 的 `createScope(agent.ctx, agent)` 并在该 scope 挂载。**验证**：`dsh-cua` 与 `dsh-mcp-client/tool-loading` 均使用 `createScope(ctx, agent)` 做 per-agent 注册；真实 harness 验证工具可见性。

## 根因与数据流分析
- 错误触发源头：早期接入评审（2026-11-26）把 `@deepseek-ai/dsh-mcp-client` 行手写进桌面 profile，`serverName: codebase_memory`、`cwd: C:/Code/projects/dsh-trellis-sun`；`dsh-trellis-sun` 的 package / `cordis.patch.yml` / `lib` 没有任何 MCP 挂载、按项目选择或工具门控代码，仅 `skills/_templates/graph-queries.md` 提到 `mcp__`。
- 底层失效机制：profile 级 MCP 实例挂在宿主根上下文，生命周期与 `cwd` 在宿主启动时固定；工具通过 `ctx.tools` 的全局层暴露给所有 agent。Trellis 插件没有参与生命周期，也没有按 `agent.session.header.cwd` 解析 allowlist 后做挂载/遮蔽；因此图工具是"全局常量"，不是"按会话能力"。

## 架构与测试审视
- 旧测试没有覆盖 codebase-memory（全仓只有技能文档提到 `mcp__`），因此没有把坏设计焊死，但也没有接缝保护；本次新增 `test/codebase-memory.test.js` 直接在外部接缝断言：配置构造、已知+发现工具集合、真实 scope 挂载/拆除、非 Trellis 遮蔽、schema 默认值。
- 修复不是只改 profile：把归属收进 `dsh-trellis-sun` 的生命周期（`agent/created` + 每轮 `agent/pre-step` 对账），用官方 `createScope` + 官方 MCP client；profile 只保留插件设置值。这样新会话、切换项目、关闭开关、dispose 都有明确状态迁移。

## 修复方向
- 新增 `lib/codebase-memory.js`：`codebaseMemoryClientConfig`、`graphDenyNames`、`createCodebaseMemoryManager`（按 agent 维护 mask + MCP scope；延迟加载官方两包；运行时异常只告警不阻塞会话）。
- `lib/index.js` 接入 manager，挂 `agent/created` 与 `agent/pre-step`；`lib/meta.js` 新增 volatile `codebaseMemory` 配置对象（`enabled`/`command`/`args`/`env`/`startupTimeoutMs`/`toolCallTimeoutMs`）。
- `package.json` + `pnpm-lock.yaml` 增加 `@deepseek-ai/dsh-mcp-client`、`@deepseek-ai/dsh-scope` 两个 optional peers/devDeps（0.4.0-rc.1）。
- `skills/_templates/graph-queries.md`、README/README_EN/FORK/CHANGELOG 同步“按会话挂载 + 遮蔽继承全局工具 + `repo_path` 建索引 + 降级诊断”口径。
- 本机 profile（经用户确认）：移除全局 `codebase-memory-mcp` 行，`dsh-trellis-sun.config.codebaseMemory` 写入 command/env（指向 `C:\cbm-home\profile`）。

## 回归风险与不变量检查
- 其他会话（包括无 `.trellis` 的非 Trellis 项目）不得看到任何 `mcp__codebase_memory__*`；旧全局行存在时也必须遮蔽。
- allowlist 会话看到的图工具只能来自自己项目根挂载的实例；`serverName` 在同一 agent scope 内不允许重复，跨 agent 允许同名命名空间（`dsh-mcp-client` 按 scope 预留 serverName）。
- 关闭 `codebaseMemory.enabled` 必须撤销 mask 并拆除挂载；插件/agent dispose 不得遗留进程或掩码。
- 找不到官方两包或 MCP 起不来时按降级处理（告警 + 无图工具），不得阻塞插件挂载或其他会话。
- `test/dsh-03-compat.test.js` 仍要求只读保护在无图工具的注册表上只调一次 `restrict`；实现用 `hasInheritedGraphTools()` 避免空掩码调用，全量 479 测试通过。

## 是否可跳过本文件
- 根因一眼确定时（仅限明显拼写错误或漏传参数）可跳过 analyze，直接 fix；在此说明理由：
