# PRD — 适配 DSH 0.4.0-rc.1 并保留 0.3.x 兼容

## 背景

- 目标宿主为 npm `latest` 的 `@deepseek-ai/dsh@0.4.0-rc.1`（2026-12-28 核对）；当前桌面运行宿主仍是 `0.3.0-rc.5`。
- 本仓库 `package.json` 的 `engines.dsh` 与六个 DSH peer 仍写 `<0.4.0-0`，会被 0.4 的兼容门禁拒绝；`devDependencies` 还停在 DSH `0.3.0-rc.4` / Cordis `4.2.1` / Schemastery `3.20.1`，无法代表 0.4 的真实契约。
- 本次只更新宿主兼容面；后续工作流/信息呈现的适配不在本轮范围。

## 范围

### In Scope

- 更新 `package.json` 的 `engines.dsh`、六个 DSH peer 范围、`devDependencies`，并同步 `pnpm-lock.yaml`。
- 对照官方 0.4 升级指南（`v0.3.0-rc.4`、`v0.4.0-alpha.1/.2/.3`）与真实 0.4 包源码，核对本插件实际使用的宿主/客户端 API，必要时做最小修复。
- 增加针对 0.4 版本声明与真实包导出的回归测试，确保现有 446 个用例继续在 0.4 依赖上通过。
- 同步 README（中/英）、FORK 与 CHANGELOG 中的兼容目标版本与证据；通过 spec-delta 沉淀 DSH 0.4 兼容基线。

### Out of Scope

- 不升级/重启本机桌面 DSH（仍为 `0.3.0-rc.5`），不改 profile/宿主配置，不执行版本豁免、发版、tag 或 push。
- 不改工作流、任务引擎语义、工具名/参数、看板/技能/文案与信息呈现；不引入 0.4 的新能力（Workspace 环境 v3、辅助模型等）。
- 不因 0.4 的纯类型迁移或与本插件无关的客户端组合迁移改代码。

## 验收标准

- [ ] AC1：`engines.dsh` 与六个 DSH peer 均接受 `0.4.0-rc.1` 与 `0.3.0-rc.5`，继续接受 `0.2.2-rc.5`，上界为 `<0.5.0-0`；devDependencies 对齐 DSH `0.4.0-rc.1`、Cordis `4.3.0`、Schemastery `3.21.0`。
- [ ] AC2：`pnpm-lock.yaml` 与 `package.json` 一致，冻结锁文件安装通过。
- [ ] AC3：官方 0.4 升级指南中每个可能命中本插件的条目都有“已核对、无影响”或“已修复”的明确结论；真实 0.4 包的 `defineTool`、`createUserMessage`、`Context` 等契约探针通过。
- [ ] AC4：`npm test` 全绿（0 fail / 0 skipped 掩盖失败），且现有 0.3 形状的只读掩码与 pre-step 兼容用例仍通过。
- [ ] AC5：只改预期文件；README/FORK/CHANGELOG 与实际版本一致，不夹带功能或信息适配。

## 约束与风险

- npm 最新版是预发布版；本机宿主未升级，因此只能验证包级契约与测试，不能声称已在真实 0.4 桌面进程冒烟。后续需要在 0.4 实验场做一次加载/工具/UI 烟测。
- 0.4 的客户端 slot 与服务不在本包 devDependencies 内；判定基于 npm 0.4.0-rc.1 实际发布包源码/类型，测试仍是 stub 级，不能替代浏览器验证。
- 放宽版本上界时保留旧版本兼容分支；若更新 Schemastery 导致设置投影/volatile 行为回归，需在本轮解决而不是绕过测试。

## 相关代码/文档

- `package.json`、`pnpm-lock.yaml`、`README.md`、`README_EN.md`、`FORK.md`、`CHANGELOG.md`
- 新增 `test/dsh-04-compat.test.js`（名称可随实现微调）
- 现有兼容代码：`lib/index.js` 的 `applyReadonlyRestriction`、`system-prompt/assemble`、`agent/pre-step`；`lib/skills.js` 的 `registerBundledSkillProvider`；`lib/client.js` 的四个 slot 注册与 `uiWorkspace` / `sidebarRight` 调用
- 官方升级指南：`@deepseek-ai/dsh@0.4.0-rc.1` 的 `docs/upgrade-guide/`
