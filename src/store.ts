/** A value you can read and watch. */
export interface Readable<T> {
  get(): T
  /** Calls `fn` now and on every change. Returns a function that stops it. */
  subscribe(fn: (value: T) => void): () => void
}

/** A value you can read, watch and change. */
export interface Store<T> extends Readable<T> {
  /** Replaces the value. Subscribers run only when it changed (`Object.is`). */
  set(value: T): void
  /** Sets the value to `fn(current)`. Return a new object or array: mutating in place is not detected. */
  update(fn: (value: T) => T): void
}

/** A watchable value: page state, a loading flag, a cache shared between components. */
export function store<T>(initial: T): Store<T> {
  let value = initial
  const subscribers = new Set<(value: T) => void>()

  function set(next: T): void {
    if (Object.is(next, value)) return
    value = next
    for (const fn of [...subscribers]) fn(value)
  }

  return {
    get: () => value,
    set,
    update: (fn) => set(fn(value)),
    subscribe(fn) {
      subscribers.add(fn)
      fn(value)
      return () => {
        subscribers.delete(fn)
      }
    },
  }
}

type Values<S extends readonly Readable<unknown>[]> = { [K in keyof S]: S[K] extends Readable<infer U> ? U : never }

/**
 * A value computed from other stores, recomputed when any of them changes.
 * It listens to its sources only while it has subscribers, so it never leaks.
 */
export function derived<const S extends readonly Readable<unknown>[], T>(
  sources: S,
  fn: (...values: Values<S>) => T,
): Readable<T> {
  const compute = () => fn(...(sources.map((s) => s.get()) as Values<S>))
  const inner = store<T>(undefined as T)
  let stops: (() => void)[] = []
  let count = 0

  return {
    get: () => (count > 0 ? inner.get() : compute()),
    subscribe(fn) {
      if (count++ === 0) {
        inner.set(compute())
        // Subscribing calls back immediately; skip those calls, the value is already fresh
        let ready = false
        stops = sources.map((s) =>
          s.subscribe(() => {
            if (ready) inner.set(compute())
          }),
        )
        ready = true
      }
      const stop = inner.subscribe(fn)
      let stopped = false
      return () => {
        if (stopped) return
        stopped = true
        stop()
        if (--count === 0) {
          for (const s of stops) s()
          stops = []
        }
      }
    },
  }
}
