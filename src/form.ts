import { $, $$, el } from './lib.ts'

/** One choice of a select. */
export interface FieldOption {
  label: string
  value: string
}

export interface FieldSpec {
  /** Form key, also the control's `name`. */
  name: string
  label: string
  /** Default `'input'`. */
  kind?: 'input' | 'select' | 'textarea'
  /** `type` of an input. Default `'text'`. */
  type?: string
  required?: boolean
  /** Initial value. A select keeps it until `setOptions` delivers a list that contains it. */
  value?: string
  options?: FieldOption[]
  placeholder?: string
  /** Muted help text under the control. */
  hint?: string
  /** Shown under an invalid control once the user has touched it. Default `'<label> is required'`. */
  error?: string
  /** Extra attributes for the control, e.g. `{ autocomplete: 'off', pattern: '…' }`. */
  attrs?: Record<string, string | number | boolean | null>
}

let fieldCount = 0

function fillSelect(select: HTMLSelectElement, options: FieldOption[], wanted: string): void {
  const list = options.length || !wanted ? options : [{ label: wanted, value: wanted }]
  select.replaceChildren(...list.map((o) => el('option', { value: o.value }, o.label)))
  if (list.some((o) => o.value === wanted)) select.value = wanted
}

/**
 * Builds a `.field`: a label, the control, an optional hint and an error line
 * that frame-css shows once the control is `:user-invalid`.
 */
export function field(spec: FieldSpec): HTMLDivElement {
  const id = `field-${spec.name}-${++fieldCount}`
  const kind = spec.kind ?? 'input'
  const control =
    kind === 'select'
      ? el('select', { id, name: spec.name })
      : kind === 'textarea'
        ? el('textarea', { id, name: spec.name })
        : el('input', { id, name: spec.name, type: spec.type ?? 'text' })

  control.attr('required', !!spec.required)
  if (spec.placeholder) control.attr('placeholder', spec.placeholder)
  for (const [name, value] of Object.entries(spec.attrs ?? {})) control.attr(name, value)

  if (control instanceof HTMLSelectElement) {
    // Remember the wanted value: it may not be among the options yet
    control.dataset.value = spec.value ?? ''
    fillSelect(control, spec.options ?? [], spec.value ?? '')
  } else if (spec.value !== undefined) {
    ;(control as HTMLInputElement | HTMLTextAreaElement).value = spec.value
  }

  const describedBy: string[] = []
  const wrapper = el('div', { class: 'field' }, el('label', { for: id }, spec.label), control)
  if (spec.hint) {
    wrapper.addChild(el('p', { class: 'field-hint', id: id + '-hint' }, spec.hint))
    describedBy.push(id + '-hint')
  }
  if (spec.required || spec.error) {
    wrapper.addChild(el('p', { class: 'field-error', id: id + '-error' }, spec.error ?? `${spec.label} is required`))
    describedBy.push(id + '-error')
  }
  if (describedBy.length) control.attr('aria-describedby', describedBy.join(' '))
  return wrapper
}

export interface FormOptions<T> {
  /** Runs on a valid submit (button or Enter), with the values as strings. */
  onSubmit(values: T, form: Form<T>): void
  /** Runs on every input or change, with the current values. */
  onChange?(values: T, form: Form<T>): void
}

export interface Form<T> {
  element: HTMLFormElement
  /** The named controls' values as strings (FormData; unchecked checkboxes are missing). */
  values(): T
  setValues(values: Partial<T>): void
  /** Replaces a select's options. Keeps its value when the new list has it; never submits. */
  setOptions(name: string, options: FieldOption[]): void
  isValid(): boolean
  /** Marks the form busy: submit buttons get `aria-busy` and are disabled. */
  setBusy(busy: boolean): void
  /** Validates (showing errors) and submits. */
  submit(): void
  destroy(): void
}

/**
 * Form behaviour on top of native validation: submit buttons stay disabled while the form
 * is invalid, the submit is handled without a reload, and selects can be filled later.
 */
export function form<T extends Record<string, string> = Record<string, string>>(
  target: HTMLFormElement | string,
  options: FormOptions<T>,
): Form<T> {
  const element = (typeof target === 'string' ? $(target) : target) as HTMLFormElement | undefined
  if (!(element instanceof HTMLFormElement)) throw new Error(`form: no <form> matches ${String(target)}`)

  const controller = new AbortController()
  const signal = controller.signal
  let busy = false

  const submitButtons = () => $$('button[type="submit"], button:not([type]), input[type="submit"]', element)

  function sync(): void {
    const valid = element!.checkValidity()
    for (const button of submitButtons()) button.attr('disabled', busy || !valid).attr('aria-busy', busy ? 'true' : null)
    element!.attr('aria-busy', busy ? 'true' : null)
  }

  const api: Form<T> = {
    element,
    values: () => Object.fromEntries([...new FormData(element)].map(([k, v]) => [k, String(v)])) as T,
    setValues(values) {
      for (const [name, value] of Object.entries(values)) {
        const control = element.elements.namedItem(name)
        if (control instanceof HTMLSelectElement) {
          const wanted = String(value ?? '')
          control.dataset.value = wanted
          // Not offered (yet): show it anyway, `setOptions` replaces the list later
          if (wanted && ![...control.options].some((o) => o.value === wanted)) control.addChild(el('option', { value: wanted }, wanted))
          control.value = wanted
        } else if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
          control.value = String(value ?? '')
        }
      }
      sync()
    },
    setOptions(name, list) {
      const control = element.elements.namedItem(name)
      if (!(control instanceof HTMLSelectElement)) return
      fillSelect(control, list, control.dataset.value || control.value)
      sync()
    },
    isValid: () => element.checkValidity(),
    setBusy(value) {
      busy = value
      sync()
    },
    submit() {
      if (!element.reportValidity()) return
      options.onSubmit(api.values(), api)
    },
    destroy: () => controller.abort(),
  }

  element.addEventListener(
    'submit',
    (e) => {
      e.preventDefault()
      if (busy || !element.checkValidity()) return
      options.onSubmit(api.values(), api)
    },
    { signal },
  )
  const onEdit = (e: Event) => {
    if (e.target instanceof HTMLSelectElement) e.target.dataset.value = e.target.value
    sync()
    options.onChange?.(api.values(), api)
  }
  element.addEventListener('input', onEdit, { signal })
  element.addEventListener('change', onEdit, { signal })

  element.noValidate = false
  sync()
  return api
}
