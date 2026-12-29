# Issue Fix Note

## 改动摘要
- 新增 `lib/codebase-memory.js`：按 agent 的 `codebaseMemory` manager。为 allowlist 命中的 Trellis 会话在自身 scope 下用官方 `@deepseek-ai/dsh-scope` + `@deepseek-ai/dsh-mcp-client` 挂载以项目根为 `cwd` 的 stdio MCP 实例；通过 `agent.ctx.tools.restrict({ deny })` 遮蔽从 profile 全局继承的 `mcp__codebase_memory__*`（17 个已知名 + 注册表发现的同前缀工具）。离开项目、切换 `cwd`/项目、关闭 `enabled` 或 dispose 时拆除挂载并恢复掩码状态。
- `lib/index.js`：在 `apply` 注册 `agent/created`，每轮 `agent/pre-step` 做对账（覆盖已存在会话、cwd 变化和设置热更新）；运行时模块延迟加载且失败只告警，不阻塞会话。
- `lib/meta.js`：新增 volatile `codebaseMemory` 配置对象：`enabled`、`command`、`args`、`env`、`startupTimeoutMs`、`toolCallTimeoutMs`（默认 600000）。
- `package.json` / `pnpm-lock.yaml`：增加 optional peers + devDependencies `@deepseek-ai/dsh-mcp-client@0.4.0-rc.1`、`@deepseek-ai/dsh-scope@0.4.0-rc.1`；peers 从 9 条增至 11 条。
- 文档同步：`skills/_templates/graph-queries.md` 改为“插件按会话/项目根挂载，profile 不再全局挂载；`index_repository` 传 `repo_path` 建索引；非 Trellis 会话零图工具 + grep/glob/read 降级诊断”；README.md / README_EN.md / FORK.md / CHANGELOG.md 同步。
- 本机 profile（用户二次确认后）：备份 `cordis.patch.yml.bak-20261229-cbm-scope`；删除 `# >>> codebase-memory` 全局挂载块；为 `dsh-trellis-sun.config.codebaseMemory` 写入硬化环境变量（`C:\cbm-home\profile`）。
- 测试：新增 `test/codebase-memory.test.js` 7 条；更新 `test/settings-projection.test.js` 的 volatile 字段清单加入 `codebaseMemory`。

## 根因对应
- 直接根因：早期 profile 级全局挂载把图服务固定在一个 `cwd` 且让 17 个工具在所有会话可见；`dsh-trellis-sun` 未持有该集成生命周期。
- 根因修复：把 MCP 挂载/门控/拆除收进插件，按 `agent.session.header.cwd` 命中 allowlist 的结果决定挂载，使用 DSH 0.4 官方 scoped ctx、官方 MCP client 与官方 `restrict({ deny })`，非 Trellis 会话不启动 MCP。
- 次要发现：本机二进制直接使用默认 AppData 会命中 Windows DACL 拒绝（`secure CLI coordination could not be created`），因此插件配置需继续提供 `env` 重定向到 `C:\cbm-home\profile`（已写入 profile，并在文档说明）。

## 验证
- 单元/契约测试：`node --test test/codebase-memory.test.js` **7 pass / 0 fail**。
- 全量测试：`npm test`（Node 22）**479 pass / 0 fail / 0 skipped**；bundled Node `v24.22.3 --test` 同样 **479 pass / 0 fail / 0 skipped**；`git diff --check` 通过。
- 真实接缝实测（本机 DSH 0.4.0-rc.1 包 + 官方 `ToolsService` + `NativeToolRegistry` + 真实 `mcp-client` + 真实 `codebase-memory-mcp.exe 0.12.1`，隔离临时 git 项目）：
  - 全局挂载 17 个图工具时：`outside agent graph tools: 0`；`allowed agent graph tools: 17`；unscoped root 仍为 17。
  - 允许会话调用 `index_repository({repo_path: <临时项目根>, mode: 'fast'})` 后，`index_status` 为 `status: ready`，`root_path` 指向该临时项目；离开项目后该 agent 看到 0 个图工具；关闭 `enabled` 后恢复继承全局 17 个；清理后 `codebase-memory-mcp cli list_projects` 回到原来的 2 个项目。
  - 收尾输出 `INTEGRATION_OK`（临时脚本已删除，未入库）。
- 真实宿主验证：编辑 profile 移除全局行后，本会话的 MCP 资源列表先失去 codebase_memory（证明全局行已卸载），随后插件在自己的会话作用域重新挂载后 MCP 资源列表恢复 `codebase_memory`；本会话 `mcp__codebase_memory__list_projects` 可正常调用。
- `profile` YAML 经 `js-yaml` 解析成功：23 个 entries，`dsh-trellis-sun.config.codebaseMemory` 存在且 env 指向硬化 profile；仅剩的 `mcp-client` 行是 `halcon-reference`（未动）。

## 后续债务
- 本机保存了 profile 备份 `C:\SoftWare\DSH\config\profiles\desktop\cordis.patch.yml.bak-20261229-cbm-scope`，确认运行稳定后可删除。
- 新包的 optional peer 解析依赖宿主/插件管理器提供或安装这两个官方包；若发布到其他 profile 且两者不可解析，插件会告警并按降级处理（无图工具，grep/glob/read 路径仍可用），需要在发布渠道说明同时安装/随宿主提供版本 0.4.0-rc.1。
- 未做真实浏览器/桌面 UI 视觉冒烟；`codebaseMemory` 作为 volatile 对象在设置表单中的具体渲染样式（对象/JSON 编辑器）未人工检查，仅通过 `dsh-settings` 的 `volatileForm` / `isVolatilePath` 契约测试。
- 未把本次修复推送到 GitHub（本轮未请求远程推送）；issue #12 仍保持 open，待你确认是否提交并关闭。
