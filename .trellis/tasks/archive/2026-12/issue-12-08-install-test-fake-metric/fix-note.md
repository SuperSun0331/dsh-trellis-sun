# Fix Note

status: fixed

## 修改文件清单

| 文件 | 改动 | 增删 |
|---|---|---|
| `test/install.test.js` | ① import 加 `readdirSync`；② `runInstaller` 额外建空 cwd 沙箱、`spawnSync` 的 `cwd` 由 `REPO_ROOT` 改为该沙箱、返回值改为 `{ res, cwd }`，并补函数级注释说明「为何不能拿 `REPO_ROOT` 当探针」；③ test 13 / test 14 的「未写入 cwd」断言改为 `assert.deepEqual(readdirSync(cwd), [], ...)`；④ test 15 解构 `{ res }` | +19 / −8 |
| `scripts/install.mjs` | **零改动**。安装器行为本来就正确，本任务只修测试指标；修 Bug 不夹带私货 | 0 |

改动后锚点（修复前 → 修复后）：`test/install.test.js` 的 `cwd must be untouched` `:227` → `:238`、
`must not default to cwd` `:235` → `:246`、`nothing may be written` `:244` → `:255`（整体后移 11 行）。
`scripts/install.mjs` 的 `:114-124`（缺值护栏）、`:669`（回退分支）修复前后一致。

## 验证证据

### 1) 反馈闭环：修复前红 → 修复后绿

```
# 修复前
node --test test/install.test.js
not ok 13 - the --reseed CLI path runs without any profile
not ok 14 - --project with no value fails instead of writing into cwd
# tests 15 / # pass 13 / # fail 2

# 修复后
node --test test/install.test.js
# tests 15 / # pass 15 / # fail 0
```

### 2) 两种验收环境都绿（Issue #6 验收标准 1、2）

| 环境 | `.agents` 是否存在 | 结果 |
|---|---|---|
| 本地开发仓（跑过 `install:trellis`） | 存在，`skills/` 内 18 个技能副本 | **15 / 15 绿** |
| 干净 clone | `False` | **15 / 15 绿** |

干净 clone 做法：`git clone --no-hardlinks . <tmp>`（无 `node_modules`、无 `.agents`），
再把修复后的 `test/install.test.js` 覆盖进去后跑该文件；克隆目录用完即删。

⇒ 结论与 checkout 状态无关，**不是靠环境差异通过**（这正是 Issue 验收标准第 2 条要防的）。

### 3) 全量回归

```
node --test
# tests 378 / # pass 378 / # fail 0 / # cancelled 0 / # skipped 0
```

`# skipped 0` 同时证明本修复**没有引入任何 skip**（Issue 验收标准 4：不引入 skip、不降低覆盖）。

### 4) 变异核对（Issue 验收标准 3）

| 变异 | 改法 | 位置 | 实测结果 |
|---|---|---|---|
| **M1** `--reseed` 忽略 `--project`、恒写 cwd | `reseedProjectSkills(args.project \|\| process.cwd(), …)` → `reseedProjectSkills(process.cwd(), …)` | `scripts/install.mjs:669` | `not ok 13`，`# pass 14 / # fail 1` ✅ 变红 |
| **M2** `--project` 缺值静默回退 cwd | 删掉 `parseArgs` 的缺值护栏（`args.error = '--project 缺少取值（项目根目录）'` 一整块） | `scripts/install.mjs:114-124` | `not ok 14`，`# pass 14 / # fail 1` ✅ 变红 |

两处变异跑完均 `git checkout -- scripts/install.mjs` 还原，`git status` 确认该文件无残留改动。

> **与 Issue 原文的偏差（如实记录）**：Issue 写「把 `--reseed` 分支改成『写入 cwd』，这两条必须变红」。
> 实测**单条变异只红一条**——test 13 守 `main()` 的 `args.project || process.cwd()` 回退分支，
> test 14 守 `parseArgs` 的缺值护栏，是两条不同代码路径。因此拆成 M1 / M2 分别核对，
> 而不是硬造一条能同时红两条的假变异。

## 技术债务 / 残留

- **（顺带发现，未在本任务处理）** `package.json` 的 `repository.url` 仍是旧 owner：
  `git+https://github.com/supersun3757/dsh-trellis-sun.git`，而现仓库为 `SuperSun0331/dsh-trellis-sun`。
  GitHub 对改名仓库有重定向，链接不坏；但与 `.github/workflows/mirror-to-gitee.yml` 已改用
  `${{ github.repository }}` 的口径不一致。属独立事项，按「不夹带私货」留待另处理。
- **覆盖面未扩大**：本任务只换指标，未新增用例。`--reseed --dry-run` 在 CLI 层（spawn 真脚本）仍无覆盖，
  现有 dry-run 断言走的是模块函数（`reseedProjectSkills`）而非子进程。属既有边界，未借机扩写。

## 文档审查（小审）

| 文档 | S1 | S2 | S3 | S4 | 结论 |
|------|----|----|----|----|------|
| `report.md` | 通过（已加快照锚点） | 通过 | 通过 | 通过 | 通过 |
| `analysis.md` | 通过（已加快照锚点） | 通过 | 通过 | 通过 | 通过 |

| 编号 | 维度 | 级别 | 问题 | 位置 | 引用原文 | 处理 |
|------|------|------|------|------|----------|------|
| DR1 | S1 | P1 | 修复后 `test/install.test.js` 整体后移 11 行，产物里引用的 `:227` / `:235` / `:226` / `:238-245` 不再指向被引内容 | `report.md`（现象节）、`analysis.md`（假说矩阵与修复方向节） | 「assert.equal(existsSync(path.join(REPO_ROOT, '.agents')), false, 'cwd must be untouched')」 | **fixed**：两份产物顶部各加「快照 `3562beb`」声明，明确行号属修复前；不改行号，避免把历史证据改成事后样子 |
| DR2 | S2 | — | 检索 `TODO` / `待补` / `<...>` / `（略）` 无命中；无空标题、无空表格 | 两份产物全文 | — | 无需处理 |
| DR3 | S3 | — | 四条验收标准均有可判定的验证入口 | Issue #6 验收标准 | 「不引入 skip，不降低覆盖」 | 已在「验证证据」逐条给出命令与实际输出 |

> 说明：DR1 属**快照口径**问题而非事实错误——报告描述的就是 `3562beb` 上的缺陷，行号当时是对的。
> 处理方式是显式声明快照，而不是事后改写行号。

## Diff 范围（工具算出，非凭印象）

| 命令 | 输出 |
|---|---|
| `git rev-parse --show-toplevel` | `C:/Code/projects/dsh-trellis-sun` |
| `git rev-parse HEAD` | `3562beb86ef2a08ab3d3a8f8e0c4174ab6b6ff63`（= 任务创建时的 base，故无旧提交可 diff） |
| `git diff --name-only 3562beb...HEAD` | （空——尚无提交，改动全在工作区） |
| `git status --porcelain` | `M test/install.test.js`<br>`?? .trellis/tasks/issue-12-08-install-test-fake-metric/` |

改动集 = 上述并集去重 ⇒ 源码改动 **1 个文件** `test/install.test.js`；另加任务产物目录（非源码）。
无重命名、无删除文件。

## 覆盖清单

| 文件 | 适用规则 | 结论 | 依据（命令 / 行号 / 输出片段） |
|---|---|---|---|
| `test/install.test.js` | `.trellis/spec/trellis-workflow/task-engine/index.md`（任务引擎约定；其中无测试专用条目）+ `dsh-trellis-sun-issue` 的「接缝测试、断言真实业务不变量」纪律 | 通过 | `node --test` → `# tests 378 / # pass 378 / # fail 0 / # skipped 0`；M1/M2 变异各红对应用例；`git diff -U0` 无尾随空格、无 Tab |
| `.trellis/tasks/issue-12-08-install-test-fake-metric/`（产物 4 份） | 同上 spec 约定 3（产物必须走受控工具 `dsh_trellis_sun_artifact_update`，禁止直接写） | 通过 | `report.md` / `analysis.md` / `fix-note.md` 三次调用均返回 `ok: true` 且 `filePath` 落在任务目录内；未用 `write`/`edit` 触碰任务目录 |

## 检查矩阵

| 维度 | 命令 / 方式 | 结果 |
|---|---|---|
| 1 类型检查 | `node -e "…Object.keys(package.json.scripts)"` → `test, install:trellis` | **不适用**：仓库确实没有 type-check 脚本（是能力缺失，不是跳过）；无 TS 源文件参与本改动 |
| 2 代码风格与规范 | 仓库无 lint 脚本；按仓库既有风格逐行核对 | 通过：新增行无尾随空格、无 Tab（`git diff -U0` 过滤为空）；注释沿用法与文件既有英文块注释一致 |
| 3 测试有效性审查 | 逐条重读改动后的三条 CLI 用例 | 通过：断言打在外部接缝（spawn 真脚本）上，断言的是行为不变量「cwd 未被写入」而非内部实现细节；M1/M2 变异证明断言对被测行为敏感，不是水泥 |
| 4 单元 / 集成测试 | `node --test`（两次独立运行） | 通过：`# tests 378 / # pass 378 / # fail 0 / # cancelled 0 / # skipped 0`，两次一致 |
| 5 验收标准 | 对照 Issue #6 四条逐条核对 | 通过：① 开发仓 15/15；② 干净 clone 15/15；③ M1 红 `:238`、M2 红 `:246`；④ `# skipped 0` |
| 6 规范门禁 | 读 `.trellis/spec/trellis-workflow/task-engine/index.md`；`.trellis/doc.json` 不存在 ⇒ 按默认 root 索引 `.trellis/spec/**` | 通过：改动不触及约定 1–10 的任何字段 / 相位 / 工具面；产物经受控工具写入（约定 3）；未新增旁路词表或平行清单 |
| 7 文档审查落定 | 复核本文「文档审查（小审）」节 | 通过：S1 的 DR1 已 fixed（快照锚点）；S2 / S3 无命中；无未处理的 P1 |

- **跨模块一致性 / 全量终审**：改动只涉及 1 个文件、单包，无跨包联动；受影响包仅此一个，最终全量 `node --test` 已覆盖全部 378 条。
- **图查询降级说明**：未使用图上下文（`before-dev` 的图查询对本仓库未挂载索引）；改动范围以 `git diff` / `git status` 的工具输出为准，辅以 `grep` / `read` 文本检索定位调用链，**未把文本检索结果表述为图查询结论**。
