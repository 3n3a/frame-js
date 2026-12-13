declare global {
  interface Element {
    addClass(...className: string[]): this
    removeClass(...className: string[]): this
    toggleClass(className: string, force?: boolean): this
    hasClass(className: string): boolean
    addChild(...element: (Node | string)[]): this
    empty(): this
    setText(value: string): this
    html(value: string | SafeHtml): this
    attr(name: string, value: string | number | boolean | null): this
    attr(name: string): string | null
    css(styles: Partial<CSSStyleDeclaration>): this
    setStyle(name: string, value: string | number | null, priority?: 'important'): this
    on<K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (this: this, ev: HTMLElementEventMap[K]) => void,
      options?: boolean | AddEventListenerOptions,
    ): this
    off<K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (ev: HTMLElementEventMap[K]) => void,
      options?: boolean | EventListenerOptions,
    ): this
    $(selector: string): Element | undefined
    $$(selector: string): Element[]
  }
}

const SAFE = Symbol('frame-js.safe-html')

/** HTML that is already escaped or trusted: `html` and `raw` return it, and `html` does not escape it again. */
export interface SafeHtml {
  readonly [SAFE]: true
  toString(): string
}

function safe(value: string): SafeHtml {
  return { [SAFE]: true, toString: () => value }
}

function isSafe(value: unknown): value is SafeHtml {
  return typeof value === 'object' && value !== null && SAFE in value
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Escape text for use inside HTML, both in element content and in quoted attribute values. */
export function escape(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (c) => ENTITIES[c])
}

/** Mark a trusted string as HTML, so `html` inserts it unescaped. Never pass user or api data. */
export function raw(value: string): SafeHtml {
  return safe(value)
}

function interpolate(value: unknown): string {
  if (value === null || value === undefined || value === false) return ''
  if (Array.isArray(value)) return value.map(interpolate).join('')
  if (isSafe(value)) return value.toString()
  return escape(value)
}

/**
 * Tagged template that escapes every interpolated value. Arrays are joined, `null`, `undefined`
 * and `false` render nothing, and nested `html` / `raw` results are inserted as they are.
 * The result works anywhere a string does (`String(result)`), `Element.html()` and `Page.render()`.
 */
export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  let out = strings[0]
  for (let i = 0; i < values.length; i++) out += interpolate(values[i]) + strings[i + 1]
  return safe(out)
}

/** Query a single element, or `undefined` if there is no match. */
export function $(selector: string, root: ParentNode = window.document): Element | undefined {
  return root.querySelector<Element>(selector) ?? undefined
}

/** Query all matching elements as a real array. */
export function $$(selector: string, root: ParentNode = window.document): Element[] {
  return Array.from(root.querySelectorAll<Element>(selector))
}

/** Create an element, optionally with attributes (`class` accepts a string) and children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | boolean | null> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) node.attr(name, value)
  node.addChild(...children)
  return node
}

/** Run `fn` once the DOM is ready. */
export function ready(fn: () => void): void {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true })
  else fn()
}

Element.prototype.addClass = function (...className: string[]) {
  this.classList.add(...className)
  return this
}

Element.prototype.removeClass = function (...className: string[]) {
  this.classList.remove(...className)
  return this
}

Element.prototype.toggleClass = function (className: string, force?: boolean) {
  this.classList.toggle(className, force)
  return this
}

Element.prototype.hasClass = function (className: string) {
  return this.classList.contains(className)
}

Element.prototype.addChild = function (...element: (Node | string)[]) {
  this.append(...element)
  return this
}

Element.prototype.empty = function () {
  this.replaceChildren()
  return this
}

Element.prototype.setText = function (value: string) {
  this.textContent = value
  return this
}

Element.prototype.html = function (value: string | SafeHtml) {
  this.innerHTML = String(value)
  return this
}

Element.prototype.attr = function (this: Element, name: string, ...rest: [value?: string | number | boolean | null]) {
  if (rest.length === 0) return this.getAttribute(name)
  const value = rest[0]
  if (value === null || value === false) this.removeAttribute(name)
  else this.setAttribute(name, value === true ? '' : String(value))
  return this
} as Element['attr']

Element.prototype.css = function (styles: Partial<CSSStyleDeclaration>) {
  Object.assign((this as HTMLElement).style, styles)
  return this
}

Element.prototype.setStyle = function (name: string, value: string | number | null, priority?: 'important') {
  const style = (this as HTMLElement).style
  if (value === null) style.removeProperty(name)
  else style.setProperty(name, String(value), priority ?? '')
  return this
}

Element.prototype.on = function (type, handler, options) {
  this.addEventListener(type, handler as EventListener, options)
  return this
}

Element.prototype.off = function (type, handler, options) {
  this.removeEventListener(type, handler as EventListener, options)
  return this
}

Element.prototype.$ = function (selector: string) {
  return $(selector, this)
}

Element.prototype.$$ = function (selector: string) {
  return $$(selector, this)
}
