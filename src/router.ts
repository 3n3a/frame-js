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

  /** Start listening for hash changes and render the current page. */
  start(): this {
    addEventListener('hashchange', this.handle)
    this.handle()
    return this
  }

  current(): string {
    return this.currentRoute
  }

  go(page: string): void {
    location.hash = page
  }

  destroy(): void {
    removeEventListener('hashchange', this.handle)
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

    this.currentRoute = route
    this.render(page)

    for (const link of $$('a[href^="#"]', this.root)) {
      const target = decodeURIComponent(link.attr('href')!.slice(1))
      if (this.routes.has(target)) link.attr('aria-current', target === route ? 'page' : null)
    }

    try {
      this.onChange?.(route)
    } catch (e) {
      console.error('onChange error:', e)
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
