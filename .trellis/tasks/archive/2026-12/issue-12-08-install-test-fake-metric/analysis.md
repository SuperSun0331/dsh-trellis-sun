# Issue Analysis

status: confirmed

> **快照**：`3562beb`（`main`）。本文对 `test/install.test.js` 的行号引用（`:196-201`、`:225`、`:226`、`:238-245`）
> 是**修复前**该提交的行号；修复后整体后移（见 `fix-note.md`）。`scripts/install.mjs` 的行号修复前后一致。

## 最小复现命令（Feedback Loop）

- 单命令：`node --test test/install.test.js`（约 1.2 秒，稳定复现）
- 跑红证据（Red Run 输出摘要）：

```
not ok 13 - the --reseed CLI path runs without any profile
not ok 14 - --project with no value fails instead of writing into cwd
# tests 15
# pass 13
# fail 2
```

- 隔离跑红：`node --test --test-name-pattern="CLI path runs without" test/install.test.js` → 仍 `not ok 1`

## 可证伪假说矩阵

1. **H1 兄弟用例污染**：如果 `.agents` 是同一套件里别的 test 写进 `REPO_ROOT` 的，那么**只跑这两条**应当变绿。
   - 验证：`--test-name-pattern` 只跑 test 13 → **仍红**；`.agents` mtime 为 `2026-11-30`（8 天前，早于本次复现）。
   - 结论：**证伪**。

2. **H2 安装器真的写进了 cwd**：如果安装器把技能写到了 cwd，那么 `:226` 的正向断言（`<tmp>/.agents/skills/<VERSION_FILE_NAME>` 内容 == `PACKAGE_VERSION`）会失败。
   - 验证：`:225` 与 `:226` 均通过。
   - 结论：**证伪**——写入确实落在 `--project` 目标，而非 cwd。

3. **H3 该断言是环境指标而非行为指标**：如果「`.agents` 不存在」只是「本仓从未跑过项目级安装」的副产物，那么在跑过的仓上必然红。
   - 验证：`.gitignore:7` 忽略 `.agents/`；`git ls-files .agents` 为空；`.agents/skills` 内有 18 个技能副本（`npm run install:trellis` 的产物）。
   - 结论：**成立**——这就是根因。

4. **H4 `--project` 相对路径被解析到 cwd**：如果传给安装器的是相对路径，它会按 cwd 解析并写进 `REPO_ROOT`。
   - 验证：`runInstaller` 传的是 `mkdtempSync(path.join(tmpdir(), ...))` 绝对路径；`reseedProjectSkills` 内 `path.resolve` 后即绝对目标。
   - 结论：**证伪**。

## 根因与数据流分析

- 调用链：`test` → `runInstaller(args)`（`spawnSync` 的 `cwd: REPO_ROOT`）→ `node scripts/install.mjs ...` → `main()` → `parseArgs()` → `reseedProjectSkills(args.project || process.cwd())`。
- 两条用例实际守的是**两个不同代码路径**：
  - test 13（`--reseed --project <tmp>`）守 `scripts/install.mjs:669` 的回退分支 `args.project || process.cwd()`；
  - test 14（`--reseed --project` 缺值）守 `scripts/install.mjs:114-124` 的**缺值护栏**（缺值 ⇒ `args.error` ⇒ `exit(1)`）。
- 失效机制：两者都把「没有写入 cwd」实现成「`REPO_ROOT/.agents` 不存在」。但 `REPO_ROOT` 只是这次 `spawnSync` 的 cwd，它的 `.agents` 属于**开发环境状态**，与本次子进程的行为没有因果关系。于是断言测的是环境，不是行为——典型的**替代指标（proxy metric）搭错**。
- 关键区分：「这台 checkout 跑没跑过 `install:trellis`」与「安装器有没有写 cwd」是两个不同命题，现断言把二者混为一谈。

## 架构与测试审视

- 这两条用例**不是**刻舟求剑式实现回响测试：它们 spawn 真脚本，打的是真外部接缝，覆盖单测无法到达的 `if (args.reseed)` 与 `parseArgs` 缺值分支。`test/install.test.js:196-201` 的注释已明说「删掉它们，整个分支可以连代码一起删而全套测试仍绿」。⇒ 必须**修指标，不删用例**。
- 缺陷性质是「指标搭错」而非「被测行为错」，因此修复不应触碰 `scripts/install.mjs`。

三类候选修法对比：

| 方案 | 内容 | 评价 |
|---|---|---|
| A 前后对比 | 跑前后各取 `REPO_ROOT` 指纹，断言无新增 | 可行但脆：要扫 `node_modules` 等，慢且易受并发脏数据影响 |
| **B 空临时 cwd** | 子进程 `cwd` 指向空的 `mkdtemp` 目录，断言跑完该目录仍为空 | **采用**。cwd 本就是进程属性；空目录是「新增」的精确检测器；与仓库状态完全解耦；并顺带精确覆盖「`--project` 缺值不得默认到 cwd」 |
| C 断言具体产物 | 断言 `REPO_ROOT/.agents/skills/<VERSION>` 的 mtime/内容未变 | 依赖该文件在干净 clone 上存在 ⇒ 又引入环境依赖，与本次要消除的缺陷同型 |

选 **B**：改动最小（只改 `runInstaller` 的 `cwd` 与两句断言），环境无关，语义与「写入 cwd」一一对应。

## 修复方向

1. `runInstaller(args)` 额外建一个空 cwd 沙箱目录，返回 `{ res, cwd }`，`spawnSync` 用该目录作 `cwd`。
2. test 13 / test 14 的「未写入 cwd」断言改为 `assert.deepEqual(readdirSync(cwd), [], ...)`。
3. 其余断言语义不变：`:226` 的正向版本断言保留；`:238-245` 冲突模式断言本就作用在独立 `root` 临时目录，环境无关。
4. 禁止 skip、禁止删除用例。

## 回归风险与不变量检查

- 不变量 1：`--reseed --project <dir>` 必须把 `VERSION_FILE_NAME` 写进 `<dir>/.agents/skills/`（`:226` 保留）。
- 不变量 2：`--project` 缺值必须 `status !== 0`。
- 不变量 3：cwd 为空目录时，任何模式下跑完仍为空。
- 变异核对（留到 fix 阶段执行并写进 fix-note）：
  - **M1**：`scripts/install.mjs:669` 改为 `reseedProjectSkills(process.cwd(), ...)` ⇒ test 13 必须红；
  - **M2**：删掉 `parseArgs` 的缺值护栏（`--project` 无值时静默回退 cwd）⇒ test 14 必须红（`status !== 0` 或 sbox 非空）。
  - 说明：**单条变异无法同时红两条**，因为两者守的是两个不同代码路径（`main()` 回退 vs `parseArgs` 护栏）。Issue 原文把「两条必须变红」写作一条，此处按实际路径拆为 M1/M2，并在 fix-note 如实记录矩阵；这比伪造一条「同时红两条」的变异更诚实。
- 风险：把 `cwd` 换成临时目录后，若安装器在 `--reseed` 之前存在任何 cwd 依赖（如读 cwd 下配置文件），会立即暴露。`--reseed` 在 profile 解析前就 `exit`，理论上不读 cwd；修完变绿即是该风险的验证。

## 是否可跳过本文件

不跳过。根因虽已确定，但存在 3 类候选修法与 M1/M2 两条不同路径的变异矩阵，需成文固定选择理由，避免后人重复权衡。
