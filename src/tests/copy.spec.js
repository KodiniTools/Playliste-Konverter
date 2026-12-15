/**
 * Texte versprechen nur, was der Code durchsetzt: keine Dateianzahl (es gibt
 * keine), das Gesamtlimit aus constants.ts.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import i18n from '../i18n'
import { MAX_PLAYLIST_SIZE } from '../constants'

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (file) => readFileSync(join(ROOT_DIR, file), 'utf8')
const SOURCES = [
  'index.html',
  'faq.html',
  'funktion.html',
  'src/i18n/locales/de.json',
  'src/i18n/locales/en.json',
]
const gb = MAX_PLAYLIST_SIZE / 1024 ** 3

describe('Texte zu Limits', () => {
  it.each(SOURCES)('%s nennt keine feste Dateianzahl', (file) => {
    expect(read(file)).not.toMatch(
      /(?:bis zu|up to|max\.|maximal)\s*\d+\s*(?:Audio-Tracks|audio tracks|MP3|Dateien|files|Tracks)/i,
    )
  })

  it('Bildschirmkopf der App nennt das Gesamtlimit aus constants.ts (DE/EN)', () => {
    const size = `${gb} GB`
    expect(i18n.global.t('app.maxSize', { size }, { locale: 'de' })).toBe(`bis ${gb} GB`)
    expect(i18n.global.t('app.maxSize', { size }, { locale: 'en' })).toBe(`up to ${gb} GB`)
    expect(read('src/App.vue')).toContain('`${MAX_PLAYLIST_SIZE / 1024 ** 3} GB`')
  })

  it('Landing-Seite nennt das Gesamtlimit (DE/EN)', () => {
    const html = read('index.html')
    expect(html).toContain(`OGG, OPUS) bis insgesamt ${gb} GB`)
    expect(html).toContain(`OGG, OPUS) up to ${gb} GB`)
  })
})

describe('Texte: Du-Form, Klartext, Datenschutz, Tool-Hinweise', () => {
  const index = read('index.html')
  const faq = read('faq.html')

  it.each(['index.html', 'faq.html', 'funktion.html', 'src/i18n/locales/de.json'])(
    '%s spricht durchgängig per Du an',
    (file) => {
      // Großgeschriebene Höflichkeitsform; kleingeschriebenes „sie“ (Dateien, Tracks) bleibt
      const formal = read(file).match(/(?<![\wäöüÄÖÜß])(?:Sie|Ihre?[mnrs]?|Ihnen)(?![\wäöüÄÖÜß])/g)
      expect(formal).toBeNull()
    },
  )

  it('Startseite kommt ohne Emojis aus', () => {
    expect(index).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u)
    expect(index).not.toContain('feature-icon')
  })

  it('Einstieg sagt klar: eine durchgehende Audiodatei, keine Playlist-Datei', () => {
    expect(index).toContain('zu einer einzigen durchgehenden Audiodatei zusammen')
    expect(index).toContain('into one continuous audio file')
    expect(index).not.toContain('zu einer einzigen Playlist zusammen')
  })

  it('Datenschutz nennt den Serverstandort Deutschland (Startseite und FAQ, DE/EN)', () => {
    // Startseite: Funktionskarte und FAQ, je im Markup und im Wörterbuch
    expect(index.match(/Server in Deutschland \(DSGVO-konform\)/g)).toHaveLength(4)
    expect(index.match(/server in Germany \(GDPR-compliant\)/g)).toHaveLength(2)
    expect(faq).toContain('Server in Deutschland (DSGVO-konform)')
    expect(faq).toContain('server in Germany (GDPR-compliant)')
  })

  it('FAQ nennt je Ausgabeformat den Zweck', () => {
    for (const html of [index, faq]) {
      expect(html).toContain('Autoradio, Smartphone oder älteren MP3-Player')
      expect(html).toContain('Web-Projekte oder moderne Browser')
      expect(html).toContain('Open-Source-Umgebungen, Spiele-Engines oder Linux-Systeme')
      expect(html).not.toContain('Jedes Format hat seine Vorteile')
    }
  })

  it('Startseite verweist auf Audio-Normalizer, Audio-Schneider und 19-Band Equalizer (DE/EN)', () => {
    expect(index).toContain(
      '<a href="/equaliser19/" class="tool-link" data-i18n="tools.equalizer.title">',
    )
    expect(index).toContain(
      '<a href="/audionormalisierer/" class="tool-link" data-i18n="tools.normalizer.title">',
    )
    expect(index).toContain(
      '<a href="/audio-cutter/" class="tool-link" data-i18n="tools.cutter.title">',
    )
    for (const key of [
      'tools.title',
      'tools.normalizer.title',
      'tools.normalizer.description',
      'tools.cutter.title',
      'tools.cutter.description',
      'tools.equalizer.title',
      'tools.equalizer.description',
    ]) {
      // einmal im deutschen, einmal im englischen Wörterbuch
      expect(index.split(`'${key}': '`)).toHaveLength(3)
    }
  })
})
