// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { escapeHtml, localizeHtml } from '../utils/localizeHtml'
import { PAGES } from '../landing/pages'

// Prüft die englischen Sprachfassungen, die der Build als *.en.html schreibt
// (nginx liefert sie für ?lang=en aus), gegen die echten HTML-Dateien.
const unescape = (value) =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
const pick = (source, pattern) => unescape(source.match(pattern)?.[1] ?? '')
const headOf = (source) => source.slice(0, source.search(/<\/head>/i))
const title = (source) => pick(headOf(source), /<title[^>]*>([\s\S]*?)<\/title>/i)
const lang = (source) => pick(source, /<html\b[^>]*\slang="([^"]*)"/i)
const description = (source) =>
  pick(
    headOf(source).match(/<meta\b[^>]*\sname="description"[^>]*>/i)?.[0] ?? '',
    /\scontent="([^"]*)"/i,
  )
const canonical = (source) =>
  pick(headOf(source).match(/<link\b[^>]*\srel="canonical"[^>]*>/i)?.[0] ?? '', /\shref="([^"]*)"/i)
const hreflangs = (source) => headOf(source).match(/<link\b[^>]*\shreflang="[^"]*"[^>]*>/gi) ?? []
const includes = (source) => source.match(/<!--\s*#include [^>]*-->/g) ?? []

describe.each(Object.entries(PAGES))('englische Fassung von %s.html', (key, page) => {
  const html = readFileSync(new URL(`../../${key}.html`, import.meta.url), 'utf8')
  const en = localizeHtml(html, { lang: 'en', ...page.en, canonical: `${page.url}?lang=en` })

  it('setzt lang, Titel, Description und Canonical auf Englisch', () => {
    expect(lang(en)).toBe('en')
    expect(title(en)).toBe(page.en.title)
    expect(description(en)).toBe(page.en.description)
    expect(canonical(en)).toBe(`${page.url}?lang=en`)
  })

  it('lässt hreflang, Body und SSI-Includes unverändert', () => {
    expect(hreflangs(html)).toHaveLength(3)
    expect(hreflangs(en)).toEqual(hreflangs(html))
    expect(en.slice(en.search(/<\/head>/i))).toBe(html.slice(html.search(/<\/head>/i)))
    expect(includes(en)).toEqual(includes(html))
  })

  it('der deutsche Head der Quelldatei stimmt mit PAGES überein', () => {
    expect(lang(html)).toBe('de')
    expect(title(html)).toBe(page.de.title)
    expect(description(html)).toBe(page.de.description)
    expect(canonical(html)).toBe(page.url)
  })
})

describe('localizeHtml Randfälle', () => {
  const url = PAGES.index.url
  const minimal = (extra = '') =>
    `<!doctype html><html lang="de"><head><title>T</title>` +
    `<meta name="description" content="D"><link rel="canonical" href="${url}">${extra}` +
    `</head><body><svg><title>Icon</title></svg></body></html>`
  const head = { lang: 'en', title: 'A & "B" <C>', description: 'x > y & z', canonical: url }

  it('maskiert Sonderzeichen, <title> im Body bleibt unberührt', () => {
    const out = localizeHtml(minimal(), head)
    expect(out).toContain('<title>A &amp; &quot;B&quot; &lt;C&gt;</title>')
    expect(out).toContain('content="x &gt; y &amp; z"')
    expect(out).toContain('<svg><title>Icon</title></svg>')
    expect(escapeHtml('$&')).toBe('$&amp;')
  })

  it('bricht bei fehlendem oder doppeltem Pflicht-Tag ab', () => {
    expect(() => localizeHtml(minimal().replace(/<link[^>]*>/, ''), head)).toThrow(/canonical/)
    expect(() => localizeHtml(minimal('<meta name="description" content="E">'), head)).toThrow(
      /description/,
    )
    expect(() => localizeHtml('<html lang="de"><title>x</title>', head)).toThrow(/head/)
  })
})

describe('H1 im Roh-HTML', () => {
  const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
  // Rohe JSON-Dateien: der Vue-i18n-Plugin kompiliert Importe zu Nachrichten-Objekten.
  const de = JSON.parse(read('src/i18n/locales/de.json'))
  const en = JSON.parse(read('src/i18n/locales/en.json'))
  const h1s = (source) => [...source.matchAll(/<h1\b[^>]*>/g)].length

  it.each(Object.keys(PAGES))('%s.html enthält genau eine H1 ohne JavaScript', (key) => {
    expect(h1s(read(`${key}.html`))).toBe(1)
  })

  it('app.html: H1 im App-Container entspricht app.title, englisch per localizeHtml', () => {
    const html = read('app.html')
    expect(html).toContain(`<div id="app"><h1>${de.app.title}</h1></div>`)
    const out = localizeHtml(html, {
      lang: 'en',
      ...PAGES.app.en,
      canonical: `${PAGES.app.url}?lang=en`,
      h1: en.app.title,
    })
    expect(out).toContain(`<div id="app"><h1>${en.app.title}</h1></div>`)
    expect(h1s(out)).toBe(1)
  })

  it('Container ohne H1 bricht ab', () => {
    const html = read('app.html').replace('<div id="app"><h1>', '<div id="app"><h2>')
    expect(() =>
      localizeHtml(html, { lang: 'en', ...PAGES.app.en, canonical: 'https://x/', h1: 'H' }),
    ).toThrow(/h1/)
  })

  it('alle Titel halten höchstens 65 Zeichen (escaped)', () => {
    for (const page of Object.values(PAGES)) {
      for (const locale of ['de', 'en']) {
        expect(escapeHtml(page[locale].title).length, page[locale].title).toBeLessThanOrEqual(65)
      }
    }
  })
})
