/**
 * Startseite (index.html) nach dem Muster des Audio Normalizers.
 *
 * Die Seite lädt ein eigenes Stylesheet (src/landing/home.css) mit den
 * Basistokens statt der Laufzeit-Palette der App. Die Tests sichern
 * - nur Supreme Regular 400 ohne künstliches Fett,
 * - die vom Normalizer übernommenen Token-Werte (Hero-Akzent, Verläufe),
 * - den Bildrahmen mit 1120 × 630 und die Navigation,
 * - das FAQ-Akkordeon mit Übersetzungen in DE und EN.
 */
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  parseBlock,
  readRelative,
  resolveFrom,
} from '../design-system/__tests__/tokenTestUtils'

const html = readRelative(import.meta.url, '../../index.html')
const homeCss = readRelative(import.meta.url, '../landing/home.css')
const homeTokensCss = readRelative(import.meta.url, '../design-system/kodini-home-tokens.css')
const baseCss = readRelative(import.meta.url, '../design-system/tokens-v2.css')

const css = homeCss.replace(/\/\*[\s\S]*?\*\//g, '')
const LIGHT_SELECTOR = ".light-theme,\n:root[data-theme='light']"
const homeDark = parseBlock(homeTokensCss, ':root', 'kodini-home-tokens.css')
const homeLight = parseBlock(homeTokensCss, LIGHT_SELECTOR, 'kodini-home-tokens.css')
const baseDark = parseBlock(baseCss, ':root', 'tokens-v2.css')
const baseLight = parseBlock(baseCss, '.light-theme', 'tokens-v2.css')

describe('Startseite: Stylesheet', () => {
  it('lädt home.css statt landing.css', () => {
    expect(html).toContain('<link rel="stylesheet" href="/src/landing/home.css" />')
    expect(html).not.toContain('/src/landing/landing.css')
  })

  it('nutzt die Basistokens ohne Laufzeit-Palette der App', () => {
    const base = css.indexOf("@import '../design-system/tokens-v2.css';")
    const home = css.indexOf("@import '../design-system/kodini-home-tokens.css';")
    expect(base).toBeGreaterThanOrEqual(0)
    expect(home).toBeGreaterThan(base)
    expect(css).not.toMatch(/@import [^;]*(?:foundation|kodini-ui-tokens|landing\.css)/)
  })

  it('nutzt nur Variablen, die in den Tokens definiert sind', () => {
    const buttonTokensCss = readRelative(
      import.meta.url,
      '../design-system/kodini-button-tokens.css',
    )
    const defined = new Set(
      (baseCss + homeTokensCss + buttonTokensCss).match(/--ds-[a-z0-9-]+(?=\s*:)/g),
    )
    const used = new Set(css.match(/--ds-[a-z0-9-]+/g))
    expect([...used].filter((variable) => !defined.has(variable))).toEqual([])
  })
})

describe('Startseite: nur Supreme Regular 400', () => {
  it('deklariert genau eine Schrift: Supreme 400', () => {
    const faces = css.match(/@font-face\s*{[^}]*}/g) ?? []
    expect(faces).toHaveLength(1)
    expect(faces[0]).toMatch(/font-family:\s*'Supreme'/)
    expect(faces[0]).toMatch(/font-weight:\s*400;/)
    expect(faces[0]).toContain("url('../assets/fonts/Supreme-Regular.woff2')")
  })

  it('setzt alle Gewichts-Tokens auf 400', () => {
    for (const token of ['--ds-weight-medium', '--ds-weight-semibold', '--ds-weight-bold']) {
      expect(homeDark[token]).toBe('400')
    }
    expect(baseDark['--ds-weight-regular']).toBe('400')
  })

  it('verbietet künstliches Fett und nutzt keine festen Gewichte über 400', () => {
    expect(css).toMatch(/body \{[^}]*font-synthesis: none;/)
    const weights = [...css.matchAll(/font-weight:\s*([^;]+);/g)].map((match) => match[1].trim())
    const allowed = /^(?:400|normal|inherit|var\(--ds-weight-(?:regular|medium|semibold|bold)\))$/
    expect(weights.filter((weight) => !allowed.test(weight))).toEqual([])
  })

  it('lädt die Schrift vorab', () => {
    expect(html).toMatch(
      /<link rel="preload" href="\/src\/assets\/fonts\/Supreme-Regular\.woff2" as="font" type="font\/woff2" crossorigin \/>/,
    )
  })
})

describe('Startseite: Werte des Audio Normalizers', () => {
  it('Hero-Akzent und Verläufe entsprechen dem Normalizer (dunkel und hell)', () => {
    expect(homeDark['--ds-heading-accent']).toBe('#69d7e9')
    expect(homeDark['--ds-glow-blue']).toBe('rgba(55, 114, 202, 0.2)')
    expect(homeDark['--ds-glow-cyan']).toBe('rgba(38, 167, 187, 0.16)')
    expect(homeLight['--ds-heading-accent']).toBe('#086a80')
    expect(homeLight['--ds-glow-blue']).toBe('rgba(86, 147, 216, 0.15)')
    expect(homeLight['--ds-glow-cyan']).toBe('rgba(35, 162, 195, 0.16)')
  })

  it('die cyanfarbene Unterzeile erfüllt WCAG AA auf der Seitenfläche', () => {
    expect(css).toMatch(/\.hero-subtitle \{[^}]*color: var\(--ds-heading-accent\);/)
    expect(
      contrastRatio(homeDark['--ds-heading-accent'], baseDark['--ds-surface-0']),
    ).toBeGreaterThanOrEqual(4.5)
    expect(
      contrastRatio(homeLight['--ds-heading-accent'], baseLight['--ds-surface-0']),
    ).toBeGreaterThanOrEqual(4.5)
  })

  it('Titelgröße und Hero-Raster wie im Normalizer', () => {
    // Höchstens 62 px, damit „Wiedergabelisten-“ in die Spalte passt (s. Titel-Test)
    expect(css).toMatch(/\.hero-title \{[^}]*font-size: clamp\(2\.25rem, 5vw, 3\.875rem\);/)
    expect(css).toMatch(/grid-template-columns: minmax\(0, 0\.9fr\) minmax\(0, 1\.1fr\);/)
  })

  it('Titel bricht nur am Bindestrich um: „Wiedergabelisten-“ passt bei höchster Schriftgröße in die Spalte', () => {
    // Teilung im Markup: Gold endet mit Bindestrich, Blau ist ein eigenes Wort
    expect(html).toContain(
      '<span class="hero-title-gold" data-i18n="hero.title.gold">Wiedergabelisten-</span><span class="hero-title-blue" data-i18n="hero.title.blue">Konverter</span>',
    )
    expect(html).toContain("'hero.title.gold': 'Wiedergabelisten-',")
    // Gemessen per Playwright (Supreme, letter-spacing -0.045em): „Wiedergabelisten-“
    // ist 7,35 em breit; die Textspalte ist ab 1280 px Viewport 472 px breit.
    const max = css.match(/\.hero-title \{[^}]*font-size: clamp\([^,]+, [^,]+, ([\d.]+)rem\);/)
    expect(max).not.toBeNull()
    expect(Number(max[1]) * 16 * 7.35).toBeLessThanOrEqual(472)
  })
})

describe('Startseite: Aufbau', () => {
  it('Hero zeigt das Video mit Standbild statt des alten Bildes', () => {
    const video = html.match(/<video[^>]*class="hero-image"[^>]*>/)?.[0] ?? ''
    expect(video).toContain('src="/src/assets/playlist-konverter-landingpage.mp4"')
    expect(video).toContain('poster="/src/assets/landing-hero-poster.webp"')
    expect(video).toContain('width="1920"')
    expect(video).toContain('height="1080"')
    // Stumm und inline, sonst startet es auf dem Handy nicht; kein Ton, keine Schleife
    expect(video).toMatch(/\smuted\s/)
    expect(video).toMatch(/\splaysinline\s/)
    expect(video).not.toMatch(/\s(?:autoplay|loop|controls)[\s>=]/)
    expect(html).toMatch(/<figure class="hero-media">\s*(?:<!--[\s\S]*?-->\s*)?<video/)
    expect(html).not.toContain('landing-hero.webp')
    expect(html).not.toMatch(/<img[^>]*class="hero-image"/)
    for (const asset of ['playlist-konverter-landingpage.mp4', 'landing-hero-poster.webp']) {
      expect(existsSync(resolveFrom(import.meta.url, `../assets/${asset}`))).toBe(true)
    }
    expect(existsSync(resolveFrom(import.meta.url, '../assets/landing-hero.webp'))).toBe(false)
    expect(css).toMatch(/\.hero-image \{[^}]*aspect-ratio: 16 \/ 9;/)
  })

  it('Hero-Video: Beschreibung in DE/EN, Start nur ohne reduzierte Bewegung', () => {
    expect(html).toContain('data-i18n-aria-label="hero.videoLabel"')
    expect(html.split("'hero.videoLabel': '")).toHaveLength(3)
    expect(html).toMatch(/aria-label="Animation: [^"]+"/)
    expect(html).toContain("querySelectorAll('[data-i18n-aria-label]')")
    expect(html).toMatch(
      /!window\.matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches\) \{\s*heroVideo\.muted = true;\s*const started = heroVideo\.play\(\);/,
    )
    expect(html).toContain(
      '<link rel="preload" href="/src/assets/landing-hero-poster.webp" as="image" type="image/webp" fetchpriority="high" />',
    )
  })

  it('Navigation: Name, Links zu Konverter, Anleitung und FAQ, genau eine aktive Seite', () => {
    const start = html.indexOf('<div class="hero-nav">')
    const nav = html.slice(start, html.indexOf('</nav>', start))
    expect(nav).toContain('<a href="./" class="hero-nav-brand">')
    expect(nav).toContain(
      '<span class="hero-nav-brand-text" data-i18n="nav.logo">Wiedergabelisten-Konverter</span>',
    )
    // Kein Bild-Logo: das bringt die zentrale Navigation (nav.html) schon mit.
    expect(nav).not.toContain('<img')
    for (const href of ['#features', './app.html', './funktion.html', './faq.html']) {
      expect(nav).toContain(`href="${href}" class="hero-nav-link"`)
    }
    expect(nav.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toContain("'nav.logo': 'Wiedergabelisten-Konverter'")
    expect(html).toContain("'nav.logo': 'Playlist Converter'")
    expect(html).toContain("'nav.converter': 'Konverter'")
    expect(html).toContain("'nav.converter': 'Converter'")
  })

  it('genau eine h1 mit dem Namen des Werkzeugs, zweifarbig', () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1)
    expect(html).toContain(
      '<h1 class="hero-title"><span class="hero-title-gold" data-i18n="hero.title.gold">Wiedergabelisten-</span><span class="hero-title-blue" data-i18n="hero.title.blue">Konverter</span></h1>',
    )
    expect(html).toContain("'hero.title.gold': 'Playlist '")
    expect(html).toContain("'hero.title.blue': 'Converter'")
  })

  it('Titelfarben: Gold und Blau des Logos, hell dunkel, WCAG AA auf der Seitenfläche', () => {
    expect(homeDark['--ds-title-gold']).toBe('#e6bc76')
    expect(homeDark['--ds-title-blue']).toBe('#48a0d8')
    expect(homeLight['--ds-title-gold']).toBe('#775115')
    expect(homeLight['--ds-title-blue']).toBe('#0058a0')
    expect(css).toMatch(/\.hero-title-gold \{\s*color: var\(--ds-title-gold\);/)
    expect(css).toMatch(/\.hero-title-blue \{\s*color: var\(--ds-title-blue\);/)
    for (const token of ['--ds-title-gold', '--ds-title-blue']) {
      expect(contrastRatio(homeDark[token], baseDark['--ds-surface-0'])).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(homeLight[token], baseLight['--ds-surface-0'])).toBeGreaterThanOrEqual(
        4.5,
      )
    }
  })

  it('FAQ: sechs Einträge, zu Beginn geschlossen, in DE und EN übersetzt', () => {
    expect(html.match(/<div class="faq-item">/g)).toHaveLength(6)
    for (let n = 1; n <= 6; n += 1) {
      expect(html).toMatch(
        new RegExp(
          `<button[^>]*class="faq-question"[^>]*aria-expanded="false"[^>]*aria-controls="faq-answer-${n}"`,
        ),
      )
      expect(html).toMatch(new RegExp(`id="faq-answer-${n}"[^>]*hidden`))
      for (const key of [`faq.q${n}`, `faq.a${n}`]) {
        expect(html).toContain(`data-i18n="${key}"`)
        expect(html.split(`'${key}':`)).toHaveLength(3)
      }
    }
    expect(html).toContain("setAttribute('aria-expanded', String(open))")
  })

  it('jeder data-i18n-Schlüssel ist in DE und EN vorhanden', () => {
    const keys = new Set(
      [...html.matchAll(/data-i18n(?:-alt)?="([^"]+)"/g)].map((match) => match[1]),
    )
    expect(keys.size).toBeGreaterThan(20)
    const missing = [...keys].filter((key) => html.split(`'${key}':`).length !== 3)
    expect(missing).toEqual([])
  })
})
