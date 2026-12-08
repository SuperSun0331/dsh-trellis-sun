/**
 * feat-12-08-deadline-mode — per-track execution modes.
 *
 * Covers design.md §8: the mode matrix, deadline creation on all three tracks,
 * the in-place upgrade path, the completed-task mode lock, the untouched
 * authorization chain, the steps gate, the breadcrumb signal and the Web
 * summary field.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, statSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import {
  MODE_BY_TRACK,
  ALL_MODES,
  modesFor,
  modeError,
  validateCreateArgs,
  validateUpdateArgs,
  buildTaskJson,
  updateTaskRecord,
} from '../lib/task.js'
import { TRACKS, taskSummaryOf, fallbackStage } from '../lib/state.js'
import { buildBreadcrumbMessage } from '../lib/breadcrumb.js'
import { authorizationOf, restrictDenyFor } from '../lib/readonly.js'

/** Minimal fs surface for updateTaskRecord (mirrors test/index.test.js mockFs). */
function mockFs() {
  const target = (p) => ({ targetKey: path.resolve(p), displayPath: p })
  return {
    async resolve(p) {
      return target(p)
    },
    async stat(t) {
      try {
        const s = statSync(t.targetKey)
        return s.isFile() ? { type: 'file' } : s.isDirectory() ? { type: 'dir' } : { type: 'other' }
      } catch {
        return undefined
      }
    },
    async readText(t) {
      return readFileSync(t.targetKey, 'utf8')
    },
    async writeText(t, content) {
      mkdirSync(path.dirname(t.targetKey), { recursive: true })
      writeFileSync(t.targetKey, content)
    },
  }
}

/** Write a task.json into a fresh temp project root. */
function writeTask(root, slug, body) {
  const dir = path.join(root, '.trellis', 'tasks', slug)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'task.json'), JSON.stringify(body, null, 2))
  return path.join(dir, 'task.json')
}

function readTaskJson(root, slug) {
  return JSON.parse(readFileSync(path.join(root, '.trellis', 'tasks', slug, 'task.json'), 'utf8'))
}

test('the mode table is per track and its union covers every track', () => {
  assert.deepEqual(MODE_BY_TRACK.feat, ['quick', 'standard', 'deadline'])
  assert.deepEqual(MODE_BY_TRACK.issue, ['quick', 'standard', 'deadline'])
  assert.deepEqual(MODE_BY_TRACK.refactor, ['standard', 'fastforward', 'deadline'])
  // The union exists so the pure update-shape check (which cannot see the work
  // type) still rejects obviously bogus modes.
  for (const mode of ['quick', 'standard', 'fastforward', 'deadline']) {
    assert.equal(ALL_MODES.includes(mode), true, `${mode} must be in the union`)
  }
  // Unknown track falls back to the safe default instead of everything.
  assert.deepEqual(modesFor('nope'), ['standard'])
  assert.match(modeError('refactor', 'quick'), /轨道 refactor/)
})

test('validateCreateArgs enforces the per-track mode table', () => {
  for (const [workType, allowed] of Object.entries(MODE_BY_TRACK)) {
    for (const mode of ['quick', 'standard', 'fastforward', 'deadline']) {
      const res = validateCreateArgs({ workType, title: 'T', mode })
      assert.equal(res.ok, allowed.includes(mode), `${workType} + ${mode} should be ${allowed.includes(mode)}`)
      if (!allowed.includes(mode)) {
        assert.match(res.error, new RegExp(`轨道 ${workType}`))
      }
    }
  }
  // fastforward is a refactor lane only — the historical defect this table fixes.
  assert.equal(validateCreateArgs({ workType: 'refactor', title: 'T', mode: 'fastforward' }).ok, true)
  assert.equal(validateCreateArgs({ workType: 'feat', title: 'T', mode: 'fastforward' }).ok, false)
})

test('deadline creation starts in each track writable stage with status=in_progress', () => {
  for (const workType of ['feat', 'issue', 'refactor']) {
    const res = validateCreateArgs({ workType, title: 'Urgent', mode: 'deadline' })
    assert.equal(res.ok, true, `${workType} deadline create must be accepted`)
    const taskJson = buildTaskJson(res.args)
    assert.equal(taskJson.status, 'in_progress', `${workType} deadline status`)
    assert.equal(taskJson.work.stage, TRACKS[workType].in_progress, `${workType} deadline stage`)
    assert.equal(
      taskJson.work.stage,
      fallbackStage(workType, 'in_progress'),
      `${workType} deadline stage must equal the track writable stage`,
    )
    assert.equal(taskJson.work.mode, 'deadline')
    assert.equal(taskJson.work.execution_lane, 'deadline')
  }
  // Non-deadline modes keep the planning default.
  const std = validateCreateArgs({ workType: 'feat', title: 'Normal' })
  assert.equal(buildTaskJson(std.args).status, 'planning')
  assert.equal(buildTaskJson(std.args).work.stage, 'prd')
})

test('deadline may not be combined with a planning-typed stage', () => {
  const res = validateCreateArgs({ workType: 'feat', title: 'Urgent', mode: 'deadline', stage: 'design' })
  assert.equal(res.ok, false)
  assert.match(res.error, /规划型阶段 "design" 冲突/)
})

test('the authorization chain needs no deadline branch', () => {
  // deadline writes because its stage is writable, not because of its mode.
  assert.equal(authorizationOf('in_progress'), 'authorized')
  assert.equal(restrictDenyFor('in_progress'), null)
  assert.equal(authorizationOf('planning'), 'planning')
  assert.notEqual(restrictDenyFor('planning'), null)
})

test('updateTaskRecord promotes a planning task when upgraded to deadline', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-deadline-upgrade-'))
  try {
    const slug = 'feat-12-08-upgrade'
    writeTask(root, slug, {
      title: 'Upgrade me',
      status: 'planning',
      work: { type: 'feat', mode: 'standard', stage: 'prd', execution_lane: 'standard' },
    })
    const res = await updateTaskRecord(mockFs(), root, { slug, mode: 'deadline' }, {})
    assert.equal(res.ok, true, res.error)
    assert.equal(res.taskJson.status, 'in_progress')
    assert.equal(res.taskJson.work.stage, 'impl')
    assert.equal(res.taskJson.work.mode, 'deadline')
    assert.equal(res.taskJson.work.execution_lane, 'deadline')
    const onDisk = readTaskJson(root, slug)
    assert.equal(onDisk.status, 'in_progress')
    assert.equal(onDisk.work.stage, 'impl')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('updateTaskRecord rejects a mode that is off the task track', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-deadline-offtrack-'))
  try {
    const slug = 'refactor-12-08-offtrack'
    writeTask(root, slug, {
      title: 'Refactor',
      status: 'planning',
      work: { type: 'refactor', mode: 'standard', stage: 'scan' },
    })
    const res = await updateTaskRecord(mockFs(), root, { slug, mode: 'quick' }, {})
    assert.equal(res.ok, false)
    assert.match(res.error, /轨道 refactor/)
    // On-track modes still pass the guard.
    assert.equal((await updateTaskRecord(mockFs(), root, { slug, mode: 'fastforward' }, {})).ok, true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a completed task keeps its mode read-only', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-deadline-lock-'))
  try {
    const slug = 'feat-12-08-locked'
    writeTask(root, slug, {
      title: 'Done already',
      status: 'completed',
      work: { type: 'feat', mode: 'standard', stage: 'check' },
    })
    const res = await updateTaskRecord(mockFs(), root, { slug, mode: 'deadline' }, {})
    assert.equal(res.ok, false)
    assert.match(res.error, /已完成任务的 mode 只读/)
    // Re-writing the SAME mode is not a change and stays allowed.
    assert.equal((await updateTaskRecord(mockFs(), root, { slug, mode: 'standard' }, {})).ok, true)

    // R1/R3 regression: re-asserting an ALREADY-deadline mode must not resurrect
    // the task into in_progress nor rewrite its display stage (review R1/R3).
    const deadlineSlug = 'feat-12-08-locked-deadline'
    writeTask(root, deadlineSlug, {
      title: 'Finished urgent work',
      status: 'completed',
      work: { type: 'feat', mode: 'deadline', stage: 'prd', execution_lane: 'deadline' },
    })
    const reassert = await updateTaskRecord(
      mockFs(),
      root,
      { slug: deadlineSlug, mode: 'deadline', title: 'Finished urgent work (retitled)' },
      {},
    )
    assert.equal(reassert.ok, true, reassert.error)
    const after = readTaskJson(root, deadlineSlug)
    assert.equal(after.status, 'completed', 'status must stay completed')
    assert.equal(after.work.stage, 'prd', 'a completed task stage is never promoted')
    assert.equal(after.title, 'Finished urgent work (retitled)')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('deadline and planning can never be combined (no mixed state)', async () => {
  // create path
  const created = validateCreateArgs({
    workType: 'feat',
    title: 'Mixed',
    mode: 'deadline',
    status: 'planning',
  })
  assert.equal(created.ok, false)
  assert.match(created.error, /不能与 status=planning 组合/)

  // update path: an explicit status=planning is refused even while upgrading
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-deadline-mixed-'))
  try {
    const slug = 'feat-12-08-mixed'
    writeTask(root, slug, {
      title: 'Mixed',
      status: 'planning',
      work: { type: 'feat', mode: 'standard', stage: 'prd' },
    })
    const res = await updateTaskRecord(
      mockFs(),
      root,
      { slug, mode: 'deadline', status: 'planning' },
      {},
    )
    assert.equal(res.ok, false)
    assert.match(res.error, /不能与 status=planning 组合/)
    const unchanged = readTaskJson(root, slug)
    assert.equal(unchanged.status, 'planning')
    assert.equal(unchanged.work.mode, 'standard')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('deadline does not relax the steps completion gate', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-deadline-gate-'))
  try {
    const slug = 'feat-12-08-gate'
    writeTask(root, slug, {
      title: 'Gated',
      status: 'in_progress',
      work: { type: 'feat', mode: 'deadline', stage: 'impl', execution_lane: 'deadline' },
      steps: [
        { id: 'step-1', title: 'Do the thing', status: 'pending', verification: 'none' },
      ],
    })
    const pending = await updateTaskRecord(mockFs(), root, { slug, status: 'completed' }, {})
    assert.equal(pending.ok, false)
    assert.match(pending.error, /\[trellis\/steps_incomplete\]/)

    // A completed-but-unverified step is refused too.
    writeTask(root, slug, {
      title: 'Gated',
      status: 'in_progress',
      work: { type: 'feat', mode: 'deadline', stage: 'impl', execution_lane: 'deadline' },
      steps: [
        { id: 'step-1', title: 'Do the thing', status: 'completed', verification: 'ai', verified: false },
      ],
    })
    const unverified = await updateTaskRecord(mockFs(), root, { slug, status: 'completed' }, {})
    assert.equal(unverified.ok, false)
    assert.match(unverified.error, /\[trellis\/steps_unverified\]/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('validateUpdateArgs accepts the union but not unknown modes', () => {
  assert.equal(validateUpdateArgs({ mode: 'deadline' }).ok, true)
  assert.equal(validateUpdateArgs({ mode: 'fastforward' }).ok, true)
  const bad = validateUpdateArgs({ mode: 'ultra' })
  assert.equal(bad.ok, false)
  assert.match(bad.error, /mode 必须是/)
})

test('the breadcrumb marks deadline in text only', () => {
  const createUserMessage = (msg) => msg
  const base = {
    sourceKind: 'dsh-trellis-sun',
    text: 'Do the work.',
    source: 'builtin',
    projectRoot: '/p',
    activeTask: '.trellis/tasks/feat-12-08-x',
    phase: 'in_progress',
  }
  const withDeadline = buildBreadcrumbMessage({ ...base, mode: 'deadline' }, createUserMessage)
  const plain = buildBreadcrumbMessage({ ...base }, createUserMessage)
  const standard = buildBreadcrumbMessage({ ...base, mode: 'standard' }, createUserMessage)
  const deadlineText = withDeadline.content[0].text
  assert.match(deadlineText, /mode=deadline/)
  assert.match(deadlineText, /check 与归档门禁未放松/)
  // Non-deadline output is byte-identical to the pre-feature text.
  assert.equal(plain.content[0].text, standard.content[0].text)
  assert.doesNotMatch(plain.content[0].text, /mode=/)
  // The mode never leaks into the message source (lossless-JSON safe).
  assert.equal('mode' in withDeadline.source, false)
  for (const v of Object.values(withDeadline.source)) {
    assert.notEqual(v, undefined)
  }
})

test('taskSummaryOf carries mode as null or string, never undefined', () => {
  const phase = 'in_progress'
  const legacy = taskSummaryOf({ title: 'Legacy', status: 'in_progress', work: { type: 'feat', stage: 'impl' } }, { matched: true, phase })
  assert.equal(legacy.mode, null)
  assert.equal('mode' in legacy, true, 'the field must be present, as null')

  const urgent = taskSummaryOf(
    { title: 'Urgent', status: 'in_progress', work: { type: 'feat', mode: 'deadline', stage: 'impl' } },
    { matched: true, phase },
  )
  assert.equal(urgent.mode, 'deadline')

  for (const summary of [legacy, urgent]) {
    for (const [key, value] of Object.entries(summary)) {
      assert.notEqual(value, undefined, `${key} must never be undefined`)
    }
  }
})

test('the board record carries mode without breaking legacy tasks', async () => {
  const { readTask } = await import('../lib/board.js')
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-deadline-board-'))
  try {
    const fs = mockFs()
    const deadlineSlug = 'feat-12-08-board'
    writeTask(root, deadlineSlug, {
      title: 'Board deadline',
      status: 'in_progress',
      work: { type: 'feat', mode: 'deadline', stage: 'impl' },
    })
    const legacySlug = 'feat-12-08-legacy'
    writeTask(root, legacySlug, {
      title: 'Board legacy',
      status: 'in_progress',
      work: { type: 'feat', stage: 'impl' },
    })
    const dirEntry = (slug) => ({
      name: slug,
      target: { targetKey: path.join(root, '.trellis', 'tasks', slug), displayPath: slug },
    })
    const meta = { month: '12', archived: false }

    const deadlineRecord = await readTask(fs, dirEntry(deadlineSlug), meta, false)
    assert.equal(deadlineRecord.mode, 'deadline')
    assert.equal(deadlineRecord.phase, 'in_progress')

    const legacyRecord = await readTask(fs, dirEntry(legacySlug), meta, false)
    assert.equal(legacyRecord.mode, null, 'legacy tasks report null, never undefined')
    for (const [key, value] of Object.entries(legacyRecord)) {
      assert.notEqual(value, undefined, `${key} must never be undefined`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a deadline task cannot be parked in planning by a status-only update (R8)', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-deadline-statusonly-'))
  try {
    const slug = 'feat-12-08-statusonly'
    writeTask(root, slug, {
      title: 'Urgent but running',
      status: 'in_progress',
      work: { type: 'feat', mode: 'deadline', stage: 'impl', execution_lane: 'deadline' },
    })
    // No mode in the args: the guard must read the PERSISTED mode.
    const res = await updateTaskRecord(mockFs(), root, { slug, status: 'planning' }, {})
    assert.equal(res.ok, false)
    assert.match(res.error, /mode=deadline 的任务不能置为 status=planning/)
    const unchanged = readTaskJson(root, slug)
    assert.equal(unchanged.status, 'in_progress')
    assert.equal(unchanged.work.mode, 'deadline')

    // A standard task is unaffected by that guard.
    const stdSlug = 'feat-12-08-statusonly-std'
    writeTask(root, stdSlug, {
      title: 'Normal',
      status: 'in_progress',
      work: { type: 'feat', mode: 'standard', stage: 'impl' },
    })
    assert.equal((await updateTaskRecord(mockFs(), root, { slug: stdSlug, status: 'planning' }, {})).ok, true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
