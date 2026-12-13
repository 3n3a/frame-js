import { describe, expect, it } from 'vitest'
import { el, table } from '../src/index.ts'

type Row = { name: string; ttl: number }
const rows: Row[] = Array.from({ length: 25 }, (_, i) => ({ name: `host${i}.example.com`, ttl: 100 - i }))
const names = (t: HTMLElement) => [...t.querySelectorAll('tbody tr:not(.table-expanded) td:nth-child(1)')].map((td) => td.textContent)

describe('table', () => {
  it('pages, filters and sorts', () => {
    const views: number[] = []
    const t = table<Row>({
      columns: [{ key: 'name', label: 'Name', sortable: true }, { key: 'ttl', label: 'TTL', sortable: true }],
      rows,
      pageSize: 10,
      filter: true,
      onView: (view) => views.push(view.length),
    })
    document.body.replaceChildren(t.element)
    expect(names(t.element)).toHaveLength(10)
    expect(t.element.querySelector('.pagination-status')!.textContent).toBe('1–10 of 25')

    const input = t.element.querySelector('input')!
    input.value = 'host2'
    input.dispatchEvent(new Event('input'))
    // host2, host20..host24
    expect(names(t.element)).toEqual(['host2.example.com', 'host20.example.com', 'host21.example.com', 'host22.example.com', 'host23.example.com', 'host24.example.com'])
    expect((t.element.querySelector('.pagination') as HTMLElement).hidden).toBe(true)

    const ttl = t.element.querySelectorAll<HTMLButtonElement>('th button')[1]
    ttl.click()
    expect(names(t.element)[0]).toBe('host24.example.com')
    expect(ttl.parentElement!.getAttribute('aria-sort')).toBe('ascending')
    ttl.click()
    expect(names(t.element)[0]).toBe('host2.example.com')
    expect(views.at(-1)).toBe(6)
  })

  it('hides rows with rowFilter and expands rows once', () => {
    let made = 0
    let hiddenSeen = 0
    const t = table<Row>({
      columns: [{ key: 'name', label: 'Name' }],
      rows: rows.slice(0, 4),
      rowFilter: (r) => r.ttl % 2 === 0,
      onView: (_, hidden) => (hiddenSeen = hidden),
      expand: (r) => {
        made++
        return el('p', {}, 'details ' + r.name)
      },
    })
    expect(hiddenSeen).toBe(2)
    t.toggle(rows[0])
    t.refresh()
    expect(made).toBe(1)
    expect(t.element.querySelector('.table-expanded')!.textContent).toBe('details host0.example.com')
    expect(t.expanded()).toEqual([rows[0]])
    t.setRowFilter(undefined)
    expect(hiddenSeen).toBe(0)
  })

  it('shows the empty text and the loading row', () => {
    const t = table<Row>({ columns: [{ key: 'name', label: 'Name' }], empty: 'Nothing.' })
    expect(t.element.querySelector('tbody')!.textContent).toBe('Nothing.')
    t.setLoading(true)
    expect(t.element.querySelector('tbody')!.textContent).toContain('Loading')
  })
})
