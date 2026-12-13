import { $, $$ } from './lib.ts'

export interface RouterOptions {
  /** Where to look for the outlet selector and `#name` links. Default `document`. */
  root?: ParentNode
  /** Page shown when the hash is empty or unknown. Default: the first registered page. */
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
 * A page rendered by `HashRouter`. Subclass it and set `html`, or override
 * `render()`. A fresh instance is made on every visit.
 */
export class Page {
  html = ''

  /** Runs before the page's HTML goes into the outlet. */
  preRender(): void {}

  /** Returns the HTML to put into the outlet. */
  render(): string {
    return this.html
  }

  /** Runs after the HTML is in the DOM: attach event handlers here. */
  postRender(): void {}
}

/** A `Page` subclass (the class itself, not an instance). */
export type PageClass = new () => Page

/**
 * Hash router that renders pages: `#name` creates the page registered as
 * `name` and puts its HTML into `outlet`. Links to `#name` get
 * `aria-current="page"` while that page is shown.
 */
export class HashRouter implements Router {
  private outlet: string | Element
  private root: ParentNode
  private fallback?: string
  private onChange?: (page: string) => void
  private routes = new Map<string, PageClass>()
  private currentRoute = ''

  constructor(outlet: string | Element, options: RouterOptions = {}) {
    this.outlet = outlet
    this.root = options.root ?? document
    this.fallback = options.fallback
    this.onChange = options.onChange
  }

  /** Register a page under a name; a leading `#` is ignored. */
  registerRoute(route: string, page: PageClass): this {
    this.routes.set(route.replace(/^#/, ''), page)
    return this
  }

  /** Start listening for hash changes and link clicks, and render the current page. */
  start(): this {
    addEventListener('hashchange', this.handle)
    addEventListener('popstate', this.handle)
    this.root.addEventListener('click', this.onClick)
    this.handle()
    return this
  }

  current(): string {
    return this.currentRoute
  }

  go(page: string): void {
    const hash = '#' + page.replace(/^#/, '')
    // pushState changes the URL without navigating (no reload, no scroll jump)
    // and does not fire hashchange, so render here
    if (location.hash !== hash) history.pushState(null, '', hash)
    this.handle()
  }

  destroy(): void {
    removeEventListener('hashchange', this.handle)
    removeEventListener('popstate', this.handle)
    this.root.removeEventListener('click', this.onClick)
  }

  // Take over clicks on links to registered pages so the browser never navigates
  private onClick = (e: Event): void => {
    const ev = e as MouseEvent
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return
    const link = (ev.target as Element | null)?.closest?.('a[href^="#"]')
    if (!link || link.hasAttribute('download') || (link.getAttribute('target') ?? '_self') !== '_self') return
    const target = decodeURIComponent(link.getAttribute('href')!.slice(1))
    if (!this.routes.has(target)) return
    ev.preventDefault()
    this.go(target)
  }

  private resolve(wanted: string): string {
    if (this.routes.has(wanted)) return wanted
    if (this.fallback !== undefined && this.routes.has(this.fallback)) return this.fallback
    return this.routes.keys().next().value ?? ''
  }

  // Arrow function so `this` stays bound when used as an event listener
  private handle = (): void => {
    const hash = decodeURIComponent(location.hash.slice(1))
    const route = this.resolve(hash)
    const page = this.routes.get(route)
    if (!page) return

    // update current-page before actually rendering so it looks faster
    this.updateLinks(route)

    this.currentRoute = route
    this.render(page)

    try {
      this.onChange?.(route)
    } catch (e) {
      console.error('onChange error:', e)
    }
  }

  private updateLinks(route: string): void {
    for (const link of $$('a[href^="#"]', this.root)) {
      const target = decodeURIComponent(link.attr('href')!.slice(1))
      if (this.routes.has(target)) link.attr('aria-current', target === route ? 'page' : null)
    }  
  }

  private render(PageType: PageClass): void {
    const outlet = typeof this.outlet === 'string' ? $(this.outlet, this.root) : this.outlet
    if (!outlet) {
      console.error(`HashRouter: outlet ${String(this.outlet)} not found`)
      return
    }

    try {
      const page = new PageType()
      page.preRender()
      outlet.innerHTML = page.render()
      page.postRender()
    } catch (e) {
      console.error('Page render error:', e)
    }
  }
}
