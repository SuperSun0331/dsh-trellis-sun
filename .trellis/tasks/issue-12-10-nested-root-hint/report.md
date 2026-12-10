# Report — 漏登记嵌套项目根时无诊断（GitHub #9）

`mode: quick`。根因一眼确定（#7 已把归属逻辑改对，缺的只是**信号**），跳过 `analyze`，本文件承载现象与边界。

## 现象

cwd 落在 `C:/Code/QC-Trio/.worktree/collection-1.0/app`：

- 该目录**自带** `.trellis/`（工作树是同一仓的 git worktree，`.trellis` 随仓库一起在）；
- allowlist 里**没有**这一条；
- `matchAllowlist(cwd, allowlist)` 于是返回祖先根 `C:/Code/QC-Trio/.worktree/collection-1.0`（或更上面的 `C:/Code/QC-Trio`）。

结果：面包屑、相位、任务列表、规范索引**全部指向父项目的 `.trellis`**，技能副本也播种到父根。
用户看到的是一个**完全正常**的会话——只是任务是别人的、规范是别人的、技能停在旧版本。

## 复现与真实证据

2026-12-10 的升级任务 `feat-12-10-upgrade-local-projects-1-3-0` 里，这 6 个根
（`C:/Code/QC-Trio/.worktree/{collection-1.0,infer-train-1.0,rejudge-1.0}/{app,Collection}`）
的技能副本一直停在旧版本，**没有任何报错或提示**；是靠人工逐根比对 `diff` 才发现（该任务 `review.md` §R9/R11）。
同一批里的主工作树 `QC-Trio/{app,Collection}` 反而有条目——同一仓内不对称，却毫无信号。

## 根因

不是 `matchAllowlist` 算错（#7 已修：最深登记根胜出），而是**没有任何一处在 cwd 自带 `.trellis/` 而解析结果
是严格祖先时报信**。`lib/index.js` 的 pre-step（`:1411`）拿到 `root` 后直接进入播种与状态解析，
从不反问"cwd 自己是不是个项目"。

## 边界：为什么诊断不能落在 `lib/resolve.js` 的判定里

`lib/resolve.js:7-9` 写死了该模块的契约：**纯路径字符串处理，IO 全部交给调用方**
（正因如此它才能不碰文件系统地做单测）。"cwd 下有没有 `.trellis`" 是一次 stat，属于调用方的事。

⇒ 判定逻辑可以留在 `resolve.js`（它只接收"cwd 是否自带 `.trellis`"这个布尔），**探测必须在调用侧**。

## 修复方向

1. `lib/resolve.js` 新增 `createNestedRootHinter()`：闭包持一个 `Set`，输入 `(cwd, root, ownsNestedRoot)`，
   满足「cwd ≠ root」「cwd 严格在 root 之下」「ownsNestedRoot === true」「该 cwd 未提示过」时返回提示文案，
   否则 `null`。不 import fs、不抛错。
2. `lib/index.js` 的 pre-step 接线：`cwd !== root` 且 `cwd` 在 `root` 之下才用 `ctx.fs` 探测 `cwd/.trellis`
   （常见路径零开销），命中则 `console.warn` 一条 + 面包屑追加一行（同一 cwd 只出现一次）。
3. 探测/提示失败一律当作"没发现"，**绝不影响**面包屑、相位、任务解析。
4. **只提示，不改归属**——自动改归属正是 #7 那个 bug 的形态。要归位必须由人往 allowlist 加条目。

## 范围外（明确不做）

- **不改归属**、不自动登记，不写任何配置（自动发现是 #10 的设计议题）。
- **cwd 深于未登记项目根的情况**（如 `.../app/src`）不做祖先链遍历：本任务只认"cwd 自身自带 `.trellis`"。
  多 stat 一层祖先链的代价与误报面都更大，留给 #10 的发现机制一并考虑。
- 不抬版本（#11 口径）。

## 验收标准

- [ ] 纯函数四类用例：exact 命中（静默）、普通子目录无 `.trellis`（静默）、未登记但自带 `.trellis`（提示）、
      同 cwd 第二次（静默）。另加同名兄弟前缀与空输入两条边界。
- [ ] 提示文案含 cwd、解析到的 root，以及"把该目录加进 `dsh-trellis-sun.allowlist`"的指引。
- [ ] 探测/提示失败不影响面包屑、相位、任务解析（与现状一致）。
- [ ] `npm test` 全绿（基线 389）。
