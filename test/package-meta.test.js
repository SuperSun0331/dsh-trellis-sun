import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const REPO_NAME = 'dsh-trellis-sun'
/** GitHub still keeps this old owner URL redirecting to SuperSun0331/DSH. */
const REPO_ALIASES = new Map([['supersun3757/dsh', 'SuperSun0331/DSH']])

/**
 * The live disclosure surface: what a user follows, what tooling reads, and what the
 * docs assert about the repo's *current* identity.
 *
 * Deliberately excludes `.trellis/**`. Journal entries and archived task artifacts are
 * dated evidence, not stale links — the old owner name is the *subject* there. Rewriting
 * them would forge history (precedent: FORK.md 「历史记录不重写」).
 */
const LIVE_FILES = ['package.json', 'README.md', 'README_EN.md', 'FORK.md']

/**
 * Authoritative identity where available. In GitHub Actions `GITHUB_REPOSITORY` is the
 * current owner/repo even right after a rename; locally `origin` is best-effort and
 * lags a remote-side rename (GitHub keeps redirecting the old URL).
 */
function canonicalSlug() {
  const fromCi = process.env.GITHUB_REPOSITORY?.trim()
  if (fromCi) return fromCi
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
      const m = url.match(/github\.com[:/]([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)/)
      if (!m) return null
      const raw = `${m[1]}/${m[2].replace(/\.git$/, '')}`
      return REPO_ALIASES.get(raw.toLowerCase()) ?? raw
  } catch {
    return null
  }
}

  /**
   * Live GitHub links that claim where this plugin's source lives:
   * - the canonical DSH monorepo (`github.com/<canonical>`), or
   * - the retired standalone repo (`.../dsh-trellis-sun`) — stale unless it is
   *   an `/issues/…` link, which is kept as historical evidence.
   */
  function selfReferences() {
    const found = []
    for (const rel of LIVE_FILES) {
      const text = readFileSync(path.join(root, rel), 'utf8')
      text.split('\n').forEach((line, index) => {
        for (const m of line.matchAll(/github\.com[:/]([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)(\/[^\s)`'"<>]*)?/g)) {
          const raw = `${m[1]}/${m[2].replace(/\.git$/, '')}`
          const slug = REPO_ALIASES.get(raw.toLowerCase()) ?? raw
          const rest = m[3] ?? ''
          if (slug === canonical) {
            found.push({ file: rel, line: index + 1, slug })
          } else if (raw.endsWith(`/${REPO_NAME}`) && !rest.startsWith('/issues/')) {
            found.push({ file: rel, line: index + 1, slug: raw })
          }
        }
      })
  }
  return found
}

const canonical = canonicalSlug()
const skip = canonical ? false : 'neither GITHUB_REPOSITORY nor a git origin remote is available'

test('live docs and package metadata use the current repository identity', { skip }, () => {
  const stale = selfReferences()
    .filter((ref) => ref.slug !== canonical)
    .map((ref) => `${ref.file}:${ref.line} → ${ref.slug}`)
  assert.deepEqual(
    stale,
    [],
    `every self-reference must be ${canonical} (the identity of this checkout; a fork's origin legitimately differs)`,
  )
})

/**
 * The environment-free half of the same invariant: whatever identity the live files claim,
 * they must all claim the same one. Needs no git and no CI, so it cannot be skipped — and it
 * is what catches a partial update (README moved forward, package.json left behind).
 */
test('every live file states the same repository identity', () => {
  const slugs = [...new Set(selfReferences().map((ref) => ref.slug))]
  assert.equal(slugs.length, 1, `live files disagree on the repository identity: ${slugs.join(' vs ')}`)
})

test('every live disclosure file still references the repository', () => {
  const referenced = new Set(selfReferences().map((ref) => ref.file))
  const missing = LIVE_FILES.filter((file) => !referenced.has(file))
  assert.deepEqual(missing, [], 'a live file lost its repository self-reference (dropped clone command / link?)')
})

/**
 * Release bookkeeping: `package.json` and the changelog must agree on the CURRENT
 * version, and that version must be the newest entry.
 *
 * Provenance: v1.1.2 / v1.2.0 / v1.3.0 shipped with a changelog entry and a bumped
 * version but no tag, so the Releases page had a hole between v1.1.3 and v1.3.1
 * (backfilled 2026-12-10). This test cannot see tags — CI checks out shallow and
 * has no tag refs — but it does catch the two drifts that precede a missing release:
 * a version bumped without folding the `## 未发布` section, and a changelog folded
 * without bumping the version.
 */
test('package version and changelog agree, and the newest entry is the current version', () => {
  const version = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version
  assert.match(version, /^\d+\.\d+\.\d+$/, `package.json version is not semver: ${version}`)

  const headings = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    .split('\n')
    .filter((line) => /^## v\d+\.\d+\.\d+/.test(line))
    .map((line) => line.trim())

  assert.ok(headings.length > 0, 'CHANGELOG.md has no `## vX.Y.Z` entry at all')
  assert.ok(
    headings.some((heading) => heading.startsWith(`## v${version}`)),
    `package.json says ${version} but CHANGELOG.md has no "## v${version}" entry (fold the "## 未发布（Unreleased）" section before releasing)`,
  )
  assert.ok(
    headings[0].startsWith(`## v${version} `) || headings[0] === `## v${version}`,
    `the newest CHANGELOG entry is "${headings[0]}" but package.json says ${version} — bump the version, or fold the unreleased section`,
  )
})
