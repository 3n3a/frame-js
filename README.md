# frame-js

A small, dependency-free helper layer over the DOM, written in TypeScript: `$`, `$$`, `el`, `ready`,
chainable `Element` methods, a mobile `sidebar()` and a `HashRouter` that renders `Page` classes.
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
| `el(tag, attrs?, ...children)` | the typed element | Creates an element, sets attributes via `.attr()`, appends children (elements or strings) |
| `ready(fn)` | `void` | Runs `fn` once the DOM has loaded, or straight away if it already has |
| `sidebar(shell?, options?)` | `Sidebar` | Makes the frame-css mobile sidebar work (see below) |
| `new HashRouter(outlet, options?)` | `HashRouter` | Hash router: renders one `Page` at a time into `outlet` (see below) |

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
| `onChange(page)` | none | Runs after every page change, and once at start |

### 2. Element methods

Every method that changes something returns the element, so calls can be chained.

| Method | Description |
| --- | --- |
| `addClass(...names)` | `classList.add` |
| `removeClass(...names)` | `classList.remove` |
| `toggleClass(name, force?)` | `classList.toggle` |
| `hasClass(name)` | `classList.contains` (returns `boolean`, not chainable) |
| `addChild(...nodes)` | Appends elements or strings (strings become text nodes) |
| `empty()` | Removes all children |
| `setText(value)` | Sets `textContent` |
| `html(value)` | Sets `innerHTML` (setter only). **Never pass untrusted input:** it is an XSS risk. Use `setText()` or `el()` instead |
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
```

- Source: `src/lib.ts` (DOM helpers, `Element` methods and their global types), `src/sidebar.ts`,
  `src/router.ts`, and `src/index.ts` (public exports: anything new must be exported here).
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
