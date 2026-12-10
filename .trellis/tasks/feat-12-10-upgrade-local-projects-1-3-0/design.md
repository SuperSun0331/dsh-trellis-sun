# Design — v1.3.0 发布与 26 个技能副本根重播

quick 轨道，极简设计：复用既有 `--reseed`（`scripts/install.mjs` → `ensureProjectSkills(force:true)`），
不新增代码路径。第二轮审查后修正两处不可行声明（R8）与一处 allowlist 事实（R9）。

## 1. 执行顺序

```
① 改 package.json 1.2.0 → 1.3.0  +  CHANGELOG 条目
② npm test（381 基线）
③ 提交本仓库（版本/日志/任务产物）
④ 对 A 组根逐个 --reseed --project（含 6 个嵌套根）
⑤ 对 B 组的 2 根：查引用 → 播种 → 旧目录按引用保留
⑥ 逐根 verify（哈希 + marker）
⑦ 逐仓库提交 .agents/skills（含嵌套路径）
⑧ 全量复核 + 写入 review.md 复核节
```

**先抬版本**的原因：`--reseed` 写入的 marker 取 `PACKAGE_VERSION`（`lib/skills.js` 读 `package.json`，
进程内缓存于导入时）。若先重播再抬版本，marker 会写成旧的 `1.2.0`。

## 2. A 组：force 重播

命令：`node scripts/install.mjs --reseed --project "<root>"`

语义：`force=true` ⇒ 16 个 `SKILL_DIRS` 全量覆写、`_templates` 全量覆写、marker 写 `1.3.0`、
修剪废弃模板（本机 0 命中）。内容相同的文件被重写但字节不变 ⇒ git 只看到
**7 个内容文件 + 1 个 marker = 8 条路径**。

## 3. B 组：旧命名迁移

1. **查引用**：范围 `AGENTS.md`、`CLAUDE.md`、`README*`、`.trellis/**`（排除 `tasks/archive/**`）、`.codex/**`。
   实测两仓均有活引用：`.trellis/workflow.md` 多行 `Load trellis-*`、
   `.codex/skills/trellis-requirement-intake/SKILL.md:159`、`.codex/hooks.json:16` 的 matcher。
   `.trellis/.template-hashes.json` 是**旧安装器的清单**，只记录哈希、不引用技能名，**不计作引用点**。
2. **播种**：`--reseed --project "<root>"`（`existing` 无新 id ⇒ 走 copied 分支，16 个目录全量新增）。
3. **旧目录处置**：有活引用 ⇒ **保留**，在 `review.md` 逐条记录；真正清理需先改引用（不在本任务范围）。
4. **自证**：旧 12 个目录与 `sunsim-customize` 哈希前后一致。

## 4. 提交策略

```powershell
git -C <root> add -- .agents/skills
git -C <root> commit -m "chore(trellis): sync dsh-trellis-sun skills to v1.3.0" -- .agents/skills
```

- **嵌套根必须显式列路径**：QC-Trio 仓根的 `-- .agents/skills` 覆盖不到 `app/.agents/skills`、
  `Collection/.agents/skills`、`tools/SunSimulator/.agents/skills`（审查 R2 的实际漏检点）；
  工作树内同理（`app/`、`Collection/` 两个嵌套根）。
- 复查须用 `git status --porcelain | Where-Object { $_ -match '\.agents' }` 兜底，不能只看仓根路径。
- Music-Center **不是 git 仓库**，只落盘不提交；flow-launcher-workflow、alpha-sim、本仓库的 `.agents`
  被 gitignore，无改动可提交；无 upstream 的仓库只本地提交，不 push。

## 5. 验证

逐根计算 `skills/**` 的「相对路径 + SHA256」集合与包内比对，输出 `diff/missing/extra`。
判据：**diff=0 且 missing=0**；`extra` 允许存在（B 组 12 个旧目录 + 自有技能，实测 extra=95）。

## 6. 宿主版本常量：marker 无法在本会话内稳定交付（审查 R1 + R8）

`lib/skills.js:23-34` 在**模块导入期**读取 `package.json` 得到 `PACKAGE_VERSION`；当前宿主
（pid 29568，启动于 2026-12-09 10:43）内存值为 `1.2.0`。`lib/index.js:1440` 在**每个 pre-step**
都调用 `ensureProjectSkills`（`grep` 无 per-root memo，`:1429` 注释里的
"once per project root" 与实现不符），于是：

- marker=1.3.0 的根 ⇒ `isUpgrade = (1.3.0 !== 1.2.0) = true` ⇒ `lib/skills.js:240` 把**内存版本**
  写回 marker ⇒ 变成 `1.2.0`（技能正文从磁盘读取，内容仍是 1.3.0，故 diff=0）；
- 实测：09:52 重播成 1.3.0 → 09:56:02 本仓库首个 pre-step 整树改回 1.2.0。

**因此"收尾前重播一次，交付时 marker=1.3.0"这个说法不成立**（第一轮草稿写的，已作废）。
正确处置：**重启宿主 → 再重播一次**，此后 marker 才稳定为 1.3.0。本任务交付时的真实状态是
「内容 26/26 = 1.3.0，marker 24–25/26 = 1.3.0 且会随会话继续回退」，必须在报告里原样写出。

## 7. 嵌套 6 根不在 allowlist（审查 R9）

`cordis.patch.yml` 里有 `QC-Trio/app`、`QC-Trio/Collection`、`QC-Trio/tools/SunSimulator`，
**没有** `${worktree}/app`、`${worktree}/Collection`。`matchAllowlist` 首个前缀命中即返回 ⇒
会话在 `…/collection-1.0/app` 时 root 解析为工作树根。双向后果：

- 这 6 根**不会被旧宿主回写**（mtime 停在 10:08）；
- 但**未来抬版本也永远不会自动到达它们**，只能靠显式 `--reseed`。

处置：本任务手动重播 + 提交已使它们同步；是否把 6 条加进 allowlist 属配置决策，留给用户（不在本任务范围）。

## 8. 回滚

| 对象 | 回滚 |
|---|---|
| 本仓库版本/日志 | `git revert a09b2d9` |
| 各项目 `.agents/skills` | `git checkout -- .agents/skills`（已提交则 `git revert`） |

## 9. 涉及模块与边界

只碰三类资产：包元数据（`package.json` / `CHANGELOG.md`）、各项目 `.agents/skills/**`、
本仓库任务产物。**不进入** `lib/**`、`skills/**` 文本、任何 `.trellis/tasks/**`、任何 `src/**`。
