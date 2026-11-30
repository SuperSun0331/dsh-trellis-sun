# fix-note：浮层被槽位层叠上下文压住（D3）

## 归因更正

原 report 把 D1/D2（`--dsw-alias-bg-base` 当文字表面、`--dsw-alias-bg-layer-1` 随刮膜变透）当作主线，
并在 D3 里对 `popover` 只写到「皮肤或宿主只要在该链上引入 transform/contain/filter 就会中招」。

用户 2026-11-30 指出真正让人看到「两套文字在同一片像素里打架」的是 **图层顺序**，不是配色。复核成立：

- 判据：如果是「底太透」，背后文字会按 `(1-α)` 被削暗；实测截图里聊天正文与浮层自身文字的亮度**基本一致**，
  说明它不是透过玻璃看见的，而是**画在浮层上面**。
- 因此先前的皮肤侧 `--skin-surface-floor` 止血**打不中**这个症状，且改掉了皮肤「壁纸越浓面板越透」的设计意图，
  **已全部回滚**（`config/skins/{eula-frost,ice-sword}/skin.css`、`dsh-hooks-plugin/client/index.js`，
  SHA256 与备份逐一比对一致，`--skin-surface-floor` 无残留）。
- 同理 `dsh-hooks-plugin` 的配色改动与本症状无关，一并回滚。

## 根因

`TaskChip` 的 popover 是 `position: absolute` + `zIndex`，渲染在
`{ position: relative }` 的 TaskChip root 里（`conversation.session.header.utilities` 槽位）。
`.trellis/spec/trellis-workflow/web-ui/index.md` 第 32 条（issue-10-22）自己就写明了这个陷阱：

> `z-index` 再大也不能脱离 containing block 或祖先裁切。仅 expanded modal 经 `renderExpandedModal`
> 挂到 `document.body`；popover 仍留在 TaskChip root 内。

一旦槽位祖先建立层叠上下文（transform / filter / backdrop-filter / contain / isolation / opacity<1），
popover 的 `zIndex` 变成**该上下文内的局部坐标**；DOM 中靠后的消息流整体排在前面，于是会话正文盖在浮层上。
即：这条「popover 不 portal」的规矩就是病根，不是偶发环境问题。

## 改法（全部在插件 UI 层，未触碰任何皮肤）

`lib/client.js`：

| 点 | 改动 |
|---|---|
| `renderPopover()` | 新增，与 `renderExpandedModal` 同一条 `createPortal(node, document.body)` 路径；无 portal 时降级回内联（不崩溃） |
| `computePopoverPosition(rect, viewport)` | 新增纯函数：以 chip 的 `getBoundingClientRect()` 算 `position: fixed` 几何，右缘对齐 chip，左右夹进视口；下方空间 < `POPOVER_MIN_ROOM`(220) 且上方更宽裕时**翻到 chip 上方**（hero 座位贴着视口底部，必须有这条） |
| `TaskChip` | 渲染时按 `chipRef` 量几何；新增 `setPopTick` 与 scroll/resize 监听，让 fixed 几何跟随 chip |
| outside-click | 把 `popRef` 也算作「内部」—— 浮层被 portal 出去后，只看 `rootRef.contains` 会导致**点任一行就关** |
| `KANBAN_POPOVER_STYLE` | `zIndex` 1000→1400（仍低于自身 modal 的 2000）；加 `isolation: isolate`；加 `backdrop-filter: blur(20px) saturate(1.2)` —— 宿主 token 在重刮膜下确实会半透明，模糊背景让「背后那一层」不可读，而不是让两层文字叠加（与大看板 overlay 同一做法） |

## spec / 测试同步

- spec 第 32 条改写为「全窗口浮层不能依赖 slot 祖先的定位上下文」，并把 popover 的 portal、几何纯函数、
  outside-click 需含 `popRef`、无 portal 降级、玻璃底理由逐条落进去。
- `test/client-portal.test.js`：原断言 `compact popover ... never uses portal` 反转为
  `compact popover portals to body`（header + hero 两个座位各一条）；新增无 `react-dom` 的内联降级用例；
  新增 `computePopoverPosition` 三条几何用例（挂下方 / 下方不足翻上方 / 夹进视口）。

## 验证

- `node --check lib/client.js` 通过。
- `node --test test/spec.test.js test/spec-delta-seam.test.js test/client-portal.test.js test/client-theme.test.js test/client.test.js test/client-polish.test.js` → **106/106 通过**。
- 全量 `node --test` → **359/361**。失败的 2 条是 `test/install.test.js` 的
  `--reseed CLI path` / `--project with no value`，断言 `existsSync(REPO_ROOT/.agents) === false`；
  在 HEAD 干净 worktree 上复现：只要把空的 `.agents/` 放进仓库根（本机装技能时生成的，已被 `.gitignore:7` 忽略），
  两条必失败。**与本改动无关**，属已知环境态。

## 还没验证 / 未完成

1. **真实 GUI 未复验**：桌面宿主 40872 的 token 只在内存（`last-url.txt` 是 3102 端口旧 token），
   无法在真实页面跑 `elementsFromPoint` 确认绘制顺序。需要用户刷新页面后目视确认
   （插件以 junction 指向本仓库，`?rev=<hash>` 变更即取新）。
2. `popover-portal` 的验收项「给槽位祖先注入 `backdrop-filter: blur(6px)` + `overflow: hidden` 的回归场景」
   需要 playwright/esbuild/react/react-dom 才能跑 `scripts/verify-modal-browser.mjs` 那类真实 Chromium 断言，
   本机未装；目前只证明了「结构上已脱离祖先层叠上下文」（portal 到 body）。
3. `surface-tokens` / `panel-opacity` 两个步骤（D1/D2）**仍未做**：那是另一类症状（文档页与输入框在
   `scrim=0` 时等效 alpha 为 0，永远透视），须在插件内做 `--twl-surface` 合成底，不得再改皮肤。
