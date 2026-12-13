import { toQuery, type Params } from './router.ts'

/** Thrown for a non-2xx answer (`status` set), a network failure or a timeout (`status` 0). */
export class HttpError extends Error {
  /** HTTP status, or 0 when no answer arrived. */
  status: number
  /** The parsed answer body (json or text), if any. */
  body: unknown
  /** The requested URL. */
  url: string

  constructor(message: string, status: number, url: string, body?: unknown, options?: ErrorOptions) {
    super(message, options)
    this.name = 'HttpError'
    this.status = status
    this.url = url
    this.body = body
  }
}

/** Whether an error is the `AbortError` of a request cancelled through its `signal`. */
export function isAbort(error: unknown): boolean {
  // Checked by name: DOMException differs between realms (e.g. jsdom vs Node)
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'
}

export interface HttpOptions {
  /** Relative paths are resolved against it. Default: the page's URL. */
  baseUrl?: string
  /** Sent with every request. */
  headers?: HeadersInit
  /** Milliseconds before a request fails with a timeout `HttpError`. Default none. */
  timeout?: number
  /** Passed to `fetch` (e.g. `'include'`). */
  credentials?: RequestCredentials
}

export interface RequestOptions {
  /** Cancels the request; the promise then rejects with an `AbortError` (see `isAbort`). */
  signal?: AbortSignal
  headers?: HeadersInit
  /** Overrides the client's timeout. */
  timeout?: number
  /** Added to the URL's query string. */
  query?: Params
}

export interface HttpRequestInit extends RequestOptions {
  /** Sent as json unless it is a string, `FormData`, `Blob`, `URLSearchParams` or `ArrayBuffer`. */
  body?: unknown
  /** How to read a 2xx answer. Default `'json'` (an empty body gives `undefined`). */
  as?: 'json' | 'text' | 'blob' | 'response'
}

export interface Http {
  request<T = unknown>(method: string, path: string, init?: HttpRequestInit): Promise<T>
  get<T = unknown>(path: string, options?: RequestOptions): Promise<T>
  delete<T = unknown>(path: string, options?: RequestOptions): Promise<T>
  post<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<T>
  put<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<T>
  patch<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<T>
  /** GET a plain-text answer. */
  text(path: string, options?: RequestOptions): Promise<string>
}

function isRawBody(body: unknown): body is BodyInit {
  return (
    typeof body === 'string' ||
    body instanceof FormData ||
    body instanceof Blob ||
    body instanceof URLSearchParams ||
    body instanceof ArrayBuffer
  )
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return undefined
  if ((response.headers.get('content-type') ?? '').includes('json')) {
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  return text
}

/** A small `fetch` client: json in and out, a base URL, timeouts and `HttpError`s. */
export function http(options: HttpOptions = {}): Http {
  async function request<T>(method: string, path: string, init: HttpRequestInit = {}): Promise<T> {
    const url = new URL(path, options.baseUrl ?? location.href)
    if (init.query) {
      for (const [k, v] of new URLSearchParams(toQuery(init.query))) url.searchParams.append(k, v)
    }

    const headers = new Headers(options.headers)
    for (const [k, v] of new Headers(init.headers)) headers.set(k, v)
    let body: BodyInit | undefined
    if (init.body !== undefined) {
      if (isRawBody(init.body)) body = init.body
      else {
        body = JSON.stringify(init.body)
        if (!headers.has('content-type')) headers.set('content-type', 'application/json')
      }
    }
    if (!headers.has('accept') && (init.as ?? 'json') === 'json') headers.set('accept', 'application/json')

    // One signal for both the caller's abort and the timeout
    const controller = new AbortController()
    const timeout = init.timeout ?? options.timeout
    let timedOut = false
    const timer =
      timeout === undefined
        ? undefined
        : setTimeout(() => {
            timedOut = true
            controller.abort()
          }, timeout)
    const onAbort = () => controller.abort(init.signal?.reason)
    if (init.signal?.aborted) onAbort()
    init.signal?.addEventListener('abort', onAbort, { once: true })

    try {
      let response: Response
      try {
        response = await fetch(url, {
          method,
          headers,
          body,
          signal: controller.signal,
          credentials: options.credentials,
        })
      } catch (e) {
        if (timedOut) throw new HttpError(`Request timed out after ${timeout} ms`, 0, url.href, undefined, { cause: e })
        if (init.signal?.aborted) throw e
        throw new HttpError(`Network error: ${(e as Error).message}`, 0, url.href, undefined, { cause: e })
      }

      if (!response.ok) {
        const errorBody = await readBody(response).catch(() => undefined)
        throw new HttpError(`HTTP ${response.status} ${response.statusText}`.trim(), response.status, url.href, errorBody)
      }

      switch (init.as ?? 'json') {
        case 'response':
          return response as T
        case 'text':
          return (await response.text()) as T
        case 'blob':
          return (await response.blob()) as T
        default:
          return (await readBody(response)) as T
      }
    } finally {
      clearTimeout(timer)
      init.signal?.removeEventListener('abort', onAbort)
    }
  }

  return {
    request,
    get: (path, o) => request('GET', path, o),
    delete: (path, o) => request('DELETE', path, o),
    post: (path, body, o) => request('POST', path, { ...o, body }),
    put: (path, body, o) => request('PUT', path, { ...o, body }),
    patch: (path, body, o) => request('PATCH', path, { ...o, body }),
    text: (path, o) => request<string>('GET', path, { ...o, as: 'text' }),
  }
}
