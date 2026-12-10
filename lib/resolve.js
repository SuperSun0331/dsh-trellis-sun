/**
 * Project resolution for the trellis workflow trigger.
 *
 * The trigger keys off a session's working directory (agent.session cwd) to
 * decide whether to inject a Trellis breadcrumb. A project is "trellis-active"
 * when it carries a `.trellis/` directory (contains workflow.md and the runtime
 * state). Resolution is pure path string handling; every IO is delegated to the
 * caller so this module stays unit-testable and never touches the filesystem
 * itself.
 */

import path from 'node:path'

/**
 * Normalize a filesystem path to forward slashes for stable comparison.
 * Returns an empty string for undefined/null/empty input.
 * @param {string | null | undefined} value raw path from session metadata.
 * @returns {string} normalized, lower-cased on the drive letter, slash-normalized.
 */
export function normalizePath(value) {
  if (value === null || value === undefined) return ''
  let out = String(value).replace(/\\/g, '/')
  // Normalize the Windows drive letter to lowercase ("c:/..." → "C:/...").
  if (/^[a-zA-Z]:/.test(out)) out = out[0].toUpperCase() + out.slice(1)
  return out
}

/**
 * Resolve a session cwd against an allowlist of configured project roots
 * (or, with subtree=true, whether any configured root is an ancestor of cwd).
 *
 * The **deepest** matching root owns the cwd, independent of its position in
 * the allowlist (GitHub #7: picking the first hit made the result depend on
 * config order, so a parent root listed before a nested project silently stole
 * the session and provisioning wrote the wrong tree). Ties keep the first
 * declared root so an exact duplicate stays stable.
 *
 * @param {string} cwd session cwd.
 * @param {string[]} allowlist configured project roots (normalized before use).
 * @param {boolean} [subtree] match allowlisted roots as ancestors, not exact.
 * @returns {string | undefined} the allowed root that owns cwd, else undefined.
 */
export function matchAllowlist(cwd, allowlist, subtree = true) {
  const c = normalizePath(cwd)
  if (!c) return undefined
  let best
  for (const raw of allowlist) {
    // Canonicalized so a configured `C:/proj/` matches exactly like `C:/proj`
    // (GitHub #10 review, major: the audit said "healthy" while resolution said
    // "outside the allowlist" for the very same entry).
    const root = canonicalProjectRoot(raw)
    if (!root) continue
    const rel = c.startsWith(root) ? c.slice(root.length) : undefined
    if (rel === undefined) continue
    if (subtree) {
      // subtree: root is an ancestor (or equal) of cwd — not a sibling that
      // merely shares a string prefix ("C:/Code/A" vs "C:/Code/Ax").
      if (rel !== '' && !rel.startsWith('/')) continue
    }
    // Deeper wins; equal length keeps the earlier declaration (stable ties).
    if (best === undefined || root.length > best.length) best = root
  }
  return best
}

/**
 * Canonicalize a configured project root for comparison and reporting: slash
 * normalized, with a trailing separator removed so `C:/proj/` and `C:/proj` are
 * the same entry. Drive roots (`C:/`) and the POSIX root (`/`) are kept as-is.
 * @param {string | null | undefined} value raw configured root.
 * @returns {string} canonical root, or '' for empty input.
 */
export function canonicalProjectRoot(value) {
  const n = normalizePath(value)
  if (!n) return ''
  if (n === '/') return n
  const stripped = n.replace(/\/+$/, '')
  // `C:/` and `C://` must not collapse to a bare drive letter.
  if (/^[A-Za-z]:$/.test(stripped)) return stripped + '/'
  return stripped || n
}

/**
 * Whether `cwd` is a Trellis project that the allowlist fails to cover: the
 * resolver picked an ancestor root, yet the cwd itself carries a `.trellis`
 * directory (GitHub #9 / #10). The probe lives with the caller — this module
 * never touches the filesystem — and reaches us as `ownsNestedRoot`.
 *
 * A sibling that merely shares a string prefix with the root is **not** inside
 * it, so `C:/Code/QC-Triox/app` must not qualify for root `C:/Code/QC-Trio`.
 *
 * @param {string} cwd session cwd.
 * @param {string} root the allowlisted root that currently owns the session.
 * @param {boolean} ownsNestedRoot whether cwd itself carries a `.trellis` dir.
 * @returns {boolean} true when the cwd is an unregistered nested project root.
 */
export function isUnregisteredNestedRoot(cwd, root, ownsNestedRoot) {
  // Canonical forms on both sides: a trailing separator is the same directory,
  // not a nested project (GitHub #10 review, blocking: `state --cwd C:/A/` used
  // to hand back a "register me" entry for a root that already owned it).
  const c = canonicalProjectRoot(cwd)
  const r = canonicalProjectRoot(root)
  if (!c || !r || c === r) return false
  if (!c.startsWith(r.endsWith('/') ? r : r + '/')) return false
  return ownsNestedRoot === true
}

/**
 * Create the one-shot diagnostic for a cwd that is *itself* a Trellis project
 * but has no allowlist entry (GitHub #9). `matchAllowlist` then resolves an
 * ancestor root, and the session silently reads the parent's `.trellis` and
 * provisions skills into the parent tree — tasks, spec and phase all belong to
 * someone else, with no signal at all.
 *
 * This module stays pure (see the header): the caller probes the filesystem and
 * passes the answer in as `ownsNestedRoot`. The returned function reports each
 * cwd at most once per process, so the per-turn pre-step cannot spam.
 *
 * The hint never changes ownership: owning the nested root still requires an
 * explicit allowlist entry. Silently re-owning is the exact failure mode #7
 * fixed, and auto-adoption is a separate design question (#10).
 *
 * @param {number} [maxSeen] soft cap on remembered cwds before the memo resets.
 * @returns {(cwd: string, root: string, ownsNestedRoot: boolean) => string | null}
 */
export function createNestedRootHinter(maxSeen = 500) {
  const seen = new Set()
  return function nestedRootHint(cwd, root, ownsNestedRoot) {
    if (!isUnregisteredNestedRoot(cwd, root, ownsNestedRoot)) return null
    const c = normalizePath(cwd)
    const r = normalizePath(root)
    if (seen.has(c)) return null
    if (seen.size >= maxSeen) seen.clear()
    seen.add(c)
    return (
      `会话 cwd 自带 .trellis 但未登记在 allowlist：${c} 被归到 ${r}，` +
      `读到的是父项目的任务与规范、技能也播种到父根。` +
      `把 ${c} 加进 dsh-trellis-sun.allowlist 即可归位（每个 cwd 只提示一次）。`
    )
  }
}

/**
 * Render a single paste-ready allowlist entry for the profile patch file
 * (`<DSH_HOME>/profiles/desktop/cordis.patch.yml`), which lists entries as
 * `      - 'C:/path'` under `    allowlist:` (verified against the real file).
 *
 * A single line, never a whole block: a block invites overwriting the list
 * instead of appending to it.
 *
 * @param {string} root absolute project root (normalized on the way in).
 * @param {string} [indent] leading indentation, defaults to six spaces.
 * @returns {string} the entry, or '' for an empty path.
 */
export function allowlistSnippet(root, indent = '      ') {
  const r = canonicalProjectRoot(root)
  if (!r) return ''
  return `${indent}- '${r.replace(/'/g, "''")}'`
}

/**
 * Audit configured allowlist entries (GitHub #10). The allowlist is a hand-kept
 * list outside the repository, so entries rot: worktrees are deleted, projects
 * move, typos slip in. Nothing used to notice.
 *
 * The probe is injected and **synchronous**; returning nothing (or throwing)
 * means "unknown" and is deliberately NOT treated as "missing", because a
 * sandbox-denied stat must never teach a user to delete a valid entry.
 *
 * @param {string[]} allowlist configured project roots (any case/slashes).
 * @param {(root: string) => ({ exists: boolean, trellis: boolean } | null | undefined)} [probe]
 * @returns {{ missing: string[], untracked: string[] }} normalized, de-duplicated,
 *   in first-appearance order. `missing` = directory gone; `untracked` = directory
 *   exists but carries no `.trellis`.
 */
export function auditAllowlist(allowlist, probe) {
  const missing = []
  const untracked = []
  const seen = new Set()
  for (const raw of Array.isArray(allowlist) ? allowlist : []) {
    const root = canonicalProjectRoot(raw)
    if (!root || seen.has(root)) continue
    seen.add(root)
    if (typeof probe !== 'function') continue
    let info
    try {
      info = probe(root)
    } catch {
      info = undefined
    }
    if (info === null || info === undefined) continue
    if (info.exists !== true) {
      missing.push(root)
      continue
    }
    if (info.trellis !== true) untracked.push(root)
  }
  return { missing, untracked }
}

/**
 * Build the standard Trellis asset paths for a project root.
 * @param {string} root normalized project root.
 * @returns {{ root: string, trellisDir: string, workflow: string, runtimeDir: string, tasksDir: string, specDir: string, docConfig: string, agentsSkillsDir: string }}
 */
export function trellisPaths(root) {
  const r = normalizePath(root)
  return {
    root: r,
    trellisDir: path.join(r, '.trellis'),
    workflow: path.join(r, '.trellis', 'workflow.md'),
    runtimeDir: path.join(r, '.trellis', '.runtime', 'sessions'),
    tasksDir: path.join(r, '.trellis', 'tasks'),
    specDir: path.join(r, '.trellis', 'spec'),
    docConfig: path.join(r, '.trellis', 'doc.json'),
    agentsSkillsDir: path.join(r, '.agents', 'skills'),
  }
}

