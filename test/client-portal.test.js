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

test('expanded board delegates its portal and dialog lifecycle to official Modal', () => {
  const client = loadClient()
  const tree = renderViews(client).board
  assert.equal(tree.props['data-official-modal'], 'true')
  assert.equal(tree.props['data-open'], 'true')
  assert.equal(tree.props.role, 'dialog')
  assert.equal(tree.props['aria-label'], client.zh.kanbanTitle)
  assert.equal(tree.props['data-headless'], 'true')
  assert.equal(tree.props.className, 'tw-modal')
  assert.equal(typeof tree.props.onClose, 'function')
  assert.doesNotMatch(clientSource, /renderExpandedModal/)
})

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
  test(seat + ': TaskChip renders the expanded board through official Modal', () => {
    const client = chipFixture({ expanded: true })
    const props = { session: { blank: true }, sessionId: 'fixture', t }
    const tree = seat === 'hero' ? client.HeroTaskChip(props) : client.TaskChip(props)
    const modals = flat(tree).filter((n) => n.props && n.props['data-official-modal'] === 'true')
    assert.equal(modals.length, 1)
    assert.equal(typeof modals[0].props.onClose, 'function')
    assert.equal(flat(tree).filter((n) => n.props?.className === 'tw-overlay').length, 0, 'custom overlay is gone')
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

test('modal loading keeps the official modal wrapper and close callback', () => {
  const client = loadClient()
  let closed = 0
  const tree = client.KanbanExpandedModal({ board: null, t, onClose: () => closed++ })
  const dialog = flat(tree).find((n) => n.props?.role === 'dialog')
  assert.ok(dialog, 'loading still renders a dialog')
  assert.ok(flat(tree).some((n) => n.props?.className === 'tw-skeleton'))
  assert.equal(tree.props['data-official-modal'], 'true')
  assert.equal(typeof tree.props.onClose, 'function')
  tree.props.onClose()
  assert.equal(closed, 1)
})
