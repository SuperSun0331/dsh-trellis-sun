# Feature Design — DSH 0.3 宿主适配

status: approved
execution_lane: quick

## 目标与非目标
### 目标（Goals）
- 在 0.3 `AssembleContext` 上直接消费 `context.agent` / `context.session`，不再依赖异步上下文反推。
- 开发依赖、锁文件与 CI Node 版本对齐运行中的 DSH 0.3.0-rc.4 基线。

### 非目标（Non-goals）
- 不改变插件对外 peer 范围；不引入新依赖；不改客户端或任务引擎语义。

## 需求拆解与实现方案
### 涉及模块与边界
- `lib/index.js` 的 `system-prompt/assemble` handler：`context.agent` 优先，`ctx.agents.currentInitiator()` 回退；
  sessionId 取 `agent.session.id`（与现有行为一致），必要时 `context.session?.id` 兜底。
  （文本检索确认无跨包依赖；图服务未调用，按 `graph-queries.md` 降级为文本检索。）
- `test/assemble.test.js`：新增一个显式 `context.agent` 用例，让 `currentInitiator()` 返回 undefined，
  断言 spec/readonly section 仍注入。
- `package.json`：devDependencies 六个 DSH 包到 `0.3.0-rc.4`、cordis `4.2.1`、schemastery `3.20.1`；
  `engines.node` 改为 `^24.22.3 || >=26.13.1`（与 DSH 0.3 一致）。
- `pnpm-lock.yaml`：用 corepack pnpm 重新生成/更新。
- `.github/workflows/ci.yml` / `release.yml`：Node 版本从 22.x 改为 `24.22.3`。

### 核心数据流与逻辑拆解
```text
systemPrompt.assemble({ agent, session, signal })
  -> handler 取 context.agent ?? currentInitiator()
  -> 解析 cwd/root -> 原有 section 注入逻辑不变
```

### 契约变更
- 无外部接口/配置/存储变更；仅内部 adapter 优先读 0.3 显式字段。

### 关键技术选型与取舍
- 用 `context.agent ?? currentInitiator()` 而非硬切 `context.agent`，保留 0.2.2 兼容与旧测试；
- `engines.node` 采用 DSH 自身声明，避免插件声明低于宿主运行时要求。

## 验证计划
1. `node --test test/assemble.test.js` 通过（含新增用例）；`npm test` 全绿；
2. `corepack pnpm install --frozen-lockfile`（或 `--lockfile-only` 后再验证）无 lockfile 漂移报错；
3. 检查 workflows 中 Node 版本改为 24.22.3，`node --check` 改动 JS。

## 风险与回滚
- 风险：本地 Node 22 运行 0.3 devDeps 可能有 engines 警告；测试已实测可在 22 下通过。
  回滚：单个 git revert 还原依赖/代码/CI。
- 不改用户 profile，无运行时风险。

## 人审检查点
- [x] 需求拆解完整，实现方案清晰
- [x] 设计已获用户确认（用户“可以继续吧，然后一直做完”授权按审计清单完成 P1）
