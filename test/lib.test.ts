import { describe, expect, it } from 'vitest'
import { escape, html, raw } from '../src/index.ts'

describe('html', () => {
  it('escapes interpolated values', () => {
    expect(String(html`<p title="${'"x"'}">${'<b>&</b>'}</p>`)).toBe('<p title="&quot;x&quot;">&lt;b&gt;&amp;&lt;/b&gt;</p>')
  })

  it('joins arrays, skips empty values and keeps nested html and raw', () => {
    const items = ['a', '<b>'].map((i) => html`<li>${i}</li>`)
    expect(String(html`<ul>${items}${null}${undefined}${false}${raw('<hr>')}</ul>`)).toBe(
      '<ul><li>a</li><li>&lt;b&gt;</li><hr></ul>',
    )
  })

  it('escape handles quotes', () => {
    expect(escape(`'"`)).toBe('&#39;&quot;')
  })
})
