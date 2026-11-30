import test from 'node:test'
import assert from 'node:assert/strict'
import { clientSource, loadClient, renderViews, tasks } from './helpers/client-theme.js'

const noop = () => {}
const flat = (node, out = []) => {
  if (!node || typeof node !== 'object') return out
  out.push(node)
  for (const child of node.children || []) flat(child, out)
  return out
}
const t = (key) => key

test('expanded modal portals to body, not a transformed or clipped seat', () => {
  const body = { name: 'body' }
  const calls = []
  const client = loadClient(clientSource, {
    globals: { document: { body } },
    dom: { createPortal: (node, target) => {
      calls.push({ node, target })
      return { type: 'portal', target, children: [node] }
    } },
  })
  const node = renderViews(client).board
  const portal = client.renderExpandedModal(node)
  assert.equal(portal.type, 'portal')
  assert.equal(portal.target, body)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].node, node)
  assert.equal(node.props.style.position, 'fixed')
  assert.equal(node.props.style.inset, 0)
  assert.equal(node.props.style.pointerEvents, 'auto')
  assert.equal(node.props.style.boxSizing, 'border-box')
  assert.equal(node.props.style.isolation, 'isolate')
  assert.equal(client.renderExpandedModal(null), null)
  assert.equal(calls.length, 1, 'closed modal must not create an empty portal')
})

for (const [name, options] of Object.entries({
  'missing react-dom': { globals: { document: { body: {} } } },
  'no portal function': { globals: { document: { body: {} } }, dom: {} },
  'null module': { globals: { document: { body: {} } }, dom: null },
  'non-function export': { globals: { document: { body: {} } }, dom: { createPortal: true } },
  'no document': { dom: { createPortal: () => assert.fail('no DOM') } },
  'no body': { globals: { document: {} }, dom: { createPortal: () => assert.fail('no body') } },
})) {
  test('inline fallback is safe with ' + name, () => {
    const client = loadClient(clientSource, options)
    const node = renderViews(client).board
    assert.equal(client.renderExpandedModal(node), node)
    assert.equal(client.renderExpandedModal(null), null)
  })
}

// Exercise the real TaskChip call site, not only the helper: a helper-only test
// would pass if the modal accidentally returned to the slot root on a refactor.
function chipFixture({ open = false, expanded = false, portal = true } = {}) {
  const body = {}
  const state = [
    { loading: false, summary: { kind: 'no-task' }, failed: false },
    open,
    { tasks, currentTask: tasks[0].slug },
    false, false, tasks[0].slug, false, 'all', false, expanded,
  ]
  let index = 0
  return loadClient(clientSource, {
    globals: { document: { body } },
    dom: portal ? { createPortal: (node, target) => ({ type: 'portal', target, children: [node] }) } : undefined,
    react: { useState: (initial) => [index < state.length ? state[index++] : initial, noop] },
  })
}
for (const seat of ['header', 'hero']) {
  test(seat + ': TaskChip routes expanded modal through portal', () => {
    const client = chipFixture({ expanded: true })
    const props = { session: { blank: true }, sessionId: 'fixture', t }
    const tree = seat === 'hero' ? client.HeroTaskChip(props) : client.TaskChip(props)
    const portals = flat(tree).filter((n) => n.type === 'portal')
    assert.equal(portals.length, 1)
    assert.equal(flat(portals[0]).filter((n) => n.props?.className === 'tw-overlay').length, 1)
    assert.equal(flat(tree).filter((n) => n.props?.className === 'tw-pop').length, 0)
  })
  // The popover used to stay inside the TaskChip root, which left its z-index a
  // local coordinate inside whatever stacking context the slot ancestor made:
  // the transcript then painted over it. It now portals to body like the modal.
  test(seat + ': compact popover portals to body', () => {
    const client = chipFixture({ open: true })
    const props = { session: { blank: true }, sessionId: 'fixture', t }
    const tree = seat === 'hero' ? client.HeroTaskChip(props) : client.TaskChip(props)
    const portals = flat(tree).filter((n) => n.type === 'portal')
    assert.equal(portals.length, 1)
    assert.deepEqual(portals[0].target, {}, 'the portal target is document.body')
    assert.equal(flat(portals[0]).filter((n) => n.props?.className === 'tw-pop').length, 1)
    assert.equal(flat(tree).filter((n) => n.props?.className === 'tw-pop').length, 1, 'exactly one popover, inside the portal')
  })
  test(seat + ': compact popover degrades to inline anchoring without react-dom', () => {
    const client = chipFixture({ open: true, portal: false })
    const props = { session: { blank: true }, sessionId: 'fixture', t }
    const tree = seat === 'hero' ? client.HeroTaskChip(props) : client.TaskChip(props)
    assert.equal(flat(tree).filter((n) => n.type === 'portal').length, 0)
    const pops = flat(tree).filter((n) => n.props?.className === 'tw-pop')
    assert.equal(pops.length, 1)
    assert.equal(pops[0].props.style.position, 'absolute', 'fallback keeps the anchor-relative style')
  })
}

// Portaled geometry is computed from the chip rect, so it is a pure function and
// can be asserted without a DOM.
test('computePopoverPosition hangs the popover under the chip', () => {
  const client = loadClient()
  const style = client.computePopoverPosition({ top: 60, bottom: 86, right: 900 }, { width: 1280, height: 800 })
  assert.equal(style.position, 'fixed')
  assert.equal(style.width, 384)
  assert.equal(style.left, 516, 'right edge follows the chip')
  assert.equal(style.top, 92, 'chip bottom + 6px gap')
  assert.equal(style.bottom, 'auto')
  assert.equal(style.right, 'auto')
  assert.equal(style.maxHeight, 700)
})

test('computePopoverPosition flips above a chip with no room below', () => {
  const client = loadClient()
  const style = client.computePopoverPosition({ top: 700, bottom: 726, right: 900 }, { width: 1280, height: 800 })
  assert.equal(style.position, 'fixed')
  assert.equal(style.top, 'auto')
  assert.equal(style.bottom, 106, 'anchored to the chip top, above it')
  assert.equal(style.maxHeight, 686)
})

test('computePopoverPosition clamps into the viewport', () => {
  const client = loadClient()
  const wide = client.computePopoverPosition({ top: 40, bottom: 66, right: 1200 }, { width: 1000, height: 600 })
  assert.equal(wide.left, 608, 'pulled back inside the right edge')
  assert.equal(wide.top, 72)
  const narrow = client.computePopoverPosition({ top: 40, bottom: 66, right: 300 }, { width: 300, height: 600 })
  assert.equal(narrow.width, 284, 'never wider than the viewport minus both edges')
  assert.equal(narrow.left, 8)
})

test('modal loading frame and backdrop dismissal remain safe', () => {
  const client = loadClient()
  let closed = 0
  const tree = client.KanbanExpandedModal({ board: null, t, onClose: () => closed++ })
  const dialog = flat(tree).find((n) => n.props?.role === 'dialog')
  assert.ok(dialog, 'loading still renders a dialog')
  assert.ok(flat(tree).some((n) => n.props?.className === 'tw-skeleton'))
  const overlay = {}
  tree.props.onMouseDown({ target: dialog, currentTarget: overlay })
  assert.equal(closed, 0, 'content interaction must not dismiss the modal')
  tree.props.onMouseDown({ target: overlay, currentTarget: overlay })
  assert.equal(closed, 1)
})
