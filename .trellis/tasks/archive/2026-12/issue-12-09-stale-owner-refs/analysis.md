# 根因分析

## 1. 根因：一次改名只改了一半

GitHub 账号/仓库由 `supersun3757` 更名为 `SuperSun0331` 时，被同步修改的只有
本地 `git remote set-url` 与 `.github/workflows/mirror-to-gitee.yml`；
`package.json` / `README.md` / `README_EN.md` / `FORK.md` 里的**字符串字面量**从未被纳入同一次核对。

镜像工作流的注释自己就记着这次事故：

```
.github/workflows/mirror-to-gitee.yml:14-17
# ${{ github.repository }} instead of a hardcoded owner/repo: a GitHub
# account or repository rename would otherwise leave a dead clone URL
# behind (it did — the owner was renamed from supersun3757 to
# SuperSun0331 and the literal name here had to be chased down).
```

⇒ 改名当时是「发现问题就就地改一处」的追打式修复，没有一次性清点全部字面量，
也没有留下能自动发现同类漂移的守卫。

## 2. 边界判定：哪些改、哪些必须不改

本仓库已有明文先例（`FORK.md:65`）：

> 任务名 `trellis-right-phase-panel`、上游 CHANGELOG / 审计文档里的历史包名与旧工具名 —— 历史记录不重写。

11 处按此二分：

**判据（可复用）**：这条字符串是「**当前事实的陈述**」还是「**某时刻发生过什么的记录**」？
前者随事实更新，后者是证据——改掉等于篡改历史。

### 改（5 处：活披露面）

使用者照着做的、机器读取的、以及文档正文对当前仓库身份的陈述。

| 位置 | 类别 |
| --- | --- |
| `package.json:61` | 包元数据（机器读取） |
| `README.md:59` | 命令示例 |
| `README_EN.md:59` | 命令示例 |
| `FORK.md:4` | 文档正文（当前身份） |
| `FORK.md:54` | 身份对照表（当前身份） |

### 不改（6 处：证据型记录）

| 位置 | 为何保留 |
| --- | --- |
| `.github/workflows/mirror-to-gitee.yml:16` | 旧名是这段注释的**叙述对象**；把 `supersun3757` 改成 `SuperSun0331` 会让注释自相矛盾（"was renamed from X to X"） |
| `.trellis/journal/2026-12.md:6` | 当日 Issue #5 链接，属日期化事实记录 |
| `.trellis/journal/2026-12.md:83` | 「顺带发现 `repository.url` 仍是旧 owner」——**本任务的来源证据本身**，改掉就抹掉了发现问题的那一刻 |
| `.trellis/tasks/archive/2026-12/feat-12-08-deadline-mode/prd.md:3` | 已归档任务产物（只读） |
| `.trellis/tasks/archive/2026-12/feat-12-08-deadline-mode/design.md:4` | 已归档任务产物（只读） |
| `.trellis/tasks/archive/2026-12/issue-12-08-install-test-fake-metric/fix-note.md:70` | 上一任务对同一不一致的发现记录 |

补齐一条结构性理由：`.trellis/journal/` 是**只追加**的流水，`.trellis/tasks/archive/` 是**只读**归档。
两者都不接受后续任务回头改写；否则任何一次「顺手统一措辞」都会让历史自证失效
（上一轮任务就踩过同类问题：改完代码后 `report.md` 里的行号引用整体失效，正确做法是声明快照而非回填）。

## 3. 假说与排除

按纪律列出可证伪假说，并逐一给排除依据（本 Bug 根因虽直观，仍不跳过）：

| 假说 | 证伪方式 | 结论 |
| --- | --- | --- |
| H1 `package.json` 由脚本生成，手改会被覆盖 | `grep -n "repository" scripts/*` 无产出，无生成步骤 | 排除：手写文件，手改即终态 |
| H2 有重定向，所以不用修 | 见 report「期望 vs 实际」：重显示旧身份，且旧名被占即失效 | 排除：可达性 ≠ 正确性 |
| H3 只需修 `package.json` | README 的 clone 命令是新手第一条命令，暴露面更大 | 排除：5 处同批修 |
| H4 现有测试能发现这类漂移 | 全仓 378 个测试无一断言包元数据/文档链接口径 | 排除 ⇒ 需要补守卫（§4） |

## 4. 置信度与补守卫的必要性

单点改字符串能修好**这一次**。但同一类漂移的触发条件（账号/仓库改名）还会再来，
而现有测试体系对它完全失明：`package.json` 的 `repository.url` 写错不会被 `npm` 校验，
README 里的 URL 更不会被任何步骤执行到。所以补一条守卫测试，把
「活披露面必须与仓库真实身份一致」变成可执行的断言。

**守卫的真值来源与它的天花板（必须写清，避免给出虚假保证）**：

- CI（GitHub Actions）里 `GITHUB_REPOSITORY` 是**权威**的当前身份 ⇒ 该断言在账号改名后的第一次 CI 就会红。
- 本地无 `GITHUB_REPOSITORY` 时退回 `git remote get-url origin`。注意它**滞后于远端改名**：
  GitHub 改名后本地 origin 仍指向旧 URL（且有重定向可用），此时守卫会误判为绿。
  ⇒ 本地语义是「文档与本克隆配置一致」，不是「与 GitHub 一致」。两者取其一，优先权威。
- 无 git、无 origin 的环境（tarball / 解包目录）跳过，不制造假失败。

## 5. 复现闭环（红）

| 阶段 | 命令 | 修复前 | 修复后（目标） |
| --- | --- | --- | --- |
| 字面量清点 | `git grep -n supersun3757 -- package.json README.md README_EN.md FORK.md` | 5 行、退出码 0 | 无输出、退出码 1 |
| 守卫回归 | `node --test test/package-meta.test.js` | 红（5 处不符） | 绿 |
| 全量回归 | `node --test` | 378 绿（守卫加入后 380+） | 全绿、`skipped 0`（本地有 origin 时不跳过） |

两条命令都是数秒级、确定性的，满足「进入 fix 前必须拿到跑红命令」的门槛。
