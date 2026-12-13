/**
 * Gefüllte Buttons sind hellgold (src/design-system/kodini-button-tokens.css):
 * dunkel mit Schrift #2a1a04, hell mit weißer Schrift und 1-px-Umriss.
 *
 * Die Tests sichern
 * - die übernommenen Werte in dunkel und hell samt WCAG AA,
 * - dass App, Infoseiten und Startseite die Tokens laden,
 * - dass kein Button mehr die Goldfläche bg-accent nutzt.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  parseBlock,
  readRelative,
  resolveFrom,
} from '../design-system/__tests__/tokenTestUtils'

const read = (file) => readRelative(import.meta.url, file)
const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

const tokensCss = read('../design-system/kodini-button-tokens.css')
const LIGHT_SELECTOR = ".light-theme,\n:root[data-theme='light']"
const tokens = {
  dark: parseBlock(tokensCss, ':root', 'kodini-button-tokens.css'),
  light: parseBlock(tokensCss, LIGHT_SELECTOR, 'kodini-button-tokens.css'),
}

const SRC_DIR = resolveFrom(import.meta.url, '..')
function vueFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? vueFiles(path) : name.endsWith('.vue') ? [path] : []
  })
}

describe('Gefüllte Buttons in Hellgold', () => {
  it('Hellgold: Werte für dunkel und hell', () => {
    expect(tokens.dark).toMatchObject({
      '--ds-accent-fill': '#e2b56a',
      '--ds-accent-fill-hover': '#e8c07a',
      '--ds-on-accent-fill': '#2a1a04',
      '--ds-on-accent-fill-outline': 'none',
      '--ds-on-accent-fill-icon-outline': 'none',
      '--ds-accent-fill-border': '#7a5218',
      '--ds-accent-fill-grad': 'linear-gradient(180deg, #f7dca0 0%, #e2b56a 50%, #d09c4a 100%)',
      '--ds-accent-fill-grad-hover':
        'linear-gradient(180deg, #f7dca0 0%, #e8c07a 50%, #d6a352 100%)',
    })
    expect(tokens.light).toMatchObject({
      '--ds-accent-fill': '#ecc88a',
      '--ds-accent-fill-hover': '#e2b56a',
      '--ds-on-accent-fill': '#ffffff',
      '--ds-accent-fill-border': '#7a5218',
      '--ds-accent-fill-grad': 'linear-gradient(180deg, #fae6ba 0%, #ecc88a 50%, #d09c4a 100%)',
      '--ds-accent-fill-grad-hover':
        'linear-gradient(180deg, #f7dca0 0%, #e2b56a 50%, #d09c4a 100%)',
    })
  })

  /** Alle Goldstufen eines Themes: Fläche, Hover und jeder Verlaufsstopp. */
  const goldStops = (c) => {
    const stops = [c['--ds-accent-fill'], c['--ds-accent-fill-hover']]
    for (const token of ['--ds-accent-fill-grad', '--ds-accent-fill-grad-hover']) {
      const grad = c[token].match(/#[0-9a-f]{6}/gi) ?? []
      expect(grad).toHaveLength(3)
      stops.push(...grad)
    }
    return stops
  }
  const INK = '#2a1a04'

  it('dunkel: Schrift #2a1a04 erreicht auf jeder Goldstufe mindestens 6,8:1', () => {
    const c = tokens.dark
    for (const stop of goldStops(c)) {
      expect(contrastRatio(c['--ds-on-accent-fill'], stop), stop).toBeGreaterThanOrEqual(6.8)
    }
  })

  it('hell: weiße Schrift mit 1-px-Umriss #2a1a04 (Umriss ≥ 6,8:1 auf Gold, Weiß 16,8:1 zum Umriss)', () => {
    const c = tokens.light
    const outline = c['--ds-on-accent-fill-outline']
    const offsets = [...outline.matchAll(/(-?\d+)(?:px)? (-?\d+)(?:px)? 0 (#[0-9a-f]{6})/gi)]
    // Acht Richtungen, je 1 px, kein Weichzeichner: geschlossener schmaler Umriss
    expect(offsets).toHaveLength(8)
    for (const [, x, y, color] of offsets) {
      expect(Math.max(Math.abs(Number(x)), Math.abs(Number(y)))).toBe(1)
      expect(color).toBe(INK)
    }
    expect(c['--ds-on-accent-fill-icon-outline'].match(/drop-shadow\(/g)).toHaveLength(4)
    expect(c['--ds-on-accent-fill-icon-outline']).not.toMatch(/#(?!2a1a04)[0-9a-f]{6}/i)
    for (const stop of goldStops(c)) {
      expect(contrastRatio(INK, stop), stop).toBeGreaterThanOrEqual(6.8)
    }
    expect(contrastRatio(c['--ds-on-accent-fill'], INK)).toBeGreaterThanOrEqual(16.8)
  })

  it('hell: Rahmen #7a5218 hebt die Fläche auf hellen Seiten mit ≥ 6,3:1 ab', () => {
    const border = tokens.light['--ds-accent-fill-border']
    // Seitenflächen der warmen Palette (kodini-warm-tokens.css) und Weiß
    for (const page of ['#f6f5f1', '#ffffff']) {
      expect(contrastRatio(border, page)).toBeGreaterThanOrEqual(6.3)
    }
  })

  it('App: Tailwind-Klassen bg-accent-fill und hover:bg-accent-fill-hover tragen den Verlauf', () => {
    const style = withoutComments(read('../style.css'))
    expect(style).toMatch(/\.bg-accent-fill \{\s*background-image: var\(--ds-accent-fill-grad\);/)
    expect(style).toMatch(
      /\.bg-accent-fill \{[^}]*border: 1px solid var\(--ds-accent-fill-border\);/,
    )
    expect(style).toMatch(
      /\.text-on-accent-fill \{\s*text-shadow: var\(--ds-on-accent-fill-outline\);/,
    )
    expect(style).toMatch(
      /\.text-on-accent-fill svg \{\s*filter: var\(--ds-on-accent-fill-icon-outline\);/,
    )
    expect(style).toMatch(
      /\.hover\\:bg-accent-fill-hover:hover:not\(:disabled\) \{\s*background-image: var\(--ds-accent-fill-grad-hover\);/,
    )
  })

  it('App, Infoseiten und Startseite laden die Tokens nach ihrer Palette', () => {
    const foundation = withoutComments(read('../styles/foundation.css'))
    expect(foundation.indexOf('kodini-button-tokens.css')).toBeGreaterThan(
      foundation.indexOf('kodini-ui-tokens.css'),
    )
    const home = withoutComments(read('../landing/home.css'))
    expect(home.indexOf('kodini-button-tokens.css')).toBeGreaterThan(
      home.indexOf('kodini-home-tokens.css'),
    )
  })

  it('Tailwind kennt die Klassen accent-fill, accent-fill-hover und on-accent-fill', () => {
    const style = read('../style.css')
    expect(style).toContain('--color-accent-fill: var(--ds-accent-fill);')
    expect(style).toContain('--color-accent-fill-hover: var(--ds-accent-fill-hover);')
    expect(style).toContain('--color-on-accent-fill: var(--ds-on-accent-fill);')
  })

  it('Startseite, FAQ und Anleitung: Primärbutton nutzt Fläche, Hover und Schrift der Tokens', () => {
    const home = withoutComments(read('../landing/home.css'))
    expect(home).toMatch(
      /\.btn-hero \{[^}]*background: var\(--ds-accent-fill\) var\(--ds-accent-fill-grad\);\s*color: var\(--ds-on-accent-fill\);/,
    )
    expect(home).toMatch(
      /\.btn-hero:hover \{\s*background: var\(--ds-accent-fill-hover\) var\(--ds-accent-fill-grad-hover\);\s*color: var\(--ds-on-accent-fill\);/,
    )
    const landing = withoutComments(read('../landing/landing.css'))
    expect(landing).toMatch(
      /\.landing \.btn-primary \{\s*background: var\(--ds-accent-fill\) var\(--ds-accent-fill-grad\);\s*color: var\(--ds-on-accent-fill\);/,
    )
    expect(landing).toMatch(
      /\.landing \.btn-primary:hover \{\s*background: var\(--ds-accent-fill-hover\) var\(--ds-accent-fill-grad-hover\);/,
    )
    expect(home).toMatch(
      /\.btn-hero \{[^}]*border: 1px solid var\(--ds-accent-fill-border\);\s*text-shadow: var\(--ds-on-accent-fill-outline\);/,
    )
    expect(landing).toMatch(
      /\.landing \.btn-primary \{[^}]*border-color: var\(--ds-accent-fill-border\);\s*text-shadow: var\(--ds-on-accent-fill-outline\);/,
    )
    expect(home + landing).not.toMatch(/var\(--ds-on-accent\)/)
  })

  it('App: kein Button nutzt mehr die Goldfläche, gefüllte Buttons sind vollständig', () => {
    const goldFill = /(?<![\w:-])(?:(?:disabled:)?hover:)?bg-accent(?:-hover)?(?![\w/-])/
    const offenders = []
    let filled = 0
    for (const file of vueFiles(SRC_DIR)) {
      const lines = readRelative(import.meta.url, file).split('\n')
      lines.forEach((line, index) => {
        const where = `${file.slice(SRC_DIR.length + 1)}:${index + 1}`
        // Fortschrittsbalken ist kein Button und bleibt Gold.
        if (goldFill.test(line) && !file.endsWith('ConversionProgress.vue')) offenders.push(where)
        if (/text-on-accent(?!-fill)/.test(line)) offenders.push(where)
        if (/(?<![\w:-])bg-accent-fill(?![\w-])/.test(line)) {
          filled += 1
          if (!line.includes('text-on-accent-fill') || !line.includes('hover:bg-accent-fill-hover'))
            offenders.push(where)
        }
      })
    }
    expect(offenders).toEqual([])
    expect(filled).toBe(7)
  })
})
