import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'

import plugin from '../lib/index.js'
import {
  createBundledSkillProvider,
  parseSkillFrontmatter,
  registerBundledSkillProvider,
  SKILL_DIRS,
  SKILL_PROVIDER_NAME,
  skillsRoot,
} from '../lib/skills.js'

const WAIT = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function mockFs() {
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
      try {
        return readdirSync(t.targetKey, { withFileTypes: true }).map((entry) => ({
          name: entry.name,
          type: entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : 'other',
          target: target(path.join(t.targetKey, entry.name)),
        }))
      } catch {
        return []
      }
    },
    async writeText(t, content) {
      mkdirSync(path.dirname(t.targetKey), { recursive: true })
      writeFileSync(t.targetKey, content)
    },
  }
}

test('registerBundledSkillProvider registers one provider factory and returns its disposer', async () => {
  let factories = []
  let disposed = 0
  const dispose = () => {
    disposed += 1
  }
  const ctx = {
    skills: {
      registerProvider(factory) {
        factories.push(factory)
        return dispose
      },
    },
  }
  const returned = registerBundledSkillProvider(ctx)
  assert.equal(typeof returned, 'function')
  returned()
  assert.equal(disposed, 1)
  assert.equal(factories.length, 1)
  const provider = factories[0]()
  assert.equal(provider.name, SKILL_PROVIDER_NAME)
  const listed = await provider.list()
  assert.equal(listed.complete, true)
  assert.equal(listed.candidates.length, SKILL_DIRS.length)
  assert.equal(listed.candidates[0].source, 'bundled')
  assert.equal(listed.candidates[0].provider, SKILL_PROVIDER_NAME)
  assert.equal(path.resolve(listed.candidates[0].resourceBase.path), path.resolve(skillsRoot))
})

test('registerBundledSkillProvider degrades with a warning when the service is unavailable', () => {
  const warnings = []
  const ctx = { logger: { warn: (message) => warnings.push(message) } }
  const dispose = registerBundledSkillProvider(ctx)
  assert.equal(typeof dispose, 'function')
  dispose()
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /registerProvider unavailable/)
})

test('parseSkillFrontmatter decodes quoted descriptions and rejects missing fields', () => {
  const parsed = parseSkillFrontmatter('---\nname: demo\ndescription: "中文 \\"quoted\\" text"\n---\n\n# Body\n')
  assert.equal(parsed.name, 'demo')
  assert.equal(parsed.description, '中文 "quoted" text')
  assert.equal(parsed.content, '# Body')
  assert.throws(() => parseSkillFrontmatter('# no frontmatter'), /missing YAML frontmatter/)
  assert.throws(() => parseSkillFrontmatter('---\nname: demo\n---\nbody'), /missing description/)
})

test('plugin apply registers the bundled provider on a real Cordis context', async () => {
  const root = new Context()
  const factories = []
  root.provide('fs', mockFs())
  root.provide('skills', {
    registerProvider(factory) {
      factories.push(factory)
      return () => {}
    },
  })
  root.provide('tools', { register: () => () => {} })
  root.provide('agents', { currentInitiator: () => undefined })
  root.plugin(plugin, { allowlist: [] })
  await WAIT(150)

  assert.equal(factories.length, 1, 'apply must register exactly one bundled skill provider')
  const provided = factories[0]()
  const listed = await provided.list()
  assert.equal(listed.complete, true)
  assert.equal(listed.candidates.length, SKILL_DIRS.length)
})

test('a pre-step on a fresh allowlisted project writes no skill copies', async () => {
  const rootDir = mkdtempSync(path.join(tmpdir(), 'trellis-provider-prestep-'))
  try {
    mkdirSync(path.join(rootDir, '.trellis'), { recursive: true })
    const agent = {
      session: { id: 'sess-provider', header: { cwd: rootDir } },
      ctx: { tools: { restrict: () => () => {} } },
    }
    const root = new Context()
    root.provide('fs', mockFs())
    root.provide('skills', { registerProvider: () => () => {} })
    root.provide('tools', { register: () => () => {} })
    root.provide('agents', { currentInitiator: () => agent })
    root.plugin(plugin, { allowlist: [rootDir] })
    await WAIT(150)

    const message = { role: 'user', content: [{ type: 'text', text: 'hello' }], source: { kind: 'user' } }
    const decision = { kind: 'enter', messages: [message] }
    const out = await root.waterfall(
      'agent/pre-step',
      { agent, messages: [message], step: 1, signal: new AbortController().signal },
      () => decision,
    )
    assert.ok(out.messages.some((entry) => entry && entry.source && entry.source.kind === 'dsh-trellis-sun'))
    assert.equal(existsSync(path.join(rootDir, '.agents', 'skills')), false, 'pre-step must not provision project copies')
  } finally {
    rmSync(rootDir, { recursive: true, force: true })
  }
})

test('createBundledSkillProvider skips a missing packaged skill without throwing', async () => {
  const provider = createBundledSkillProvider({})
  const listed = await provider.list()
  const missing = await provider.get({ name: 'dsh-trellis-sun-does-not-exist' })
  assert.equal(listed.complete, true)
  assert.equal(missing, undefined)
})
