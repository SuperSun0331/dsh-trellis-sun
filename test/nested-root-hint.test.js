/**
 * Contract tests for the unregistered-nested-root diagnostic (`lib/resolve.js`
 * `createNestedRootHinter`). GitHub issue #9: a cwd that carries its own
 * `.trellis` but has no allowlist entry is owned by an ancestor root, so the
 * session silently reads the parent's tasks/spec and provisions skills there.
 *
 * The seam under test is the hint factory only — the filesystem probe lives in
 * `lib/index.js` (this module stays pure) and is injected here as a boolean.
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { createNestedRootHinter } from '../lib/resolve.js'

const ROOT = 'C:/Code/QC-Trio'
const NESTED = 'C:/Code/QC-Trio/app'

test('nested root hint: an exact cwd match is never a hint', () => {
  const hint = createNestedRootHinter()
  assert.equal(hint(NESTED, NESTED, true), null)
})

test('nested root hint: a plain subdirectory without its own .trellis stays silent', () => {
  const hint = createNestedRootHinter()
  assert.equal(hint('C:/Code/QC-Trio/tools/SunSimulator', ROOT, false), null)
})

test('nested root hint: a cwd carrying its own .trellis under an ancestor root is reported', () => {
  const hint = createNestedRootHinter()
  const text = hint(NESTED, ROOT, true)
  assert.equal(typeof text, 'string')
  assert.ok(text.includes(NESTED), 'the hint must name the cwd to register')
  assert.ok(text.includes(ROOT), 'the hint must name the root that currently owns the session')
  assert.ok(text.includes('allowlist'), 'the hint must say where to register it')
})

test('nested root hint: the same cwd is reported at most once', () => {
  const hint = createNestedRootHinter()
  assert.equal(typeof hint(NESTED, ROOT, true), 'string')
  assert.equal(hint(NESTED, ROOT, true), null, 'a per-turn pre-step must not repeat the hint')
  assert.equal(typeof hint('C:/Code/QC-Trio/Collection', ROOT, true), 'string', 'a different cwd still gets its own hint')
})

test('nested root hint: a sibling sharing a string prefix is not inside the root', () => {
  const hint = createNestedRootHinter()
  assert.equal(hint('C:/Code/QC-Triox/app', ROOT, true), null)
})

test('nested root hint: paths are normalized before comparison', () => {
  const hint = createNestedRootHinter()
  const text = hint('C:\\Code\\QC-Trio\\app', ROOT, true)
  assert.equal(typeof text, 'string')
  assert.ok(text.includes(NESTED), 'the hint reports the normalized cwd')
})

test('nested root hint: empty input is silent', () => {
  const hint = createNestedRootHinter()
  assert.equal(hint('', ROOT, true), null)
  assert.equal(hint(NESTED, '', true), null)
  assert.equal(hint(undefined, ROOT, true), null)
})

test('nested root hint: a trailing slash on the root still counts as an ancestor', () => {
  const hint = createNestedRootHinter()
  assert.equal(typeof hint(NESTED, 'C:/Code/QC-Trio/', true), 'string')
})

test('nested root hint: the memo resets instead of growing without bound', () => {
  const hint = createNestedRootHinter(2)
  assert.equal(typeof hint('C:/Code/QC-Trio/a', ROOT, true), 'string')
  assert.equal(typeof hint('C:/Code/QC-Trio/b', ROOT, true), 'string')
  // Size cap reached → memo cleared, so the first cwd is reportable again.
  assert.equal(typeof hint('C:/Code/QC-Trio/c', ROOT, true), 'string')
  assert.equal(typeof hint('C:/Code/QC-Trio/a', ROOT, true), 'string')
})
