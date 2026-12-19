# Feature PRD — DSH 0.3 宿主适配

## 背景
DSH 0.3.0-rc.4 在 `system-prompt/assemble` 的 `AssembleContext` 上显式提供 `agent` / `session`，
且要求 Node `^24.22.3 || >=26.13.1`、Cordis `~4.2.1`、Schemastery `~3.20.1`。本仓仍以 0.2.2-rc.5
devDependencies 和 Node 22 CI 开发，`system-prompt/assemble` 也仍只靠 `currentInitiator()` 反推 agent。

## 范围
### In Scope
- `system-prompt/assemble` 优先使用 `context.agent` / `context.session`，无显式上下文时保留旧回退。
- devDependencies 升级到 DSH `0.3.0-rc.4`、`@deepseek-ai/cordis` `4.2.1`、`@deepseek-ai/schemastery` `3.20.1`。
- 更新 `pnpm-lock.yaml`；`engines.node` 与 `.github/workflows/ci.yml` / `release.yml` 的 Node 对齐 DSH 0.3（`24.22.3` 为下限）。
- 补契约测试：显式 context.agent 在 `currentInitiator()` 不可用时仍注入 section；现有装配测试不回归。

### Out of Scope
- 上游新功能（skill provider、bind/unbind、父子任务）在后续独立任务处理。
- 不改运行中 profile 配置，不重启宿主。

## 验收标准
- [ ] `assemble.test.js` 新增 context.agent 用例；`npm test` 全绿（至少 426 条）。
- [ ] `package.json` devDependencies/engines 更新，`pnpm-lock.yaml` 与 package.json 一致。
- [ ] 工作流 YAML 的 Node 版本不再是 22.x，与 DSH 0.3 要求一致。

## 约束与风险
- 仅提高开发/CI 基线，不改运行时 peer 范围（仍 `>=0.2.2-rc.5 <0.4.0-0`，兼容旧宿主）。
- 本机 shell Node 为 22，只用于测试运行；CI 按 DSH 要求升级到 Node 24.22.3，测试代码不使用 Node 24 专有 API。

## 相关代码/文档
- `lib/index.js` `system-prompt/assemble`
- `test/assemble.test.js`
- `package.json`、`pnpm-lock.yaml`、`.github/workflows/ci.yml`、`.github/workflows/release.yml`
