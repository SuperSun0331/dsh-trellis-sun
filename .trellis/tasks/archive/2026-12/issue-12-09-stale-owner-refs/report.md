# Issue Report

## 现象

GitHub 账号/仓库已由 `supersun3757` 更名为 `SuperSun0331`，镜像工作流也已改成
`${{ github.repository }}` 以免疫改名，但**面向使用者的元数据与文档仍写着旧 owner**，共 5 处：

| # | 位置 | 当前内容 | 生效面 |
| --- | --- | --- | --- |
| 1 | `package.json:61` | `git+https://github.com/supersun3757/dsh-trellis-sun.git` | 包元数据（npm / 宿主插件面板读取） |
| 2 | `README.md:59` | `git clone https://github.com/supersun3757/dsh-trellis-sun` | 中文快速上手第一条命令 |
| 3 | `README_EN.md:59` | 同上 | 英文快速上手第一条命令 |
| 4 | `FORK.md:4` | `[supersun3757/dsh-trellis-sun](…)` | 差异说明首行的「本仓库」 |
| 5 | `FORK.md:54` | 身份对照表「仓库」列 | 与上游的身份区分 |

另有 6 处同类字符串**必须保留**，边界判定见 [analysis.md](./analysis.md) §2。

## 复现步骤

1. 仓库根目录执行，得到 11 行命中：

   ```powershell
   git grep -n supersun3757
   ```

2. 只筛面向使用者的活披露面，得到 5 行、退出码 0（本 Bug 的跑红状态）：

   ```powershell
   git grep -n supersun3757 -- package.json README.md README_EN.md FORK.md
   ```

3. 交叉核对当前真实身份：

   ```powershell
   git remote -v          # origin → https://github.com/SuperSun0331/dsh-trellis-sun.git
   ```

   两边不一致即为本 Bug。

## 期望 vs 实际

- **期望**：对外活披露面（包元数据、文档正文、命令示例）一律使用 `SuperSun0331/dsh-trellis-sun`；
  日期化归档记录（journal、归档任务产物）保持原样不动。
- **实际**：5 处仍为旧 owner。

**为什么「有重定向」不等于没问题**：GitHub 对改名保留重定向，所以现状不是死链，而是
「能访问、但身份显示错误」——新手看到 clone 命令里的旧 owner 会以为仓库还在别人名下；
包页面上的 repository 链接同样显示旧 owner。且重定向不是永久保护：**旧名一旦被他人注册，
重定向便不再指向本仓库**，届时 5 处同时变成死链。

## 影响范围

- 使用者按 README 克隆：走重定向，能成功，但命令本身传递了错误身份。
- 包元数据 `repository.url`：影响包页面「Repository」指向与部分工具链的溯源展示（`npm` 不校验可达性，
  所以这个错误不会被任何安装步骤报出来）。
- 口径不一致：CI 已改成 `${{ github.repository }}`，元数据/文档没跟上，同一仓库内两套写法并存。
- **不影响运行时与工作流语义**：无代码路径读取这 5 处字符串。

## 证据

- `git grep -n supersun3757` → 11 行命中（5 活 + 6 记录）。
- `git remote -v` → `https://github.com/SuperSun0331/dsh-trellis-sun.git`。
- `.github/workflows/mirror-to-gitee.yml:14-17` 的注释自述这次改名事故：
  「the owner was renamed from supersun3757 to SuperSun0331 and the literal name here had to be chased down」
  ⇒ 当时只修了 CI 一处，其余活披露面漏修。
- 全树扫描（含隐藏/被忽略区，排除 `.git`/`node_modules`）结果与 `git grep` 一致，无额外残留，
  说明范围封闭、无漏网文件。
- 基线提交：`197b81c`（本任务 `report.md` 的行号以此快照为准）。
