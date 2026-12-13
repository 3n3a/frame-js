import { afterEach, describe, expect, it, vi } from 'vitest'
import { http, HttpError, isAbort } from '../src/index.ts'

function respond(body: string, init: ResponseInit = {}) {
  return vi.fn(async (_url: URL, _init: RequestInit) => new Response(body, init))
}

afterEach(() => vi.unstubAllGlobals())

describe('http', () => {
  it('posts json against the base url and parses the answer', async () => {
    const fetch = respond('{"ok":true}', { headers: { 'content-type': 'application/json' } })
    vi.stubGlobal('fetch', fetch)
    const api = http({ baseUrl: 'http://api.test' })
    expect(await api.post('/dns/', { a: 1 }, { query: { x: 'y' } })).toEqual({ ok: true })
    const [url, init] = fetch.mock.calls[0]
    expect(String(url)).toBe('http://api.test/dns/?x=y')
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"a":1}')
    expect(new Headers(init.headers).get('content-type')).toBe('application/json')
  })

  it('throws HttpError with status and body', async () => {
    vi.stubGlobal('fetch', respond('{"detail":"nope"}', { status: 422, headers: { 'content-type': 'application/json' } }))
    const error = await http({ baseUrl: 'http://api.test' }).get('/x').catch((e) => e)
    expect(error).toBeInstanceOf(HttpError)
    expect(error.status).toBe(422)
    expect(error.body).toEqual({ detail: 'nope' })
  })

  it('wraps network errors and passes aborts through', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    const error = await http().get('http://api.test/x').catch((e) => e)
    expect(error).toBeInstanceOf(HttpError)
    expect(error.status).toBe(0)

    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: URL, init: RequestInit) =>
          new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason))),
      ),
    )
    const controller = new AbortController()
    const pending = http().get('http://api.test/x', { signal: controller.signal }).catch((e) => e)
    controller.abort()
    expect(isAbort(await pending)).toBe(true)
  })

  it('reads text', async () => {
    vi.stubGlobal('fetch', respond('1.2.3.4\n'))
    expect(await http().text('http://ip.test')).toBe('1.2.3.4\n')
  })
})
