# PRD — allowlist 条目审计与可移植性（GitHub #10，`mode: quick`）

## 背景

插件的播种对象由 `dsh-trellis-sun.allowlist` 决定，而它是一份**手工枚举的外置配置**。三件事叠在一起，
让"漏配置"变成静默故障：

1. **新根不会被发现**：`C:/Code/QC-Trio/.worktree/*/{app,Collection}` 这 6 个根在 2026-12-10 之前没有条目，
   技能副本永远停在旧版本，只能人工 `node scripts/install.mjs --reseed --project <root>`（#7 现象 1）。
   #7 之后至少有了提示（#9），但**提示只对"会话正好落在那个 cwd"成立**，没有主动体检。
2. **配置不可移植**：allowlist 只存在于 `<DSH_HOME>/profiles/desktop/cordis.patch.yml:246`（仓库外、无版本控制）。
   换机或重装要重做一遍，前提是"你记得有这件事"。
3. **配置会腐烂且无校验**（本次实测）：28 条条目里 `C:/Code/DSH/.worktree/DSH1` 与 `.../DSH2` 指向的目录
   **已不存在**（`Test-Path` = false，工作树早删了）；其余 26 条都有 `.agents/skills/.trellis-version`，内容统一
   `1.3.0`。没有任何地方报告那两条死条目。

## 目标

| 档 | 内容 | 本任务 |
|---|---|---|
| **A** | 条目体检：`dsh_trellis_sun_state` 报告失效条目（目录不存在 / 目录存在但无 `.trellis`）；插件挂载时对失效条目打一条 `console.warn`（不阻塞启动） | ✅ 做 |
| **B** | 一处可见的自愈入口：当前 cwd 若"自带 `.trellis` 但未登记"，状态工具直接给出**可粘贴的配置片段**（含正确缩进与引号），用户一步完成登记 | ✅ 做 |
| **C** | 自动发现（`autoDiscover`）或静默纳入内存 | ❌ 不做，见非目标 |

**配套**：README 双语补"新机如何恢复 allowlist"与失效条目提示，顺带补齐 #7 只在中文 README 写过的嵌套登记段。

## 非目标（明确不做，防复发）

- **不做自动发现（C 档）**：任何"自动把某个目录纳入白名单"的行为都会改变归属判定，而**静默改归属正是 #7 修的 bug**。
  要做也必须先有独立设计（默认关闭、面包屑可区分"登记根/临时根"），不属于本次范围。
- **不改 pre-step 的任何判定**：诊断只在**显式调用状态工具**时产出；挂载期只做一次只读体检并打日志。
- **不写用户配置**：不替用户改 `cordis.patch.yml`（跨进程写宿主配置不在插件职责内），只给片段。
- **不新增配置项**：因此不需要同步 `lib/client.js` 的 label/hint 与设置投影测试。
- **不做祖先链遍历**：#9 的边界延续——只认"cwd 自身自带 `.trellis`"。

## 用户可观察行为

1. `dsh_trellis_sun_state` 的返回新增 `allowlist` 字段：
   ```json
   {
     "total": 28,
     "missing": ["C:/Code/DSH/.worktree/DSH1", "C:/Code/DSH/.worktree/DSH2"],
     "untracked": [],
     "suggestion": null
   }
   ```
   `suggestion` 在"当前 cwd 是未登记嵌套根"时是一段可直接粘贴的 YAML：
   ```
         - 'C:/Code/QC-Trio/.worktree/collection-1.0/app'
   ```
2. 插件挂载时若存在 `missing`，打一条 `console.warn`，形如
   `[trellis] allowlist has 2 entries that no longer exist: ...`（一次，不重复、不抛错、不阻塞启动）。
3. 全健康时 `missing` / `untracked` 为空数组、`suggestion` 为 `null`，无日志噪音。

## 验收标准

- [ ] `lib/resolve.js` 新增纯函数 `auditAllowlist(allowlist, probe)`：重复条目与尾斜杠归一化后去重，
      探测失败（无 probe / probe 抛错）**不下结论**；返回 `{ missing, untracked }`。
- [ ] 未登记嵌套根的判定抽成纯函数 `isUnregisteredNestedRoot(cwd, root, ownsNestedRoot)`，
      `createNestedRootHinter` 复用它（避免两套判定漂移）。
- [ ] 状态工具输出新增 `allowlist` 对象（schema 声明 `additionalProperties: false`），`render` 仍为 JSON 文本。
- [ ] 挂载期体检：`allowlist` 非空时按条目探测，`missing` 或 `untracked` 各自汇总成**一条** warn（各一次，不逐条刷屏）；整段 try/catch，探测失败不下结论。
- [ ] 单测：`missing`、`untracked`、全健康、空列表、重复/尾斜杠、probe 抛错、snippet 格式与缩进。
- [ ] README.md 与 README_EN.md 补齐迁移段；CHANGELOG `## 未发布` 中英双语条目。
- [ ] `npm test` 全绿（基线 398）。
