/**
 * Contract tests for the allowlist resolver seam (`lib/resolve.js`).
 *
 * These pin the EXTERNAL contract — "given a session cwd and the configured
 * allowlist, which project root owns the session?" — without asserting loop
 * order or other implementation details. GitHub issue #7: the resolver used to
 * return the FIRST prefix hit, so a shallower root listed before a deeper one
 * silently stole the session (and provisioning landed in the wrong project).
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { matchAllowlist, normalizePath } from '../lib/resolve.js'

test('matchAllowlist: the deepest matching root wins even when the parent is listed first', () => {
  const allowlist = ['C:/Code/QC-Trio', 'C:/Code/QC-Trio/app']
  const root = matchAllowlist('C:/Code/QC-Trio/app/src/view', allowlist)
  assert.equal(root, 'C:/Code/QC-Trio/app', 'a shallower root listed earlier must not steal the nested project')
})

test('matchAllowlist: a worktree nested root wins over its worktree root', () => {
  const allowlist = [
    'C:/Code/QC-Trio',
    'C:/Code/QC-Trio/.worktree/collection-1.0',
    'C:/Code/QC-Trio/.worktree/collection-1.0/app',
  ]
  const root = matchAllowlist('C:/Code/QC-Trio/.worktree/collection-1.0/app/src', allowlist)
  assert.equal(root, 'C:/Code/QC-Trio/.worktree/collection-1.0/app')
})

test('matchAllowlist: the deepest root wins regardless of where it sits in the list', () => {
  const deepFirst = matchAllowlist('C:/Code/A/sub/deeper', ['C:/Code/A/sub/deeper', 'C:/Code/A'])
  const deepLast = matchAllowlist('C:/Code/A/sub/deeper', ['C:/Code/A', 'C:/Code/A/sub/deeper'])
  assert.equal(deepFirst, 'C:/Code/A/sub/deeper')
  assert.equal(deepLast, 'C:/Code/A/sub/deeper', 'list position must not decide the owner')
})

test('matchAllowlist: an exact cwd match still resolves to that root', () => {
  assert.equal(matchAllowlist('C:/Code/QC-Trio/app', ['C:/Code/QC-Trio', 'C:/Code/QC-Trio/app']), 'C:/Code/QC-Trio/app')
})

test('matchAllowlist: a sibling that merely shares a name prefix is not matched', () => {
  assert.equal(matchAllowlist('C:/Code/QC-Trio2/app', ['C:/Code/QC-Trio']), undefined)
})

test('matchAllowlist: backslashes and drive-letter case are normalized before matching', () => {
  assert.equal(normalizePath('c:\\Code\\QC-Trio'), 'C:/Code/QC-Trio')
  assert.equal(matchAllowlist('C:\\Code\\QC-Trio\\app\\src', ['C:/Code/QC-Trio']), 'C:/Code/QC-Trio')
})

test('matchAllowlist: subtree=false keeps the plain prefix contract', () => {
  assert.equal(matchAllowlist('C:/Code/A/x', ['C:/Code/A'], false), 'C:/Code/A')
})

test('matchAllowlist: empty inputs resolve to undefined', () => {
  assert.equal(matchAllowlist('', ['C:/Code/A']), undefined)
  assert.equal(matchAllowlist('C:/Code/A/x', []), undefined)
})
