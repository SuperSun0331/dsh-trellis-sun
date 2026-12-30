/**
 * Per-session codebase-memory (graph query) integration.
 *
 * codebase-memory-mcp is an external optional dependency. It is mounted
 * through DSH's built-in `@deepseek-ai/dsh-mcp-client` under each Trellis
 * agent's own scope, with `cwd` set to the matched project root so the server
 * watches and indexes the workspace the session actually belongs to.
 *
 * A profile-level global mount cannot follow projects (its cwd is fixed at
 * startup) and leaks 17 tools into every session. The manager therefore:
 *   1. masks inherited global `mcp__codebase_memory__*` tools on every agent
 *      via the official `agent.ctx.tools.restrict({ deny })` seam;
 *   2. mounts one stdio MCP client under the agent scope only when the
 *      agent's cwd resolves into the Trellis allowlist;
 *   3. tears the mount down when the cwd leaves the project, the integration
 *      is disabled, or the agent/plugin is disposed.
 *
 * Per-agent scope registrations are not affected by the agent's own
 * restriction (restrictions apply to inherited tools), so an allowlisted
 * session sees exactly its project-rooted graph tools while a non-Trellis
 * session sees none.
 */

/** Stable MCP server name used in tool names (`mcp__<serverName>__<tool>`). */
export const GRAPH_SERVER_NAME = 'codebase_memory'

/** Prefix of every public tool exposed by the graph MCP server. */
export const GRAPH_TOOL_PREFIX = `mcp__${GRAPH_SERVER_NAME}__`

/** Raw tool names reported by codebase-memory-mcp 0.12.1 (`--help`). */
export const KNOWN_GRAPH_TOOL_NAMES = Object.freeze([
  'index_repository',
  'search_graph',
  'query_graph',
  'trace_path',
  'get_code_snippet',
  'get_file_outline',
  'get_graph_schema',
  'compare_graphs',
  'get_architecture',
  'search_code',
  'list_projects',
  'delete_project',
  'index_status',
  'check_index_coverage',
  'detect_changes',
  'manage_adr',
  'ingest_traces',
])

/** Default integration settings; also mirrored in lib/meta.js's Config schema. */
export const DEFAULT_CODEBASE_MEMORY_CONFIG = Object.freeze({
  enabled: true,
  command: 'codebase-memory-mcp',
  args: [],
  env: {},
  startupTimeoutMs: 30000,
  toolCallTimeoutMs: 600000,
})

/**
 * Collect every inherited tool name the Trellis integration must deny: the
 * known graph tools plus any additional tool discovered in the live registry
 * under the same server prefix (forward compatibility with new server tools).
 *
 * @param {Array<{name?: string} | string>} [toolDefs] tools from `ctx.tools.getAll()`.
 * @returns {string[]} sorted unique full tool names.
 */
export function graphDenyNames(toolDefs = []) {
  const names = new Set(KNOWN_GRAPH_TOOL_NAMES.map((name) => GRAPH_TOOL_PREFIX + name))
  for (const def of toolDefs || []) {
    const name = typeof def === 'string' ? def : def && def.name
    if (typeof name === 'string' && name.startsWith(GRAPH_TOOL_PREFIX)) names.add(name)
  }
  return [...names].sort()
}

/**
 * Build the resolved stdio config for one per-agent MCP client instance.
 * `failOnStartupError` is always false so a missing/crashing binary leaves the
 * graph tools absent instead of throwing into the host startup path. The
 * connection is on-demand so its 17 graph tools never sit in every request:
 * the agent sees one loader and loads only the graph tools it needs.
 *
 * @param {string} cwd matched project root (also the server's watched workspace).
 * @param {object} [settings] `codebaseMemory` settings.
 * @returns {object} config accepted by `@deepseek-ai/dsh-mcp-client`.
 */
export function codebaseMemoryClientConfig(cwd, settings = {}) {
  const s = settings || {}
  const startupTimeoutMs = Number(s.startupTimeoutMs)
  const toolCallTimeoutMs = Number(s.toolCallTimeoutMs)
  return {
    serverName: GRAPH_SERVER_NAME,
    transport: 'stdio',
    command: typeof s.command === 'string' && s.command.length > 0 ? s.command : DEFAULT_CODEBASE_MEMORY_CONFIG.command,
    args: Array.isArray(s.args) ? [...s.args] : [],
    cwd,
    env: s.env && typeof s.env === 'object' && !Array.isArray(s.env) ? { ...s.env } : {},
    startupTimeoutMs: Number.isFinite(startupTimeoutMs) && startupTimeoutMs > 0 ? startupTimeoutMs : DEFAULT_CODEBASE_MEMORY_CONFIG.startupTimeoutMs,
    toolCallTimeoutMs: Number.isFinite(toolCallTimeoutMs) && toolCallTimeoutMs > 0 ? toolCallTimeoutMs : DEFAULT_CODEBASE_MEMORY_CONFIG.toolCallTimeoutMs,
    failOnStartupError: false,
    toolLoading: 'on-demand',
  }
}

function sameNames(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false
  return true
}

/**
 * Create the per-agent graph-query manager for one plugin instance.
 *
 * @param {object} deps
 * @param {object} deps.ctx plugin context (uses `ctx.tools`, `ctx.logger`).
 * @param {{get: () => object}} deps.effectiveConfig live effective-config getter.
 * @param {(p: unknown) => string} deps.normalizePath path normalizer from resolve.js.
 * @param {(cwd: string, allowlist: string[]) => string | null} deps.matchAllowlist allowlist matcher from resolve.js.
 * @param {object} [deps.mcpClient] `@deepseek-ai/dsh-mcp-client` module namespace (tests / preloaded runtime).
 * @param {(ctx: object, agent: object) => object} [deps.createScope] `@deepseek-ai/dsh-scope`'s createScope.
 * @param {() => Promise<{mcpClient: object, createScope: Function}>} [deps.loadRuntime] lazy loader used when modules are not preloaded.
 */
export function createCodebaseMemoryManager(deps) {
  const { ctx, effectiveConfig, normalizePath, matchAllowlist, loadRuntime } = deps || {}
  const entries = new WeakMap()
  const live = new Set()
  let runtime = deps && deps.mcpClient && typeof deps.createScope === 'function'
    ? { mcpClient: deps.mcpClient, createScope: deps.createScope }
    : null
  let runtimePromise = null

  function warn(message, error) {
    const detail = error && error.message ? error.message : error === undefined ? '' : String(error)
    const text = detail ? `${message}: ${detail}` : message
    try {
      if (ctx && ctx.logger && typeof ctx.logger.warn === 'function') {
        ctx.logger.warn(text)
        return
      }
    } catch {
      /* fall through to console */
    }
    console.warn(`[dsh-trellis-sun] ${text}`)
  }

  function load() {
    if (runtime) return Promise.resolve(runtime)
    if (!runtimePromise) {
      runtimePromise = Promise.resolve()
        .then(() => (typeof loadRuntime === 'function' ? loadRuntime() : null))
        .then((loaded) => {
          if (!loaded || !loaded.mcpClient || typeof loaded.createScope !== 'function') {
            throw new Error('codebase-memory integration requires @deepseek-ai/dsh-mcp-client and @deepseek-ai/dsh-scope')
          }
          runtime = loaded
          return runtime
        })
        .catch((error) => {
          runtimePromise = null
          throw error
        })
    }
    return runtimePromise
  }

  function currentDenyNames() {
    let defs = []
    try {
      if (ctx && ctx.tools && typeof ctx.tools.getAll === 'function') defs = ctx.tools.getAll()
    } catch {
      defs = []
    }
    return graphDenyNames(Array.isArray(defs) ? defs : [])
  }

  /**
   * Whether the root registry still offers any graph-prefixed tool that a
   * session could inherit. When the profile-level global mount has been
   * removed and no new tool appeared, there is nothing to mask, so no
   * restriction is installed (keeps other restriction callers unaffected).
   * Registries without `getAll()` stay conservative and receive the fixed mask.
   */
  function hasInheritedGraphTools() {
    try {
      if (ctx && ctx.tools && typeof ctx.tools.getAll === 'function') {
        const defs = ctx.tools.getAll()
        if (Array.isArray(defs)) {
          return defs.some((def) => {
            const name = typeof def === 'string' ? def : def && def.name
            return typeof name === 'string' && name.startsWith(GRAPH_TOOL_PREFIX)
          })
        }
      }
    } catch {
      /* fall through to conservative mask */
    }
    return true
  }

  function liftMask(entry) {
    if (entry.cut) {
      const cut = entry.cut
      entry.cut = null
      try {
        cut()
      } catch (error) {
        warn('failed to lift codebase-memory tool mask', error)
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
      warn('failed to mask codebase-memory tools', error)
    }
  }

  function disposeScope(scope) {
    let result
    try {
      result = scope.dispose()
    } catch (error) {
      warn('failed to dispose codebase-memory MCP client', error)
      return Promise.resolve()
    }
    return Promise.resolve(result).catch((error) => {
      warn('failed to dispose codebase-memory MCP client', error)
    })
  }

  function releaseMount(entry) {
    const scope = entry.scope
    entry.scope = null
    entry.root = null
    if (scope) void disposeScope(scope)
  }

  function ensureEntry(agent) {
    let entry = entries.get(agent)
    if (!entry) {
      entry = { agent, deny: [], cut: null, scope: null, root: null, generation: 0 }
      entries.set(agent, entry)
      live.add(entry)
    }
    return entry
  }

  function mount(entry, rt, root, settings) {
    if (entry.scope) return
    try {
      const scope = rt.createScope(entry.agent.ctx, entry.agent)
      entry.scope = scope
      entry.root = root
      let fiber
      try {
        fiber = scope.ctx.plugin(rt.mcpClient, codebaseMemoryClientConfig(root, settings))
      } catch (error) {
        warn(`codebase-memory MCP client failed to start for ${root}`, error)
        entry.scope = null
        entry.root = null
        void disposeScope(scope)
        return
      }
      if (fiber && typeof fiber.await === 'function') {
        Promise.resolve(fiber.await()).catch((error) => {
          warn(`codebase-memory MCP client failed to start for ${root}`, error)
          if (entry.scope === scope) {
            entry.scope = null
            entry.root = null
            void disposeScope(scope)
          }
        })
      }
    } catch (error) {
      warn(`codebase-memory MCP client failed to start for ${root}`, error)
    }
  }

  /**
   * Reconcile one agent's mask and MCP mount with the current config and cwd.
   * The tool mask is applied synchronously; mounting is synchronous when the
   * runtime modules are already loaded, otherwise the returned promise waits
   * for the lazy import. The promise never rejects.
   *
   * @param {object} agent DSH agent (`agent.session.header.cwd`, `agent.ctx.tools`).
   * @returns {void | Promise<void>}
   */
  function sync(agent) {
    if (!agent) return
    const entry = ensureEntry(agent)
    const cfg = (effectiveConfig && effectiveConfig.get && effectiveConfig.get()) || {}
    const cm = cfg.codebaseMemory || {}
    entry.generation += 1
    const generation = entry.generation

    if (cm.enabled === false) {
      liftMask(entry)
      releaseMount(entry)
      return
    }

    if (hasInheritedGraphTools()) applyMask(entry, currentDenyNames())
    else liftMask(entry)

    const cwd = normalizePath(agent && agent.session && agent.session.header ? agent.session.header.cwd : undefined)
    const allowlist = Array.isArray(cfg.allowlist) ? cfg.allowlist : []
    const root = matchAllowlist(cwd, allowlist)
    if (!root) {
      releaseMount(entry)
      return
    }
    if (entry.root === root && entry.scope) return

    const begin = (rt) => {
      if (entry.generation !== generation) return
      const nowCfg = (effectiveConfig && effectiveConfig.get && effectiveConfig.get()) || {}
      const nowCm = nowCfg.codebaseMemory || {}
      if (nowCm.enabled === false) return
      const nowCwd = normalizePath(agent && agent.session && agent.session.header ? agent.session.header.cwd : undefined)
      const nowAllowlist = Array.isArray(nowCfg.allowlist) ? nowCfg.allowlist : []
      if (matchAllowlist(nowCwd, nowAllowlist) !== root) return
      if (entry.root === root && entry.scope) return
      releaseMount(entry)
      mount(entry, rt, root, nowCm)
    }

    if (runtime) {
      begin(runtime)
      return
    }
    return load()
      .then(begin)
      .catch((error) => {
        warn('codebase-memory integration unavailable; graph tools disabled (fallback: grep/glob/read)', error)
      })
  }

  /**
   * Tear down one agent's mount and lift its restriction mask.
   * @param {object} agent
   * @returns {Promise<void>}
   */
  function dispose(agent) {
    const entry = entries.get(agent)
    if (!entry) return Promise.resolve()
    entries.delete(agent)
    live.delete(entry)
    entry.generation += 1
    liftMask(entry)
    const scope = entry.scope
    entry.scope = null
    entry.root = null
    return scope ? disposeScope(scope) : Promise.resolve()
  }

  /**
   * Tear down every live agent mount (plugin disposal).
   * @returns {Promise<void>}
   */
  function disposeAll() {
    const agents = [...live].map((entry) => entry.agent)
    return Promise.all(agents.map((agent) => dispose(agent))).then(() => undefined)
  }

  return { sync, dispose, disposeAll }
}
