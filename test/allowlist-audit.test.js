/**
 * Contract tests for the allowlist audit seam (`lib/resolve.js`
 * `auditAllowlist` / `allowlistSnippet` / `isUnregisteredNestedRoot`).
 * GitHub issue #10: the allowlist is a hand-kept list outside the repository, so
 * entries rot (deleted worktrees, moved projects) and nothing reported it.
 *
 * The filesystem probe is injected — this module never touches the disk — which
 * also lets these tests pin the rule that a failed probe is "unknown", NOT
 * "missing": a sandbox-denied stat must never teach a user to delete a valid
 * entry.
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  allowlistSnippet,
  auditAllowlist,
  canonicalProjectRoot,
  isUnregisteredNestedRoot,
  matchAllowlist,
} from '../lib/resolve.js'

const HEALTHY = { exists: true, trellis: true }
const DEAD = { exists: false, trellis: false }
const FLAT = { exists: true, trellis: false }

test('auditAllowlist: entries whose directory is gone are reported as missing', () => {
  const audit = auditAllowlist(['C:/alive', 'C:/gone'], (root) => (root === 'C:/gone' ? DEAD : HEALTHY))
  assert.deepEqual(audit.missing, ['C:/gone'])
  assert.deepEqual(audit.untracked, [])
})

test('auditAllowlist: entries that exist without a .trellis directory are untracked', () => {
  const audit = auditAllowlist(['C:/alive', 'C:/plain'], (root) => (root === 'C:/plain' ? FLAT : HEALTHY))
  assert.deepEqual(audit.missing, [])
  assert.deepEqual(audit.untracked, ['C:/plain'])
})

test('auditAllowlist: a healthy list reports nothing', () => {
  const audit = auditAllowlist(['C:/a', 'C:/b'], () => HEALTHY)
  assert.deepEqual(audit, { missing: [], untracked: [] })
})

test('auditAllowlist: an empty or absent list reports nothing', () => {
  assert.deepEqual(auditAllowlist([], () => DEAD), { missing: [], untracked: [] })
  assert.deepEqual(auditAllowlist(undefined, () => DEAD), { missing: [], untracked: [] })
})

test('auditAllowlist: duplicates and trailing slashes collapse to one entry, order preserved', () => {
  const seen = []
  const audit = auditAllowlist(['C:/gone', 'C:/gone/', 'C:/alive', 'C:/gone'], (root) => {
    seen.push(root)
    return root === 'C:/gone' ? DEAD : HEALTHY
  })
  assert.deepEqual(seen, ['C:/gone', 'C:/alive'], 'each canonical entry is probed once')
  assert.deepEqual(audit.missing, ['C:/gone'])
})

test('auditAllowlist: a throwing probe is unknown, never missing', () => {
  const audit = auditAllowlist(['C:/a'], () => {
    throw new Error('EACCES')
  })
  assert.deepEqual(audit, { missing: [], untracked: [] })
})

test('auditAllowlist: a probe that returns nothing is unknown, never missing', () => {
  assert.deepEqual(auditAllowlist(['C:/a'], () => undefined), { missing: [], untracked: [] })
  assert.deepEqual(auditAllowlist(['C:/a'], () => null), { missing: [], untracked: [] })
})

test('auditAllowlist: no probe at all draws no conclusion', () => {
  assert.deepEqual(auditAllowlist(['C:/a'], undefined), { missing: [], untracked: [] })
})

test('allowlistSnippet: renders the profile file format with six-space indent', () => {
  assert.equal(
    allowlistSnippet('C:/Code/QC-Trio/.worktree/collection-1.0/app'),
    "      - 'C:/Code/QC-Trio/.worktree/collection-1.0/app'",
  )
})

test('allowlistSnippet: normalizes separators and trailing slashes', () => {
  assert.equal(allowlistSnippet('C:\\Code\\proj\\'), "      - 'C:/Code/proj'")
})

test('allowlistSnippet: an empty path renders nothing', () => {
  assert.equal(allowlistSnippet(''), '')
  assert.equal(allowlistSnippet(undefined), '')
})

test('allowlistSnippet: single quotes are escaped for YAML', () => {
  assert.equal(allowlistSnippet("C:/Code/it's"), "      - 'C:/Code/it''s'")
})

test('canonicalProjectRoot: strips trailing separators but keeps drive and posix roots', () => {
  assert.equal(canonicalProjectRoot('C:/proj/'), 'C:/proj')
  assert.equal(canonicalProjectRoot('C:/proj///'), 'C:/proj')
  assert.equal(canonicalProjectRoot('C:/'), 'C:/')
  assert.equal(canonicalProjectRoot('/'), '/')
  assert.equal(canonicalProjectRoot(''), '')
  assert.equal(canonicalProjectRoot(null), '')
})

test('isUnregisteredNestedRoot: only a strict descendant that owns .trellis qualifies', () => {
  assert.equal(isUnregisteredNestedRoot('C:/A/app', 'C:/A', true), true)
  assert.equal(isUnregisteredNestedRoot('C:/A/app', 'C:/A', false), false)
  assert.equal(isUnregisteredNestedRoot('C:/A', 'C:/A', true), false, 'an exact match needs no entry')
  assert.equal(isUnregisteredNestedRoot('C:/Ax/app', 'C:/A', true), false, 'a shared prefix is not a descendant')
  assert.equal(isUnregisteredNestedRoot('', 'C:/A', true), false)
  assert.equal(isUnregisteredNestedRoot('C:/A/app', '', true), false)
})

test('isUnregisteredNestedRoot: a trailing separator is the same directory, not a nested project', () => {
  // Blocking finding from the #10 review: raw normalizePath kept the separator,
  // so `C:/A/` looked like a strict descendant of `C:/A` and the tool told the
  // user to register a root that already owned the session.
  assert.equal(isUnregisteredNestedRoot('C:/A/', 'C:/A', true), false)
  assert.equal(isUnregisteredNestedRoot('C:/A\\', 'C:/A', true), false)
  assert.equal(isUnregisteredNestedRoot('C:/A', 'C:/A/', true), false)
  assert.equal(isUnregisteredNestedRoot('C:/A/app/', 'C:/A', true), true, 'a nested project with a trailing separator still qualifies')
})

test('canonicalProjectRoot: a bare drive form never loses its separator', () => {
  assert.equal(canonicalProjectRoot('C://'), 'C:/')
  assert.equal(canonicalProjectRoot('C:/Code//'), 'C:/Code')
})

test('auditAllowlist: a non-array input draws no conclusion instead of exploding into characters', () => {
  assert.deepEqual(auditAllowlist('C:/x', () => DEAD), { missing: [], untracked: [] })
})

test('matchAllowlist: a configured entry with a trailing separator still matches its own root', () => {
  // The audit canonicalizes entries; resolution must agree, otherwise the very
  // same object says "healthy entry" and "outside the allowlist" at once.
  assert.equal(matchAllowlist('C:/X', ['C:/X/']), 'C:/X')
  assert.equal(matchAllowlist('C:/X/sub', ['C:/X/']), 'C:/X')
})
