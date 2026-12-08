# Issue Report

> **快照**：`3562beb`（`main`）。本文出现的 `test/install.test.js` 行号均为**修复前**该提交的行号；
> 修复后的行号与改动清单见 `fix-note.md`。`scripts/install.mjs` 的行号（`:114-124`、`:669`）修复前后一致。

## 现象

`node --test test/install.test.js` 在**本开发仓**稳定 2 条失败，且与任何业务改动无关：

```
not ok 13 - the --reseed CLI path runs without any profile
not ok 14 - --project with no value fails instead of writing into cwd
# tests 15
# pass 13
# fail 2
```

两条失败断言是同一句（修复前 `test/install.test.js:227` 与 `:235`）：

```
assert.equal(existsSync(path.join(REPO_ROOT, '.agents')), false, 'cwd must be untouched')
expected: false
actual:   true
```

## 复现步骤

1. `cd C:\Code\projects\dsh-trellis-sun` ——**必须是跑过项目级安装的开发仓**（即 `.agents/skills/` 存在）
2. `node --test test/install.test.js`（约 1.2 秒）
3. 观察 `not ok 13` / `not ok 14`，失败断言为 `cwd must be untouched` / `a missing value must not default to cwd`

隔离复现（排除兄弟用例向 `REPO_ROOT` 泄漏的可能性）：

```powershell
node --test --test-name-pattern="CLI path runs without" test/install.test.js
# → not ok 1 - the --reseed CLI path runs without any profile / # pass 0 / # fail 1
```

## 期望 vs 实际

| | 内容 |
|---|---|
| **期望** | 这两条 CLI 用例在**任何** checkout 上结论一致：带 `.agents/skills/` 的开发仓与干净 clone 都必须绿 |
| **实际** | 断言「`REPO_ROOT/.agents` 不存在」——只要本仓跑过一次 `npm run install:trellis`，而 `.agents/` 正是 `.gitignore:7` 忽略的合法开发产物，断言必然红 |
| **真实被测行为** | 「安装器没有把文件写进**进程 cwd**」。现实现把它偷换成「仓库根的 `.agents` 目录不存在」，即环境状态 ≠ 本次子进程行为 |

## 影响范围

- 代码面：仅 `test/install.test.js` 的两条 CLI 用例。`scripts/install.mjs` 的运行时行为**是正确的**，无需改动（改动它属于借修 Bug 夹带私货）。
- 信号面：本地开发仓长期 2 红，会让 `node --test` 失去「红 = 有回归」的价值（告警疲劳），比单纯碍眼更严重。
- 反面修法风险：改成「`.agents` 存在就 skip」会让 `main()` 的 `if (args.reseed)` 分支与 `parseArgs` 缺值护栏重新变成**无覆盖代码**——修复前 `test/install.test.js:196-201` 的注释已明确算过这笔账。

## 证据

- 失败测试名：`the --reseed CLI path runs without any profile`、`--project with no value fails instead of writing into cwd`
- `git check-ignore -v .agents` → `.gitignore:7:.agents/	.agents`
- `git ls-files .agents` → 空（未跟踪）
- `Get-ChildItem .agents` → `skills`；`.agents\skills` 内 18 个技能副本，mtime `2026-11-30 14:58:17`（远早于本次复现，证明不是本次运行写出来的）
- 隔离运行仍红 → 排除「兄弟用例污染」假说
- 发现于 `feat-12-08-deadline-mode` 收尾（`git stash` 在干净树上复现，确认改动前既已存在）；已登记 GitHub Issue #6，本任务即其载体
