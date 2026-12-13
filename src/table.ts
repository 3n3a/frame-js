import { el } from './lib.ts'

type Cell = string | number | boolean | null | undefined

export interface Column<R> {
  /** Field of the row to show, sort and filter on, unless `value` is given. */
  key: string
  label: string
  /** Clicking the header sorts by this column: ascending, descending, unsorted. */
  sortable?: boolean
  /** The value used for sorting and the text filter. Default `row[key]`. */
  value?(row: R): Cell
  /** Cell content. Strings become text (never HTML). Default: the value as text. */
  render?(row: R): Node | string
  /** Classes for this column's cells. */
  class?: string
  /** Classes for the header cell. */
  headerClass?: string
  /** Header tooltip. */
  title?: string
  /** Render the cells as `<th scope="row">` (e.g. the label column of a key/value table). */
  rowHeader?: boolean
}

export interface TableOptions<R> {
  columns: Column<R>[]
  rows?: R[]
  /** Stable id of a row, used for expanded rows. Default: the first column's value. */
  key?(row: R): string
  /** Rows per page; 0 shows all. Pagination appears only when there are more rows than that. */
  pageSize?: number
  /** Choices for rows per page, shown next to the pagination. */
  pageSizes?: number[]
  /** Adds a text filter above the table that searches every column's value. */
  filter?: boolean | { placeholder?: string; label?: string }
  /** Extra toolbar content, after the filter. */
  toolbar?: (Node | string)[]
  /** Show the header row. Default `true`. */
  head?: boolean
  /** Extra classes for the `<table>`, e.g. `'table-kv'`. */
  class?: string
  /** Text when there are no rows. Default `'No rows.'`. */
  empty?: string
  /** Accessible table caption (visually hidden). */
  caption?: string
  /** Makes rows expandable: a toggle column opens a row under the row with this content. Called once per opening. */
  expand?(row: R): Node
  /** Toggle button label. Default `'Show details'` / `'Hide details'`. */
  expandLabel?(row: R, open: boolean): string
  /** Runs when a row is opened or closed. */
  onToggle?(row: R, open: boolean): void
  /** Hides rows of the current page that fail it; the page keeps its size (see `onView`). */
  rowFilter?(row: R): boolean
  /** Runs after every render with the rows of the current page (before `rowFilter`) and how many it hid. */
  onView?(rows: R[], hidden: number): void
}

export interface Table<R> {
  /** The table block: toolbar, scroll wrapper and pagination. Insert it into the page. */
  element: HTMLDivElement
  setRows(rows: R[]): void
  /** A loading row while empty, a dimmed table (`aria-busy`) otherwise. */
  setLoading(loading: boolean): void
  setRowFilter(fn?: (row: R) => boolean): void
  /** Render the rows again, e.g. after state that `render` reads changed. */
  refresh(): void
  /** Rows of the current page, after text filter and sort, before `rowFilter`. */
  view(): R[]
  /** Rows that are open. */
  expanded(): R[]
  /** Opens or closes a row (toggles without `open`). */
  toggle(row: R, open?: boolean): void
  destroy(): void
}

function compare(a: Cell, b: Cell): number {
  const empty = (v: Cell) => v === null || v === undefined || v === ''
  if (empty(a) || empty(b)) return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

/**
 * A data table with a text filter, sortable columns, pagination and expandable rows,
 * styled by frame-css's `.table` classes.
 */
export function table<R>(options: TableOptions<R>): Table<R> {
  const { columns } = options
  const valueOf = (column: Column<R>, row: R): Cell =>
    column.value ? column.value(row) : ((row as Record<string, unknown>)[column.key] as Cell)
  const keyOf = options.key ?? ((row: R) => String(valueOf(columns[0], row)))

  let rows = options.rows ?? []
  let loading = false
  let filterText = ''
  let sort: { key: string; dir: 1 | -1 } | undefined
  let page = 0
  let pageSize = options.pageSize ?? 0
  let rowFilter = options.rowFilter
  let current: R[] = []
  /** Open rows and their content, made once per opening. */
  const open = new Map<string, { row: R; node: Node }>()

  const colspan = columns.length + (options.expand ? 1 : 0)
  const tableEl = el('table', { class: ['table', options.class].filter(Boolean).join(' ') })
  const tbody = el('tbody')
  const wrap = el('div', { class: 'table-wrap' }, tableEl)
  const pagination = el('nav', { class: 'pagination', 'aria-label': 'Pages' })
  const element = el('div', { class: 'table-block' })

  if (options.caption) tableEl.addChild(el('caption', { class: 'visually-hidden' }, options.caption))

  // Toolbar
  const filter = options.filter
  if (filter || options.toolbar?.length) {
    const toolbar = el('div', { class: 'table-toolbar' })
    if (filter) {
      const config = typeof filter === 'object' ? filter : {}
      const input = el('input', {
        type: 'search',
        class: 'table-filter',
        placeholder: config.placeholder ?? 'Filter',
        'aria-label': config.label ?? config.placeholder ?? 'Filter rows',
      })
      input.on('input', () => {
        filterText = input.value.trim().toLowerCase()
        page = 0
        renderBody()
      })
      toolbar.addChild(input)
    }
    toolbar.addChild(...(options.toolbar ?? []))
    element.addChild(toolbar)
  }

  // Header
  if (options.head !== false) {
    const tr = el('tr')
    if (options.expand) tr.addChild(el('th', { class: 'table-toggle-col' }, el('span', { class: 'visually-hidden' }, 'Details')))
    for (const column of columns) {
      const th = el('th', { scope: 'col', class: column.headerClass ?? null, title: column.title ?? null })
      if (column.sortable) {
        th.attr('aria-sort', 'none').addChild(
          el('button', { type: 'button', class: 'table-sort' }, column.label).on('click', () => {
            sort =
              sort?.key !== column.key
                ? { key: column.key, dir: 1 }
                : sort.dir === 1
                  ? { key: column.key, dir: -1 }
                  : undefined
            renderHead()
            renderBody()
          }),
        )
      } else th.setText(column.label)
      th.dataset.key = column.key
      tr.addChild(th)
    }
    tableEl.addChild(el('thead', {}, tr))
  }
  tableEl.addChild(tbody)
  element.addChild(wrap, pagination)

  function renderHead(): void {
    const by = sort
    for (const th of tableEl.querySelectorAll<HTMLTableCellElement>('thead th[aria-sort]')) {
      th.attr('aria-sort', by && by.key === th.dataset.key ? (by.dir === 1 ? 'ascending' : 'descending') : 'none')
    }
  }

  function processed(): R[] {
    let out = rows
    if (filterText) {
      out = out.filter((row) =>
        columns.some((c) => String(valueOf(c, row) ?? '').toLowerCase().includes(filterText)),
      )
    }
    const by = sort
    if (by) {
      const column = columns.find((c) => c.key === by.key)!
      const dir = by.dir
      out = [...out].sort((a, b) => dir * compare(valueOf(column, a), valueOf(column, b)))
    }
    return out
  }

  function toggleLabel(row: R, isOpen: boolean): string {
    return options.expandLabel?.(row, isOpen) ?? (isOpen ? 'Hide details' : 'Show details')
  }

  function messageRow(content: Node | string): HTMLTableRowElement {
    return el('tr', { class: 'table-message' }, el('td', { colspan }, content))
  }

  function renderRow(row: R): HTMLTableRowElement[] {
    const key = keyOf(row)
    const tr = el('tr')
    const opened = open.get(key)
    if (options.expand) {
      const button = el(
        'button',
        {
          type: 'button',
          class: 'button button-text button-sm table-toggle',
          'aria-expanded': String(!!opened),
          'aria-label': toggleLabel(row, !!opened),
          title: toggleLabel(row, !!opened),
          'data-row-key': key,
        },
        opened ? '▾' : '▸',
      ).on('click', () => api.toggle(row))
      tr.addChild(el('td', { class: 'table-toggle-col' }, button))
    }
    for (const column of columns) {
      const content = column.render ? column.render(row) : String(valueOf(column, row) ?? '')
      tr.addChild(
        el(column.rowHeader ? 'th' : 'td', { class: column.class ?? null, scope: column.rowHeader ? 'row' : null }, content),
      )
    }
    if (!opened) return [tr]
    tr.addClass('is-expanded')
    return [tr, el('tr', { class: 'table-expanded' }, el('td', { colspan }, opened.node))]
  }

  function renderPagination(total: number): void {
    pagination.empty()
    const sizes = options.pageSizes ?? []
    const smallest = Math.min(pageSize || Infinity, ...sizes)
    if (!pageSize || total <= smallest) {
      pagination.hidden = true
      return
    }
    pagination.hidden = false
    const pages = Math.ceil(total / pageSize)
    const button = (label: string, title: string, target: number) =>
      el('button', { type: 'button', class: 'button button-text button-sm', title, 'aria-label': title, disabled: target === page || target < 0 || target >= pages }, label)
        .on('click', () => {
          page = target
          renderBody()
        })
    const from = page * pageSize + 1
    const to = Math.min(total, (page + 1) * pageSize)
    pagination.addChild(
      button('«', 'First page', 0),
      button('‹', 'Previous page', page - 1),
      el('span', { class: 'pagination-status tabular-nums' }, `${from}–${to} of ${total}`),
      button('›', 'Next page', page + 1),
      button('»', 'Last page', pages - 1),
    )
    if (sizes.length) {
      const select = el(
        'select',
        { class: 'pagination-size', 'aria-label': 'Rows per page' },
        ...sizes.map((n) => el('option', { value: n }, String(n))),
      )
      select.value = String(pageSize)
      select.on('change', () => {
        pageSize = Number(select.value)
        page = 0
        renderBody()
      })
      pagination.addChild(select)
    }
  }

  function renderBody(): void {
    // Keep keyboard focus on a row toggle across the re-render
    const focusedKey = (document.activeElement as HTMLElement | null)?.closest('tbody') === tbody
      ? (document.activeElement as HTMLElement).dataset.rowKey
      : undefined

    const all = processed()
    const pages = pageSize ? Math.max(1, Math.ceil(all.length / pageSize)) : 1
    page = Math.min(page, pages - 1)
    current = pageSize ? all.slice(page * pageSize, (page + 1) * pageSize) : all

    let hidden = 0
    const trs: HTMLTableRowElement[] = []
    for (const row of current) {
      if (rowFilter && !rowFilter(row)) {
        hidden++
        continue
      }
      trs.push(...renderRow(row))
    }
    if (!trs.length) {
      trs.push(
        loading && !rows.length
          ? messageRow(el('span', { class: 'cluster' }, el('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Loading…'))
          : messageRow(options.empty ?? 'No rows.'),
      )
    }
    tbody.replaceChildren(...trs)
    renderPagination(all.length)

    if (focusedKey !== undefined) {
      tbody.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(focusedKey)}"]`)?.focus()
    }

    try {
      options.onView?.(current, hidden)
    } catch (e) {
      console.error('table onView error:', e)
    }
  }

  const api: Table<R> = {
    element,
    setRows(next) {
      rows = next
      page = 0
      // Open rows that are gone are forgotten
      const keys = new Set(next.map(keyOf))
      for (const key of open.keys()) if (!keys.has(key)) open.delete(key)
      renderBody()
    },
    setLoading(value) {
      loading = value
      element.attr('aria-busy', value ? 'true' : null)
      if (!rows.length) renderBody()
    },
    setRowFilter(fn) {
      rowFilter = fn
      renderBody()
    },
    refresh: () => renderBody(),
    view: () => [...current],
    expanded: () => [...open.values()].map((o) => o.row),
    toggle(row, wanted) {
      if (!options.expand) return
      const key = keyOf(row)
      const isOpen = open.has(key)
      const next = wanted ?? !isOpen
      if (next === isOpen) return
      if (next) open.set(key, { row, node: options.expand(row) })
      else open.delete(key)
      renderBody()
      options.onToggle?.(row, next)
    },
    destroy() {
      open.clear()
      element.remove()
    },
  }

  renderBody()
  return api
}
