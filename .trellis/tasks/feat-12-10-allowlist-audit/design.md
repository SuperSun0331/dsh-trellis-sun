# Design — allowlist 审计与登记片段（`mode: quick`，精简）

`quick` 下的 design 只写**决定与边界**，不复述 PRD。

## 1. 判定与 IO 的分工（延续 `lib/resolve.js:7-9` 的纯函数契约）

| 关注点 | 归属 | 理由 |
|---|---|---|
| "是不是未登记嵌套根" | `lib/resolve.js` 纯函数 `isUnregisteredNestedRoot(cwd, root, ownsNestedRoot)` | 纯字符串比较；`ownsNestedRoot` 由调用方探测后传入 |
| "目录在不在、有没有 `.trellis`" | 调用方（`lib/index.js` / 状态工具）用 `ctx.fs` stat | 该模块永不碰 fs |
| 去重（每 cwd 只提示一次） | `createNestedRootHinter` 闭包 | 与 #9 一致，进程内状态 |
| 条目体检 | `lib/resolve.js` 纯函数 `auditAllowlist(allowlist, probe)` | `probe` 同步注入，测试用桩即可 |

**`createNestedRootHinter` 改为复用 `isUnregisteredNestedRoot`**，不再自己写一遍"严格后代"判断——
两份判定迟早漂移（#7 已经吃过"两处口径不一致"的亏）。

## 2. `auditAllowlist` 契约

```js
auditAllowlist(allowlist, probe) -> { missing: string[], untracked: string[] }
```

- `probe(root) -> { exists: boolean, trellis: boolean } | null | undefined`
- 归一化（`normalizePath`）后按**首次出现顺序**输出，**去重**（重复条目只体检一次）。
- `probe` 缺失、返回 `null/undefined`、或抛错 ⇒ **该条目不下结论**（不污染 `missing`）。
  这条是硬约束：体检失败被当成"目录不存在"会误导用户删掉有效条目。
- `exists: false` ⇒ `missing`；`exists: true && trellis: false` ⇒ `untracked`。

## 3. 登记片段（B 档的"一次动作"）

`allowlistSnippet(path)` 产出配置文件的真实格式（`<DSH_HOME>/profiles/desktop/cordis.patch.yml:246-247`
实测为 4 空格缩进的 `allowlist:` + 6 空格缩进的 `- '...'`）：

```
      - 'C:/Code/QC-Trio/.worktree/collection-1.0/app'
```

只生成单行片段，不生成整块 YAML：整块会诱导用户覆盖而不是追加。Web 端用户走设置面板列表控件，
片段对他们是参考格式。

## 4. 状态工具输出扩展

```js
allowlist: {
  total: number,
  missing: string[],
  untracked: string[],
  suggestion: string | null,   // 未登记嵌套根的 cwd ⇒ 片段；否则 null
}
```

- schema 必须 `additionalProperties: false` 并显式声明每个字段（含数组 `items: { type: 'string' }`）。
- `suggestion` 只在 `isUnregisteredNestedRoot(...)` 为真时非空，**不依赖** #9 的去重闭包
  （状态工具是显式查询，每次都该给答案）。
- 无 `matched` 根（cwd 不在白名单）时也要给出 `allowlist`（`suggestion` 用 cwd 本身）：
  这正是"新项目首次接入"最需要片段的时刻。

## 5. 挂载期体检

- 位置：`apply` 末尾，`mounted` 日志附近。
- 28 条 × 1~2 次 stat，仅在挂载时；整段 try/catch，失败静默（不阻塞启动、不影响工具注册）。
- 只有 `missing` 或 `untracked` 非空才 `console.warn`，且**每类各汇总成一条**（不逐条刷屏），
  正常启动无噪音。（review 指出原设计只写 `missing` 而代码两类都报——已按代码为准统一：两类都报。）

## 6. 测试策略

- 纯函数用桩 probe：7 类情形（missing / untracked / 健康 / 空 / 重复+尾斜杠 / probe 抛错 / 无 probe）。
- `isUnregisteredNestedRoot` 单独 3 条（exact、严格后代、同名兄弟），并保留 #9 的 9 条用例作回归。
- 状态工具端到端：在 `mount.test.js` 的 mock fs 下断言 `allowlist` 字段存在且为对象（不锁死具体计数）。

## 7. 风险

| 风险 | 处置 |
|---|---|
| 挂载期 stat 在沙箱里被拒 | 整段 try/catch + `probe` 失败不下结论 ⇒ 退化为"无体检"，不误报 |
| 状态工具输出变更破坏既有断言 | 追加字段而非改既有字段；既有断言只读 `project` / `matched` |
| 片段格式与真实配置漂移 | 片段格式来自实测配置行，并在 README 写明"粘贴到 `allowlist:` 下同一缩进" |
| 用户以为插件会自动登记 | PRD 非目标 + README 明写"不自动发现、不自动改归属" |
