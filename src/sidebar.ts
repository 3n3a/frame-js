import { $ } from './lib.ts'

export interface SidebarOptions {
  /** Button text for each state, e.g. `{ open: '[menu]', close: '[close]' }`. Left untouched if omitted. */
  labels?: { open: string; close: string }
  /** Width at which the sidebar is always shown, and the mobile menu closes. Default `768px`. */
  breakpoint?: string
}

export interface Sidebar {
  open(): void
  close(): void
  toggle(): void
  isOpen(): boolean
  /** Remove every listener added by `sidebar()`. */
  destroy(): void
}

/**
 * Make the frame-css app shell's mobile sidebar work: `.app-sidebar-toggle` opens
 * and closes it; the backdrop, Escape, a link in the sidebar, or widening past the
 * breakpoint closes it. Keeps the button's `aria-expanded` in step.
 */
export function sidebar(shell: Element | string = '.app-shell', options: SidebarOptions = {}): Sidebar {
  const root = typeof shell === 'string' ? $(shell) : shell
  if (!root) throw new Error(`sidebar: no element matches ${String(shell)}`)

  const toggleButton = root.$('.app-sidebar-toggle')
  const { labels, breakpoint = '768px' } = options
  const controller = new AbortController()
  const signal = controller.signal

  const isOpen = () => root.hasClass('is-sidebar-open')

  function set(open: boolean) {
    root!.toggleClass('is-sidebar-open', open)
    toggleButton?.attr('aria-expanded', String(open))
    if (labels) toggleButton?.setText(open ? labels.close : labels.open)
  }

  toggleButton?.addEventListener('click', () => set(!isOpen()), { signal })
  root.$('.app-backdrop')?.addEventListener('click', () => set(false), { signal })
  root.$('.app-sidebar')?.addEventListener(
    'click',
    (e) => {
      if ((e.target as Element).closest('a')) set(false)
    },
    { signal },
  )
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !isOpen()) return
      set(false)
      ;(toggleButton as HTMLElement | undefined)?.focus()
    },
    { signal },
  )
  matchMedia(`(min-width: ${breakpoint})`).addEventListener(
    'change',
    (e) => {
      if (e.matches) set(false)
    },
    { signal },
  )

  set(isOpen())

  return {
    open: () => set(true),
    close: () => set(false),
    toggle: () => set(!isOpen()),
    isOpen,
    destroy: () => controller.abort(),
  }
}
