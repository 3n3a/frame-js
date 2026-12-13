import { $, $$, type SafeHtml } from './lib.ts'

export interface RouterOptions {
  /** Where to look for the outlet selector and links. Default `document`. */
  root?: ParentNode
  /** Page shown when the route is empty or unknown. Default: the first registered page. */
  fallback?: string
  /** Called after every page change, and once at start. */
  onChange?(page: string, params: URLSearchParams): void
}

/** Query parameters: a `URLSearchParams`, or an object whose `null`, `undefined` and `''` values are left out. */
export type Params = URLSearchParams | Record<string, string | number | boolean | null | undefined>

export interface Router {
  /** The page being shown. */
  current(): string
  /** The query parameters of the page being shown (a copy). */
  params(): URLSearchParams
  /** The link to a page, e.g. for an `<a href>`. */
  href(page: string, params?: Params): string
  /** Show a page. Renders it again (as a new instance) even if it is already shown. */
  go(page: string, params?: Params): void
  /** Stop listening for navigation. Destroys the current page. */
  destroy(): void
}

/**
 * A page rendered by a router. Subclass it and set `html`, or override
 * `render()`. A fresh instance is made on every visit.
 */
export class Page {
  html: string | SafeHtml = ''
  /** The query parameters of this visit. Set before `preRender()`. */
  params = new URLSearchParams()
  /** The element the page is rendered into. Set before `preRender()`. */
  outlet!: Element
  /** The router showing this page, e.g. for `this.router.go(...)`. Set before `preRender()`. */
  router!: Router

  /** Runs before the page's HTML goes into the outlet. */
  preRender(): void {}

  /** Returns the HTML to put into the outlet. */
  render(): string | SafeHtml {
    return this.html
  }

  /** Runs after the HTML is in the DOM: attach event handlers here. */
  postRender(): void {}

  /** Runs when another page replaces this one: abort requests, remove global listeners. */
  destroy(): void {}
}

/** A `Page` subclass (the class itself, not an instance). */
export type PageClass = new () => Page

/** Turns `Params` into a query string with a leading `?`, or `''` when there are none. */
export function toQuery(params?: Params): string {
  if (!params) return ''
  const search =
    params instanceof URLSearchParams
      ? new URLSearchParams(params)
      : new URLSearchParams(
          Object.entries(params)
            .filter(([, v]) => v !== null && v !== undefined && v !== '')
            .map(([k, v]) => [k, String(v)]),
        )
  const query = search.toString()
  return query ? '?' + query : ''
}

/** Where a URL points: a route name and its query parameters. */
export interface RouteTarget {
  route: string
  params: URLSearchParams
}

/** Shared logic of `HashRouter` and `HistoryRouter`: they differ only in how a URL maps to a route. */
export abstract class BaseRouter implements Router {
  private outlet: string | Element
  protected root: ParentNode
  private fallback?: string
  private onChange?: (page: string, params: URLSearchParams) => void
  protected routes = new Map<string, PageClass>()
  private currentRoute = ''
  private currentParams = new URLSearchParams()
  private page?: Page

  /** Selector for the links this router takes over and marks with `aria-current`. */
  protected abstract linkSelector: string

  constructor(outlet: string | Element, options: RouterOptions = {}) {
    this.outlet = outlet
    this.root = options.root ?? document
    this.fallback = options.fallback
    this.onChange = options.onChange
  }

  /** Register a page under a name; a leading `#` or `/` is ignored. */
  registerRoute(route: string, page: PageClass): this {
    this.routes.set(route.replace(/^[#/]/, ''), page)
    return this
  }

  /** Start listening for navigation and link clicks, and render the current page. */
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

  params(): URLSearchParams {
    return new URLSearchParams(this.currentParams)
  }

  abstract href(page: string, params?: Params): string

  go(page: string, params?: Params): void {
    this.navigate(this.href(page.replace(/^[#/]/, ''), params))
  }

  destroy(): void {
    removeEventListener('hashchange', this.handle)
    removeEventListener('popstate', this.handle)
    this.root.removeEventListener('click', this.onClick)
    this.destroyPage()
  }

  /** The route and params a URL points at, or `undefined` when this router does not handle it. */
  protected abstract parse(url: URL): RouteTarget | undefined

  /** Called when the URL names no known page and `route` (the fallback) is shown instead. */
  protected onFallback(_route: string): void {}

  private navigate(href: string): void {
    // pushState changes the URL without navigating (no reload, no scroll jump)
    // and does not fire hashchange or popstate, so render here
    if (new URL(href, location.href).href !== location.href) history.pushState(null, '', href)
    this.handle()
  }

  // Take over clicks on links to registered pages so the browser never navigates
  private onClick = (e: Event): void => {
    const ev = e as MouseEvent
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return
    const link = (ev.target as Element | null)?.closest?.(this.linkSelector)
    if (!link || link.hasAttribute('download') || (link.getAttribute('target') ?? '_self') !== '_self') return
    const target = this.parse(new URL(link.getAttribute('href')!, location.href))
    if (!target || !this.routes.has(target.route)) return
    ev.preventDefault()
    this.navigate(this.href(target.route, target.params))
  }

  private resolve(wanted: string): string {
    if (this.routes.has(wanted)) return wanted
    if (this.fallback !== undefined && this.routes.has(this.fallback)) return this.fallback
    return this.routes.keys().next().value ?? ''
  }

  // Arrow function so `this` stays bound when used as an event listener
  private handle = (): void => {
    const wanted = this.parse(new URL(location.href)) ?? { route: '', params: new URLSearchParams() }
    const route = this.resolve(wanted.route)
    const page = this.routes.get(route)
    if (!page) return
    const params = route === wanted.route ? wanted.params : new URLSearchParams()
    if (route !== wanted.route) this.onFallback(route)

    this.currentRoute = route
    this.currentParams = params

    // update current-page before actually rendering so it looks faster
    this.updateLinks()
    this.render(page, params)

    try {
      this.onChange?.(route, new URLSearchParams(params))
    } catch (e) {
      console.error('onChange error:', e)
    }
  }

  /**
   * `aria-current="page"` on links to the current page. A link with query parameters only
   * counts when they match, so drill-down links to the same page with other params are not marked.
   */
  private updateLinks(): void {
    for (const link of $$(this.linkSelector, this.root)) {
      const target = this.parse(new URL(link.attr('href')!, location.href))
      if (!target || !this.routes.has(target.route)) continue
      const isCurrent =
        target.route === this.currentRoute &&
        (target.params.size === 0 || target.params.toString() === this.currentParams.toString())
      link.attr('aria-current', isCurrent ? 'page' : null)
    }
  }

  private destroyPage(): void {
    try {
      this.page?.destroy()
    } catch (e) {
      console.error('Page destroy error:', e)
    }
    this.page = undefined
  }

  private render(PageType: PageClass, params: URLSearchParams): void {
    const outlet = typeof this.outlet === 'string' ? $(this.outlet, this.root) : this.outlet
    if (!outlet) {
      console.error(`Router: outlet ${String(this.outlet)} not found`)
      return
    }

    this.destroyPage()
    try {
      const page = new PageType()
      page.params = new URLSearchParams(params)
      page.outlet = outlet
      page.router = this
      this.page = page
      page.preRender()
      outlet.innerHTML = String(page.render())
      page.postRender()
    } catch (e) {
      console.error('Page render error:', e)
    }
  }
}

/**
 * Hash router that renders pages: `#name` (or `#name?a=b`) creates the page
 * registered as `name` and puts its HTML into `outlet`. Links to `#name` get
 * `aria-current="page"` while that page is shown.
 */
export class HashRouter extends BaseRouter {
  protected linkSelector = 'a[href^="#"]'

  href(page: string, params?: Params): string {
    return '#' + page.replace(/^#/, '') + toQuery(params)
  }

  protected parse(url: URL): RouteTarget | undefined {
    if (url.origin !== location.origin || url.pathname !== location.pathname) return undefined
    const hash = url.hash.slice(1)
    const at = hash.indexOf('?')
    const route = decodeURIComponent(at === -1 ? hash : hash.slice(0, at))
    return { route, params: new URLSearchParams(at === -1 ? '' : hash.slice(at + 1)) }
  }
}
