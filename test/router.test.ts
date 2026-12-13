import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { HashRouter, HistoryRouter, Page, toQuery } from '../src/index.ts'

const log: string[] = []

class Home extends Page {
  html = '<h1>home</h1>'
}
class Dns extends Page {
  render() {
    return `<h1>dns ${this.params.get('domain') ?? ''}</h1>`
  }
  destroy() {
    log.push('destroy dns')
  }
}

describe('toQuery', () => {
  it('skips empty values', () => {
    expect(toQuery({ a: 'x y', b: null, c: undefined, d: '', e: 0 })).toBe('?a=x+y&e=0')
    expect(toQuery({})).toBe('')
  })
})

describe('HistoryRouter', () => {
  let router: HistoryRouter
  beforeEach(() => {
    log.length = 0
    document.body.innerHTML = `<nav><a id="home" href="/app/home">home</a><a id="dns" href="/app/dns">dns</a>
      <a id="drill" href="/app/dns?domain=b.com">b</a></nav><main id="out"></main>`
  })
  afterEach(() => router.destroy())

  it('falls back and rewrites an unknown path', () => {
    history.replaceState(null, '', '/')
    router = new HistoryRouter('#out', { base: '/app', fallback: 'home' }).registerRoute('home', Home).registerRoute('dns', Dns).start()
    expect(location.pathname).toBe('/app/home')
    expect(document.querySelector('#out')!.textContent).toBe('home')
    expect(document.querySelector('#home')!.getAttribute('aria-current')).toBe('page')
  })

  it('passes query params to the page and handles link clicks', () => {
    history.replaceState(null, '', '/app/dns?domain=a.com')
    router = new HistoryRouter('#out', { base: '/app/' }).registerRoute('home', Home).registerRoute('dns', Dns).start()
    expect(document.querySelector('#out')!.textContent).toBe('dns a.com')
    expect(router.params().get('domain')).toBe('a.com')
    // a link to the same page with other params is not "current"
    expect(document.querySelector('#drill')!.getAttribute('aria-current')).toBeNull()

    ;(document.querySelector('#drill') as HTMLAnchorElement).click()
    expect(location.pathname + location.search).toBe('/app/dns?domain=b.com')
    expect(document.querySelector('#out')!.textContent).toBe('dns b.com')
    expect(log).toEqual(['destroy dns'])
    expect(document.querySelector('#drill')!.getAttribute('aria-current')).toBe('page')
  })

  it('go() builds the url from params', () => {
    history.replaceState(null, '', '/app/home')
    router = new HistoryRouter('#out', { base: '/app/' }).registerRoute('home', Home).registerRoute('dns', Dns).start()
    router.go('dns', { domain: 'c.com', empty: '' })
    expect(location.pathname + location.search).toBe('/app/dns?domain=c.com')
    expect(router.href('dns', { domain: 'x' })).toBe('/app/dns?domain=x')
  })
})

describe('HashRouter', () => {
  it('reads params after the route in the hash', () => {
    history.replaceState(null, '', '/#dns?domain=h.com')
    document.body.innerHTML = '<main id="out"></main>'
    const router = new HashRouter('#out').registerRoute('home', Home).registerRoute('dns', Dns).start()
    expect(document.querySelector('#out')!.textContent).toBe('dns h.com')
    expect(router.href('dns', { domain: 'x' })).toBe('#dns?domain=x')
    router.destroy()
  })
})
