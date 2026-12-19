import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'

import plugin from '../lib/index.js'
import { restrictDenyFor } from '../lib/readonly.js'

const WAIT = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Minimal DSH fs stand-in over a real temp directory. */
function mockFs() {
  const target = (p) => ({ targetKey: path.resolve(p), displayPath: p })
  return {
    sandboxMode: undefined,
    async resolve(p) {
      return target(p)
    },
    async stat(t) {
      try {
        const s = statSync(t.targetKey)
        return s.isFile() ? { type: 'file' } : s.isDirectory() ? { type: 'directory' } : { type: 'other' }
      } catch {
        return undefined
      }
    },
    async readText(t) {
      return readFileSync(t.targetKey, 'utf8')
    },
    async listDir(t) {
      try {
        return readdirSync(t.targetKey, { withFileTypes: true }).map((entry) => ({
          name: entry.name,
          type: entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : 'other',
          target: target(path.join(t.targetKey, entry.name)),
        }))
      } catch {
        return []
      }
    },
    async writeText(t, content) {
      mkdirSync(path.dirname(t.targetKey), { recursive: true })
      writeFileSync(t.targetKey, content)
    },
  }
}

function userMessage(text = 'hello') {
  return { role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } }
}

/** Mount the plugin against a 0.3-shaped tools registry (no `definitions()`). */
async function mountOn03(rootDir, { restrictCalls = [] } = {}) {
  const agent = {
    session: { id: 'sess-03', header: { cwd: rootDir } },
    ctx: {
      tools: {
        restrict(filter) {
          restrictCalls.push(filter)
          return () => {}
        },
      },
    },
  }
  const root = new Context()
  root.provide('fs', mockFs())
  root.provide('skills', {})
  root.provide('tools', {
    register() {
      return () => {}
    },
    getAll() {
      return [
        { name: 'read' },
        { name: 'write' },
        { name: 'edit' },
        { name: 'apply_patch' },
        { name: 'dsh_trellis_sun_task_update' },
        { name: 'dsh_trellis_sun_artifact_update' },
        { name: 'dsh_trellis_sun_task_archive' },
        { name: 'dsh_trellis_sun_ui_update' },
      ]
    },
  })
  root.provide('agents', { currentInitiator: () => agent })

  root.plugin(plugin, { allowlist: [rootDir], enforceReadonlyPlanning: true })
  await WAIT(250)
  return { root, agent }
}

test('DSH 0.3 read-only guard still calls restrict({ deny }) without tools.definitions()', async () => {
  const rootDir = mkdtempSync(path.join(tmpdir(), 'trellis-03-readonly-'))
  const restrictCalls = []
  try {
    mkdirSync(path.join(rootDir, '.trellis'), { recursive: true })
    const { root, agent } = await mountOn03(rootDir, { restrictCalls })
    const message = userMessage()
    const decision = { kind: 'enter', messages: [message] }

    await root.waterfall(
      'agent/pre-step',
      { agent, messages: [message], step: 1, signal: new AbortController().signal },
      () => decision,
    )

    assert.equal(restrictCalls.length, 1, 'restrict({ deny }) must be applied on a 0.3-shaped registry')
    const deny = restrictCalls[0].deny
    for (const name of [
      'write',
      'edit',
      'apply_patch',
      'dsh_trellis_sun_task_update',
      'dsh_trellis_sun_artifact_update',
      'dsh_trellis_sun_task_archive',
      'dsh_trellis_sun_ui_update',
    ]) {
      assert.ok(deny.includes(name), `undecided/read-only deny must include ${name}; got ${JSON.stringify(deny)}`)
    }
  } finally {
    rmSync(rootDir, { recursive: true, force: true })
  }
})

test('read-only deny sets cover apply_patch (default-enabled since DSH 0.2.2-alpha.2)', () => {
  assert.ok(restrictDenyFor('no_task').includes('apply_patch'))
  assert.ok(restrictDenyFor('planning').includes('apply_patch'))
  assert.ok(restrictDenyFor('planning-inline').includes('apply_patch'))
  assert.equal(restrictDenyFor('in_progress'), null)
})

test('agent/pre-step preserves fields on the next() decision such as startsRequestSeries', async () => {
  const rootDir = mkdtempSync(path.join(tmpdir(), 'trellis-03-prestep-'))
  try {
    mkdirSync(path.join(rootDir, '.trellis'), { recursive: true })
    const { root, agent } = await mountOn03(rootDir)
    const message = userMessage()
    const nextDecision = { kind: 'enter', messages: [message], startsRequestSeries: true }

    const out = await root.waterfall(
      'agent/pre-step',
      { agent, messages: [message], step: 1, signal: new AbortController().signal },
      () => nextDecision,
    )

    assert.equal(out.kind, 'enter')
    assert.equal(out.startsRequestSeries, true, 'decision fields besides messages must be preserved')
    assert.ok(
      out.messages.some((entry) => entry && entry.source && entry.source.kind === 'dsh-trellis-sun'),
      'the breadcrumb message must still be injected',
    )
  } finally {
    rmSync(rootDir, { recursive: true, force: true })
  }
})
