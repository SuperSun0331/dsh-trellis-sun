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
    const root = normalizePath(raw)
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
    const c = normalizePath(cwd)
    const r = normalizePath(root)
    if (!c || !r || c === r) return null
    // Strictly inside the resolved root; a sibling sharing a prefix is not ours.
    if (!c.startsWith(r.endsWith('/') ? r : r + '/')) return null
    if (ownsNestedRoot !== true) return null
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

