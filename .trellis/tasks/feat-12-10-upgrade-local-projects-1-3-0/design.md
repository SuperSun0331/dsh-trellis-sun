# Design — v1.3.0 发布与 20 个项目技能副本重播

quick 轨道，极简设计：复用既有 `--reseed`（`scripts/install.mjs` → `ensureProjectSkills(force:true)`），
不新增代码路径。

## 1. 执行顺序（为什么先版本后重播）

```
① 改 package.json 1.2.0 → 1.3.0  +  CHANGELOG 条目
② npm test（356 基线）
③ 提交本仓库（版本/日志/任务产物）
④ 对 A 组的 18 根逐个 --reseed --project
⑤ 对 B 组的 2 根：查引用 → 播种 → 迁移/保留旧目录
⑥ 逐根 verify（哈希 + marker）
⑦ 逐仓库提交 .agents/skills
⑧ 全量复核 + 报告
```

**先抬版本**的原因：`--reseed` 写入的 marker 取 `PACKAGE_VERSION`（`lib/skills.js` 读 `package.json`，
进程内缓存于导入时）。若先重播再抬版本，marker 会写成旧的 `1.2.0`，等于把今天这个"内容≠版本"的
缺陷原样复制 20 份；顺序颠倒就会得到一个再也说不清的中间态。

**②③ 放在 ④ 之前**：重播会读到包内 `skills/**`，本任务不改技能文本，理论上顺序无关；但把仓库侧
改动先落定（提交），能让 20 个项目的副本对应一个确定的 commit，报告里可引用该 commit 作为来源。

## 2. A 组：force 重播

命令：`node scripts/install.mjs --reseed --project "<root>"`

语义（已核）：`force=true` ⇒ 16 个 `SKILL_DIRS` 全量覆写、`_templates` 全量覆写、marker 写
`1.3.0`、顺手修剪 `DEPRECATED_PROJECT_TEMPLATES`（本机当前 0 命中，dry-run 已确认"清理：（无）"）。

幂等性：内容相同的文件被重写但字节不变 ⇒ git 只看到那 7 个真实差异文件。重复执行结果一致。

失败处理：逐根检查退出码；非 0 即停，记录并保留其余根未处理（不做"跳过继续"，避免半套状态）。

## 3. B 组：旧命名迁移

现状（已核）：`SunHandEye` / `SunSimulator` 的 `.agents/skills` 只有 12 个 `trellis-*` 目录，
没有 `dsh-trellis-sun-*`，marker 缺失或非 1.3.0。`SunSimulator` 另有自有技能 `sunsim-customize`。

步骤：

1. **查引用**：在 `<root>` 下 grep `trellis-` 命中范围限定 `AGENTS.md`、`CLAUDE.md`、`.trellis/**`、
   `docs/**`、`README*`；命中即视为"仍被引用"。
2. **播种**：`node scripts/install.mjs --reseed --project "<root>"`（`existing` 集合里没有新 id ⇒
   走 copied 分支，16 个目录全量新增）。
3. **旧目录处置**：
   - 无引用 ⇒ `git rm -r --cached` 不需要，直接删目录后随提交记录删除（有 git 历史可回滚）；
   - 有引用 ⇒ 保留，在 `report.md` 逐条写明被谁引用（文件:行），并把"改引用"作为遗留项交还用户
     —— 本任务不改业务文档。
4. **自证**：`sunsim-customize` 等非本插件目录的哈希前后一致。

## 4. 提交策略

```powershell
git -C <root> add -- .agents/skills
git -C <root> commit -m "chore(trellis): sync dsh-trellis-sun skills to v1.3.0" -- .agents/skills
```

- 只 stage 目标路径，`commit -- <路径>` 二次限定，确保同类未 stage 的脏改动不进入提交。
- 未跟踪且未被忽略的 `.agents/skills`（如 Music-Center）：`git add` 会把 17 个目录作为新增入库，
  属于用户选择"只提交 .agents/skills"的直接结果，报告中单独标注"新增入库"。
- 被 `.gitignore` 覆盖的（flow-launcher-workflow、alpha-sim、本仓库）：`git add` 无声失败，跳过提交，
  报告中标注"ignored"。
- 无 upstream 的仓库：只本地提交，不 push（用户未选推送）。

## 5. 验证脚本（一次性，不落库）

逐根计算 `skills/**` 的 `相对路径 + SHA256` 集合，与包内集合比对，输出 `diff/missing/extra` 三个计数；
marker 读文件。全 20 根 `diff=0, missing=0, extra=0, marker=1.3.0` 才算 AC4/AC5 过。

## 6. 回滚

| 对象 | 回滚 |
|---|---|
| 本仓库版本/日志 | `git revert <commit>` |
| 各项目 `.agents/skills` | `git checkout -- .agents/skills`（已提交则 `git revert`） |
| B 组删除的旧目录 | 该仓库的同一次提交反向恢复 |

## 7. 涉及模块与边界

只碰三类资产：包元数据（`package.json` / `CHANGELOG.md`）、各项目 `.agents/skills/**`、
本仓库任务产物。**不进入** `lib/**`、`skills/**` 文本、任何 `.trellis/tasks/**`、任何 `src/**`。
