import { describe, expect, it } from 'vitest'
import { derived, store } from '../src/index.ts'

describe('store', () => {
  it('notifies on subscribe and on change only', () => {
    const count = store(1)
    const seen: number[] = []
    const stop = count.subscribe((v) => seen.push(v))
    count.set(1)
    count.update((v) => v + 1)
    stop()
    count.set(5)
    expect(seen).toEqual([1, 2])
    expect(count.get()).toBe(5)
  })

  it('derived follows its sources while subscribed', () => {
    const a = store(2)
    const b = store(3)
    const sum = derived([a, b], (x, y) => x + y)
    expect(sum.get()).toBe(5)
    const seen: number[] = []
    const stop = sum.subscribe((v) => seen.push(v))
    a.set(10)
    b.set(1)
    stop()
    a.set(0)
    expect(seen).toEqual([5, 13, 11])
    expect(sum.get()).toBe(1)
  })
})
