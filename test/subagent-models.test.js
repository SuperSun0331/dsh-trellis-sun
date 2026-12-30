import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import { AuxiliaryModel } from '@deepseek-ai/dsh-auxiliary-model'
import plugin from '../lib/index.js'
import { SUBAGENT_ROLES, SUBAGENT_TOOL_NAME, resolveRoleAgentOptions } from '../lib/subagent-models.js'

const REPO = fileURLToPath(new URL('../', import.meta.url))
const ROOT = 'F:/subagent-models-repro'
const SESSION = 'session-subagent-models'
const PARENT_MODEL = { provider: 'deepseek-official', model: 'deepseek-chat' }
const FLASH = { provider: 'deepseek-official', model: 'deepseek-flash' }

function tick() {
  return new Promise((resolve) => setImmediate(resolve))
}

async function waitFor(predicate, label) {
  for (let i = 0; i < 200; i++) {
    if (predicate()) return
    await tick()
  }
  throw new Error('timed out waiting for ' + label)
}

function memoryFs() {
  const files = new Map()
  return {
    sandboxMode: undefined,
    files,
    async resolve(p) { return { path: p.replaceAll('\\', '/') } },
    async stat(target) { return files.has(target.path) ? { type: 'file' } : undefined },
    async readText(target) {
      if (!files.has(target.path)) throw new Error('ENOENT ' + target.path)
      return files.get(target.path)
    },
    async writeText(target, text) { files.set(target.path, text) },
    async listDir() { return [] },
  }
}

function makeLlm(known) {
  const listed = new Set(known.map((r) => `${r.provider}/${r.model}`))
  return { async isModelInCatalog(provider, model) { return listed.has(`${provider}/${model}`) } }
}

function makeSubagents({ maxDepth } = {}) {
  const calls = []
  const service = {
    calls,
    nextError: null,
    maxDepthResolved: undefined,
    async startActivation(request) {
      if (service.nextError) {
        const error = service.nextError
        service.nextError = null
        throw error
      }
      calls.push(request)
      return { name: request.name ?? `agent-${calls.length}` }
    },
  }
  if (maxDepth !== undefined) {
    service.resolveMaxDepth = (value) => { service.maxDepthResolved = value; return maxDepth }
  }
  return service
}

async function mount(t, { subagents, auxiliary, known = [], parentModel = PARENT_MODEL } = {}) {
  const ctx = new Context()
  const tools = new Map()
  const exec = {
    agent: {
      id: 'agent-root',
      session: { id: SESSION, header: { cwd: ROOT } },
      // parentModel: null models a calling agent without a model service.
      ...(parentModel === null ? {} : { model: { current: () => parentModel } }),
    },
    signal: new AbortController().signal,
  }
  ctx.provide('fs', memoryFs())
  ctx.provide('skills', {})
  ctx.provide('tools', {
    register(definition) {
      tools.set(definition.name, definition)
      return () => tools.delete(definition.name)
    },
  })
  ctx.provide('sessions', { get: (id) => (id === SESSION ? exec.agent.session : undefined) })
  ctx.provide('webServer', { register() { return () => {} } })
  if (subagents !== undefined) ctx.provide('subagents', subagents)
  if (auxiliary !== undefined) {
    ctx.provide('llm', makeLlm(known))
    ctx.plugin(AuxiliaryModel, {
      model: auxiliary.model ?? 'automatic',
      ...(auxiliary.reasoningEffort === undefined ? {} : { reasoningEffort: auxiliary.reasoningEffort }),
      candidates: auxiliary.candidates ?? [],
    })
    await waitFor(() => ctx.get('auxiliaryModel') !== undefined, 'auxiliaryModel service')
  }
  const fork = ctx.plugin(plugin, { allowlist: [ROOT] })
  t.after(() => fork.dispose())
  await waitFor(() => tools.has('dsh_trellis_sun_ui_update'), 'plugin tools')
  if (subagents !== undefined) {
    await waitFor(() => tools.has(SUBAGENT_TOOL_NAME), 'role tool')
  } else {
    await tick()
    await tick()
  }
  const auxiliaryModel = ctx.get('auxiliaryModel')
  const call = (toolName, args = {}, execOverride) => tools.get(toolName).execute(args, execOverride ?? exec)
  return { ctx, tools, exec, call, auxiliaryModel }
}

test('the role tool mirrors the spawn subagent contract and inherits the parent model by default', async (t) => {
  const subagents = makeSubagents({ maxDepth: 2 })
  const m = await mount(t, { subagents })
  assert.equal(SUBAGENT_ROLES.length, 3)
  const def = m.tools.get(SUBAGENT_TOOL_NAME)
  assert.ok(def, SUBAGENT_TOOL_NAME + ' registered')
  assert.deepEqual(def.parameters.required, ['role', 'description', 'prompt'])
  assert.deepEqual(Object.keys(def.parameters.properties), ['role', 'description', 'name', 'prompt'])
  assert.deepEqual(def.output.schema.required, ['kind', 'name'])
  assert.equal(def.output.schema.properties.kind.const, 'activation')
  assert.equal(def.host, 'independent')
  assert.equal(def.guidance.section, 'tool:subagent')
  assert.equal(def.guidance.order, 'TOOL_SUBAGENT')
  assert.equal(def.isConcurrencySafe({ role: 'review', description: 'Review change', prompt: 'Do it' }), true)
  assert.deepEqual(def.output.render({}, { kind: 'activation', name: 'reviewer' }), [
    { type: 'text', text: 'started subagent reviewer' },
  ])
  assert.deepEqual(def.output.presentationMeta({}, { kind: 'activation', name: 'reviewer' }), {
    kind: 'activation',
    name: 'reviewer',
  })
  assert.match(def.description, /primary model/)
  for (const role of SUBAGENT_ROLES) assert.ok(def.description.includes(role.role))

  const result = await m.call(SUBAGENT_TOOL_NAME, {
    role: 'review',
    description: 'Review change',
    prompt: 'Review the change',
    name: 'reviewer',
  })
  assert.deepEqual(result, { kind: 'activation', name: 'reviewer' })
  assert.equal(subagents.calls.length, 1)
  const request = subagents.calls[0]
  assert.equal(request.provider, 'spawn')
  assert.equal(request.delivery, 'parent')
  assert.equal(request.label, 'Review change')
  assert.equal(request.name, 'reviewer')
  assert.deepEqual(request.prompt, [{ type: 'text', text: 'Review the change' }])
  assert.equal(request.parent, m.exec.agent)
  assert.equal(request.signal, m.exec.signal)
  assert.equal('agentOptions' in request, false)
  assert.equal(request.maxDepth, 2)
  assert.equal(subagents.maxDepthResolved, undefined)

  await m.call(SUBAGENT_TOOL_NAME, { role: 'impl', description: 'Implement part', prompt: 'Implement it' })
  assert.equal('name' in subagents.calls[1], false)
  assert.equal('agentOptions' in subagents.calls[1], false)

  await assert.rejects(
    () => m.call(SUBAGENT_TOOL_NAME, { role: 'unknown', description: 'Bad', prompt: 'Bad' }),
    /requires role to be one of/,
  )
})

test('three auxiliary-model slots are declared with primary/inherit defaults and bilingual labels', async (t) => {
  const subagents = makeSubagents()
  const m = await mount(t, {
    subagents,
    auxiliary: { model: 'automatic', candidates: [FLASH] },
    known: [FLASH],
  })
  const declared = m.auxiliaryModel.list().filter((task) => task.id.startsWith('trellis-'))
  assert.deepEqual(
    declared.map((task) => task.id).sort(),
    SUBAGENT_ROLES.map((role) => role.taskId).sort(),
  )
  for (const task of declared) {
    assert.equal(task.defaultModel, 'primary')
    assert.equal(task.defaultEffort, 'inherit')
    assert.equal(task.settingsNs, `auxiliary-model-${task.id}`)
    assert.equal(typeof task.label, 'object')
    assert.ok(task.label.en && task.label.zh)
  }
})

test('missing or primary preference keeps parent inheritance', async (t) => {
  const subagents = makeSubagents()
  const m = await mount(t, {
    subagents,
    auxiliary: { model: 'automatic', candidates: [FLASH] },
    known: [FLASH],
  })
  const dispose = m.auxiliaryModel.registerPreference('trellis-code-review', () => ({ model: 'primary' }))
  t.after(() => dispose())
  await m.call(SUBAGENT_TOOL_NAME, { role: 'review', description: 'Review', prompt: 'Review' })
  await m.call(SUBAGENT_TOOL_NAME, { role: 'doc-review', description: 'Docs', prompt: 'Review docs' })
  assert.equal('agentOptions' in subagents.calls[0], false)
  assert.equal('agentOptions' in subagents.calls[1], false)
})

test('an auxiliary preference routes only that role through the shared auxiliary model', async (t) => {
  const subagents = makeSubagents()
  const m = await mount(t, {
    subagents,
    auxiliary: { model: 'automatic', candidates: [FLASH] },
    known: [FLASH],
  })
  const dispose = m.auxiliaryModel.registerPreference('trellis-code-review', () => ({ model: 'auxiliary' }))
  t.after(() => dispose())
  await m.call(SUBAGENT_TOOL_NAME, { role: 'review', description: 'Review', prompt: 'Review' })
  await m.call(SUBAGENT_TOOL_NAME, { role: 'doc-review', description: 'Docs', prompt: 'Docs' })
  await m.call(SUBAGENT_TOOL_NAME, { role: 'impl', description: 'Impl', prompt: 'Impl' })
  assert.deepEqual(subagents.calls[0].agentOptions, FLASH)
  assert.equal('agentOptions' in subagents.calls[1], false)
  assert.equal('agentOptions' in subagents.calls[2], false)
})

test('fixed role routes carry reasoning effort and preference changes apply on the next call', async (t) => {
  const subagents = makeSubagents()
  const m = await mount(t, {
    subagents,
    auxiliary: { model: 'automatic', candidates: [FLASH], reasoningEffort: 'low' },
    known: [FLASH],
  })
  let pref = { model: { provider: 'deepseek-official', model: 'deepseek-reasoner' }, reasoningEffort: 'high' }
  const dispose = m.auxiliaryModel.registerPreference('trellis-doc-review', () => pref)
  t.after(() => dispose())

  await m.call(SUBAGENT_TOOL_NAME, { role: 'doc-review', description: 'Docs', prompt: 'Docs' })
  assert.deepEqual(subagents.calls[0].agentOptions, {
    provider: 'deepseek-official',
    model: 'deepseek-reasoner',
    reasoningEffort: 'high',
  })
  pref = { model: { provider: 'deepseek-official', model: 'deepseek-flash' } }
  await m.call(SUBAGENT_TOOL_NAME, { role: 'doc-review', description: 'Docs', prompt: 'Docs' })
  assert.deepEqual(subagents.calls[1].agentOptions, FLASH)
  pref = { model: 'primary' }
  await m.call(SUBAGENT_TOOL_NAME, { role: 'doc-review', description: 'Docs', prompt: 'Docs' })
  assert.equal('agentOptions' in subagents.calls[2], false)

  const disposeImpl = m.auxiliaryModel.registerPreference('trellis-impl', () => ({ model: 'auxiliary' }))
  t.after(() => disposeImpl())
  await m.call(SUBAGENT_TOOL_NAME, { role: 'impl', description: 'Impl', prompt: 'Impl' })
  assert.deepEqual(subagents.calls[3].agentOptions, {
    provider: 'deepseek-official',
    model: 'deepseek-flash',
    reasoningEffort: 'low',
  })
})

test('resolution failures fall back to parent inheritance and cancellation is rethrown', async (t) => {
  const subagents = makeSubagents()
  const m = await mount(t, {
    subagents,
    auxiliary: { model: 'automatic', candidates: [] },
    known: [],
    parentModel: null,
  })
  const dispose = m.auxiliaryModel.registerPreference('trellis-code-review', () => ({ model: 'auxiliary' }))
  t.after(() => dispose())

  const result = await m.call(SUBAGENT_TOOL_NAME, { role: 'review', description: 'Review', prompt: 'Review' })
  assert.deepEqual(result, { kind: 'activation', name: 'agent-1' })
  assert.equal('agentOptions' in subagents.calls[0], false)

  const controller = new AbortController()
  controller.abort(new Error('cancelled by test'))
  const callsBefore = subagents.calls.length
  await assert.rejects(
    () =>
      m.call(
        SUBAGENT_TOOL_NAME,
        { role: 'review', description: 'Review', prompt: 'Review' },
        { ...m.exec, signal: controller.signal },
      ),
    /cancelled by test/,
  )
  assert.equal(subagents.calls.length, callsBefore)
})

test('without the subagents service only the role tools are absent', async (t) => {
  const m = await mount(t, {})
  assert.equal(m.tools.has(SUBAGENT_TOOL_NAME), false)
  assert.equal(m.tools.has('dsh_trellis_sun_state'), true)
  assert.deepEqual(plugin.inject, ['fs', 'skills', 'tools'])
})

test('delegation requires a calling agent and propagates startActivation errors unchanged', async (t) => {
  const subagents = makeSubagents()
  const m = await mount(t, { subagents })
  await assert.rejects(
    () =>
      m.call(
        SUBAGENT_TOOL_NAME,
        { role: 'review', description: 'Review', prompt: 'Review' },
        { signal: m.exec.signal },
      ),
    /\[trellis\/subagent_model\].*requires a calling agent/,
  )
  const boom = Object.assign(new Error('unsupported effort'), { code: 'UNSUPPORTED_REASONING_EFFORT' })
  subagents.nextError = boom
  await assert.rejects(
    () => m.call(SUBAGENT_TOOL_NAME, { role: 'review', description: 'Review', prompt: 'Review' }),
    (error) => error === boom && error.code === 'UNSUPPORTED_REASONING_EFFORT',
  )
  await m.call(SUBAGENT_TOOL_NAME, { role: 'review', description: 'Review', prompt: 'Review' })
  assert.equal('maxDepth' in subagents.calls[0], false)
})

test('resolveRoleAgentOptions omits inheritance-equivalent routes, falls back on slot failures, and rethrows cancellation', async () => {
  const parent = { model: { current: () => PARENT_MODEL } }
  const equalSlot = {
    async resolve(primary) {
      const route = await primary()
      return { route, configure: () => ({}) }
    },
  }
  assert.equal(await resolveRoleAgentOptions(parent, equalSlot, undefined), undefined)

  const failingSlot = {
    async resolve(_primary, signal) {
      signal?.throwIfAborted?.()
      throw Object.assign(new Error('no auxiliary route'), { code: 'AUXILIARY_MODEL_UNAVAILABLE' })
    },
  }
  assert.equal(await resolveRoleAgentOptions(parent, failingSlot, undefined), undefined)

  const controller = new AbortController()
  controller.abort(new Error('stop-here'))
  await assert.rejects(
    () => resolveRoleAgentOptions(parent, failingSlot, controller.signal),
    /stop-here/,
  )

  const differentSlot = {
    async resolve() {
      return {
        route: { provider: 'deepseek-official', model: 'deepseek-flash' },
        requestedEffort: 'low',
        configure: () => ({}),
      }
    },
  }
  assert.deepEqual(await resolveRoleAgentOptions(parent, differentSlot, undefined), {
    provider: 'deepseek-official',
    model: 'deepseek-flash',
    reasoningEffort: 'low',
  })
})

test('bundle patch, package declarations and docs expose the role routing contract', () => {
  const pkg = JSON.parse(readFileSync(path.join(REPO, 'package.json'), 'utf8'))
  assert.equal(pkg.peerDependencies['@deepseek-ai/dsh-auxiliary-model'], '>=0.4.0-rc.1 <0.5.0-0')
  assert.equal(pkg.peerDependenciesMeta['@deepseek-ai/dsh-auxiliary-model'].optional, true)
  assert.equal(pkg.devDependencies['@deepseek-ai/dsh-auxiliary-model'], '0.4.0-rc.1')

  const yml = readFileSync(path.join(REPO, 'cordis.patch.yml'), 'utf8').replace(/\r\n/g, '\n')
  for (const role of SUBAGENT_ROLES) {
    const row = new RegExp(`- id: auxiliary-model-${role.taskId}\\n\\s+name: '@deepseek-ai/dsh-auxiliary-model/slot'`)
    assert.match(yml, row)
  }
  assert.equal((yml.match(/name: '@deepseek-ai\/dsh-auxiliary-model\/slot'/g) || []).length, 3)
  const slotBlock = yml.slice(yml.indexOf('- id: auxiliary-model-trellis-code-review'))
  assert.doesNotMatch(slotBlock, /^[ \t]+config:/m)

  const compat = readFileSync(path.join(REPO, 'test', 'dsh-04-compat.test.js'), 'utf8')
  assert.match(compat, /'@deepseek-ai\/dsh-auxiliary-model'/)

  const feat = readFileSync(path.join(REPO, 'skills', 'dsh-trellis-sun-feat', 'SKILL.md'), 'utf8')
  const workTypes = readFileSync(path.join(REPO, 'skills', '_templates', 'work-types.md'), 'utf8')
  const channel = readFileSync(path.join(REPO, 'skills', 'dsh-trellis-sun-channel', 'SKILL.md'), 'utf8')
  for (const [name, text] of [['feat', feat], ['work-types', workTypes], ['channel', channel]]) {
    assert.ok(text.includes(SUBAGENT_TOOL_NAME), `${name} skill mentions ${SUBAGENT_TOOL_NAME}`)
    for (const role of SUBAGENT_ROLES) assert.ok(text.includes(role.role), `${name} skill mentions role ${role.role}`)
  }
  for (const [name, text] of [['feat', feat], ['work-types', workTypes], ['channel', channel]]) {
    assert.match(text, /回退.{0,8}官方 `subagent`|回退官方 `subagent`/, `${name} skill states the official subagent fallback`)
  }

  const readme = readFileSync(path.join(REPO, 'README.md'), 'utf8')
  const readmeEn = readFileSync(path.join(REPO, 'README_EN.md'), 'utf8')
  const changelog = readFileSync(path.join(REPO, 'CHANGELOG.md'), 'utf8')
  for (const [name, text] of [['README.md', readme], ['README_EN.md', readmeEn], ['CHANGELOG.md', changelog]]) {
    assert.ok(text.includes(SUBAGENT_TOOL_NAME), `${name} mentions ${SUBAGENT_TOOL_NAME}`)
    for (const role of SUBAGENT_ROLES) assert.ok(text.includes(role.role), `${name} mentions role ${role.role}`)
    assert.match(text, /auxiliary-model|辅助模型/)
  }
})
