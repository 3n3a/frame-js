declare global {
  interface Element {
    addClass(...className: string[]): this
    removeClass(...className: string[]): this
    toggleClass(className: string, force?: boolean): this
    hasClass(className: string): boolean
    addChild(...element: (Element | string)[]): this
    empty(): this
    setText(value: string): this
    html(value: string): this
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
  ...children: (Element | string)[]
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

Element.prototype.addChild = function (...element: (Element | string)[]) {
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

Element.prototype.html = function (value: string) {
  this.innerHTML = value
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
