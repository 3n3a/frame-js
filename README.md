# frame-js

A small, dependency-free helper layer over the DOM, written in TypeScript: `$`, `$$`, `el`, `ready`,
chainable `Element` methods, an escaping `html` template, a mobile `sidebar()`, hash and path routers
that render `Page` classes, and small building blocks for apps: `http`, `store`, `form`/`field`,
`table` and `dialog`.
Made to pair with [frame-css](https://github.com/3n3a/frame-css), but the DOM helpers work anywhere.

## Install

Installed straight from GitHub, pinned to a tag. npm runs `prepare` on install, which builds `dist/`
(JS and `.d.ts` types).

```sh
npm install github:3n3a/frame-js#v1.0.0
```

```ts
import { $, $$, el, ready } from 'frame-js'
```

> **Side effect:** importing `frame-js` adds methods to `Element.prototype` (and their
> types to the global `Element` interface). Import it once, early, before using
> any of the chainable methods.

## Contents

1. [Functions](#1-functions)
2. [Element methods](#2-element-methods)
3. [With frame-css](#3-with-frame-css)
4. [Development](#4-development)

### 1. Functions

| Function | Returns | Description |
| --- | --- | --- |
| `$(selector, root = document)` | `Element \| undefined` | First match (`undefined`, not `null`, when nothing matches) |
| `$$(selector, root = document)` | `Element[]` | All matches as a real array (`map`, `filter` and so on work directly) |
| `el(tag, attrs?, ...children)` | the typed element | Creates an element, sets attributes via `.attr()`, appends children (nodes or strings; strings become text) |
| `ready(fn)` | `void` | Runs `fn` once the DOM has loaded, or straight away if it already has |
| `sidebar(shell?, options?)` | `Sidebar` | Makes the frame-css mobile sidebar work (see below) |
| `new HashRouter(outlet, options?)` | `HashRouter` | Hash router: renders one `Page` at a time into `outlet` (see below) |
| `new HistoryRouter(outlet, options?)` | `HistoryRouter` | The same with real paths (`/app/dns?domain=x`) via the History API |
| `` html`…` `` | `SafeHtml` | Template tag that escapes every interpolated value (see below) |
| `escape(value)` / `raw(string)` | `string` / `SafeHtml` | Escape text for HTML / mark a trusted string as HTML |
| `toQuery(params)` | `string` | `'?a=1&b=2'` from an object (skips `null`, `undefined`, `''`) or `URLSearchParams` |
| `http(options?)` | `Http` | Small `fetch` client: json, base URL, timeouts, `HttpError` (see below) |
| `store(initial)` / `derived(stores, fn)` | `Store` / `Readable` | Watchable values for state (see below) |
| `field(spec)` / `form(el, options)` | `HTMLDivElement` / `Form` | Form fields and form behaviour on native validation (see below) |
| `table(options)` | `Table` | Data table: filter, sort, pagination, expandable rows (see below) |
| `dialog(el, options?)` | `Dialog` | Modal behaviour for a native `<dialog>`: drawer or centred modal (see below) |

```ts
const items = $$('li.todo').filter((li) => li.hasClass('done'))

const btn = el('button', { class: 'card', type: 'button', disabled: false }, 'Save')
// <button class="card" type="button">Save</button>
```

#### `sidebar()`

Wires up the frame-css app shell's mobile menu. `.app-sidebar-toggle` opens and closes the sidebar.
Clicking the backdrop, pressing Escape, choosing a link in the sidebar, or widening the window
past the breakpoint closes it. The button's `aria-expanded` stays in step.

```ts
const menu = sidebar('.app-shell', { labels: { open: '[menu]', close: '[close]' } })
menu.open() // also close(), toggle(), isOpen(), destroy()
```

| Option | Default | Description |
| --- | --- | --- |
| `labels` | none (text left alone) | Button text for the closed and open states |
| `breakpoint` | `'768px'` | Keep in sync with frame-css's breakpoint |

`shell` is a selector or an element (default `'.app-shell'`); it throws if nothing matches.
`destroy()` removes every listener it added.

#### `HashRouter`

Renders one page at a time, picked by the URL hash. Each page is a `Page` subclass registered
under a name. `#weights` creates the page registered as `weights` and puts its HTML into the
outlet. Links to `#weights` get `aria-current="page"`, which frame-css's `.app-nav` styles as the
current page. Clicks on those links are handled without a page reload. Back, forward and direct
links work.

```ts
import { $, HashRouter, Page } from 'frame-js'

class HomePage extends Page {
  html = `<h1>Home</h1>`
}

class AboutPage extends Page {
  render() {
    return `<h1>About</h1><button id="hi">hi</button>`
  }
  postRender() {
    $('#hi')?.on('click', () => alert('hi'))
  }
}

const pages = new HashRouter('#output', { onChange: (page) => (document.title = page) })
  .registerRoute('home', HomePage)
  .registerRoute('about', AboutPage)
  .start()
pages.go('about') // also current(), destroy()
```

On every visit the router creates a new instance of the page. It calls `preRender()`, puts
the string from `render()` into the outlet with `innerHTML`, then calls `postRender()`.
`render()` returns `html` by default. Attach event handlers in `postRender()`, because the
page's elements exist only from then on. Escape any untrusted text you put into `render()`.

`outlet` is a selector or an element. A selector is looked up on each render, so it may be
added to the DOM after the router is created but before `start()`. A leading `#` in a route
name is ignored.

| Option | Default | Description |
| --- | --- | --- |
| `root` | `document` | Where to look for the outlet selector and `#name` links |
| `fallback` | first registered page | Page shown when the hash is empty or unknown |
| `onChange(page, params)` | none | Runs after every page change, and once at start |

**Query parameters.** `#dns?domain=x` renders `dns` with `page.params` (a `URLSearchParams`).
Every page also gets `outlet` (its element) and `router` before `preRender()`, and a `destroy()`
hook that runs when another page replaces it: abort requests and remove global listeners there.
`go(page, params?)` builds the URL with `toQuery`, `href(page, params?)` returns it for links,
`params()` returns the current ones. Calling `go()` for the page already shown renders a new
instance, so a submitted search can simply navigate to its own URL. A link with query parameters
only gets `aria-current` when they match the current ones.

#### `HistoryRouter`

The same API with real paths. Pages live under `base`; links to `/base/name…` on the same origin are
handled without a reload. An unknown path, or one outside `base` (such as `/`), shows the fallback
and replaces the URL with the fallback's. The server must answer every path under `base` with the
app's `index.html` (the usual SPA fallback).

```ts
const router = new HistoryRouter('#output', { base: '/app/', fallback: 'home' })
  .registerRoute('home', HomePage)
  .registerRoute('dns', DnsPage) // /app/dns?domain=example.com
  .start()
router.href('dns', { domain: 'x.com' }) // '/app/dns?domain=x.com'
```

| Option | Default | Description |
| --- | --- | --- |
| `base` | `'/'` | Path prefix of the pages |
| `root`, `fallback`, `onChange` | | As for `HashRouter`. `onChange(page, params)` also gets the params |

#### `html`

```ts
const name = '<script>'
$('#out')!.html(html`<p title="${name}">${name}</p>`)          // everything escaped
html`<ul>${items.map((i) => html`<li>${i}</li>`)}</ul>`           // arrays are joined, nesting works
html`${null}${undefined}${false}`                                 // renders nothing
html`${raw('<hr>')}`                                              // trusted markup only
```

`Page.render()`, `Page.html` and `Element.html()` accept the result directly.

#### `http`

```ts
const api = http({ baseUrl: 'https://api.example.com', timeout: 30_000 })
const user = await api.get<User>('/users/1', { signal })
await api.post('/users/', { name: 'x' })            // json body and answer
const ip = await api.text('https://ip.example.com') // plain text
```

Relative paths resolve against `baseUrl` (default: the page). Objects are sent as json; strings,
`FormData`, `Blob`, `URLSearchParams` and `ArrayBuffer` as they are. A json answer is parsed, an
empty one gives `undefined`. Methods: `get`, `delete`, `post`, `put`, `patch`, `text` and the general
`request(method, path, { body, as, query, headers, signal, timeout })` (`as`: `'json' | 'text' | 'blob' | 'response'`).

Errors: a non-2xx answer throws `HttpError` with `status`, `url` and the parsed `body`; a network
failure or timeout throws `HttpError` with `status` 0. A request cancelled through its `signal`
rejects with the `AbortError`; check it with `isAbort(error)`.

#### `store`

```ts
const count = store(0)
const stop = count.subscribe((n) => $('#count')!.setText(String(n))) // runs now and on change
count.set(1)
count.update((n) => n + 1)
const double = derived([count], (n) => n * 2) // recomputed when count changes
stop()
```

`set` notifies only when the value changed (`Object.is`), so `update` must return a new object or
array. `derived` listens to its sources only while it has subscribers.

#### `form` and `field`

```ts
const f = form(
  el('form', { class: 'form' },
    field({ name: 'domain', label: 'Domain', required: true, value: 'example.com' }),
    field({ name: 'source', label: 'Source', kind: 'select', required: true, value: 'all' }),
    el('button', { type: 'submit', class: 'button button-primary' }, 'Search'),
  ),
  { onSubmit: (values) => router.go('search', values) },
)
api.get('/sources').then((list) => f.setOptions('source', list)) // keeps 'all' selected
f.setBusy(true) // submit buttons: disabled + aria-busy
```

`field(spec)` builds frame-css's `.field`: label, control (`kind`: `'input'` (default, with `type`),
`'select'` or `'textarea'`), optional `hint`, and an error line (`error`, default `'<label> is required'`)
that shows once the control is `:user-invalid`. A select remembers its `value` until `setOptions`
delivers a list that contains it, and shows it meanwhile. `attrs` adds attributes to the control.

`form(el, { onSubmit, onChange? })` uses native validation: submit buttons stay disabled while the form
is invalid, and a valid submit calls `onSubmit(values)` (strings, from `FormData`) without a reload.
It returns `values()`, `setValues()`, `setOptions(name, options)`, `isValid()`, `setBusy()`, `submit()`
and `destroy()`.

#### `table`

```ts
const t = table<Row>({
  columns: [
    { key: 'name', label: 'Name', sortable: true },
    { key: 'ttl', label: 'TTL', sortable: true, class: 'tabular-nums' },
    { key: 'data', label: 'Data', render: (row) => el('code', {}, row.data) },
  ],
  pageSize: 20,
  pageSizes: [20, 50, 100],
  filter: { placeholder: 'Filter records' },
  expand: (row) => el('p', {}, `details of ${row.name}`),
})
$('#records')!.addChild(t.element)
t.setLoading(true)
t.setRows(await load())
```

| Option | Description |
| --- | --- |
| `columns` | `{ key, label, sortable?, value?(row), render?(row), class?, headerClass?, title?, rowHeader? }`. `value` (default `row[key]`) is used to sort and filter; `render` returns a node or a string (strings are text, never HTML) |
| `rows` | Initial rows |
| `key(row)` | Stable row id for open rows. Default: the first column's value |
| `pageSize`, `pageSizes` | Rows per page (0: all) and the choices offered. Pagination shows only when needed |
| `filter` | `true` or `{ placeholder, label }`: a text filter over every column's value |
| `toolbar` | Extra nodes after the filter |
| `head` | `false` hides the header row (e.g. with `class: 'table-kv'`) |
| `class`, `caption`, `empty` | Table classes, a visually hidden caption, the text for no rows |
| `expand(row)`, `expandLabel(row, open)`, `onToggle(row, open)` | Expandable rows. `expand` runs once per opening; the node is kept while open |
| `rowFilter(row)` | Hides rows of the current page; the page keeps its size |
| `onView(rows, hidden)` | After each render: the current page's rows (before `rowFilter`) and how many it hid. E.g. load data for visible rows only |

Header clicks sort ascending, descending, then unsorted (`aria-sort` is kept up to date). It returns
`element`, `setRows`, `setLoading`, `setRowFilter`, `refresh` (render again after state used by
`render` changed), `view`, `expanded`, `toggle(row, open?)` and `destroy`.

#### `dialog`

```html
<dialog class="drawer" id="details">
  <header class="dialog-header"><strong>Details</strong><span class="spacer"></span>
    <button type="button" class="button button-text" data-close>[close]</button></header>
  <div class="dialog-body">…</div>
</dialog>
```

```ts
const details = dialog('#details', { onClose: () => console.log('closed') })
details.open() // showModal(): focus trap, Escape and the top layer come from the browser
```

Closes on Escape, a click on the backdrop (unless `closeOnBackdrop: false`) and a click on any
`[data-close]` element inside it. Returns `open`, `close`, `isOpen` and `destroy`.

### 2. Element methods

Every method that changes something returns the element, so calls can be chained.

| Method | Description |
| --- | --- |
| `addClass(...names)` | `classList.add` |
| `removeClass(...names)` | `classList.remove` |
| `toggleClass(name, force?)` | `classList.toggle` |
| `hasClass(name)` | `classList.contains` (returns `boolean`, not chainable) |
| `addChild(...nodes)` | Appends nodes or strings (strings become text nodes) |
| `empty()` | Removes all children |
| `setText(value)` | Sets `textContent` |
| `html(value)` | Sets `innerHTML` (setter only). Takes a string or an `html` template result. **Never pass untrusted strings:** use the `html` tag, `setText()` or `el()` instead |
| `attr(name)` | Gets an attribute (`string \| null`) |
| `attr(name, value)` | Sets an attribute. `true` → empty attribute (`disabled=""`), `false`/`null` → removes it, numbers become strings |
| `css(styles)` | `Object.assign`s onto `element.style`, e.g. `{ display: 'none' }` |
| `setStyle(name, value, priority?)` | Sets one property via `style.setProperty`: takes kebab-case names and custom properties (`'--accent'`), numbers become strings, `'important'` adds `!important`, `null` removes the property |
| `on(type, handler, options?)` | `addEventListener`, typed by event name |
| `off(type, handler, options?)` | `removeEventListener`. Pass the same handler reference you gave to `on` |
| `$(selector)` / `$$(selector)` | Query inside this element |

```ts
$('#list')
  ?.empty()
  .addChild(el('li', {}, 'one'), el('li', {}, 'two'))
  .addClass('stack')
  .attr('role', 'list')
```

`$` can return `undefined`, so use `?.` (or check the result) before chaining.

> The method is called `setText`, not `text`, because `<a>`, `<option>`, `<script>`
> and `<title>` elements already have a built-in `text` property that would hide it.
> For the same reason the single-property setter is `setStyle`, not `style`: a method named
> `style` would hide the built-in `element.style`.

### 3. With frame-css

```ts
import 'frame-css'
import { $, el, ready, sidebar } from 'frame-js'

ready(() => {
  const app = $('#app')!

  const shell = el('div', { class: 'app-shell' },
    el('header', { class: 'app-header' },
      el('button', { class: 'app-sidebar-toggle', type: 'button', 'aria-expanded': 'false' }, '[menu]'),
      el('strong', {}, 'My app'),
    ),
    el('aside', { class: 'app-sidebar' },
      el('nav', { class: 'app-nav' }, el('a', { href: '#', 'aria-current': 'page' }, 'home'), el('a', { href: '#' }, 'settings')),
    ),
    el('div', { class: 'app-backdrop' }),
    el('main', { class: 'app-main' },
      el('div', { class: 'container stack' },
        el('h1', {}, 'Dashboard'),
        el('div', { class: 'grid' },
          el('div', { class: 'card' }, 'One'),
          el('div', { class: 'card' }, 'Two'),
        ),
      ),
    ),
    el('footer', { class: 'app-footer' }, '© 2026'),
  )

  app.empty().addChild(shell)
  sidebar(shell, { labels: { open: '[menu]', close: '[close]' } })
})
```

### 4. Development

```sh
npm install
npm run dev     # rebuild dist/ on change (JS only)
npm run build   # build dist/frame-js.js + .d.ts types
npm test        # vitest + jsdom, tests in test/
```

- Source: `src/lib.ts` (DOM helpers, `html`, `Element` methods and their global types), one file per
  feature (`sidebar.ts`, `router.ts`, `history-router.ts`, `http.ts`, `store.ts`, `form.ts`, `table.ts`,
  `dialog.ts`), and `src/index.ts` (public exports: anything new must be exported here).
- Tests live in `test/`, outside `src/`, so they are not emitted as types.
- Output: `dist/`. It is git-ignored and rebuilt by `npm install` through `prepare` (also when installed from git).
- `npm run dev` doesn't regenerate the `.d.ts` files. After changing a signature, run `npm run build`.
- To add a new `Element` method, declare it in the `declare global { interface Element { … } }`
  block and assign it on `Element.prototype` in `lib.ts`. Don't reuse a name the DOM already has.
- To work on it inside an app, install the local checkout (`npm install ../frame-js`) and keep
  `npm run dev` running here.

**Releasing:** bump `version` in `package.json` (semver), commit, `git tag vX.Y.Z`, `git push --follow-tags`.
Apps then update their `#vX.Y.Z` ref.

## Licence

ISC
