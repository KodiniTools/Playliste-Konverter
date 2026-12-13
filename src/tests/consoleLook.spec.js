/**
 * Konsolen-Look des MP3 Konverters (src/design-system/kodini-console-tokens.css,
 * src/styles/kodini-console.css).
 *
 * Gesichert wird: Ladereihenfolge, WCAG AA für Seite und Konsole, Lesbarkeit
 * des Goldknopfs, die Tailwind-Farbbrücke in der Konsole und dass jede Klasse
 * des Stylesheets in App oder Komponenten vorkommt.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import {
  contrastRatio,
  parseBlock,
  readRelative,
  resolveFrom,
} from '../design-system/__tests__/tokenTestUtils'

const tokensCss = readRelative(import.meta.url, '../design-system/kodini-console-tokens.css')
const consoleCss = readRelative(import.meta.url, '../styles/kodini-console.css')
const styleCss = readRelative(import.meta.url, '../style.css')
const appVue = readRelative(import.meta.url, '../App.vue')
const componentDir = resolveFrom(import.meta.url, '../components')
const vueSources = [
  appVue,
  ...readdirSync(componentDir)
    .filter((name) => name.endsWith('.vue'))
    .map((name) => readRelative(import.meta.url, `../components/${name}`)),
].join('\n')

const warmCss = readRelative(import.meta.url, '../design-system/kodini-warm-tokens.css')
const landingCss = readRelative(import.meta.url, '../landing/landing.css')
const pageDark = parseBlock(warmCss, ':root', 'kodini-warm-tokens.css')
const pageLight = parseBlock(
  warmCss,
  ".light-theme,\n:root[data-theme='light']",
  'kodini-warm-tokens.css',
)
const consoleTokens = parseBlock(
  tokensCss,
  '#app .converter-console,\n#app .sticky-player',
  'kodini-console-tokens.css',
)

const consoleLight = parseBlock(
  tokensCss,
  ".light-theme #app .converter-console,\n.light-theme #app .sticky-player,\n:root[data-theme='light'] #app .converter-console,\n:root[data-theme='light'] #app .sticky-player",
  'kodini-console-tokens.css',
)

/** Alle Farben eines Tokens (Einzelfarbe oder jeder Verlaufsstopp) */
const colorsOf = (tokens, name) => tokens[name]?.match(/#[0-9a-f]{6}/gi) ?? []

const SURFACES = ['--ds-surface-0', '--ds-surface-1', '--ds-surface-2', '--ds-surface-3']
const TEXTS = ['--ds-text', '--ds-text-2', '--ds-text-3']

function aaFailures(tokens, texts) {
  const failures = []
  for (const surface of SURFACES) {
    for (const text of texts) {
      const ratio = contrastRatio(tokens[text], tokens[surface])
      if (ratio < 4.5) failures.push(`${text} auf ${surface}: ${ratio.toFixed(2)}`)
    }
    // Rahmen von Feldern und Knöpfen: Nicht-Text-Kontrast 3:1 (WCAG 1.4.11)
    const border = contrastRatio(tokens['--ds-border-strong'], tokens[surface])
    if (border < 3) failures.push(`--ds-border-strong auf ${surface}: ${border.toFixed(2)}`)
  }
  return failures
}

describe('Konsolen-Look (MP3 Konverter)', () => {
  it('wird nach dem Arbeitsbereich und vor den Tailwind-Utilities geladen', () => {
    const workspace = styleCss.indexOf("@import './styles/kodini-workspace.css';")
    const warm = styleCss.indexOf("@import './design-system/kodini-warm-tokens.css';")
    const tokens = styleCss.indexOf("@import './design-system/kodini-console-tokens.css';")
    const rules = styleCss.indexOf("@import './styles/kodini-console.css';")
    const utilities = styleCss.indexOf("@import 'tailwindcss/utilities.css'")
    expect(workspace).toBeGreaterThanOrEqual(0)
    expect(warm).toBeGreaterThan(workspace)
    expect([workspace, warm, tokens, rules, utilities]).toEqual(
      [workspace, warm, tokens, rules, utilities].sort((a, b) => a - b),
    )
  })

  it('FAQ und Anleitung laden die warme Fläche nach Grundlage und Header', () => {
    const foundation = landingCss.indexOf("@import '../styles/foundation.css';")
    const header = landingCss.indexOf("@import '../styles/kodini-header.css';")
    const warm = landingCss.indexOf("@import '../design-system/kodini-warm-tokens.css';")
    expect(foundation).toBeGreaterThanOrEqual(0)
    expect(warm).toBeGreaterThan(header)
    // Die Konsole gibt es nur in der App
    expect(landingCss).not.toContain('kodini-console')
  })

  it.each([
    ['dunkel', pageDark],
    ['hell', pageLight],
  ])('Seite %s: Text erfüllt WCAG AA, Feldrahmen 3:1', (_name, tokens) => {
    expect(aaFailures(tokens, TEXTS)).toEqual([])
  })

  it('Konsole: Text, Links und Gold erfüllen WCAG AA auf allen Konsolenflächen', () => {
    const failures = aaFailures(consoleTokens, [...TEXTS, '--ds-link', '--ds-accent'])
    for (const status of ['--ds-success', '--ds-warning', '--ds-danger', '--ds-info']) {
      const ratio = contrastRatio(consoleTokens[status], consoleTokens['--ds-surface-1'])
      if (ratio < 4.5) failures.push(`${status}: ${ratio.toFixed(2)}`)
    }
    expect(failures).toEqual([])
  })

  it('Titel: Gold und Blau erfüllen WCAG AA auf der Seitenfläche', () => {
    for (const tokens of [pageDark, pageLight]) {
      for (const name of ['--ds-title-gold', '--ds-title-blue']) {
        expect(contrastRatio(tokens[name], tokens['--ds-surface-0'])).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('Goldknopf: Schrift erfüllt WCAG AA auf jedem Verlaufsstopp', () => {
    const stops = consoleTokens['--eq-knob-gold'].match(/#[0-9a-f]{6}/gi) ?? []
    expect(stops.length).toBeGreaterThanOrEqual(3)
    for (const stop of stops) {
      expect(contrastRatio(consoleTokens['--eq-on-knob'], stop)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('Konsole erneuert jede Tailwind-Farbe, die auf ein --ds-Token zeigt', () => {
    const theme = styleCss.match(/@theme \{[\s\S]*?\n\}/)?.[0] ?? ''
    const colors = [...theme.matchAll(/(--color-[\w-]+): var\(--ds-[\w-]+\);/g)].map((m) => m[1])
    const bridge =
      consoleCss.match(/#app :is\(\.converter-console, \.sticky-player\) \{([^}]*)\}/)?.[1] ?? ''
    const missing = colors
      .filter((name) => !name.includes('accent-fill'))
      .filter((name) => !bridge.includes(`${name}:`))
    expect(colors.length).toBeGreaterThan(10)
    expect(missing).toEqual([])
  })

  it('jede converter-Klasse des Stylesheets kommt in App oder Komponenten vor', () => {
    const classes = [...new Set([...consoleCss.matchAll(/\.(converter-[\w-]+)/g)].map((m) => m[1]))]
    const unused = classes.filter(
      (name) => !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(vueSources),
    )
    expect(unused).toEqual([])
  })

  it('„Playlist bereit“ wird kompakt, Warnungen bleiben vollständig', () => {
    expect(vueSources).toContain(
      ":data-size-state=\"variant.edgeClass === 'border-l-success' ? 'ok' : 'warning'\"",
    )
    expect(consoleCss).toContain("[data-size-state='ok'] :is(p, dl)")
    expect(consoleCss).not.toContain("[data-size-state='warning']")
  })

  it('Titel zweifarbig aus app.titleGold und app.titleBlue, Formatleiste nur dekorativ', () => {
    expect(appVue).toContain("t('app.titleGold')")
    expect(appVue).toContain("t('app.titleBlue')")
    expect(appVue).toMatch(/class="converter-screen-axis" aria-hidden="true"/)
  })

  describe('helle Konsole (helles Theme)', () => {
    // Jede Fläche, auf der in der hellen Konsole Text, Rahmen oder Fokus liegen
    const BACKGROUNDS = [
      ...SURFACES,
      '--eq-console-flat',
      '--eq-lcd-bg',
      '--eq-console-bg',
      '--eq-screen-bg',
      '--eq-console-btn',
      '--eq-console-btn-hover',
    ].flatMap((name) => colorsOf(consoleLight, name).map((color) => [name, color]))

    function below(names, minimum) {
      const failures = []
      for (const name of names) {
        for (const [bgName, bg] of BACKGROUNDS) {
          const ratio = contrastRatio(consoleLight[name], bg)
          if (ratio < minimum) failures.push(`${name} auf ${bgName} ${bg}: ${ratio.toFixed(2)}`)
        }
      }
      return failures
    }

    it('setzt jede Variable der dunklen Konsole neu, nichts fällt auf Dunkel zurück', () => {
      const missing = Object.keys(consoleTokens).filter((name) => !(name in consoleLight))
      expect(BACKGROUNDS.length).toBeGreaterThan(12)
      expect(missing).toEqual([])
    })

    it('Text, Links, Gold und Statusfarben: WCAG AA 4,5:1 auf jeder Fläche und jedem Verlaufsstopp', () => {
      const texts = [
        ...TEXTS,
        '--ds-accent',
        '--ds-link',
        '--eq-console-gold',
        '--ds-success',
        '--ds-warning',
        '--ds-danger',
        '--ds-info',
      ]
      expect(below(texts, 4.5)).toEqual([])
    })

    it('Rahmen, Fokus und Ablage-Markierung: 3:1 (WCAG 1.4.11) auf jeder Fläche', () => {
      const ui = [
        '--ds-border-strong',
        '--eq-console-btn-border',
        '--eq-console-btn-hover-border',
        '--eq-lcd-border',
        '--eq-focus',
        '--eq-rail-blue',
        '--ds-accent',
      ]
      expect(below(ui, 3)).toEqual([])
      expect(consoleLight['--ds-focus-ring']).toContain(consoleLight['--eq-focus'])
    })

    it('gefüllte Akzentfläche und Goldknopf bleiben lesbar', () => {
      expect(
        contrastRatio(consoleLight['--ds-on-accent'], consoleLight['--ds-accent']),
      ).toBeGreaterThanOrEqual(4.5)
      // Goldknopf hell wie alle gefüllten Buttons: weiße Schrift mit Umriss #2a1a04
      // (text-shadow aus --ds-on-accent-fill-outline), der Umriss trägt den Kontrast.
      expect(consoleLight['--eq-on-knob']).toBe('#ffffff')
      // Konsolenknöpfe (Dateien auswählen) bekommen den Umriss nicht
      expect(consoleCss).toMatch(
        /:is\(\.converter-upload-actions label, \.converter-option\) \{[^}]*text-shadow: none;/,
      )
      expect(consoleCss).toMatch(/\.converter-upload-actions label :is\(svg\) \{[^}]*filter: none;/)
      expect(consoleCss).toMatch(
        /\.converter-submit \{[^}]*color: var\(--eq-on-knob\);\s*text-shadow: var\(--ds-on-accent-fill-outline\);/,
      )
      for (const stop of colorsOf(consoleLight, '--eq-knob-gold')) {
        expect(contrastRatio('#2a1a04', stop)).toBeGreaterThanOrEqual(6.8)
      }
    })

    it('native Bedienelemente folgen dem hellen Schema, die dunkle Konsole bleibt dunkel', () => {
      expect(tokensCss).toMatch(
        /:root\[data-theme='light'\] #app \.converter-console[\s\S]*color-scheme: light;/,
      )
      expect(consoleTokens['--ds-surface-1']).toBe('#1f2228')
      expect(consoleTokens['--ds-text']).toBe('#eef1f5')
    })
  })
})
