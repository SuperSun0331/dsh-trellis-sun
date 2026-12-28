/**
 * Test-only stand-ins for the official client primitives used by lib/client.js.
 *
 * The real package is browser-only (CSS modules and the Web module loader), so
 * VM tests model just the DOM contract they inspect: native button/input nodes,
 * official component props, and the setters/events they drive. Visual styling
 * belongs to the official package and is not mirrored here.
 */

export function createClientPrimitives(react, overrides = {}) {
  const primitiveProps = (props, omit) => {
    const out = {}
    for (const [key, value] of Object.entries(props || {})) {
      if (!omit.includes(key) && key !== 'children') out[key] = value
    }
    return out
  }

  const Button = (props) => {
    const rest = primitiveProps(props, ['variant', 'size', 'icon'])
    return react.createElement(
      'button',
      rest,
      props.icon == null ? null : props.icon,
      ...(Array.isArray(props.children) ? props.children : props.children == null ? [] : [props.children]),
    )
  }

  const Pill = (props) => {
    const rest = primitiveProps(props, ['active'])
    return react.createElement('button', rest, ...(Array.isArray(props.children) ? props.children : [props.children]))
  }

  const Modal = (props) => {
    const { open, title, headless, className, children, onClose } = props
    if (!open) return null
    return react.createElement(
      'div',
      {
        'data-official-modal': 'true',
        'data-open': open ? 'true' : 'false',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': title,
        className,
        'data-headless': headless ? 'true' : undefined,
        onClose,
      },
      children,
    )
  }

  const Checkbox = (props) => {
    const { label, checked, disabled, onChange, title, className } = props
    const input = react.createElement('input', {
      type: 'checkbox',
      checked: !!checked,
      disabled: !!disabled,
      onChange: (event) => onChange(event.target.checked),
    })
    return react.createElement(
      'label',
      { className, title },
      input,
      react.createElement('span', null, label),
    )
  }

  const Tag = (props) => {
    const rest = primitiveProps(props, ['tone'])
    return react.createElement('span', { ...rest, 'data-tone': props.tone || 'outline' }, ...(Array.isArray(props.children) ? props.children : [props.children]))
  }

  const ShortcutKeys = (props) => {
    const keys = Array.isArray(props.keys) ? props.keys : []
    return react.createElement('span', { className: props.className, 'data-shortcut-keys': keys.join(' ') }, keys.join(' '))
  }

  const Input = (props) => {
    const { className, icon, children, ...rest } = props
    return react.createElement(
      'span',
      { className, 'data-official-input': 'true' },
      icon == null ? null : icon,
      react.createElement('input', rest),
    )
  }

  const SegmentedControl = (props) => {
    const { id, value, options = [], onChange, label, disabled, className } = props
    return react.createElement(
      'div',
      { role: 'tablist', 'aria-label': label, className, 'data-official-segmented': id },
      ...options.map((option) => react.createElement(
        'button',
        {
          key: option.value,
          type: 'button',
          role: 'tab',
          id: `${id}-${option.value}`,
          'aria-controls': `${id}-${option.value}-panel`,
          'aria-selected': option.value === value,
          disabled: disabled || option.disabled,
          title: option.title,
          onClick: () => {
            if (!disabled && !option.disabled && option.value !== value) onChange(option.value)
          },
        },
        option.label,
      )),
    )
  }

  const settingsTextField = (field) => ({ field, format: (v) => String(v ?? ''), parse: (text) => ({ kind: 'set', value: text }) })
  const settingsNumberField = (field) => ({ field, format: (v) => String(v ?? ''), parse: (text) => ({ kind: 'set', value: Number(text) }) })

  return {
    Button,
    Pill,
    Modal,
    Checkbox,
    Tag,
    ShortcutKeys,
    Input,
    SegmentedControl,
    settingsTextField,
    settingsNumberField,
    ...overrides,
  }
}
