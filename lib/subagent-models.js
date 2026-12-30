/**
 * Per-role Trellis subagent delegation on top of the official DSH 0.4 seams.
 *
 * The auxiliary-model mechanism assigns a model preference to a named plugin
 * task (`AuxiliaryModel.bindSlot` + an `auxiliary-model-<task>` slot row). The
 * official `subagent` tool does not read those slots, and a `tool-subagent`
 * instance's `agentOptions` are fixed at mount time while a slot must resolve
 * per delegation against the calling session's primary model. This thin
 * role-selecting tool therefore resolves the role slot once per execute() and passes the route
 * to the official `ctx.subagents.startActivation` service, which keeps
 * activation, completion delivery, depth limits and model validation official.
 */

import { defineTool } from '@deepseek-ai/dsh-tools'
import { AuxiliaryModel } from '@deepseek-ai/dsh-auxiliary-model'

const ERROR_PREFIX = '[trellis/subagent_model]'
const DELEGATION_SECTION = 'tool:subagent'

/** Single model-facing tool; the `role` argument selects one of SUBAGENT_ROLES. */
export const SUBAGENT_TOOL_NAME = 'dsh_trellis_sun_subagent'

/** One entry per Trellis subagent role: auxiliary task slot + model-facing tool. */
export const SUBAGENT_ROLES = [
  {
    role: 'review',
    taskId: 'trellis-code-review',
    label: { en: 'Trellis code review subagent', zh: 'Trellis 代码评审子代理' },
    description:
      'Delegate a self-contained task to an independent Trellis code-review subagent (a separate agent that works in its own context) in the review stage. The subagent inspects the diff and tests and writes the evidence-based code review into `review.md` as instructed. Its model follows the "Trellis code review subagent" auxiliary-model setting and defaults to the primary model. This tool starts an independently managed subagent and immediately returns its name; the runtime automatically delivers its completion notice.',
  },
  {
    role: 'doc-review',
    taskId: 'trellis-doc-review',
    label: { en: 'Trellis document review subagent', zh: 'Trellis 文档审阅子代理' },
    description:
      'Delegate a self-contained task to an independent Trellis document-review subagent (a separate agent that works in its own context). Use it for the delegated S1–S4 small review and for the D1–D7 big review; the prompt states the review target, dimensions and output location. Its model follows the "Trellis document review subagent" auxiliary-model setting and defaults to the primary model. This tool starts an independently managed subagent and immediately returns its name; the runtime automatically delivers its completion notice.',
  },
  {
    role: 'impl',
    taskId: 'trellis-impl',
    label: { en: 'Trellis implementation subagent', zh: 'Trellis 实现子代理' },
    description:
      'Delegate a self-contained task to an independent Trellis implementation subagent (a separate agent that works in its own context): implement the approved plan within the stated file scope, run the agreed verification, and report the result. Its model follows the "Trellis implementation subagent" auxiliary-model setting and defaults to the primary model. This tool starts an independently managed subagent and immediately returns its name; the runtime automatically delivers its completion notice.',
  },
]

/**
 * Declare the three auxiliary-model task slots on the plugin's own context.
 *
 * Slots are declared on the main plugin context (not the subagents sub-fiber)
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
 * @param {object | undefined} agent calling agent (exec.agent).
 * @returns {{ provider: string, model: string } | undefined}
 */
export function parentRoute(agent) {
  const current = agent && agent.model && typeof agent.model.current === 'function' ? agent.model.current() : undefined
  if (!current || typeof current.provider !== 'string' || typeof current.model !== 'string') return undefined
  if (!current.provider || !current.model) return undefined
  return { provider: current.provider, model: current.model }
}

/**
 * Resolve the child's agentOptions for one delegation.
 *
 * Returns undefined (= omit agentOptions, inherit the parent model/effort)
 * when the slot lands on the parent's own route without an effort override,
 * when the auxiliaryModel service is absent, or when resolution fails for a
 * non-cancellation reason. A fixed but invalid route is returned as-is so the
 * official startActivation validation reports it. Cancellation is rethrown.
 *
 * @param {object} agent calling agent.
 * @param {{ resolve: Function }} slot the role's auxiliary-model slot handle.
 * @param {AbortSignal | undefined} signal delegation cancellation.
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
 * Build the model-facing role-selecting tool. Parameters, result shape, rendering and
 * concurrency flag mirror the official spawn `subagent` tool; the model is
 * deliberately NOT a tool argument (it comes from the selected role's settings row).
 *
 * @param {Array<object>} roles SUBAGENT_ROLES entries.
 * @param {Record<string, { resolve: Function }>} slots task id → slot handle.
 * @param {object} subagents official ctx.subagents service.
 * @returns {object} a defineTool definition.
 */
function createSubagentTool(roles, slots, subagents) {
  const roleList = roles.map((role) => `\`${role.role}\``).join(', ')
  const roleDescriptions = roles.map((role) => `- ${role.role}: ${role.description}`).join('\n')
  return defineTool({
    name: SUBAGENT_TOOL_NAME,
    // Match the official spawn subagent tool: these delegations take no
    // target machine. Omitting `host` would make a call targeting a
    // non-local exec host fail as HOST_UNSUPPORTED before policy.
    host: 'independent',
    description:
      `Delegate a self-contained task to an independent Trellis subagent (a separate agent that works in its own context). Choose \`role\`: ${roleList}. The subagent's model follows the matching Trellis auxiliary-model setting and defaults to the primary model. This tool starts an independently managed subagent and immediately returns its name; the runtime automatically delivers its completion notice.\n\n${roleDescriptions}`,
    guidance: {
      section: DELEGATION_SECTION,
      order: 'TOOL_SUBAGENT',
      retirement: 'The subagent delegation tools are no longer available. Their instructions no longer apply.',
      text: (available) =>
        `Start independent delegations with ${available.map((name) => `\`${name}\``).join(' or ')} together in one assistant message and continue useful work while they run. The concurrency limit of all the subagents is ${subagents.maxActiveSubagents}. When only waiting for their results remains, end your turn instead of sleeping or polling; the next result starts a new turn. Collect the subagent results required to complete the task before giving the user a final answer.\n\nBash, formatters, code generators, and scripts can overwrite concurrent edits without conflict detection; coordinate their changes explicitly. The agent integrating the work must review the final diff and run relevant tests.`,
    },
    parameters: {
      role: {
        type: 'string',
        required: true,
        description: `Role of the Trellis subagent: ${roleList}.`,
      },
      description: {
        type: 'string',
        required: true,
        description:
          'A short (3-5 word) description of the delegated task, for display. '
          + "Use the language of the user's current request.",
      },
      name: {
        type: 'string',
        description:
          'Optional short name for the subagent, unique among the subagents you create: lower-case letters, '
          + 'digits, and hyphens, starting with a letter, at most 32 characters; lead is reserved for the root agent. '
          + 'Omitted names default to agent-1, agent-2, and so on.',
      },
      prompt: {
        type: 'string',
        required: true,
        description:
          "The complete, self-contained task for the subagent. It does not share this conversation's context, "
          + 'so include everything it needs.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          kind: { type: 'string', required: true, const: 'activation' },
          name: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `started subagent ${value.name}` }],
      presentationMeta: (_args, value) => ({ kind: value.kind, name: value.name }),
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      const parent = exec.agent
      if (!parent) {
        throw new Error(`${ERROR_PREFIX} ${SUBAGENT_TOOL_NAME} requires a calling agent (exec.agent was undefined)`)
      }
      const role = roles.find((candidate) => candidate.role === args.role)
      if (!role) {
        throw new Error(`${ERROR_PREFIX} ${SUBAGENT_TOOL_NAME} requires role to be one of ${roles.map((candidate) => candidate.role).join(', ')}`)
      }
      const slot = slots[role.taskId]
      if (exec.signal && typeof exec.signal.throwIfAborted === 'function') exec.signal.throwIfAborted()
      const agentOptions = await resolveRoleAgentOptions(parent, slot, exec.signal)
      if (exec.signal && typeof exec.signal.throwIfAborted === 'function') exec.signal.throwIfAborted()
      const maxDepth =
        typeof subagents.resolveMaxDepth === 'function' ? subagents.resolveMaxDepth(undefined) : undefined
      const started = await subagents.startActivation({
        provider: 'spawn',
        label: args.description,
        ...(args.name === undefined ? {} : { name: args.name }),
        prompt: [{ type: 'text', text: args.prompt }],
        parent,
        ...(agentOptions === undefined ? {} : { agentOptions }),
        ...(maxDepth === undefined ? {} : { maxDepth }),
        signal: exec.signal,
        delivery: 'parent',
      })
      return { kind: 'activation', name: started.name }
    },
  })
}

/**
 * Register the role-selecting tool on the sub-fiber that owns `subagents`, so
 * it disappears again when that service leaves (profiles without a subagent
 * provider keep the rest of the plugin untouched).
 *
 * @param {import('@deepseek-ai/cordis').Context} sub injected sub-fiber context (tools + subagents).
 * @param {Record<string, { resolve: Function }>} slots task id → slot handle.
 */
export function registerSubagentRoleTools(sub, slots) {
  const dispose = sub.tools.register(createSubagentTool(SUBAGENT_ROLES, slots, sub.subagents))
  sub.effect(() => dispose)
}
