import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createUserMessage } from '@deepseek-ai/dsh-llm'

import { buildBreadcrumbMessage } from '../lib/breadcrumb.js'

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

const DSH_PACKAGES = [
  '@deepseek-ai/dsh-agent',
  '@deepseek-ai/dsh-fs',
  '@deepseek-ai/dsh-llm',
  '@deepseek-ai/dsh-session',
  '@deepseek-ai/dsh-settings',
  '@deepseek-ai/dsh-tools',
]
const DSH_RANGE = '>=0.2.2-rc.5 <0.5.0-0'

function installedVersion(name) {
  const file = path.join(root, 'node_modules', ...name.split('/'), 'package.json')
  return JSON.parse(readFileSync(file, 'utf8')).version
}

test('DSH 0.4 compatibility declarations admit 0.4.0-rc.1 while keeping 0.3.x and 0.2.2 support', () => {
  assert.equal(pkg.engines.dsh, DSH_RANGE)
  for (const name of DSH_PACKAGES) {
    assert.equal(pkg.peerDependencies[name], DSH_RANGE, `peer declaration for ${name}`)
  }
  assert.equal(pkg.peerDependencies['@deepseek-ai/cordis'], '>=4.0.4 <5.0.0-0')
})

test('devDependencies and installed packages track DSH 0.4.0-rc.1 / Cordis 4.3.0 / Schemastery 3.21.0', () => {
  assert.equal(pkg.devDependencies['@deepseek-ai/cordis'], '4.3.0')
  assert.equal(pkg.devDependencies['@deepseek-ai/schemastery'], '3.21.0')
  for (const name of DSH_PACKAGES) {
    assert.equal(pkg.devDependencies[name], '0.4.0-rc.1', `devDependency for ${name}`)
    assert.equal(installedVersion(name), '0.4.0-rc.1', `installed version of ${name}`)
  }
  assert.equal(installedVersion('@deepseek-ai/cordis'), '4.3.0')
  assert.equal(installedVersion('@deepseek-ai/schemastery'), '3.21.0')
})

test('the real DSH 0.4 tool factory accepts the plugin tool shape', async () => {
  const tool = defineTool({
    name: 'dsh04_contract_probe',
    description: 'Probe the 0.4 defineTool contract with the plugin parameter-map shape.',
    parameters: {
      text: { type: 'string', description: 'text to echo' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { ok: { type: 'boolean' } },
      },
      render: () => [],
    },
    async execute(args) {
      return { ok: args.text === 'ok' }
    },
  })

  assert.equal(tool.name, 'dsh04_contract_probe')
  assert.deepEqual(await tool.execute({ text: 'ok' }, {}), { ok: true })
})

test('the real DSH 0.4 message factory accepts the plugin breadcrumb shape', () => {
  const message = buildBreadcrumbMessage(
    {
      sourceKind: 'dsh-trellis-sun',
      text: 'Do the work.',
      source: 'builtin',
      projectRoot: '/p',
      activeTask: null,
      phase: 'no_task',
    },
    createUserMessage,
  )

  assert.equal(message.role, 'user')
  assert.equal(message.source.kind, 'dsh-trellis-sun')
  assert.ok(Object.isFrozen(message), 'createUserMessage must freeze the injected message')
  assert.doesNotThrow(() => JSON.stringify(message), 'breadcrumb must remain lossless JSON')
})
