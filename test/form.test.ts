import { describe, expect, it, vi } from 'vitest'
import { el, field, form } from '../src/index.ts'

function setup(domain?: string) {
  const formEl = el(
    'form',
    {},
    field({ name: 'domain', label: 'Domain', required: true, value: domain }),
    field({ name: 'source', label: 'Source', kind: 'select', required: true, value: 'all' }),
    el('button', { type: 'submit' }, 'Search'),
  )
  document.body.replaceChildren(formEl)
  const onSubmit = vi.fn()
  const f = form<{ domain: string; source: string }>(formEl, { onSubmit })
  return { f, onSubmit, button: formEl.querySelector('button')! }
}

describe('form', () => {
  it('keeps submit disabled while invalid', () => {
    const { f, button } = setup()
    expect(f.isValid()).toBe(false)
    expect(button.disabled).toBe(true)
    f.setValues({ domain: 'a.com' })
    expect(button.disabled).toBe(false)
  })

  it('shows the wanted select value before the options arrive and keeps it after', () => {
    const { f, onSubmit } = setup('a.com')
    expect(f.values()).toEqual({ domain: 'a.com', source: 'all' })
    f.setOptions('source', [
      { label: 'crt.sh', value: 'crtsh' },
      { label: 'All', value: 'all' },
    ])
    expect(f.values().source).toBe('all')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits values and respects busy', () => {
    const { f, onSubmit } = setup('a.com')
    f.element.requestSubmit()
    expect(onSubmit).toHaveBeenCalledWith({ domain: 'a.com', source: 'all' }, f)
    f.setBusy(true)
    f.element.requestSubmit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
