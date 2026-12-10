# Spec Delta — allowlist 审计（GitHub #10）

> **合并记录（finish）**：增量 1 与增量 2 已合并进
> `.trellis/spec/trellis-workflow/task-engine/index.md` 的约定 11（尾两条 bullet），随提交 `ce2f120`
> 落盘；合并时按 review 结论把"仅 missing 才 warn"改成"`missing` 与 `untracked` 各汇总一条"，
> 并补上"尾分隔符必须规范化"这条红线（#10 review 的 blocking）。本文件中仍保留**合并前**的增量原文，
> 差异以规范文件为准。

本任务对常驻 spec 的增量。目标文件：`.trellis/spec/trellis-workflow/task-engine/index.md`（约定 11）。

## 增量 1（约定 11，新增一段）

```markdown
    - **allowlist 可以腐烂，必须有体检入口**（feat-12-10-allowlist-audit 沉淀）：配置是仓库外的手工列表，
      条目会指向已删除的目录。`dsh_trellis_sun_state` 的 `allowlist` 字段必须报告 `missing`
      （目录不存在）与 `untracked`（目录存在但无 `.trellis`），并在当前 cwd 是未登记嵌套根时给出
      `suggestion`（可粘贴的 `- '<path>'` 片段，6 空格缩进）。挂载期只做一次体检，`missing` 与 `untracked`
      各自汇总成一条 `console.warn`（不逐条刷屏）。体检失败（探测抛错/不可用）**不得**被当作"目录不存在"
      ——否则会诱导用户删掉有效条目。回归锚点：`test/allowlist-audit.test.js` 与 `test/mount.test.js`
      末尾三条审计用例（含"denied stat 不是 missing"端到端）。
```

## 增量 2（约定 11，边界重申一句）

```markdown
    - **不自动登记、不自动发现**：`suggestion` 只给片段，插件不写宿主配置；任何"自动纳入白名单"都要先有
      独立设计（默认关闭 + 面包屑可区分登记根/临时根），否则会退回 #7 的"静默改归属"。
```

## 为什么值得沉淀

- "配置外置 ⇒ 会腐烂"是本仓第二次踩到同类问题（第一次是 #7 的 6 个漏登记根）。规范里有一条体检约定，
  下次加配置项时会顺手想"这个配置坏了谁看得见"。
- "探测失败 ≠ 不存在"是容易写错的一行代码（`if (!info) missing.push(root)`），值得写成红线。

## 无增量的部分（记录以免下次重查）

- 不改相位/授权/工具面裁剪：诊断不参与 `stagePhase` / `authorizationOf` 的任何判断。
- 不新增配置项：因此无需同步 `lib/client.js` 的 label/hint 与 `test/settings-projection.test.js` 的 `FIELDS`。
- 不改 doc.json 注入：新增文档为零。
