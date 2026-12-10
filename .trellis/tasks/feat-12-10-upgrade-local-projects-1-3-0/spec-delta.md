# Spec Delta — v1.3.0 发布与副本重播

## 结论

**无增量。**

## 理由

本次改动只涉及三处，均不改变常驻规范（`.trellis/spec/trellis-workflow/{task-engine,web-ui}`）描述的契约：

1. `package.json` 版本号 1.2.0 → 1.3.0：版本值是发布事实，规范文本未对"具体版本号"作约定；
2. `CHANGELOG.md` 新增条目：遵循文件内既有模板，不引入新格式约定；
3. 各项目 `.agents/skills/**` 副本重播：`--reseed` 的语义、`ensureProjectSkills` 的升级判定
   （marker 相同即跳过）在 task-engine 规范与 `lib/skills.js` 注释中已有描述，本次**不改代码**，
   属于该机制的常规使用。

## 待观察（不构成本次 delta）

`ensureProjectSkills` 在"技能文本变了但版本没抬"时静默跳过，是本次事故的根因。是否把它改成
内容哈希比对或增加启动期轻量校验，属于代码变更，需要独立任务与设计，不在本次 quick 轨道内。
按 quick 纪律，此处只登记为观察项，不预先写入规范。
