import { BaseRouter, toQuery, type Params, type RouteTarget, type RouterOptions } from './router.ts'

export interface HistoryRouterOptions extends RouterOptions {
  /** Path the pages live under, e.g. `/app/` for `/app/dns?domain=x`. Default `/`. */
  base?: string
}

/**
 * Path router: `/base/name?a=b` creates the page registered as `name` and puts its HTML
 * into `outlet`. Same-origin links under `base` are handled without a reload.
 * A URL that names no known page is replaced by the fallback's URL.
 *
 * The server must answer every path under `base` with the app's `index.html`.
 */
export class HistoryRouter extends BaseRouter {
  protected linkSelector = 'a[href]'
  private base: string

  constructor(outlet: string | Element, options: HistoryRouterOptions = {}) {
    super(outlet, options)
    const base = options.base ?? '/'
    this.base = (base.startsWith('/') ? base : '/' + base).replace(/\/?$/, '/')
  }

  href(page: string, params?: Params): string {
    return this.base + encodeURIComponent(page.replace(/^\//, '')) + toQuery(params)
  }

  protected parse(url: URL): RouteTarget | undefined {
    if (url.origin !== location.origin) return undefined
    // `/app` counts as `/app/`
    const path = url.pathname === this.base.slice(0, -1) ? this.base : url.pathname
    if (!path.startsWith(this.base)) return undefined
    const route = decodeURIComponent(path.slice(this.base.length).split('/')[0])
    return { route, params: new URLSearchParams(url.search) }
  }

  // Unknown path: show the fallback under its own URL, so reloads and links stay correct
  protected onFallback(route: string): void {
    history.replaceState(null, '', this.href(route))
  }
}
