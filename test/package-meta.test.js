import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const REPO_NAME = 'dsh-trellis-sun'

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
    return m ? `${m[1]}/${m[2].replace(/\.git$/, '')}` : null
  } catch {
    return null
  }
}

/** Every `github.com/<owner>/<repo>` self-reference in the live files, with its location. */
function selfReferences() {
  const found = []
  for (const rel of LIVE_FILES) {
    const text = readFileSync(path.join(root, rel), 'utf8')
    text.split('\n').forEach((line, index) => {
      const seen = new Set()
      const push = (slug) => {
        if (!slug.endsWith(`/${REPO_NAME}`) || seen.has(slug)) return
        seen.add(slug)
        found.push({ file: rel, line: index + 1, slug })
      }
      // URL form anywhere on the line.
      for (const m of line.matchAll(/github\.com[:/]([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)/g)) {
        push(`${m[1]}/${m[2].replace(/\.git$/, '')}`)
      }
      // Bare `owner/repo` in prose and table cells. Anchored to a token boundary, so a local
      // checkout path such as `C:\Code\projects\dsh-trellis-sun` is not reported as an owner —
      // that glue is what distinguishes a slug from a directory segment.
      for (const m of line.matchAll(/(?:^|[\s`|([<"':])([A-Za-z0-9._-]+)\/dsh-trellis-sun(?![\w.-])/g)) {
        push(`${m[1]}/${REPO_NAME}`)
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
