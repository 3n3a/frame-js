import { $$ } from './lib.ts'

export interface RouterOptions {
  /** Where to look for `[data-page]` sections and links. Default `document`. */
  root?: ParentNode
  /** Page shown when the hash is empty or unknown. Default: the first `[data-page]`. */
  fallback?: string
  /** Called after every page change, and once at start. */
  onChange?(page: string): void
}

export interface Router {
  /** The page being shown. */
  current(): string
  /** Show a page by setting the hash. */
  go(page: string): void
  /** Stop listening for hash changes. */
  destroy(): void
}

/**
 * Hash router: `#name` shows the `<… data-page="name">` element and hides the
 * others. Links to `#name` get `aria-current="page"` while that page is shown.
 */
export function router(options: RouterOptions = {}): Router {
  const { root = document, onChange } = options
  const sections = () => $$('[data-page]', root)
  const names = () => sections().map((s) => s.attr('data-page')!)
  let current = ''

  function show() {
    const all = names()
    const wanted = decodeURIComponent(location.hash.slice(1))
    current = all.includes(wanted) ? wanted : (options.fallback ?? all[0] ?? '')

    for (const section of sections()) section.attr('hidden', section.attr('data-page') !== current)
    for (const link of $$('a[href^="#"]', root)) {
      const target = link.attr('href')!.slice(1)
      if (all.includes(target)) link.attr('aria-current', target === current ? 'page' : null)
    }
    onChange?.(current)
  }

  addEventListener('hashchange', show)
  show()

  return {
    current: () => current,
    go: (page) => {
      location.hash = page
    },
    destroy: () => removeEventListener('hashchange', show),
  }
}
