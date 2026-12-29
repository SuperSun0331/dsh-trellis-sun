import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import plugin from '../lib/index.js'
import { collectNewHumanSignoffs, createTaskRecord, updateTaskRecord } from '../lib/task.js'
import { formatStepPrompt } from '../lib/breadcrumb.js'

const REPO = fileURLToPath(new URL('../', import.meta.url))
const ROOT = 'F:/human-gate-repro'
const SLUG = 'feat-12-29-demo'
const SESSION = 'session-human-gate'
const APPROVE = '确认通过 / Approve'
const REJECT = '驳回 / Reject'
const PREFIX = '[trellis/human_gate]'

function memoryFs() {
  const files = new Map()
  const writes = []
  const fs = {
    sandboxMode: undefined,
    files,
    writes,
    async resolve(p) { return { path: p.replaceAll('\\', '/') } },
    async stat(target) { return files.has(target.path) ? { type: 'file' } : undefined },
    async readText(target) {
      if (!files.has(target.path)) throw new Error('ENOENT ' + target.path)
      return files.get(target.path)
    },
    async writeText(target, text) {
      writes.push({ path: target.path, text })
      files.set(target.path, text)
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

function diskFs(root) {
  const target = (p) => ({ targetKey: path.resolve(p), displayPath: p })
  return {
    sandboxMode: undefined,
    async resolve(p) { return target(p) },
    async stat(t) {
      try {
        const s = statSync(t.targetKey)
        return s.isFile() ? { type: 'file' } : s.isDirectory() ? { type: 'dir' } : { type: 'other' }
      } catch { return undefined }
    },
    async readText(t) { return readFileSync(t.targetKey, 'utf8') },
    async listDir(t) {
      return readdirSync(t.targetKey, { withFileTypes: true }).map((entry) => ({
        name: entry.name,
        target: target(path.join(t.targetKey, entry.name)),
      }))
    },
    async writeText(t, content) {
      mkdirSync(path.dirname(t.targetKey), { recursive: true })
      writeFileSync(t.targetKey, content)
    },
  }
}

function fileKey(root, rel) {
  return root.replaceAll('\\', '/') + '/' + rel
}

function readTaskText(fs, root = ROOT, slug = SLUG) {
  return fs.files.get(fileKey(root, `.trellis/tasks/${slug}/task.json`))
}

function readTask(fs, root = ROOT, slug = SLUG) {
  return JSON.parse(readTaskText(fs, root, slug))
}

function makeAsk(outcome) {
  const calls = []
  const service = {
    async ask(request) {
      calls.push(request)
      if (outcome instanceof Error) throw outcome
      if (typeof outcome === 'function') return outcome(request)
      if (outcome === undefined) return { answers: [{ id: 'human-verification', selected: [APPROVE] }] }
      return outcome
    },
  }
  return { service, calls }
}

function codedError(code, message = code) {
  return Object.assign(new Error(message), { code })
}

async function mount(t, fs, { root = ROOT, userQuestions, config = {} } = {}) {
  const ctx = new Context()
  const tools = new Map()
  let markReady
  const ready = new Promise((resolve) => { markReady = resolve })
  const exec = {
    agent: { id: 'agent-root', session: { id: SESSION, header: { cwd: root } } },
    signal: new AbortController().signal,
  }
  ctx.provide('fs', fs)
  ctx.provide('skills', {})
  ctx.provide('tools', {
    register(definition) {
      tools.set(definition.name, definition)
      if (definition.name === 'dsh_trellis_sun_ui_update') markReady()
      return () => tools.delete(definition.name)
    },
  })
  ctx.provide('sessions', { get: (id) => id === SESSION ? exec.agent.session : undefined })
  ctx.provide('webServer', { register() { return () => {} } })
  if (userQuestions !== undefined) ctx.provide('userQuestions', userQuestions)
  const fork = ctx.plugin(plugin, { allowlist: [root], ...config })
  t.after(() => fork.dispose())
  await ready
  const call = (name, args = {}, execOverride) => tools.get(name).execute(args, execOverride ?? exec)
  return { ctx, tools, call, exec, root }
}

function baseTaskArgs(overrides = {}) {
  return {
    slug: SLUG,
    title: 'Human gate demo',
    workType: 'feat',
    mode: 'standard',
    stage: 'impl',
    status: 'in_progress',
    steps: [{ id: 's1', title: '人工验收步骤', status: 'verifying', verification: 'human' }],
    ...overrides,
  }
}

const SIGNOFF_STEP = { id: 's1', verified: true, verifiedBy: 'human' }

async function seed(m, overrides = {}) {
  const created = await m.call('dsh_trellis_sun_task_create', baseTaskArgs(overrides))
  assert.equal(created.ok, true, 'seed create: ' + created.error)
  return created
}

// ---------------------------------------------------------------------------
// pure classifier
// ---------------------------------------------------------------------------

test('collectNewHumanSignoffs reports only NEW human sign-offs (per step id)', () => {
  const signed = (id, title = 's') => ({ id, title, verification: 'human', verified: true, verifiedBy: 'human' })
  const existing = [signed('a', 'A')]
  // same signed record → nothing new
  assert.deepEqual(collectNewHumanSignoffs(existing, [signed('a', 'A')]), [])
  // new id signed → reported
  assert.deepEqual(collectNewHumanSignoffs(existing, [signed('a', 'A'), signed('b', 'B')]), [signed('b', 'B')])
  // non-human modes never count
  assert.deepEqual(collectNewHumanSignoffs([], [
    { id: 'x', verification: 'ai', verified: true, verifiedBy: 'ai' },
    { id: 'y', verification: 'none', verified: true },
    { id: 'z', verify: true, verified: true, verifiedBy: 'human' }, // legacy verify alias = ai
  ]), [])
  // a human step still needs verifiedBy human
  assert.deepEqual(collectNewHumanSignoffs([], [{ id: 'h', verification: 'human', verified: true, verifiedBy: 'ai' }]), [])
  // existing unverified human → new sign-off reported
  const pendingHuman = [{ id: 'h', verification: 'human', verified: false }]
  assert.equal(collectNewHumanSignoffs(pendingHuman, [signed('h')]).length, 1)
  // previously signed with verifiedBy ai → switching to human counts as new
  const aiSigned = [{ id: 'h', verification: 'human', verified: true, verifiedBy: 'ai' }]
  assert.equal(collectNewHumanSignoffs(aiSigned, [signed('h')]).length, 1)
  // dropping/keeping a side without adding sign-off is never new
  assert.deepEqual(collectNewHumanSignoffs(existing, []), [])
  assert.deepEqual(collectNewHumanSignoffs(existing, [{ id: 'a', title: 'A', verification: 'human', verified: false }]), [])
})

// ---------------------------------------------------------------------------
// AC1: approve path + official payload contract
// ---------------------------------------------------------------------------

test('task_update asks once through userQuestions approval, then writes the human sign-off on approve', async (t) => {
  const fs = memoryFs()
  const ask = makeAsk()
  const m = await mount(t, fs, { userQuestions: ask.service })
  await seed(m)
  assert.equal(ask.calls.length, 0, 'create without a human sign-off asks nothing')

  const res = await m.call('dsh_trellis_sun_task_update', {
    slug: SLUG,
    step: { id: 's1', verified: true, verifiedBy: 'human', verificationNotes: 'owner ok' },
  })
  assert.equal(res.ok, true, res.error)
  assert.equal(ask.calls.length, 1)

  const req = ask.calls[0]
  assert.equal(req.questions.length, 1)
  const q = req.questions[0]
  assert.equal(q.id, 'human-verification')
  assert.equal(q.intent.kind, 'approval')
  assert.equal(q.options.length, 2)
  assert.equal(q.intent.approve, q.options[0].label)
  assert.equal(q.intent.reject, q.options[1].label)
  assert.notEqual(q.options[0].label, q.options[1].label)
  assert.equal(q.options[0].label, APPROVE)
  assert.equal(q.options[1].label, REJECT)
  // official validateAsk constraints + the deliberate omission of display/wait/timeoutMs
  assert.equal('display' in q || q.intent.display !== undefined, false)
  assert.equal(q.intent.remember, undefined)
  assert.equal(q.multiSelect, undefined)
  assert.equal('wait' in req, false)
  assert.equal('timeoutMs' in req, false)
  // readable bilingual copy lives in question/detail/options
  assert.match(q.question, /人工验收/)
  assert.match(q.question, /Human verification/)
  assert.match(q.detail, /feat-12-29-demo/)
  assert.match(q.detail, /Human gate demo/)
  assert.match(q.detail, /s1/)
  assert.match(q.detail, /人工验收步骤/)
  assert.match(q.detail, /Approve/)
  // caller identity is passed through
  assert.equal(req.agent, m.exec.agent)
  assert.equal(req.signal, m.exec.signal)

  const saved = readTask(fs)
  assert.equal(saved.steps[0].verified, true)
  assert.equal(saved.steps[0].verifiedBy, 'human')
  assert.equal(saved.steps[0].verificationNotes, 'owner ok')

  // completing the signed step in a later call never re-asks
  const done = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: { id: 's1', status: 'completed' } })
  assert.equal(done.ok, true, done.error)
  assert.equal(ask.calls.length, 1)
  assert.equal(readTask(fs).steps[0].status, 'completed')
})

test('task_create with newly signed human steps asks exactly once and lists every new step', async (t) => {
  const fs = memoryFs()
  const ask = makeAsk()
  const m = await mount(t, fs, { userQuestions: ask.service })
  const res = await m.call('dsh_trellis_sun_task_create', baseTaskArgs({
    steps: [
      { id: 's1', title: '步骤一', status: 'verifying', verification: 'human', verified: true, verifiedBy: 'human' },
      { id: 's2', title: '步骤二', status: 'verifying', verification: 'human', verified: true, verifiedBy: 'human' },
    ],
  }))
  assert.equal(res.ok, true, res.error)
  assert.equal(ask.calls.length, 1)
  const detail = ask.calls[0].questions[0].detail
  assert.match(detail, /s1: 步骤一/)
  assert.match(detail, /s2: 步骤二/)
  const saved = readTask(fs)
  assert.equal(saved.steps[0].verifiedBy, 'human')
  assert.equal(saved.steps[1].verifiedBy, 'human')
})

// ---------------------------------------------------------------------------
// AC2: reject / skip / empty / custom / non-unique selection
// ---------------------------------------------------------------------------

test('non-approval answers fail closed with the human_gate prefix and zero writes', async (t) => {
  const outcomes = [
    ['reject', { answers: [{ id: 'human-verification', selected: [REJECT] }] }],
    ['empty selection', { answers: [{ id: 'human-verification', selected: [] }] }],
    ['custom text', { answers: [{ id: 'human-verification', selected: [APPROVE], custom: 'do it later' }] }],
    ['both selected', { answers: [{ id: 'human-verification', selected: [APPROVE, REJECT] }] }],
    ['missing answer item', { answers: [] }],
    ['malformed answer', {}],
  ]
  for (const [name, outcome] of outcomes) {
    const fs = memoryFs()
    const ask = makeAsk(outcome)
    const m = await mount(t, fs, { userQuestions: ask.service })
    await seed(m)
    const before = readTaskText(fs)
    const writesBefore = fs.writes.length
    const res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: SIGNOFF_STEP })
    assert.equal(res.ok, false, name + ': must not be approved')
    assert.ok(res.error.startsWith(PREFIX), name + ': ' + res.error)
    assert.equal(ask.calls.length, 1, name + ': one question')
    assert.equal(readTaskText(fs), before, name + ': task.json stays byte-identical')
    assert.equal(fs.writes.length, writesBefore, name + ': no write at all')
  }
})

test('a refused task_create leaves no task directory, templates, or runtime pointer', async (t) => {
  const fs = memoryFs()
  const ask = makeAsk({ answers: [{ id: 'human-verification', selected: [REJECT] }] })
  const m = await mount(t, fs, { userQuestions: ask.service })
  const res = await m.call('dsh_trellis_sun_task_create', baseTaskArgs({
    steps: [{ id: 's1', title: '人工验收步骤', status: 'verifying', verification: 'human', verified: true, verifiedBy: 'human' }],
  }))
  assert.equal(res.ok, false)
  assert.ok(res.error.startsWith(PREFIX), res.error)
  assert.equal(ask.calls.length, 1)
  assert.equal(fs.writes.length, 0, 'no task.json, template, or pointer write happened')
  assert.equal(fs.files.size, 0)
})

// ---------------------------------------------------------------------------
// AC3: ask errors map to fail-closed human_gate errors, never throw
// ---------------------------------------------------------------------------

test('ask errors (official codes and unknown) map to human_gate errors with zero writes', async (t) => {
  const cases = [
    ['NO_PROVIDER', /NO_PROVIDER|没有可用的审批应答者/],
    ['DELEGATED_CALLER', /交回父会话\/用户/],
    ['CALLER_NOT_LIVE', /CALLER_NOT_LIVE|存活的用户会话/],
    ['ASK_CANCELLED', /关闭了人工验收审批/],
    ['ASK_ABORTED', /取消\/中止/],
    ['PROVIDER_ERROR', /PROVIDER_ERROR/],
    ['SOMETHING_ELSE', /SOMETHING_ELSE/],
  ]
  for (const [code, hint] of cases) {
    const fs = memoryFs()
    const ask = makeAsk(codedError(code, 'boom ' + code))
    const m = await mount(t, fs, { userQuestions: ask.service })
    await seed(m)
    const before = readTaskText(fs)
    const res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: SIGNOFF_STEP })
    assert.equal(res.ok, false, code)
    assert.ok(res.error.startsWith(PREFIX), code + ': ' + res.error)
    assert.match(res.error, hint, code)
    assert.equal(readTaskText(fs), before, code + ': zero writes')
  }
  // thrown non-Error values are still contained
  const fs = memoryFs()
  const ask = makeAsk(null)
  ask.service.ask = async () => { throw 'plain failure' }
  const m = await mount(t, fs, { userQuestions: ask.service })
  await seed(m)
  const res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: SIGNOFF_STEP })
  assert.equal(res.ok, false)
  assert.ok(res.error.startsWith(PREFIX))
  assert.match(res.error, /unknown/)
  assert.equal(readTask(fs).steps[0].verified, undefined)
})

// ---------------------------------------------------------------------------
// AC3: unavailable channels (no service, no agent, subagent) + parent recovery
// ---------------------------------------------------------------------------

test('no userQuestions service fails closed with an actionable error and zero writes', async (t) => {
  const fs = memoryFs()
  const m = await mount(t, fs)
  await seed(m)
  const before = readTaskText(fs)
  const res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: SIGNOFF_STEP })
  assert.equal(res.ok, false)
  assert.ok(res.error.startsWith(PREFIX), res.error)
  assert.match(res.error, /@deepseek-ai\/dsh-user-questions/)
  assert.match(res.error, /Web/)
  assert.equal(readTaskText(fs), before)
})

test('a call without a calling agent fails closed without asking', async (t) => {
  const fs = memoryFs()
  const ask = makeAsk()
  const m = await mount(t, fs, { userQuestions: ask.service })
  await seed(m)
  const before = readTaskText(fs)
  const res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, cwd: ROOT, step: SIGNOFF_STEP }, { signal: new AbortController().signal })
  assert.equal(res.ok, false)
  assert.ok(res.error.startsWith(PREFIX), res.error)
  assert.match(res.error, /没有可询问的用户会话/)
  assert.equal(ask.calls.length, 0)
  assert.equal(readTaskText(fs), before)
})

test('a delegated subagent fails closed without asking; the root session can then sign the same task', async (t) => {
  const fs = memoryFs()
  const ask = makeAsk()
  const m = await mount(t, fs, { userQuestions: ask.service })
  await seed(m)
  const before = readTaskText(fs)
  const subExec = {
    agent: { id: 'agent-sub', session: { id: 'session-sub', header: { cwd: ROOT, origin: 'subagent' } } },
    signal: m.exec.signal,
  }
  const denied = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: SIGNOFF_STEP }, subExec)
  assert.equal(denied.ok, false)
  assert.ok(denied.error.startsWith(PREFIX), denied.error)
  assert.match(denied.error, /交回父会话\/用户/)
  assert.equal(ask.calls.length, 0, 'subagent origin must not even call ask')
  assert.equal(readTaskText(fs), before, 'subagent attempt wrote nothing')

  // Parent/root session continues: exactly one ask, approved and written.
  const allowed = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: SIGNOFF_STEP })
  assert.equal(allowed.ok, true, allowed.error)
  assert.equal(ask.calls.length, 1)
  assert.equal(ask.calls[0].agent, m.exec.agent)
  assert.equal(readTask(fs).steps[0].verifiedBy, 'human')
  const done = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: { id: 's1', status: 'completed' } })
  assert.equal(done.ok, true, done.error)
  assert.equal(ask.calls.length, 1, 'completion after sign-off never re-asks')
})

// ---------------------------------------------------------------------------
// AC1/AC4: existing signed step kept in a replacement + new step merged in one ask
// ---------------------------------------------------------------------------

test('a steps replacement keeps existing sign-offs and asks once only for the new one', async (t) => {
  const fs = memoryFs()
  const ask = makeAsk()
  const m = await mount(t, fs, { userQuestions: ask.service })
  await seed(m, {
    steps: [
      { id: 's1', title: '人工一', status: 'verifying', verification: 'human' },
      { id: 's2', title: '人工二', status: 'verifying', verification: 'human' },
    ],
  })
  // Sign s1 (first ask).
  assert.equal((await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: { id: 's1', verified: true, verifiedBy: 'human' } })).ok, true)
  assert.equal(ask.calls.length, 1)

  const current = readTask(fs)
  // Replacement keeps s1 signed and introduces s2 signed: one more ask listing only s2.
  const res = await m.call('dsh_trellis_sun_task_update', {
    slug: SLUG,
    steps: [
      current.steps[0],
      { id: 's2', title: '人工二', status: 'verifying', verification: 'human', verified: true, verifiedBy: 'human' },
    ],
  })
  assert.equal(res.ok, true, res.error)
  assert.equal(ask.calls.length, 2)
  const detail = ask.calls[1].questions[0].detail
  assert.match(detail, /s2: 人工二/)
  assert.doesNotMatch(detail, /s1: 人工一/)
  const saved = readTask(fs)
  assert.equal(saved.steps[0].verifiedBy, 'human')
  assert.equal(saved.steps[1].verifiedBy, 'human')

  // Replacing with the same already-signed list asks nothing further.
  const again = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, steps: saved.steps })
  assert.equal(again.ok, true, again.error)
  assert.equal(ask.calls.length, 2)
})

// ---------------------------------------------------------------------------
// AC4: non-sign-off calls never ask
// ---------------------------------------------------------------------------

test('non-sign-off calls are silent; repeats and completion after sign-off never re-ask', async (t) => {
  const fs = memoryFs()
  const ask = makeAsk()
  const m = await mount(t, fs, { userQuestions: ask.service })
  await seed(m, {
    steps: [
      { id: 'a1', title: 'AI 步骤', status: 'verifying', verification: 'ai' },
      { id: 'h1', title: '人工步骤', status: 'verifying', verification: 'human' },
      { id: 'n1', title: '无验证步骤', status: 'pending', verification: 'none' },
    ],
  })
  const call = (args) => m.call('dsh_trellis_sun_task_update', { slug: SLUG, ...args })

  assert.equal((await call({ title: 'Renamed' })).ok, true)
  assert.equal((await call({ step: { id: 'a1', verified: true } })).ok, true)
  assert.equal((await call({ step: { id: 'a1', status: 'completed' } })).ok, true)
  // verification: 'none' completes with no human approval at mount level too
  assert.equal((await call({ step: { id: 'n1', verified: true, status: 'completed' } })).ok, true)
  assert.equal((await call({ step: { id: 'h1', verificationNotes: '待验收' } })).ok, true)
  assert.equal((await call({ step: { id: 'h1', status: 'blocked', blockedReason: '等用户' } })).ok, true)
  assert.equal(ask.calls.length, 0, 'AI/none/notes/blocked updates ask nothing')

  // Sign h1 once (the only ask so far), then repeat/complete/replace/complete task.
  assert.equal((await call({ step: { id: 'h1', verified: true, verifiedBy: 'human' } })).ok, true)
  assert.equal(ask.calls.length, 1)
  // repeated identical sign-off via incremental step → no ask
  assert.equal((await call({ step: { id: 'h1', verified: true, verifiedBy: 'human' } })).ok, true)
  assert.equal(ask.calls.length, 1)
  // blocking happened earlier, now complete the human step
  assert.equal((await call({ step: { id: 'h1', status: 'completed' } })).ok, true)
  assert.equal(ask.calls.length, 1)
  // whole-list replacement with already-signed steps → no ask
  const signed = readTask(fs).steps
  assert.equal((await call({ steps: signed })).ok, true)
  assert.equal(ask.calls.length, 1)
  // completing the task → no ask (all steps persisted as verified/completed)
  const completed = await call({ status: 'completed' })
  assert.equal(completed.ok, true, completed.error)
  assert.equal(ask.calls.length, 1)
})

// ---------------------------------------------------------------------------
// AC4: validation and gates run BEFORE the approval question (0 asks on failure)
// ---------------------------------------------------------------------------

test('validation failures, completion-gate failures and storedGate failures ask nothing and write nothing', async (t) => {
  const fs = memoryFs()
  const ask = makeAsk()
  const m = await mount(t, fs, { userQuestions: ask.service })
  await seed(m, {
    steps: [
      { id: 's1', title: '人工验收步骤', status: 'verifying', verification: 'human' },
      { id: 's2', title: '另一个步骤', status: 'pending' },
    ],
  })
  const before = readTaskText(fs)
  const writesBefore = fs.writes.length

  // unknown slug
  let res = await m.call('dsh_trellis_sun_task_update', { slug: 'feat-01-01-missing', step: SIGNOFF_STEP })
  assert.equal(res.ok, false)
  assert.match(res.error, /任务不存在/)
  // unknown step id
  res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: { id: 'nope', verified: true, verifiedBy: 'human' } })
  assert.equal(res.ok, false)
  assert.match(res.error, /未找到 ID 为 "nope" 的步骤/)
  // invalid verification value
  res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: { id: 's1', verification: 'robot', verified: true, verifiedBy: 'human' } })
  assert.equal(res.ok, false)
  assert.match(res.error, /step\.verification 必须是/)
  // blocked without blockedReason
  res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, step: { id: 's1', status: 'blocked', verified: true, verifiedBy: 'human' } })
  assert.equal(res.ok, false)
  assert.match(res.error, /blockedReason/)
  // stage coupling: a planning-typed stage cannot be stored with status=in_progress → original conflict error, 0 asks
  res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, stage: 'prd', step: SIGNOFF_STEP })
  assert.equal(res.ok, false)
  assert.match(res.error, /status=in_progress 与规划型阶段 "prd" 冲突/)
  // sign-off + task completion while the merged steps are not all completed → checkStepsCompletion rejects before asking
  res = await m.call('dsh_trellis_sun_task_update', { slug: SLUG, status: 'completed', step: SIGNOFF_STEP })
  assert.equal(res.ok, false)
  assert.match(res.error, /\[trellis\/human_gate\]|\[trellis\/steps_incomplete\]|\[trellis\/steps_unverified\]/)
  // full replacement introducing a sign-off + completion while the PERSISTED steps are not clean → storedGate rejects before asking
  res = await m.call('dsh_trellis_sun_task_update', {
    slug: SLUG,
    status: 'completed',
    steps: [{ id: 's1', title: '人工验收步骤', status: 'completed', verification: 'human', verified: true, verifiedBy: 'human' }],
  })
  assert.equal(res.ok, false)
  assert.match(res.error, /\[trellis\/steps_incomplete\]/)

  assert.equal(ask.calls.length, 0, 'no question was asked for any rejected call')
  assert.equal(readTaskText(fs), before)
  assert.equal(fs.writes.length, writesBefore)
})

// ---------------------------------------------------------------------------
// record-layer contract
// ---------------------------------------------------------------------------

test('record layer fails closed without a hook, zero-writes on refusal, and calls the hook only for new sign-offs after all gates', async (t) => {
  const fs = memoryFs()
  const seedNoSig = {
    slug: SLUG, title: 'Record', workType: 'feat', mode: 'standard', stage: 'impl', status: 'in_progress',
    steps: [{ id: 's1', title: '人工', status: 'verifying', verification: 'human' }],
  }
  // create with a prefilled human sign-off and no hook → fail-closed, nothing written
  const refusedCreate = await createTaskRecord(fs, ROOT, {
    ...seedNoSig,
    steps: [{ id: 's1', title: '人工', status: 'verifying', verification: 'human', verified: true, verifiedBy: 'human' }],
  }, {})
  assert.equal(refusedCreate.ok, false)
  assert.ok(refusedCreate.error.startsWith(PREFIX))
  assert.equal(fs.writes.length, 0)

  // create without sign-off needs no hook
  const created = await createTaskRecord(fs, ROOT, seedNoSig, {})
  assert.equal(created.ok, true, created.error)
  const before = readTaskText(fs)
  const writesBefore = fs.writes.length

  // update with a new sign-off and no hook → fail-closed, zero writes
  const refusedUpdate = await updateTaskRecord(fs, ROOT, { slug: SLUG, step: SIGNOFF_STEP }, {})
  assert.equal(refusedUpdate.ok, false)
  assert.ok(refusedUpdate.error.startsWith(PREFIX))
  assert.equal(readTaskText(fs), before)
  assert.equal(fs.writes.length, writesBefore)

  // hook returning a refusal → zero writes, error passed through
  const denied = await updateTaskRecord(fs, ROOT, { slug: SLUG, step: SIGNOFF_STEP }, {
    requestHumanApproval: () => ({ ok: false, error: PREFIX + ' denied by test' }),
  })
  assert.equal(denied.ok, false)
  assert.match(denied.error, /denied by test/)
  assert.equal(readTaskText(fs), before)
  assert.equal(fs.writes.length, writesBefore)

  // hook sees only the new sign-off, runs before the first write, and once
  const seen = []
  const approved = await updateTaskRecord(fs, ROOT, { slug: SLUG, step: SIGNOFF_STEP }, {
    requestHumanApproval: async (steps, context) => {
      seen.push({ steps, context, writesAtCall: fs.writes.length, fileAtCall: readTaskText(fs) })
      return { ok: true }
    },
  })
  assert.equal(approved.ok, true, approved.error)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].steps.length, 1)
  assert.equal(seen[0].steps[0].id, 's1')
  assert.deepEqual(seen[0].context, { slug: SLUG, title: 'Record', action: 'update' })
  assert.equal(seen[0].writesAtCall, writesBefore, 'no write happened before approval')
  assert.equal(seen[0].fileAtCall, before, 'task.json still the pre-approval content')

  // update without a sign-off never calls the hook
  let calls = 0
  const plain = await updateTaskRecord(fs, ROOT, { slug: SLUG, title: 'Plain' }, {
    requestHumanApproval: () => { calls += 1; return { ok: true } },
  })
  assert.equal(plain.ok, true, plain.error)
  assert.equal(calls, 0)

  // create whose hook approves sees action 'create' and writes after it
  const createSeen = []
  const createdWithHook = await createTaskRecord(fs, ROOT, {
    ...seedNoSig,
    slug: 'feat-12-29-create-ok',
    steps: [{ id: 's1', title: '人工', status: 'verifying', verification: 'human', verified: true, verifiedBy: 'human' }],
  }, {
    requestHumanApproval: (steps, context) => {
      createSeen.push({ steps, context, filesAtCall: fs.files.size })
      return { ok: true }
    },
  })
  assert.equal(createdWithHook.ok, true, createdWithHook.error)
  assert.equal(createSeen.length, 1)
  assert.equal(createSeen[0].context.action, 'create')
  assert.equal(createSeen[0].context.slug, 'feat-12-29-create-ok')
  assert.equal(fs.files.size > 0, true)
})

test('the hook is not called when the completion gate or the git cleanliness gate rejects the update', { timeout: 30000 }, async (t) => {
  // (a) completion gate rejects before approval — memory root (non-git → git check would be clean)
  const memFs = memoryFs()
  const memRoot = ROOT
  const created = await createTaskRecord(memFs, memRoot, {
    slug: SLUG, title: 'Gate', workType: 'feat', mode: 'standard', stage: 'impl', status: 'in_progress',
    steps: [{ id: 's1', title: '人工', status: 'verifying', verification: 'human' }],
  }, {})
  assert.equal(created.ok, true, created.error)
  let gateCalls = 0
  const gated = await updateTaskRecord(memFs, memRoot, {
    slug: SLUG, status: 'completed',
    steps: [{ id: 's1', title: '人工', status: 'completed', verification: 'human', verified: true, verifiedBy: 'human' }],
  }, { requestHumanApproval: () => { gateCalls += 1; return { ok: true } } })
  assert.equal(gated.ok, false)
  assert.match(gated.error, /steps_/)
  assert.equal(gateCalls, 0)

  // (b) real git repo, dirty working tree: the update passes both step gates and then fails the git gate
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-human-git-'))
  try {
    const fs = diskFs(root)
    const slug = 'feat-12-29-git-gate'
    const seedDone = await createTaskRecord(fs, root, {
      slug, title: 'Git gate', workType: 'feat', mode: 'standard', stage: 'impl', status: 'in_progress',
      steps: [{ id: 's1', title: 'AI 已完成步骤', status: 'completed', verification: 'ai', verified: true, verifiedBy: 'ai' }],
    }, {})
    assert.equal(seedDone.ok, true, seedDone.error)
    execFileSync('git', ['init', '-q'], { cwd: root })
    // Untracked task/template files make this fresh repo dirty.
    const taskPath = path.join(root, '.trellis', 'tasks', slug, 'task.json')
    const beforeText = readFileSync(taskPath, 'utf8')
    let gitCalls = 0
    const res = await updateTaskRecord(fs, root, {
      slug,
      status: 'completed',
      steps: [{ id: 's1', title: 'AI 已完成步骤', status: 'completed', verification: 'human', verified: true, verifiedBy: 'human' }],
    }, { requestHumanApproval: () => { gitCalls += 1; return { ok: true } } })
    assert.equal(res.ok, false)
    assert.equal(gitCalls, 0, 'git gate rejection happens before approval')
    assert.equal(readFileSync(taskPath, 'utf8'), beforeText, 'task.json unchanged')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// AC6: prompt + doc text
// ---------------------------------------------------------------------------

test('human step prompt and docs point at official approval, with no self-certification wording left', () => {
  const human = formatStepPrompt({
    step: { id: 's1', title: '数据迁移', status: 'verifying', verification: 'human', acceptance: ['x'] },
    index: 0,
    total: 1,
  })
  assert.match(human, /官方人工验收审批/)
  assert.match(human, /官方问答卡/)
  assert.match(human, /交回父会话\/用户/)
  assert.doesNotMatch(human, /完成后须向用户汇报并等待用户确认/)
  const ai = formatStepPrompt({
    step: { id: 's2', title: '自动化', status: 'verifying', verification: 'ai' },
    index: 0,
    total: 1,
  })
  assert.doesNotMatch(ai, /官方人工验收审批/)

  const readme = readFileSync(path.join(REPO, 'README.md'), 'utf8')
  const readmeEn = readFileSync(path.join(REPO, 'README_EN.md'), 'utf8')
  const changelog = readFileSync(path.join(REPO, 'CHANGELOG.md'), 'utf8')
  assert.match(readme, /dsh-user-questions/)
  assert.match(readme, /\[trellis\/human_gate\]/)
  assert.doesNotMatch(readme, /只有在用户明确同意且记录 `verifiedBy: 'human'` 后/)
  assert.match(readmeEn, /dsh-user-questions/)
  assert.match(readmeEn, /\[trellis\/human_gate\]/)
  assert.match(changelog, /\[trellis\/human_gate\]/)

  const refactorSkill = readFileSync(path.join(REPO, 'skills', 'dsh-trellis-sun-refactor', 'SKILL.md'), 'utf8')
  assert.match(refactorSkill, /官方问答审批/)
  assert.doesNotMatch(refactorSkill, /等待用户人工确认该步骤生效/)
  const workTypes = readFileSync(path.join(REPO, 'skills', '_templates', 'work-types.md'), 'utf8')
  assert.match(workTypes, /须经官方问答审批由用户批准/)
  const refactorDesign = readFileSync(path.join(REPO, 'skills', '_templates', 'refactor', 'refactor-design.md'), 'utf8')
  assert.match(refactorDesign, /官方问答审批/)
  assert.doesNotMatch(refactorDesign, /该步必须经用户明确确认（`verifiedBy: 'human'`）才能完成/)
})
