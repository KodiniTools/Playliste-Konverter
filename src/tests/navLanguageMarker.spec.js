/**
 * Aktive Sprache in der zentralen SSI-Navigation (.global-nav-lang-btn.active).
 *
 * Seit 14.12.2026 kommt die Markierung nur noch zentral aus dem Home-Partial
 * (KodiniTools/Kodinitools-Home: src/styles/nav-lang-switcher.css, Hellgold).
 * Die Tests sichern, dass die Stylesheets des Konverters sie nicht mehr selbst
 * färben und dass der zentrale Selektor über den erzwingenden Regeln liegt.
 */
import { describe, expect, it } from 'vitest'
import { normalize, readRelative } from '../design-system/__tests__/tokenTestUtils'

const strip = (css) => normalize(css.replace(/\/\*[\s\S]*?\*\//g, ''))
const homeCss = strip(readRelative(import.meta.url, '../landing/home.css'))
const headerCss = strip(readRelative(import.meta.url, '../styles/kodini-header.css'))
const foundationCss = strip(readRelative(import.meta.url, '../styles/foundation.css'))

/** Spezifität [IDs, Klassen/Attribute/Pseudoklassen, Elemente]; :not() zählt sein Argument. */
function specificity(selector) {
  const flat = selector.replace(/:not\(/g, ' ').replace(/[()>*]/g, ' ')
  const ids = (flat.match(/#[\w-]+/g) ?? []).length
  const classes = (flat.match(/\.[\w-]+|\[[^\]]+\]|:(?!not)[\w-]+/g) ?? []).length
  const elements = (flat.replace(/[#.:][\w-]+|\[[^\]]+\]/g, ' ').match(/[a-z][\w-]*/g) ?? []).length
  return [ids, classes, elements]
}
const outranks = (a, b) => {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

/** Alle Regeln als { selectors, body }. */
function rules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selectors: match[1].split(',').map((selector) => selector.trim()),
    body: match[2],
  }))
}

/** Selektor der zentralen Regel im Home-Partial (vier IDs). */
const CENTRAL =
  'html body nav#kt-global-nav#kt-global-nav#kt-global-nav#kt-global-nav.global-nav .global-nav-lang-btn.active'

describe('Aktive Sprache in der zentralen Navigation', () => {
  it('Startseite, App, FAQ und Anleitung: keine eigene Markierung im Konverter', () => {
    expect(homeCss).not.toContain('.global-nav-lang-')
    expect(headerCss).not.toContain('.global-nav-lang-')
  })

  it('Startseite: die zentrale Markierung liegt über jeder Regel, die Partial-Textfarben erzwingt', () => {
    const centralSpecificity = specificity(CENTRAL)
    const forcing = rules(homeCss).filter(
      (rule) =>
        rule.selectors.some((selector) => selector.startsWith('body > :not(#app)')) &&
        /(?:^|[;\s])color: [^;]+ !important/.test(rule.body),
    )
    // Text, Links und Link-Hover
    expect(forcing.length).toBeGreaterThanOrEqual(3)
    for (const rule of forcing) {
      for (const selector of rule.selectors) {
        expect(
          outranks(centralSpecificity, specificity(selector)),
          `${selector} schlägt die zentrale Markierung`,
        ).toBe(true)
      }
    }
  })

  it('foundation.css nimmt die zentrale Navigation von den erzwingenden Regeln aus', () => {
    expect(foundationCss).not.toMatch(/body > :not\(#app\):not\(script\)/)
    expect(foundationCss).toContain('body > :not(#app, .global-nav):not(script)')
  })

  it('die Spezifitätsrechnung stimmt für bekannte Selektoren', () => {
    expect(specificity('html body .global-nav .global-nav-lang-btn.active')).toEqual([0, 3, 2])
    expect(specificity("body > :not(#app):not(script) a:hover:not([class*='cookie']) *")).toEqual([
      1, 2, 3,
    ])
  })
})
