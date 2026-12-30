import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import plugin from '../lib/index.js'
import { SCHEMA, unwrapVolatileConfig } from '../lib/meta.js'
import {
  GRAPH_SERVER_NAME,
  GRAPH_TOOL_PREFIX,
  KNOWN_GRAPH_TOOL_NAMES,
  graphDenyNames,
  codebaseMemoryClientConfig,
  createCodebaseMemoryManager,
} from '../lib/codebase-memory.js'

const REPO = fileURLToPath(new URL('../', import.meta.url))
const ROOT = 'F:/trellis-proj'
const OTHER = 'F:/other-proj'
const SESSION = 'session-codebase-memory'

function fakeAgent(cwd, restrictCalls, lifted = []) {
  return {
    id: 'agent-' + cwd,
    session: { header: { cwd } },
    ctx: {
      tools: {
        restrict(filter) {
          restrictCalls.push(filter)
          return () => { lifted.push(filter) }
        },
      },
    },
  }
}

function makeManager(overrides = {}) {
  const mounts = []
  const disposed = []
  const restrictCalls = []
  const lifted = []
  const state = {
    allowlist: [ROOT],
    codebaseMemory: {
      enabled: true,
      command: 'C:/bin/cbm.exe',
      args: [],
      env: { USERPROFILE: 'C:/cbm-home/profile' },
      startupTimeoutMs: 1234,
    },
  }
  const ctx = {
    tools: {
      getAll: () =>
        overrides.rootTools ?? [
          { name: 'mcp__codebase_memory__search_graph' },
          { name: 'mcp__codebase_memory__future_tool' },
          { name: 'read' },
        ],
    },
  }
  const createScope = (_ctx, agent) => ({
    agent,
    ctx: {
      plugin(mod, config) {
        mounts.push({ agent, mod, config })
        return { await: () => Promise.resolve() }
      },
    },
    dispose: async () => { disposed.push(agent) },
  })
  const mgr = createCodebaseMemoryManager({
    ctx,
    effectiveConfig: { get: () => state },
    normalizePath: (p) => String(p || '').replaceAll('\\', '/').replace(/\/+$/, ''),
    matchAllowlist: (cwd, allowlist) => allowlist.find((root) => cwd === root || cwd.startsWith(root + '/')) || null,
    mcpClient: { marker: 'fake-mcp-client' },
    createScope,
  })
  return { mgr, mounts, disposed, restrictCalls, lifted, state }
}

test('codebaseMemoryClientConfig builds a stdio MCP config rooted at the Trellis project', () => {
  const config = codebaseMemoryClientConfig(ROOT, {
    command: 'C:/bin/cbm.exe',
    args: ['--x'],
    env: { USERPROFILE: 'C:/cbm-home/profile' },
    startupTimeoutMs: 5000,
    toolCallTimeoutMs: 600000,
  })
  assert.deepEqual(config, {
    serverName: GRAPH_SERVER_NAME,
    transport: 'stdio',
    command: 'C:/bin/cbm.exe',
    args: ['--x'],
    cwd: ROOT,
    env: { USERPROFILE: 'C:/cbm-home/profile' },
    startupTimeoutMs: 5000,
    toolCallTimeoutMs: 600000,
    failOnStartupError: false,
    toolLoading: 'on-demand',
  })
  const defaults = codebaseMemoryClientConfig(ROOT, {})
  assert.equal(defaults.serverName, 'codebase_memory')
  assert.equal(defaults.transport, 'stdio')
  assert.equal(defaults.command, 'codebase-memory-mcp')
  assert.deepEqual(defaults.args, [])
  assert.deepEqual(defaults.env, {})
  assert.equal(defaults.startupTimeoutMs, 30000)
  assert.equal(defaults.toolCallTimeoutMs, 600000)
  assert.equal(defaults.failOnStartupError, false)
  assert.equal(defaults.toolLoading, 'on-demand')
  assert.equal(defaults.cwd, ROOT)
})

test('graphDenyNames covers the known 17 tools plus any discovered graph tool and ignores unrelated tools', () => {
  assert.equal(KNOWN_GRAPH_TOOL_NAMES.length, 17)
  assert.equal(GRAPH_TOOL_PREFIX, 'mcp__codebase_memory__')
  const names = graphDenyNames(['mcp__codebase_memory__future_tool', 'mcp__codebase_memory__search_graph', 'read', 'grep'])
  assert.equal(names.length, 18)
  assert.ok(names.includes('mcp__codebase_memory__future_tool'))
  assert.ok(names.includes('mcp__codebase_memory__index_repository'))
  assert.ok(names.includes('mcp__codebase_memory__ingest_traces'))
  assert.ok(!names.includes('read'))
  assert.deepEqual(names, [...names].sort())
})

test('Trellis config schema exposes codebaseMemory settings with safe defaults', () => {
  const resolved = unwrapVolatileConfig(SCHEMA({}))
  assert.equal(resolved.codebaseMemory.enabled, true)
  assert.equal(resolved.codebaseMemory.command, 'codebase-memory-mcp')
  assert.deepEqual(resolved.codebaseMemory.args, [])
  assert.deepEqual(resolved.codebaseMemory.env, {})
  assert.equal(resolved.codebaseMemory.startupTimeoutMs, 30000)
  assert.equal(resolved.codebaseMemory.toolCallTimeoutMs, 600000)
  const custom = unwrapVolatileConfig(SCHEMA({ codebaseMemory: { command: 'C:/bin/cbm.exe', env: { USERPROFILE: 'C:/cbm-home/profile' } } }))
  assert.equal(custom.codebaseMemory.command, 'C:/bin/cbm.exe')
  assert.deepEqual(custom.codebaseMemory.env, { USERPROFILE: 'C:/cbm-home/profile' })
})

test('manager mounts a per-agent MCP client only for allowlisted projects and masks inherited global graph tools', () => {
  const { mgr, mounts, disposed, restrictCalls } = makeManager()
  const allowed = fakeAgent(`${ROOT}/sub`, restrictCalls)
  mgr.sync(allowed)
  assert.equal(mounts.length, 1)
  assert.equal(mounts[0].agent, allowed)
  assert.equal(mounts[0].mod.marker, 'fake-mcp-client')
  assert.equal(mounts[0].config.cwd, ROOT, 'cwd is the matched project root, not a fixed repo')
  assert.equal(mounts[0].config.serverName, 'codebase_memory')
  assert.equal(mounts[0].config.command, 'C:/bin/cbm.exe')
  assert.equal(mounts[0].config.startupTimeoutMs, 1234)
  assert.equal(mounts[0].config.toolLoading, 'on-demand')
  assert.equal(restrictCalls.length, 1)
  assert.ok(restrictCalls[0].deny.includes('mcp__codebase_memory__search_graph'))
  assert.ok(restrictCalls[0].deny.includes('mcp__codebase_memory__future_tool'))
  assert.equal(restrictCalls[0].deny.length, 18)

  // Non-Trellis session: no MCP server is started, and inherited global graph
  // tools are hidden through the per-agent restriction mask.
  const outside = fakeAgent(OTHER, restrictCalls)
  mgr.sync(outside)
  assert.equal(mounts.length, 1)
  assert.equal(restrictCalls.length, 2)
  assert.equal(restrictCalls[1].deny.length, 18)

  // Repeated sync for the same project is idempotent (no second process).
  mgr.sync(allowed)
  assert.equal(mounts.length, 1)
  assert.equal(disposed.length, 0)
})

test('manager follows cwd changes, settings toggles, and disposal', async () => {
  const { mgr, mounts, disposed, lifted, state, restrictCalls } = makeManager()
  const agent = fakeAgent(`${ROOT}/a`, restrictCalls, lifted)
  mgr.sync(agent)
  assert.equal(mounts.length, 1)

  // Moving out of the allowlisted project tears the per-agent server down.
  agent.session.header.cwd = OTHER
  mgr.sync(agent)
  assert.equal(disposed.length, 1)
  assert.equal(mounts.length, 1)

  // Moving into the project mounts a fresh instance rooted at that project.
  agent.session.header.cwd = `${ROOT}/b`
  mgr.sync(agent)
  assert.equal(mounts.length, 2)
  assert.equal(mounts[1].config.cwd, ROOT)

  // Disabling the integration removes both the mount and our deny mask.
  state.codebaseMemory.enabled = false
  mgr.sync(agent)
  assert.equal(disposed.length, 2)
  assert.ok(lifted.length >= 1)

  // Re-enabling then disposing the agent cleans everything up.
  state.codebaseMemory.enabled = true
  mgr.sync(agent)
  assert.equal(mounts.length, 3)
  await mgr.dispose(agent)
  assert.equal(disposed.length, 3)
})

test('the plugin masks inherited global graph tools for non-Trellis sessions on agent/created', async (t) => {
  const ctx = new Context()
  const tools = new Map()
  let markReady
  const ready = new Promise((resolve) => { markReady = resolve })
  ctx.provide('fs', {
    sandboxMode: undefined,
    async resolve(p) { return { path: p.replaceAll('\\', '/') } },
    async stat() { return undefined },
    async readText() { throw new Error('ENOENT') },
    async writeText() {},
    async listDir() { return [] },
  })
  ctx.provide('skills', {})
  ctx.provide('agents', { currentInitiator: () => undefined })
  ctx.provide('tools', {
    register(definition) {
      tools.set(definition.name, definition)
      if (definition.name === 'dsh_trellis_sun_ui_update') markReady()
      return () => tools.delete(definition.name)
    },
    getAll: () => [{ name: 'mcp__codebase_memory__search_graph' }, { name: 'read' }],
  })
  ctx.provide('sessions', { get: () => undefined })
  ctx.provide('webServer', { register() { return () => {} } })
  const fork = ctx.plugin(plugin, { allowlist: [ROOT] })
  t.after(() => fork.dispose())
  await ready

  const restrictCalls = []
  const outside = fakeAgent(OTHER, restrictCalls)
  ctx.emit('agent/created', { agent: outside })
  assert.equal(restrictCalls.length, 2)
  const graphMask = restrictCalls.find((call) => call.deny.includes('mcp__codebase_memory__search_graph'))
  assert.ok(graphMask)
  assert.equal(graphMask.deny.length, 17)
  const trellisMask = restrictCalls.find((call) => call.deny.includes('dsh_trellis_sun_state'))
  assert.ok(trellisMask)
  assert.equal(trellisMask.deny.length, 10)
})

test('graph-query docs describe per-session mounting, repo_path indexing, and the non-Trellis boundary', () => {
  const guide = readFileSync(path.join(REPO, 'skills', '_templates', 'graph-queries.md'), 'utf8')
  assert.match(guide, /按.*(会话|agent|项目).*挂载|会话级.*挂载|per-agent|per-session/i)
  assert.match(guide, /非 Trellis|非Trellis|allowlist/)
  assert.match(guide, /repo_path/)
  assert.match(guide, /index_repository/)
  assert.doesNotMatch(guide, /在桌面 profile 的 `cordis\.patch\.yml` 里挂一个全局/)
})
