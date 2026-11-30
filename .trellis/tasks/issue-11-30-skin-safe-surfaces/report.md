# Issue Report

## 现象

在本机自定义皮肤（`eula-frost`，`preference: dark`，`backgroundOpacity: 20`）下，插件贡献的 UI 表面不可读：

1. **右侧任务面板/浮层渗字**：面板背后正在滚动的对话文字以灰白幽灵状透上面板，面板内容与前排正文互相穿插（见 `.ui-diag/right-panel.png`）。
2. **左侧 Hooks 浮条不成体系**：`dsh-hooks-plugin` 的浮条是中性近黑，与皮肤的藏青色系明显不同源；行列分隔、徽标同理（见 `.ui-diag/left-widget.png`）。该项已在本次会话中单独修复（非本任务范围）。
3. **潜在同类风险**：浮层挂在会话头部 utilities 槽内，一旦宿主或皮肤在该链上引入 `backdrop-filter` / `transform` / `contain`，浮层会被会话内容遮盖。

## 复现步骤

1. 宿主 profile 使用 `@linxin666/dsh-client-ui-skin-center`，`skin-background.backgroundOpacity: 20`（⇒ `--dsw-skin-scrim: 0.2` 写在 `document.body` 上）。
2. 激活 `eula-frost` 皮肤，`ui-theme.preference: dark`。
3. 绑定一个 Trellis 任务，使右栏任务面板有内容；展开任务板浮层。
4. 观察：面板表面 `alpha = 0.91`，面板背后的对话文字以约 9% 透上来；把遮挡滑杆拉到 100 时 `alpha = 0.55`，渗字明显恶化。

## 期望 vs 实际

- **期望**：承载文字的面板在任何皮肤、任意刮膜设置下都不透出背后内容；浮层永远在会话内容之上。
- **实际**：面板不透明度是用户滑杆的函数；文档页与文档输入框在 `scrim = 0` 时完全不透明度为 **0**（全透明）。

## 影响范围

| 缺陷 | 位置 | 影响面 |
|---|---|---|
| D1 `bg-base` 当表面用 | `lib/client.js:3378`（`DOC_PAGE_STYLE`）、`:3422`（`DOC_INPUT_STYLE`） | 文档页整页、文档输入框：默认设置下 100% 透明 |
| D2 面板吃 scrim 缩放层 | `surfaceRaised` 9 处使用点；`KANBAN_POPOVER_STYLE`、`KANBAN_MODAL_STYLE`、右栏面板 | 面板/浮层/模态全部随刮膜变透 |
| D3 浮层困在槽位层叠上下文 | `lib/client.js:2080` 注释处 + `KANBAN_POPOVER_STYLE.position=absolute,zIndex=1000` | 浮层可能被裁剪或被会话内容覆盖 |

## 证据

**皮肤侧的公式（两个皮肤同形，`lib/client.js` 的 fallback 假定它是实心）**

```css
--dsw-alias-bg-base:        rgba(11, 18, 37, calc(var(--dsw-skin-scrim, 0) * .50));  /* 纱，永不实心 */
--dsw-alias-bg-layer-1:     rgba(17, 27, 56, calc(1 - var(--dsw-skin-scrim, 0) * .45));
--dsw-specific-sidebar-fill:rgba(13, 22, 46, calc(1 - var(--dsw-skin-scrim, 0) * .45));
```

`--dsw-skin-scrim` 的写入点：`@linxin666/dsh-client-ui-skin-center/lib/client.js:4395`
`document.body.style.setProperty('--dsw-skin-scrim', String(this.opacityValue / 100))`，
默认值 `SKIN_BACKGROUND_DEFAULTS.backgroundOpacity = 0`。

| 不透明度 | scrim 0（默认） | scrim 0.2（本机配置） | scrim 1.0 |
|---|---|---|---|
| `bg-base` | **0.00** | 0.10 | 0.50 |
| `bg-layer-1`（dark） | 1.00 | 0.91 | **0.55** |
| `sidebar-fill`（dark） | 1.00 | 0.91 | **0.55** |

**Chromium 158 实测探针**（`script.evaluate`，`--s=0.2`、`--s1=1`、`--f=.94`）

| 探针 | 计算值 |
|---|---|
| `rgba(244,247,250, max(calc(1 - var(--s) * .5), var(--f)))` | `rgba(244, 247, 250, 0.94)` |
| 同上，`--s1 = 1` | `rgba(244, 247, 250, 0.94)` |
| 旧式 `rgba(244,247,250, calc(1 - var(--s) * .5))` | `rgba(244, 247, 250, 0.9)` ← 渗字的来源 |
| 非法函数对照 | `rgba(0, 0, 0, 0)`（证明对照有效，语法不被静默接受） |

- 截图：`.ui-diag/right-panel.png`、`.ui-diag/left-widget.png`
- 已由用户侧先行缓解：`config/skins/{eula-frost,ice-sword}/skin.css` 给 14 个内容面 token 加了 `--skin-surface-floor: .94` 地板（`*.bak-20261130-panel-floor` 已备份），'纱'（`--dsw-alias-bg-base`）保持不动。
- 结论：**缓解在皮肤侧，根因在插件侧**——插件不能假定任何具体皮肤给的是实心表面。
