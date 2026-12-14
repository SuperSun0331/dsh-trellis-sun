# Report — 发版 v1.3.2（DSH 0.3 兼容补丁）

## 诉求

把已推上 `main` 的三笔提交作为补丁版发布：`29b1f1f`（注入 section 补 `order`）、`315ff94`（该不变量
的回归测试）、`bd396c4`（spec + journal 沉淀）。触发是用户一句「发」。

为什么不能攒着不发：`.trellis-version` 的语义是「版本 = 内容」，只改技能/代码而不抬版本，已播种项目会
永远停在旧副本且没有任何信号（v1.3.0 的升级说明已经把这条例立为规矩）。

## 发版边界（先查清再动手）

- **不会发 npm**：`PUBLISH_TO_NPM` 仓库变量未设、无 `NPM_TOKEN`、registry 上本包本就 404 ⇒ 打 tag 只会
  跑测试 + `npm pack` + 建 GitHub Release + 触发 Gitee 镜像。
- **只推 1 个 tag**：落在「单次推送 ≥4 个 tag 时 GitHub 不派发 run」的阈值之下（该阈值见
  2026-12-10 的对照实验记录）。
- **不做历史倒补**：v1.2.0 / v1.3.0 的 tag 断档已在 GitHub #11 披露，本次不触碰。

## 验收口径

四条，见 [task.json](./task.json) 的 `work.steps`：抬版本 + CHANGELOG（`bump`）、全量测试（`test`）、
打 tag 并核对工作流与 Release（`tag`）、技能副本重播种并复核 marker（`reseed`）。

## 风险与已定的处置

- 抬版本会让**所有**已播种根的技能副本变旧（内容指纹不匹配）。处置：本仓 `--reseed` 到 1.3.2；
  其余根走文档化的懒同步路径（各自下一轮会话覆写）。**不批量重播**，理由与实测数据见
  [fix-note.md](./fix-note.md) 的「与 v1.3.1 发版的一处刻意差异」。
