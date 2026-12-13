import { $ } from './lib.ts'

export interface DialogOptions {
  /** Runs whenever the dialog closes: close button, Escape, backdrop click or `close()`. */
  onClose?(): void
  /** Close when the backdrop is clicked. Default `true`. */
  closeOnBackdrop?: boolean
}

export interface Dialog {
  open(): void
  close(): void
  isOpen(): boolean
  /** Remove the listeners added by `dialog()`. */
  destroy(): void
}

/**
 * Modal behaviour for a native `<dialog>`: `showModal()` (focus trap, Escape, top layer),
 * closing on a backdrop click, and on any `[data-close]` element inside it.
 * Style it with frame-css's `dialog.drawer` (side panel) or `dialog.modal` (centred).
 */
export function dialog(target: HTMLDialogElement | string, options: DialogOptions = {}): Dialog {
  const element = typeof target === 'string' ? $(target) : target
  if (!(element instanceof HTMLDialogElement)) throw new Error(`dialog: no <dialog> matches ${String(target)}`)

  const controller = new AbortController()
  const signal = controller.signal

  element.addEventListener('close', () => options.onClose?.(), { signal })
  element.addEventListener(
    'click',
    (e) => {
      const node = e.target as Element
      if (node.closest('[data-close]')) {
        element.close()
        return
      }
      // A click on the dialog element itself, outside its content box, is a click on the backdrop
      if (options.closeOnBackdrop === false || node !== element) return
      const box = element.getBoundingClientRect()
      const { clientX: x, clientY: y } = e as MouseEvent
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) element.close()
    },
    { signal },
  )

  return {
    open: () => {
      if (!element.open) element.showModal()
    },
    close: () => {
      if (element.open) element.close()
    },
    isOpen: () => element.open,
    destroy: () => controller.abort(),
  }
}
