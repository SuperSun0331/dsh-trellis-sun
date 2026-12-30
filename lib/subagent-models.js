/**
 * Per-role Trellis subagent routing for the official DSH subagent tool.
 *
 * The auxiliary-model mechanism assigns a model preference to a named plugin
 * task (`AuxiliaryModel.bindSlot` + an `auxiliary-model-<task>` slot row).
 * The official `subagent` tool does not read those slots, so `system-prompt/
 * assemble` resolves each role's current route and injects a short routing
 * block: the model then calls the official `subagent` tool with the matching
 * `provider` / `model` / `reasoning_effort` arguments. No custom role tool is
 * registered; workflow semantics stay in the skill prompt.
 */

import { AuxiliaryModel } from '@deepseek-ai/dsh-auxiliary-model'

/** The prompt section carrying the current role -> route mapping. */
export const SUBAGENT_ROLE_ROUTING_SECTION = 'trellis:subagent-roles'

/** Finite section order: after trellis:spec-index (950), before tool text (1000). */
export const SUBAGENT_ROLE_ROUTING_ORDER = 960

/** One entry per Trellis subagent role: auxiliary task slot + prompt usage text. */
export const SUBAGENT_ROLES = [
  {
    role: 'review',
    taskId: 'trellis-code-review',
    label: { en: 'Trellis code review subagent', zh: 'Trellis 代码评审子代理' },
    usage: 'feat review 阶段，独立证据型 code review → `review.md`',
  },
  {
    role: 'doc-review',
    taskId: 'trellis-doc-review',
    label: { en: 'Trellis document review subagent', zh: 'Trellis 文档审阅子代理' },
    usage: '文档小审 S1–S4 → `review.md` 的「文档审查」节；文档大审 D1–D7 → `.trellis/reviews/`（不卡门禁）',
  },
  {
    role: 'impl',
    taskId: 'trellis-impl',
    label: { en: 'Trellis implementation subagent', zh: 'Trellis 实现子代理' },
    usage: 'feat impl 阶段可选，按 prd/design 实现业务代码',
  },
]

/**
 * Declare the three auxiliary-model task slots on the plugin's own context.
 *
 * Slots are declared on the main plugin context (not a subagents sub-fiber)
 * so `bindSlot` sees the `dsh-trellis-sun` loader row and the settings UI
 * attaches the per-task controls to the plugin page. Declaration does not
 * require the `auxiliaryModel` service or `subagents` to be mounted.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx plugin context.
 * @returns {Record<string, { resolve: Function }>} task id → slot handle.
 */
export function declareRoleSlots(ctx) {
  const slots = {}
  for (const role of SUBAGENT_ROLES) {
    slots[role.taskId] = AuxiliaryModel.bindSlot(ctx, {
      id: role.taskId,
      label: role.label,
      defaultModel: 'primary',
      defaultEffort: 'inherit',
    })
  }
  return slots
}

/**
 * The calling agent's current primary route, or undefined when unavailable.
 * @param {object | undefined} agent calling agent.
 * @returns {{ provider: string, model: string } | undefined}
 */
export function parentRoute(agent) {
  const current = agent && agent.model && typeof agent.model.current === 'function' ? agent.model.current() : undefined
  if (!current || typeof current.provider !== 'string' || typeof current.model !== 'string') return undefined
  if (!current.provider || !current.model) return undefined
  return { provider: current.provider, model: current.model }
}

/**
 * Resolve the child's agentOptions for one role.
 *
 * Returns undefined (= omit the route arguments, inherit the parent model/effort)
 * when the slot lands on the parent's own route without an effort override,
 * when the auxiliaryModel service is absent, or when resolution fails for a
 * non-cancellation reason. A fixed but invalid route is returned as-is so the
 * official subagent validation reports it. Cancellation is rethrown.
 *
 * @param {object} agent calling agent.
 * @param {{ resolve: Function }} slot the role's auxiliary-model slot handle.
 * @param {AbortSignal | undefined} signal cancellation.
 * @returns {Promise<{ provider: string, model: string, reasoningEffort?: string } | undefined>}
 */
export async function resolveRoleAgentOptions(agent, slot, signal) {
  const parent = parentRoute(agent)
  let selection
  try {
    selection = await slot.resolve(parent === undefined ? undefined : () => Promise.resolve(parent), signal)
  } catch (error) {
    if (signal && signal.aborted) throw error
    return undefined
  }
  const route = selection && selection.route
  if (!route || typeof route.provider !== 'string' || typeof route.model !== 'string') return undefined
  if (!route.provider || !route.model) return undefined
  const effort = selection.requestedEffort
  if (parent && route.provider === parent.provider && route.model === parent.model && effort === undefined) {
    return undefined
  }
  return effort === undefined
    ? { provider: route.provider, model: route.model }
    : { provider: route.provider, model: route.model, reasoningEffort: effort }
}

/**
 * Render one role's resolved route for the system-prompt block.
 * `undefined` means inheriting the parent model: the model must omit all three
 * route arguments, because passing provider+model without an effort would use
 * that model's default effort instead of inheriting the parent effort.
 *
 * @param {{ provider: string, model: string, reasoningEffort?: string } | undefined} options
 * @returns {string}
 */
function formatRoleRoute(options) {
  if (options === undefined) return '跟随主模型（调用 subagent 时省略 provider/model/reasoning_effort）'
  const parts = [`provider=\`${options.provider}\``, `model=\`${options.model}\``]
  if (options.reasoningEffort !== undefined) parts.push(`reasoning_effort=\`${options.reasoningEffort}\``)
  return `固定路由（${parts.join('，')}）`
}

/**
 * Build the system-prompt section text for the current role routes.
 * Resolves every slot at call time (settings are volatile; no stale cache).
 * Slot resolution failures fall back to "follow primary"; an aborted signal
 * propagates via resolveRoleAgentOptions.
 *
 * @param {object | undefined} agent assembling agent (for the parent route).
 * @param {Record<string, { resolve: Function }>} slots task id → slot handle.
 * @param {AbortSignal | undefined} signal
 * @returns {Promise<string>}
 */
export async function buildSubagentRoleRoutingPrompt(agent, slots, signal) {
  const rows = []
  for (const role of SUBAGENT_ROLES) {
    const options = await resolveRoleAgentOptions(agent, slots && slots[role.taskId], signal)
    rows.push(`- ${role.role}：${role.usage}；模型路由：${formatRoleRoute(options)}。`)
  }
  return [
    '## Trellis 子代理角色路由',
    '通过官方 `subagent` 派发 Trellis 子代理，没有自定义角色工具。按角色使用下面的当前模型路由：调用 `subagent` 时把 `provider`、`model`、`reasoning_effort` 原样传入；路由写“跟随主模型”时省略这三个参数（`reasoning_effort` 必须与 `provider`+`model` 同传）。',
    ...rows,
    '派发 prompt 以 `Active task: <task 目录路径>` 开头；reviewer 返回 blocking 时停在该 stage。`subagent_fork` 不支持模型选择，不用于角色派发。角色路由由本提示引导，不是工具层强制。',
  ].join('\n')
}

/**
 * Append/replace the role-routing section. Same-name entries are filtered so
 * at most one survives (harness invariant: unique non-empty name + string text).
 *
 * @param {Array<object>} sections
 * @param {string} text
 * @returns {Array<object>}
 */
export function appendSubagentRoleRoutingSection(sections, text) {
  if (!Array.isArray(sections)) return []
  const rest = sections.filter((s) => !(s && s.name === SUBAGENT_ROLE_ROUTING_SECTION))
  return [...rest, { name: SUBAGENT_ROLE_ROUTING_SECTION, order: SUBAGENT_ROLE_ROUTING_ORDER, text }]
}
