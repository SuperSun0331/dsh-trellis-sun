import test from 'node:test'
import assert from 'node:assert/strict'
import {
  TRELLIS_TOOL_NAMES,
  TRELLIS_TOOL_PREFIX,
  trellisDenyNames,
  createTrellisToolGate,
} from '../lib/trellis-tool-gate.js'

const ROOT = 'F:/trellis-proj'
const OTHER = 'F:/other-proj'

function fakeAgent(cwd) {
  const calls = []
  const lifted = []
  return {
    calls,
    lifted,
    session: { header: { cwd } },
    ctx: {
      tools: {
        restrict(filter) {
          calls.push(filter)
          return () => lifted.push(filter)
        },
      },
    },
  }
}

function makeGate() {
  const state = { allowlist: [ROOT] }
  const gate = createTrellisToolGate({
    ctx: {
      tools: {
        getAll: () => [
          { name: 'dsh_trellis_sun_state' },
          { name: 'dsh_trellis_sun_future_tool' },
          { name: 'read' },
        ],
      },
    },
    effectiveConfig: { get: () => state },
    normalizePath: (p) => String(p || '').replaceAll('\\', '/').replace(/\/+$/, ''),
    matchAllowlist: (cwd, allowlist) => allowlist.find((root) => cwd === root || cwd.startsWith(root + '/')) || null,
  })
  return { gate, state }
}

test('trellisDenyNames covers known and dynamically discovered Trellis tools only', () => {
  assert.equal(TRELLIS_TOOL_PREFIX, 'dsh_trellis_sun_')
  assert.equal(TRELLIS_TOOL_NAMES.length, 9)
  const names = trellisDenyNames(['dsh_trellis_sun_future_tool', 'dsh_trellis_sun_state', 'read', 'grep'])
  assert.equal(names.length, 10)
  assert.ok(names.includes('dsh_trellis_sun_future_tool'))
  assert.equal(TRELLIS_TOOL_NAMES.includes('dsh_trellis_sun_subagent'), false)
  assert.equal(names.includes('dsh_trellis_sun_subagent'), false)
  assert.equal(names.includes('read'), false)
})

test('non-Trellis agents get a mask, Trellis agents stay unmasked, and cwd changes reconcile', () => {
  const { gate } = makeGate()
  const other = fakeAgent(OTHER)
  gate.sync(other)
  assert.equal(other.calls.length, 1)
  assert.ok(other.calls[0].deny.includes('dsh_trellis_sun_state'))
  assert.ok(other.calls[0].deny.includes('dsh_trellis_sun_future_tool'))

  // Repeating the same verdict does not stack another restriction.
  gate.sync(other)
  assert.equal(other.calls.length, 1)

  // Moving into an allowlisted project lifts the mask.
  other.session.header.cwd = ROOT
  gate.sync(other)
  assert.equal(other.lifted.length, 1)
  assert.equal(other.calls.length, 1)

  // An allowlisted agent gets no restriction at all.
  const inside = fakeAgent(ROOT + '/sub')
  gate.sync(inside)
  assert.equal(inside.calls.length, 0)
})

test('dispose and disposeAll lift outstanding masks', () => {
  const { gate } = makeGate()
  const a = fakeAgent(OTHER)
  const b = fakeAgent(OTHER + '/b')
  gate.sync(a)
  gate.sync(b)
  assert.equal(a.calls.length, 1)
  assert.equal(b.calls.length, 1)
  gate.dispose(a)
  assert.equal(a.lifted.length, 1)
  gate.disposeAll()
  assert.equal(b.lifted.length, 1)
})
