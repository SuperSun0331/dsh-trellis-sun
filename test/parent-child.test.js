import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'

import plugin from '../lib/index.js'
import {
  validateParentSlug,
  validateCreateArgs,
  validateUpdateArgs,
  createTaskRecord,
  updateTaskRecord,
  cascadeParentStatus,
  checkStepsCompletion,
} from '../lib/task.js'
import { readTask, normalizeParentLinks, buildBoard, clearArchiveCache } from '../lib/board.js'
import { loadClient } from './helpers/client-theme.js'

function mockFs(root) {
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

function taskDir(root, slug) {
  const dir = path.join(root, '.trellis', 'tasks', slug)
  mkdirSync(dir, { recursive: true })
  return dir
}

function dirEntry(dir) {
  return { name: path.basename(dir), target: { targetKey: dir, displayPath: dir } }
}

test('validateParentSlug accepts absent/null and valid slugs, rejects . / .. / empty / off-charset', () => {
  assert.deepEqual(validateParentSlug(undefined), { ok: true, parentSlug: null })
  assert.deepEqual(validateParentSlug(null), { ok: true, parentSlug: null })
  assert.deepEqual(validateParentSlug('  feat-08-18-parent  '), { ok: true, parentSlug: 'feat-08-18-parent' })
  for (const bad of ['.', '..', '', '   ', 'a/b', 'a\\b', 'x'.repeat(121), 123, {}]) {
    assert.equal(validateParentSlug(bad).ok, false, `should reject ${String(bad)}`)
  }
})

test('parentSlug writes through create/update, clears with null, and rejects illegal values', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-parentslug-'))
  try {
    const fs = mockFs(root)
    const parentSlug = 'feat-08-18-parent'
    const childSlug = 'feat-08-18-child'
    const vCreate = validateCreateArgs({
      workType: 'feat',
      title: 'Child',
      slug: childSlug,
      parentSlug,
    })
    assert.equal(vCreate.ok, true)
    assert.equal(vCreate.args.parentSlug, parentSlug)
    assert.equal(validateCreateArgs({ workType: 'feat', title: 'Bad', parentSlug: '..' }).ok, false)

    const created = await createTaskRecord(fs, root, vCreate.args, {})
    assert.equal(created.ok, true)
    assert.equal(created.taskJson.parentSlug, parentSlug)
    const childJsonPath = path.join(taskDir(root, childSlug), 'task.json')
    assert.equal(JSON.parse(readFileSync(childJsonPath, 'utf8')).parentSlug, parentSlug)

    // An unrelated field update must preserve the parent link.
    const kept = await updateTaskRecord(fs, root, validateUpdateArgs({ slug: childSlug, title: 'Renamed' }).args, {})
    assert.equal(kept.ok, true)
    assert.equal(kept.taskJson.parentSlug, parentSlug)

    const clear = validateUpdateArgs({ slug: childSlug, parentSlug: null })
    assert.equal(clear.ok, true)
    assert.equal(clear.args.parentSlug, null)
    const updated = await updateTaskRecord(fs, root, clear.args, {})
    assert.equal(updated.ok, true)
    assert.equal(Object.hasOwn(JSON.parse(readFileSync(childJsonPath, 'utf8')), 'parentSlug'), false)

    for (const bad of ['.', '..', '', 'a/b', 123]) {
      assert.equal(validateUpdateArgs({ slug: childSlug, parentSlug: bad }).ok, false, `should reject ${String(bad)}`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('readTask emits parentSlug null for legacy/malformed values and normalizeParentLinks keeps only valid links', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-readtask-parent-'))
  try {
    const fs = mockFs(root)
    const mk = (slug, extra = {}) => {
      const dir = taskDir(root, slug)
      writeFileSync(path.join(dir, 'task.json'), JSON.stringify({ title: slug, status: 'in_progress', work: { type: 'feat', stage: 'impl' }, ...extra }))
      return dirEntry(dir)
    }
    const withParent = await readTask(fs, mk('feat-08-18-with', { parentSlug: 'feat-08-18-root' }), { month: null, archived: false })
    assert.equal(withParent.parentSlug, 'feat-08-18-root')
    const legacy = await readTask(fs, mk('feat-08-18-legacy'), { month: null, archived: false })
    assert.equal(legacy.parentSlug, null)
    const malformed = await readTask(fs, mk('feat-08-18-malformed', { parentSlug: 123 }), { month: null, archived: false })
    assert.equal(malformed.parentSlug, null)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }

  const tasks = [
    { slug: 'root', parentSlug: null, archived: false },
    { slug: 'child-ok', parentSlug: 'root', archived: false },
    { slug: 'self', parentSlug: 'self', archived: false },
    { slug: 'dangling', parentSlug: 'missing-parent', archived: false },
    { slug: 'archived-parent', parentSlug: 'root', archived: true },
    { slug: 'child-of-archived', parentSlug: 'archived-parent', archived: false },
    { slug: 'cycle-a', parentSlug: 'cycle-b', archived: false },
    { slug: 'cycle-b', parentSlug: 'cycle-a', archived: false },
    { slug: 'child-of-cycle', parentSlug: 'cycle-a', archived: false },
  ]
  const by = Object.fromEntries(normalizeParentLinks(tasks).map((t) => [t.slug, t]))
  assert.equal(by['child-ok'].parentSlug, 'root')
  assert.equal(by.root.parentSlug, null)
  assert.equal(by.self.parentSlug, null)
  assert.equal(by.dangling.parentSlug, null)
  assert.equal(by['child-of-archived'].parentSlug, 'archived-parent')
  assert.equal(by['archived-parent'].parentSlug, 'root')
  assert.equal(by['cycle-a'].parentSlug, null)
  assert.equal(by['cycle-b'].parentSlug, null)
  assert.equal(by['child-of-cycle'].parentSlug, null)
  assert.equal(tasks[5].parentSlug, 'archived-parent', 'input records must not be mutated')
})

test('buildBoard keeps an archived parent link so the child follows its parent group', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-board-archived-parent-'))
  try {
    const parentSlug = 'feat-08-18-archived-parent'
    const childSlug = 'feat-08-18-archived-child'
    const archivedDir = path.join(root, '.trellis', 'tasks', 'archive', '2025-08', parentSlug)
    mkdirSync(archivedDir, { recursive: true })
    writeFileSync(
      path.join(archivedDir, 'task.json'),
      JSON.stringify({ title: 'Archived parent', status: 'completed', work: { type: 'feat', stage: 'finish' } }),
    )
    const childDir = taskDir(root, childSlug)
    writeFileSync(
      path.join(childDir, 'task.json'),
      JSON.stringify({ title: 'Child', status: 'in_progress', work: { type: 'feat', stage: 'impl' }, parentSlug }),
    )
    clearArchiveCache()
    const board = await buildBoard(mockFs(root), root, undefined, false)
    assert.equal(board.kind, 'board')
    assert.equal(board.tasks.length, 2)
    const by = Object.fromEntries(board.tasks.map((t) => [t.slug, t]))
    assert.equal(by[parentSlug].archived, true)
    assert.equal(by[parentSlug].parentSlug, null)
    assert.equal(by[childSlug].parentSlug, parentSlug)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cascadeParentStatus promotes/advances parent, completes it, and preserves completed/missing parents', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-cascade-'))
  try {
    const fs = mockFs(root)
    const parentSlug = 'feat-08-18-cascade-parent'
    const childSlug = 'feat-08-18-cascade-child'
    const parentDir = taskDir(root, parentSlug)
    writeFileSync(
      path.join(parentDir, 'task.json'),
      JSON.stringify({ title: 'Parent', status: 'planning', work: { type: 'feat', stage: 'prd' } }),
    )
    const childDir = taskDir(root, childSlug)
    writeFileSync(
      path.join(childDir, 'task.json'),
      JSON.stringify({ title: 'Child', status: 'in_progress', work: { type: 'feat', stage: 'impl' }, parentSlug }),
    )

    const promoted = await cascadeParentStatus(fs, root, childSlug)
    assert.equal(promoted.ok, true)
    assert.equal(promoted.changed, true)
    assert.equal(promoted.parentSlug, parentSlug)
    assert.equal(promoted.status, 'in_progress')
    let parent = JSON.parse(readFileSync(path.join(parentDir, 'task.json'), 'utf8'))
    assert.equal(parent.status, 'in_progress')
    assert.equal(parent.work.stage, 'impl')

    // All siblings completed → parent completes with a clean auto step set.
    writeFileSync(
      path.join(childDir, 'task.json'),
      JSON.stringify({ title: 'Child', status: 'completed', work: { type: 'feat', stage: 'check' }, parentSlug }),
    )
    const completed = await cascadeParentStatus(fs, root, childSlug)
    assert.equal(completed.changed, true)
    assert.equal(completed.status, 'completed')
    parent = JSON.parse(readFileSync(path.join(parentDir, 'task.json'), 'utf8'))
    assert.equal(parent.status, 'completed')
    assert.equal(checkStepsCompletion(parent.steps).ok, true)

    // A completed parent is history: a later child update must not rewrite it.
    const before = readFileSync(path.join(parentDir, 'task.json'), 'utf8')
    const again = await cascadeParentStatus(fs, root, childSlug)
    assert.equal(again.changed, false)
    assert.equal(readFileSync(path.join(parentDir, 'task.json'), 'utf8'), before)

    // Missing/archived parent is skipped without error and without writing.
    const orphanSlug = 'feat-08-18-orphan-child'
    const orphanDir = taskDir(root, orphanSlug)
    writeFileSync(
      path.join(orphanDir, 'task.json'),
      JSON.stringify({ title: 'Orphan', status: 'in_progress', work: { type: 'feat', stage: 'impl' }, parentSlug: 'feat-08-18-missing' }),
    )
    const orphan = await cascadeParentStatus(fs, root, orphanSlug)
    assert.equal(orphan.ok, true)
    assert.equal(orphan.changed, false)
    assert.equal(orphan.reason, 'parent_archived_or_missing')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('task_update tool cascades a child status change to its parent', async (t) => {
  const ROOT = 'F:/parent-child-route'
  const files = new Map()
  const fs = {
    sandboxMode: undefined,
    async resolve(p) { return { path: p.replaceAll('\\', '/') } },
    async stat(target) { return files.has(target.path) ? { type: 'file' } : undefined },
    async readText(target) {
      if (!files.has(target.path)) throw new Error('ENOENT')
      return files.get(target.path)
    },
    async writeText(target, text) {
      files.set(target.path, text)
    },
    async listDir(target) {
      const prefix = target.path + '/'
      const names = new Set()
      for (const p of files.keys()) {
        if (!p.startsWith(prefix)) continue
        const rest = p.slice(prefix.length)
        if (!rest) continue
        names.add(rest.split('/')[0])
      }
      return [...names].map((name) => ({ name, target: { path: prefix + name } }))
    },
  }
  const ctx = new Context()
  const tools = new Map()
  let markReady
  const ready = new Promise((resolve) => { markReady = resolve })
  ctx.provide('fs', fs)
  ctx.provide('skills', { registerProvider: () => () => {} })
  ctx.provide('tools', {
    register(definition) {
      tools.set(definition.name, definition)
      if (definition.name === 'dsh_trellis_sun_task_update') markReady()
      return () => tools.delete(definition.name)
    },
  })
  ctx.provide('agents', { currentInitiator: () => undefined })
  const fork = ctx.plugin(plugin, { allowlist: [ROOT] })
  t.after(() => fork.dispose())
  await ready

  const parentSlug = 'feat-08-18-tool-parent'
  const childSlug = 'feat-08-18-tool-child'
  const parent = await createTaskRecord(fs, ROOT, { slug: parentSlug, title: 'Parent', workType: 'feat', status: 'planning', mode: 'standard', stage: 'prd' }, {})
  assert.equal(parent.ok, true)
  const child = await createTaskRecord(fs, ROOT, { slug: childSlug, title: 'Child', workType: 'feat', status: 'planning', mode: 'standard', stage: 'prd', parentSlug }, {})
  assert.equal(child.ok, true)

  const updateTool = tools.get('dsh_trellis_sun_task_update')
  const result = await updateTool.execute(
    { slug: childSlug, status: 'in_progress', stage: 'impl' },
    { agent: { session: { id: 'session-parent-child', header: { cwd: ROOT } } } },
  )
  assert.equal(result.ok, true, JSON.stringify(result))
  const parentJson = JSON.parse(files.get(`${ROOT}/.trellis/tasks/${parentSlug}/task.json`))
  assert.equal(parentJson.status, 'in_progress')
  assert.equal(parentJson.work.stage, 'impl')
})

function flat(node, out = []) {
  if (Array.isArray(node)) {
    for (const item of node) flat(item, out)
  } else if (node !== undefined && node !== null) {
    out.push(node)
    if (typeof node === 'object' && node.children) flat(node.children, out)
  }
  return out
}

const parentTask = { slug: 'theme-parent', title: 'Parent task', workType: 'feat', status: 'in_progress', phase: 'in_progress', stage: 'impl', totalSteps: 2, completedSteps: 1, hasBlocked: false, hasPendingVerification: false, steps: [], artifacts: [], archived: false }
const childTask = { ...parentTask, slug: 'theme-child', title: 'Child task', status: 'planning', phase: 'planning', stage: 'prd', parentSlug: 'theme-parent' }

function renderBoard(c, tasks, useExpanded = false) {
  const props = {
    board: { tasks, tracks: null, currentTask: null },
    t: (key) => c.zh[key] || key,
    selected: null,
    filter: 'all',
    busy: false,
    onSelect() {},
    onActivate() {},
    onDeactivate() {},
    onFilterChange() {},
    onClose() {},
    stepsOpen: false,
    onToggleSteps() {},
  }
  return useExpanded ? c.KanbanExpandedModal(props) : c.KanbanBoard(props)
}

test('parent-child UI: popover folds children by default and exposes relation tags', () => {
  const c = loadClient()
  const tree = renderBoard(c, [parentTask, childTask])
  const nodes = flat(tree)
  const toggle = nodes.find((n) => n.props && n.props['data-child-toggle'] === 'theme-parent')
  assert.ok(toggle, 'parent row must expose a child toggle button')
  assert.equal(toggle.props['aria-expanded'], false)
  assert.equal(toggle.props['aria-controls'], undefined)
  assert.ok(!nodes.some((n) => n.props && n.props['data-slug'] === 'theme-child'), 'child row hidden while folded')
  assert.ok(nodes.some((n) => n.props && n.props['data-slug'] === 'theme-parent'))
  assert.ok(flat(tree).some((n) => typeof n === 'string' && n === '父任务'))
  assert.ok(nodes.some((n) => n && n.type === 'button'))
  assert.ok(!flat(toggle).slice(1).some((n) => n.type === 'button'), 'toggle is not nested in another button')
})

test('parent-child UI: expanded board renders children, aria controls, and 3-level folding', () => {
  let sets = []
  let i = 0
  const c = loadClient(undefined, {
    react: {
      useState: (init) => {
        const idx = i++
        return [init, (v) => sets.push([idx, v])]
      },
    },
  })
  const tree = renderBoard(c, [parentTask, childTask], true)
  let nodes = flat(tree)
  // Expanded modal default state: parent folded, so the child row is hidden.
  let toggle = nodes.find((n) => n.props && n.props['data-child-toggle'] === 'theme-parent')
  assert.ok(toggle)
  assert.equal(toggle.props['aria-expanded'], false)
  assert.ok(!nodes.some((n) => n.props && n.props['data-slug'] === 'theme-child'))

  // Simulate the folded Set being cleared: children become visible and the
  // toggle controls a real role=group with phrasing-only content.
  let i2 = 0
  const cOpen = loadClient(undefined, {
    react: {
      useState: (init) => {
        const idx = i2++
        if (idx === 2) return [new Set(), () => {}]
        return [init, () => {}]
      },
    },
  })
  const openTree = renderBoard(cOpen, [parentTask, childTask], true)
  nodes = flat(openTree)
  toggle = nodes.find((n) => n.props && n.props['data-child-toggle'] === 'theme-parent')
  assert.equal(toggle.props['aria-expanded'], true)
  const bodyId = toggle.props['aria-controls']
  assert.equal(bodyId, 'trellis-kanban-children-theme-parent')
  assert.ok(nodes.some((n) => n.props && n.props.id === bodyId && n.props.role === 'group'))
  assert.ok(nodes.some((n) => n.props && n.props['data-slug'] === 'theme-child'))

  // A 3-level chain: expanding the root but not the intermediate parent keeps
  // the leaf hidden, and the intermediate row still shows its own toggle.
  const mid = { ...childTask, slug: 'theme-mid', title: 'Mid task', phase: 'in_progress', status: 'in_progress', parentSlug: 'theme-parent' }
  const leaf = { ...childTask, slug: 'theme-leaf', title: 'Leaf task', parentSlug: 'theme-mid' }
  let i3 = 0
  const cMid = loadClient(undefined, {
    react: {
      useState: (init) => {
        const idx = i3++
        if (idx === 2) return [new Set(['theme-mid']), () => {}]
        return [init, () => {}]
      },
    },
  })
  const midTree = renderBoard(cMid, [parentTask, mid, leaf], true)
  const midNodes = flat(midTree)
  assert.ok(midNodes.some((n) => n.props && n.props['data-slug'] === 'theme-mid'))
  assert.ok(!midNodes.some((n) => n.props && n.props['data-slug'] === 'theme-leaf'))
  const midToggle = midNodes.find((n) => n.props && n.props['data-child-toggle'] === 'theme-mid')
  assert.equal(midToggle.props['aria-expanded'], false)
})

test('parent-child UI: toggling a parent updates fold state; search force-expands without flipping it', () => {
  let calls = []
  let i = 0
  const c = loadClient(undefined, {
    react: {
      useState: (init) => {
        const idx = i++
        return [init, (v) => calls.push([idx, v])]
      },
    },
  })
  let tree = renderBoard(c, [parentTask, childTask], true)
  let toggle = flat(tree).find((n) => n.props && n.props['data-child-toggle'] === 'theme-parent')
  toggle.props.onClick()
  assert.equal(calls.length, 1)
  assert.equal(calls[0][1].has('theme-parent'), false, 'clicking expands (removes from folded set)')

  // Query non-empty force-expands; toggle click is a no-op and leaves memory intact.
  let i2 = 0
  const calls2 = []
  const cSearch = loadClient(undefined, {
    react: {
      useState: (init) => {
        const idx = i2++
        if (idx === 0) return ['task', () => {}]
        if (idx === 2) return [new Set(['theme-parent']), () => {}]
        return [init, (v) => calls2.push([idx, v])]
      },
    },
  })
  tree = renderBoard(cSearch, [parentTask, childTask], true)
  const nodes = flat(tree)
  assert.ok(nodes.some((n) => n.props && n.props['data-slug'] === 'theme-child'), 'matching child visible while searching')
  toggle = nodes.find((n) => n.props && n.props['data-child-toggle'] === 'theme-parent')
  assert.equal(toggle.props['aria-expanded'], true)
  toggle.props.onClick()
  assert.deepEqual(calls2, [], 'click while searching must not flip fold memory')
})
