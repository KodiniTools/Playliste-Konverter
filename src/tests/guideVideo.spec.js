/**
 * Anleitung: eingebettetes Video von /videos/ auf dem Server (nicht im Repo),
 * mit englischen Untertiteln, die nur bei EN eingeblendet werden.
 */
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readRelative, resolveFrom } from '../design-system/__tests__/tokenTestUtils'

const html = readRelative(import.meta.url, '../../funktion.html')
const css = readRelative(import.meta.url, '../landing/landing.css').replace(/\/\*[\s\S]*?\*\//g, '')
const video = html.match(/<video[\s\S]*?<\/video>/)?.[0] ?? ''

describe('Anleitung: Video', () => {
  it('steht zwischen Schnellstart und den Schritten', () => {
    const quickstart = html.indexOf('<section class="quickstart">')
    const section = html.indexOf('<section class="guide-video">')
    const steps = html.indexOf('<section class="guide-content">')
    expect(quickstart).toBeGreaterThan(-1)
    expect(section).toBeGreaterThan(quickstart)
    expect(steps).toBeGreaterThan(section)
  })

  it('lädt Video und Untertitel vom Server, erst beim Abspielen', () => {
    expect(video).toContain(
      '<source src="https://kodinitools.com/videos/playlistkonverter.mp4" type="video/mp4" />',
    )
    expect(video).toContain('src="https://kodinitools.com/videos/playlistkonverter.en.vtt"')
    expect(video).toMatch(/<track[^>]*kind="subtitles"[^>]*srclang="en"[^>]*label="English"/)
    // 72 MB: nichts vorab laden, kein Autoplay; Bedienelemente sichtbar
    expect(video).toMatch(/\spreload="none"\s/)
    expect(video).toMatch(/\scontrols\s/)
    expect(video).toMatch(/\splaysinline\s/)
    expect(video).not.toMatch(/\s(?:autoplay|loop|muted)[\s>=]/)
    // Untertitel schaltet das Skript je Sprache; „default“ würde sie auch bei DE zeigen
    expect(video).not.toMatch(/<track[^>]*\sdefault[\s>=/]/)
  })

  it('reserviert den Platz mit Standbild und 16:9', () => {
    expect(video).toContain('poster="/src/assets/anleitung-video-poster.webp"')
    expect(video).toContain('width="1920"')
    expect(video).toContain('height="1080"')
    expect(existsSync(resolveFrom(import.meta.url, '../assets/anleitung-video-poster.webp'))).toBe(
      true,
    )
    expect(css).toMatch(/\.guide-video-player \{[^}]*aspect-ratio: 16 \/ 9;/)
    // gleicher Abstand und Trennlinie wie die Nachbarabschnitte (Desktop und mobil)
    expect(css.match(/\.quickstart,\s*\.guide-video,\s*\.faq-content,/g)).toHaveLength(2)
  })

  it('englische Untertitel erscheinen nur bei EN, Texte gibt es in beiden Sprachen', () => {
    expect(html).toMatch(
      /getElementById\('guideVideoSubtitles'\);\s*if \(subtitles && subtitles\.track\) \{\s*subtitles\.track\.mode = lang === 'en' \? 'showing' : 'disabled';/,
    )
    expect(html).toContain("querySelectorAll('[data-i18n-aria-label]')")
    for (const key of ['video.tag', 'video.title', 'video.label', 'video.caption']) {
      expect(html.split(`'${key}': '`), key).toHaveLength(3)
    }
    expect(html).toContain('Spoken in German, with English subtitles.')
  })
})
