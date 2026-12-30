/**
 * Project-level gate for the Trellis workflow tools.
 *
 * The plugin registers its tools globally, but they only make sense in a
 * project matched by the Trellis allowlist. Non-Trellis agents get a
 * per-agent `tools.restrict({ deny })` mask for every `dsh_trellis_sun_*`
 * tool (known names plus any dynamically discovered registration), and the
 * mask is lifted when the agent's cwd enters an allowlisted project.
 */

export const TRELLIS_TOOL_PREFIX = 'dsh_trellis_sun_'

/** Current model-facing Trellis tools; fallback when no registry query is possible. */
export const TRELLIS_TOOL_NAMES = Object.freeze([
  'dsh_trellis_sun_state',
  'dsh_trellis_sun_task_create',
  'dsh_trellis_sun_task_bind',
  'dsh_trellis_sun_task_unbind',
  'dsh_trellis_sun_task_skip',
  'dsh_trellis_sun_task_update',
  'dsh_trellis_sun_task_archive',
  'dsh_trellis_sun_artifact_update',
  'dsh_trellis_sun_ui_update',
  'dsh_trellis_sun_subagent',
])

/**
 * Collect every inherited Trellis tool name to deny.
 * @param {Array<{name?: string} | string>} [toolDefs] tools from `ctx.tools.getAll()`.
 * @returns {string[]} sorted unique full tool names.
 */
export function trellisDenyNames(toolDefs = []) {
  const names = new Set(TRELLIS_TOOL_NAMES)
  for (const def of toolDefs || []) {
    const name = typeof def === 'string' ? def : def && def.name
    if (typeof name === 'string' && name.startsWith(TRELLIS_TOOL_PREFIX)) names.add(name)
  }
  return [...names].sort()
}

function sameNames(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false
  return true
}

/**
 * Per-agent Trellis-tool mask manager.
 * @param {object} deps
 * @param {object} deps.ctx plugin context.
 * @param {{get: () => object}} deps.effectiveConfig live effective-config getter.
 * @param {(p: unknown) => string} deps.normalizePath path normalizer from resolve.js.
 * @param {(cwd: string, allowlist: string[]) => string | null} deps.matchAllowlist allowlist matcher.
 */
export function createTrellisToolGate({ ctx, effectiveConfig, normalizePath, matchAllowlist }) {
  const entries = new WeakMap()
  const live = new Set()

  function warn(message, error) {
    const detail = error && error.message ? error.message : error === undefined ? '' : String(error)
    const text = detail ? `${message}: ${detail}` : message
    try {
      if (ctx && ctx.logger && typeof ctx.logger.warn === 'function') {
        ctx.logger.warn(text)
        return
      }
    } catch {
      /* fall through */
    }
    console.warn(`[dsh-trellis-sun] ${text}`)
  }

  function currentDenyNames() {
    let defs = []
    try {
      if (ctx && ctx.tools && typeof ctx.tools.getAll === 'function') defs = ctx.tools.getAll()
    } catch {
      defs = []
    }
    return trellisDenyNames(Array.isArray(defs) ? defs : [])
  }

  function liftMask(entry) {
    if (entry.cut) {
      const cut = entry.cut
      entry.cut = null
      try {
        cut()
      } catch (error) {
        warn('failed to lift Trellis tool mask', error)
      }
    }
    entry.deny = []
  }

  function applyMask(entry, deny) {
    if (entry.cut && sameNames(entry.deny, deny)) return
    liftMask(entry)
    const scopedTools = entry.agent && entry.agent.ctx ? entry.agent.ctx.tools : undefined
    if (!scopedTools || typeof scopedTools.restrict !== 'function') return
    try {
      const cut = scopedTools.restrict({ deny })
      entry.cut = typeof cut === 'function' ? cut : null
      entry.deny = deny
    } catch (error) {
      warn('failed to mask Trellis tools', error)
    }
  }

  function ensureEntry(agent) {
    let entry = entries.get(agent)
    if (!entry) {
      entry = { agent, deny: [], cut: null }
      entries.set(agent, entry)
      live.add(entry)
    }
    return entry
  }

  /** Reconcile one agent's Trellis-tool visibility with its current cwd. */
  function sync(agent) {
    if (!agent) return
    const entry = ensureEntry(agent)
    const cfg = (effectiveConfig && effectiveConfig.get && effectiveConfig.get()) || {}
    const cwd = normalizePath(agent && agent.session && agent.session.header ? agent.session.header.cwd : undefined)
    const allowlist = Array.isArray(cfg.allowlist) ? cfg.allowlist : []
    const root = matchAllowlist(cwd, allowlist)
    if (root) {
      liftMask(entry)
      return
    }
    applyMask(entry, currentDenyNames())
  }

  function dispose(agent) {
    const entry = entries.get(agent)
    if (!entry) return
    entries.delete(agent)
    live.delete(entry)
    liftMask(entry)
  }

  function disposeAll() {
    for (const entry of [...live]) dispose(entry.agent)
  }

  return { sync, dispose, disposeAll }
}
