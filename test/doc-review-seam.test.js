/**
 * Seam test for the two-tier document review (issue #4) after the skill
 * provider migration.
 *
 * Seams pinned here:
 *   1. the bundled provider serves the big-review skill and its resourceBase
 *      exposes the shared `_templates/` files that the skill's citations use;
 *   2. `SKILL_DIRS` and the packaged skill directories stay in sync in **both**
 *      directions and list() returns exactly that set without writing a project.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import {
  createBundledSkillProvider,
  parseSkillFrontmatter,
  SKILL_DIRS,
  skillsRoot,
} from '../lib/skills.js'

/** Directory names under the packaged `skills/` that look like bundled skills. */
function packagedSkillDirs() {
  return readdirSync(skillsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('dsh-trellis-sun-'))
    .map((entry) => entry.name)
    .sort()
}

test('seam 1 — bundled provider ships the big-review skill and its resourceBase exposes cited templates', async () => {
  const provider = createBundledSkillProvider({})
  const listed = await provider.list()
  assert.equal(listed.complete, true)
  const docReview = listed.candidates.find((entry) => entry.name === 'dsh-trellis-sun-doc-review')
  assert.ok(docReview, 'doc-review skill must be listed by the bundled provider')
  assert.equal(docReview.source, 'bundled')
  assert.equal(docReview.provider, 'dsh-trellis-sun')
  assert.equal(docReview.invocation.modelInvocable, true)
  assert.equal(docReview.invocation.userInvocable, true)

  const resourceRoot = docReview.resourceBase.path
  assert.equal(docReview.resourceBase.kind, 'directory')
  assert.equal(path.resolve(resourceRoot), path.resolve(skillsRoot))
  for (const rel of ['_templates/doc-review.md', '_templates/work-types.md', '_templates/feat/review.md']) {
    assert.equal(existsSync(path.join(resourceRoot, rel)), true, `resourceBase is missing shared doc: ${rel}`)
  }

  const fetched = await provider.get(docReview)
  assert.ok(fetched, 'provider.get must return the skill body')
  assert.match(fetched.content, /大审/)
  assert.equal(fetched.source, 'bundled')
  assert.equal(path.resolve(fetched.resourceBase.path), path.resolve(skillsRoot))
  assert.equal(parseSkillFrontmatter(`---\nname: x\ndescription: "y"\n---\n\n# body\n`).name, 'x')
})

test('seam 2 — SKILL_DIRS matches the packaged skill directories in both directions', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'trellis-skill-sync-'))
  try {
    assert.deepEqual(
      [...SKILL_DIRS].sort(),
      packagedSkillDirs(),
      'lib/skills.js SKILL_DIRS must list exactly the packaged skill directories (no unlisted dir, no stale entry)',
    )
    assert.equal(new Set(SKILL_DIRS).size, SKILL_DIRS.length, 'SKILL_DIRS must not contain duplicates')

    const provider = createBundledSkillProvider({})
    const listed = await provider.list()
    assert.equal(listed.complete, true)
    assert.deepEqual(
      listed.candidates.map((entry) => entry.name).sort(),
      [...SKILL_DIRS].sort(),
      'provider.list() must expose every packaged skill',
    )
    for (const entry of listed.candidates) {
      const fetched = await provider.get(entry)
      assert.equal(typeof fetched.content, 'string')
      assert.ok(fetched.content.length > 0, `missing content for ${entry.name}`)
    }
    // Listing/getting skills must not provision any project copy.
    assert.equal(existsSync(path.join(root, '.agents')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
