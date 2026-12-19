import test from 'node:test'
import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'

import plugin from '../lib/index.js'
import { createTaskRecord, findActiveTaskSlug } from '../lib/task.js'

const ROOT = 'F:/binding-repro'
const OLD = 'issue-10-20-old'
const NEW = 'issue-10-21-new'
const DONE = 'issue-10-20-done'
const SESSION = 'session-current'
const exec = { agent: { session: { id: SESSION, header: { cwd: ROOT } } } }
const recordExec = { sessionId: SESSION }
const createArgs = (slug) => ({ slug, title: slug, workType: 'issue', status: 'planning', mode: 'standard', stage: 'report' })

const key = (rel) => `${ROOT}/${rel}`.replaceAll('\\', '/')
const pointerKey = key(`.trellis/.runtime/sessions/${SESSION}.json`)
const taskJsonKey = (slug) => key(`.trellis/tasks/${slug}/task.json`)

function memoryFs() {
  const files = new Map()
  const fs = {
    files,
    sandboxMode: undefined,
    afterWrite: null,
    async resolve(p) {
      return { path: p.replaceAll('\\', '/') }
    },
    async stat(target) {
      return files.has(target.path) ? { type: 'file' } : undefined
    },
    async readText(target) {
      if (!files.has(target.path)) throw new Error('ENOENT')
      return files.get(target.path)
    },
    async writeText(target, text) {
      files.set(target.path, text)
      await fs.afterWrite?.(target.path, text)
    },
    async listDir(target) {
      const prefix = target.path + '/'
      return [...files.keys()]
        .filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
        .map((p) => ({ name: p.slice(prefix.length), target: { path: p } }))
    },
  }
  return fs
}

async function mount(t, fs, config = {}) {
  const ctx = new Context()
  const tools = new Map()
  let markReady
  const ready = new Promise((resolve) => { markReady = resolve })
  ctx.provide('fs', fs)
  ctx.provide('skills', { registerProvider: () => () => {} })
  ctx.provide('tools', {
    register(definition) {
      tools.set(definition.name, definition)
      if (definition.name === 'dsh_trellis_sun_task_unbind') markReady()
      return () => tools.delete(definition.name)
    },
  })
  ctx.provide('agents', { currentInitiator: () => undefined })
  const fork = ctx.plugin(plugin, { allowlist: [ROOT], ...config })
  t.after(() => fork.dispose())
  await ready
  return {
    tools,
    call: (name, args = {}, callExec = exec) => tools.get(name).execute(args, callExec),
  }
}

test('bind/unbind tools switch the session pointer and preserve platform fields', async (t) => {
  const fs = memoryFs()
  const { call } = await mount(t, fs)
  assert.equal((await createTaskRecord(fs, ROOT, createArgs(OLD), recordExec)).ok, true)
  assert.equal((await createTaskRecord(fs, ROOT, createArgs(NEW), {})).ok, true)
  assert.equal((await createTaskRecord(fs, ROOT, { ...createArgs(DONE), status: 'completed' }, {})).ok, true)
  assert.equal(await findActiveTaskSlug(fs, ROOT, SESSION), OLD)

  const bound = await call('dsh_trellis_sun_task_bind', { slug: NEW })
  assert.equal(bound.ok, true)
  assert.equal(bound.error, null)
  assert.equal(bound.slug, NEW)
  assert.equal(bound.taskDir, `.trellis/tasks/${NEW}`)
  assert.equal(bound.status, 'planning')
  assert.equal(bound.workType, 'issue')
  assert.equal(bound.stage, 'report')
  assert.equal(bound.phase, 'planning')
  assert.equal(bound.sessionFile, `${SESSION}.json`)
  assert.equal(await findActiveTaskSlug(fs, ROOT, SESSION), NEW)

  // Platform fields on the session pointer survive an unbind.
  const pointer = JSON.parse(fs.files.get(pointerKey))
  fs.files.set(pointerKey, JSON.stringify({ ...pointer, platform: 'web', last_seen_at: 't1' }))

  const unbound = await call('dsh_trellis_sun_task_unbind', {})
  assert.equal(unbound.ok, true)
  assert.equal(unbound.error, null)
  assert.equal(unbound.currentTask, null)
  assert.equal(unbound.sessionFile, `${SESSION}.json`)
  assert.equal(await findActiveTaskSlug(fs, ROOT, SESSION), null)
  const afterUnbind = JSON.parse(fs.files.get(pointerKey))
  assert.equal(afterUnbind.current_task, null)
  assert.equal(afterUnbind.platform, 'web')
  assert.equal(afterUnbind.last_seen_at, 't1')

  // After unbinding, the escape hatch is available again.
  const skipped = await call('dsh_trellis_sun_task_skip', {})
  assert.equal(skipped.ok, true)
  assert.equal(skipped.skipped, true)
  const afterSkip = JSON.parse(fs.files.get(pointerKey))
  assert.equal(afterSkip.skipped, true)
  assert.equal(afterSkip.platform, 'web')
})

test('rejected binds return structured errors and never touch the session pointer', async (t) => {
  const fs = memoryFs()
  const { call } = await mount(t, fs)
  assert.equal((await createTaskRecord(fs, ROOT, createArgs(OLD), recordExec)).ok, true)
  assert.equal((await createTaskRecord(fs, ROOT, { ...createArgs(DONE), status: 'completed' }, {})).ok, true)
  fs.files.set(taskJsonKey('issue-10-20-bad-json'), '{ not-json')
  fs.files.set(
    taskJsonKey('issue-10-20-bad-status'),
    JSON.stringify({ title: 'bad', status: 'weird', work: { type: 'issue' } }),
  )
  const before = fs.files.get(pointerKey)

  for (const slug of [
    '',
    '../escape',
    'a/b',
    '..',
    'issue-10-20-missing',
    'issue-10-20-bad-json',
    'issue-10-20-bad-status',
    DONE,
  ]) {
    const result = await call('dsh_trellis_sun_task_bind', { slug })
    assert.equal(result.ok, false, `slug ${JSON.stringify(slug)} must be rejected`)
    assert.equal(typeof result.error, 'string', `slug ${JSON.stringify(slug)} must explain the rejection`)
    assert.equal(result.sessionFile, null)
    assert.equal(fs.files.get(pointerKey), before, `slug ${JSON.stringify(slug)} must not touch the pointer`)
  }
  const completed = await call('dsh_trellis_sun_task_bind', { slug: DONE })
  assert.match(completed.error, /已完成/)
  assert.equal(await findActiveTaskSlug(fs, ROOT, SESSION), OLD)
})

test('bind and unbind accept an explicit cwd and reject projects outside the allowlist', async (t) => {
  const fs = memoryFs()
  const { call } = await mount(t, fs)
  assert.equal((await createTaskRecord(fs, ROOT, createArgs(OLD), recordExec)).ok, true)
  const unbind = await call('dsh_trellis_sun_task_unbind', { cwd: 'F:/not-allowlisted' })
  assert.equal(unbind.ok, false)
  assert.equal(unbind.currentTask, null)
  const bind = await call('dsh_trellis_sun_task_bind', { slug: NEW, cwd: 'F:/not-allowlisted' })
  assert.equal(bind.ok, false)
  assert.equal(bind.sessionFile, null)
  assert.match(bind.error, /allowlist/)

  const result = await call('dsh_trellis_sun_task_unbind', { cwd: ROOT })
  assert.equal(result.ok, true)
  assert.equal(await findActiveTaskSlug(fs, ROOT, SESSION), null)
})
