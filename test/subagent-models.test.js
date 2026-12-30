import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import { AuxiliaryModel } from '@deepseek-ai/dsh-auxiliary-model'

import plugin from '../lib/index.js'
import {
  SUBAGENT_ROLES,
  SUBAGENT_ROLE_ROUTING_SECTION,
  SUBAGENT_ROLE_ROUTING_ORDER,
  appendSubagentRoleRoutingSection,
  buildSubagentRoleRoutingPrompt,
  declareRoleSlots,
  resolveRoleAgentOptions,
} from '../lib/subagent-models.js'

const REPO = fileURLToPath(new URL('../', import.meta.url))
const ROOT = 'F:/subagent-models-repro'
const OTHER = 'F:/other-proj'
const PARENT_MODEL = { provider: 'deepseek-official', model: 'deepseek-chat' }
const FLASH = { provider: 'deepseek-official', model: 'deepseek-flash' }

function tick() {
  return new Promise((resolve) => setImmediate(resolve))
}

async function waitFor(predicate, label) {
  for (let i = 0; i < 400; i++) {
    if (predicate()) return
    await tick()
  }
  throw new Error('timed out waiting for ' + label)
}

function memoryFs() {
  return {
    sandboxMode: undefined,
    async resolve(p) { return { path: p.replaceAll('\\', '/') } },
    async stat() { return undefined },
    async readText() { return '' },
    async writeText() {},
    async listDir() { return [] },
  }
}

function parentAgent(model = PARENT_MODEL) {
  return { session: { id: 'sess-1', header: { cwd: ROOT } }, model: { current: () => model } }
}

function makeSlots(routeForRole) {
  return Object.fromEntries(SUBAGENT_ROLES.map((role) => [
    role.taskId,
    { async resolve() { return routeForRole(role.role) } },
  ]))
}

test('buildSubagentRoleRoutingPrompt lists all three roles with their stage/output and follows the primary model by default', async () => {
  const text = await buildSubagentRoleRoutingPrompt(
    parentAgent(),
    makeSlots(() => ({ route: PARENT_MODEL })),
    undefined,
  )
  for (const role of SUBAGENT_ROLES) assert.match(text, new RegExp(`- ${role.role}：`))
  assert.match(text, /review\.md/)
  assert.match(text, /\.trellis\/reviews\//)
  assert.match(text, /provider/)
  assert.match(text, /reasoning_effort/)
  assert.equal((text.match(/跟随主模型（调用 subagent 时省略 provider\/model\/reasoning_effort）/g) || []).length, 3)
  assert.equal(SUBAGENT_ROLE_ROUTING_SECTION, 'trellis:subagent-roles')
  assert.equal(SUBAGENT_ROLE_ROUTING_ORDER, 960)
})

test('a fixed role route renders provider, model and optional reasoning_effort; an equal route inherits', async () => {
  const slots = makeSlots((role) => {
    if (role === 'review') return { route: { provider: 'deepseek-official', model: 'deepseek-reasoner' }, requestedEffort: 'high' }
    if (role === 'doc-review') return { route: FLASH }
    return { route: PARENT_MODEL }
  })
  const text = await buildSubagentRoleRoutingPrompt(parentAgent(), slots, undefined)
  const lines = text.split('\n')
  const review = lines.find((line) => line.startsWith('- review：'))
  const docReview = lines.find((line) => line.startsWith('- doc-review：'))
  const impl = lines.find((line) => line.startsWith('- impl：'))
  assert.match(review, /provider=`deepseek-official`/)
  assert.match(review, /model=`deepseek-reasoner`/)
  assert.match(review, /reasoning_effort=`high`/)
  assert.match(docReview, /provider=`deepseek-official`/)
  assert.match(docReview, /model=`deepseek-flash`/)
  assert.doesNotMatch(docReview, /reasoning_effort/)
  assert.match(impl, /跟随主模型/)
})

test('slot failures, a missing auxiliary-model service and a missing slots map fall back to follow-primary without throwing', async () => {
  const failing = makeSlots((role) => {
    if (role === 'review') throw Object.assign(new Error('no auxiliary route'), { code: 'AUXILIARY_MODEL_UNAVAILABLE' })
    return { route: PARENT_MODEL }
  })
  const failedText = await buildSubagentRoleRoutingPrompt(parentAgent(), failing, undefined)
  assert.equal((failedText.match(/跟随主模型（调用 subagent 时省略 provider\/model\/reasoning_effort）/g) || []).length, 3)

  const noSlotsText = await buildSubagentRoleRoutingPrompt(parentAgent(), undefined, undefined)
  assert.equal((noSlotsText.match(/跟随主模型（调用 subagent 时省略 provider\/model\/reasoning_effort）/g) || []).length, 3)
  for (const role of SUBAGENT_ROLES) assert.match(noSlotsText, new RegExp(`- ${role.role}：`))
})

test('route resolution is sampled on every call and cancellation is rethrown', async () => {
  let current = { route: FLASH }
  const slots = makeSlots(() => current)
  const first = await buildSubagentRoleRoutingPrompt(parentAgent(), slots, undefined)
  assert.match(first, /model=`deepseek-flash`/)
  current = { route: { provider: 'deepseek-official', model: 'deepseek-reasoner' }, requestedEffort: 'low' }
  const second = await buildSubagentRoleRoutingPrompt(parentAgent(), slots, undefined)
  assert.match(second, /model=`deepseek-reasoner`/)
  assert.match(second, /reasoning_effort=`low`/)

  const controller = new AbortController()
  controller.abort(new Error('stop-here'))
  const aborting = {
    ...makeSlots(() => ({ route: PARENT_MODEL })),
    'trellis-code-review': { async resolve(_primary, signal) { signal.throwIfAborted() } },
  }
  await assert.rejects(
    () => buildSubagentRoleRoutingPrompt(parentAgent(), aborting, controller.signal),
    /stop-here/,
  )
})

test('resolveRoleAgentOptions keeps the old inheritance, fallback and effort semantics', async () => {
  const equal = { async resolve(primary) { return { route: await primary() } } }
  assert.equal(await resolveRoleAgentOptions(parentAgent(), equal, undefined), undefined)
  const failing = { async resolve() { throw Object.assign(new Error('no auxiliary route'), { code: 'AUXILIARY_MODEL_UNAVAILABLE' }) } }
  assert.equal(await resolveRoleAgentOptions(parentAgent(), failing, undefined), undefined)
  const fixed = { async resolve() { return { route: { provider: 'deepseek-official', model: 'deepseek-flash' }, requestedEffort: 'low' } } }
  assert.deepEqual(await resolveRoleAgentOptions(parentAgent(), fixed, undefined), {
    provider: 'deepseek-official',
    model: 'deepseek-flash',
    reasoningEffort: 'low',
  })
})

test('appendSubagentRoleRoutingSection replaces a previous same-name section and carries a finite order + string text', () => {
  const base = [{ name: 'persona', text: 'hello' }, { name: SUBAGENT_ROLE_ROUTING_SECTION, text: 'old' }]
  const one = appendSubagentRoleRoutingSection(base, 'new text')
  const matching = one.filter((section) => section.name === SUBAGENT_ROLE_ROUTING_SECTION)
  assert.equal(matching.length, 1)
  assert.equal(matching[0].text, 'new text')
  assert.ok(Number.isFinite(matching[0].order))
  assert.equal(matching[0].order, SUBAGENT_ROLE_ROUTING_ORDER)
  assert.equal(one.some((section) => section.name === 'persona'), true)
})

async function mountPlugin(t, { withSubagents = true } = {}) {
  const ctx = new Context()
  const tools = new Map()
  ctx.provide('fs', memoryFs())
  ctx.provide('skills', {})
  ctx.provide('tools', {
    register(definition) {
      tools.set(definition.name, definition)
      return () => tools.delete(definition.name)
    },
  })
  ctx.provide('sessions', { get: () => undefined })
  ctx.provide('webServer', { register() { return () => {} } })
  if (withSubagents) ctx.provide('subagents', { maxActiveSubagents: 8 })
  const fork = ctx.plugin(plugin, { allowlist: [ROOT] })
  t.after(() => fork.dispose())
  await waitFor(() => tools.has('dsh_trellis_sun_ui_update'), 'plugin tools')
  return { ctx, tools }
}

async function assembleFor(ctx, cwd) {
  const session = { id: 'sess-1', header: { cwd } }
  const base = { sections: [{ name: 'persona', text: 'you are helpful' }], tools: [] }
  return ctx.waterfall('system-prompt/assemble', base, { agent: parentAgent(), session }, () => base)
}

test('assemble injects trellis:subagent-roles only for allowlisted agents when the subagents service exists', async (t) => {
  const m = await mountPlugin(t)
  const out = await assembleFor(m.ctx, ROOT)
  const section = out.sections.find((s) => s.name === SUBAGENT_ROLE_ROUTING_SECTION)
  assert.ok(section, 'allowlisted assembly must carry the role-routing section')
  assert.equal(typeof section.text, 'string')
  assert.ok(Number.isFinite(section.order))
  assert.match(section.text, /review/)
  assert.match(section.text, /doc-review/)
  assert.match(section.text, /impl/)
  assert.equal(m.tools.has('dsh_trellis_sun_subagent'), false, 'the old custom role tool must not be registered')
  assert.equal(m.tools.has('dsh_trellis_sun_subagent_review'), false)

  const outside = await assembleFor(m.ctx, OTHER)
  assert.equal(outside.sections.some((s) => s.name === SUBAGENT_ROLE_ROUTING_SECTION), false)

  const noSub = await mountPlugin(t, { withSubagents: false })
  const without = await assembleFor(noSub.ctx, ROOT)
  assert.equal(without.sections.some((s) => s.name === SUBAGENT_ROLE_ROUTING_SECTION), false)
})

test('declareRoleSlots still declares the three auxiliary-model slots; patch rows and peer declaration remain', () => {
  const ctx = new Context()
  const slots = declareRoleSlots(ctx)
  assert.deepEqual(
    Object.keys(slots).sort(),
    SUBAGENT_ROLES.map((role) => role.taskId).sort(),
  )
  for (const slot of Object.values(slots)) assert.equal(typeof slot.resolve, 'function')

  const pkg = JSON.parse(readFileSync(path.join(REPO, 'package.json'), 'utf8'))
  assert.equal(pkg.peerDependencies['@deepseek-ai/dsh-auxiliary-model'], '>=0.4.0-rc.1 <0.5.0-0')
  assert.equal(pkg.peerDependenciesMeta['@deepseek-ai/dsh-auxiliary-model'].optional, true)
  const yml = readFileSync(path.join(REPO, 'cordis.patch.yml'), 'utf8').replace(/\r\n/g, '\n')
  for (const role of SUBAGENT_ROLES) {
    assert.match(yml, new RegExp(`- id: auxiliary-model-${role.taskId}\\n\\s+name: '@deepseek-ai/dsh-auxiliary-model/slot'`))
  }
  assert.equal((yml.match(/name: '@deepseek-ai\/dsh-auxiliary-model\/slot'/g) || []).length, 3)
})

test('the three declared auxiliary-model tasks keep primary/inherit defaults, settings namespace and bilingual labels', async () => {
  const ctx = new Context()
  ctx.provide('llm', { async isModelInCatalog(provider, model) { return provider === FLASH.provider && model === FLASH.model } })
  ctx.plugin(AuxiliaryModel, { model: 'automatic', candidates: [FLASH] })
  await waitFor(() => ctx.get('auxiliaryModel') !== undefined, 'auxiliaryModel service')
  declareRoleSlots(ctx)
  await waitFor(() => ctx.get('auxiliaryModel').list().some((task) => task.id.startsWith('trellis-')), 'declared tasks')
  const declared = ctx.get('auxiliaryModel').list().filter((task) => task.id.startsWith('trellis-'))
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

test('skills and READMEs describe prompt-injected native subagent routing and no longer name the custom role tool', () => {
  const texts = [
    ['feat', readFileSync(path.join(REPO, 'skills', 'dsh-trellis-sun-feat', 'SKILL.md'), 'utf8')],
    ['channel', readFileSync(path.join(REPO, 'skills', 'dsh-trellis-sun-channel', 'SKILL.md'), 'utf8')],
    ['work-types', readFileSync(path.join(REPO, 'skills', '_templates', 'work-types.md'), 'utf8')],
  ]
  for (const [name, text] of texts) {
    assert.equal(text.includes('dsh_trellis_sun_subagent'), false, `${name} skill still mentions the removed tool`)
    assert.match(text, /`subagent`/, `${name} skill must mention the official subagent`)
    assert.match(text, /provider.*model.*reasoning_effort|reasoning_effort/, `${name} skill must explain route arguments`)
  }
  const readme = readFileSync(path.join(REPO, 'README.md'), 'utf8')
  const readmeEn = readFileSync(path.join(REPO, 'README_EN.md'), 'utf8')
  assert.equal(readme.includes('dsh_trellis_sun_subagent'), false)
  assert.equal(readmeEn.includes('dsh_trellis_sun_subagent'), false)
  assert.match(readme, /trellis:subagent-roles/)
  assert.match(readmeEn, /trellis:subagent-roles/)
  const changelog = readFileSync(path.join(REPO, 'CHANGELOG.md'), 'utf8')
  assert.match(changelog, /GitHub #13|#13/)
})
