/**
 * B2: Ohne Dateidialog (Firefox, Safari) wird die Ausgabe bis 1 GB erst in den
 * Zwischenspeicher geladen. Der Server löscht sie nach dem ersten Download; ein
 * zweiter Download und die Weitergabe nutzen deshalb den Zwischenspeicher.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '../i18n'
import DownloadButton from '../components/DownloadButton.vue'
import { useConverterStore } from '../stores/converter'
import { useToastStore } from '../stores/toast'
import { replaceSharedFiles } from '../utils/sharedFileRepository'

vi.mock('../utils/sharedFileRepository', () => ({
  replaceSharedFiles: vi.fn(() => Promise.resolve()),
}))

let pinia
let fetchMock
let clicks
let assigned
let originalLocation

function mountButton() {
  return mount(DownloadButton, { global: { plugins: [pinia, i18n] } })
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  i18n.global.locale.value = 'de'
  const store = useConverterStore()
  store.downloadUrl = '/api/download/abc'
  store.outputFormat = 'mp3'
  store.outputFileSize = 1000
  delete window.showSaveFilePicker
  // Server: erster Abruf liefert die Datei, danach 404 (Session gelöscht)
  let served = false
  fetchMock = vi.fn(async () => {
    if (served) return { ok: false, status: 404 }
    served = true
    return { ok: true, status: 200, blob: async () => new Blob(['audio']) }
  })
  vi.stubGlobal('fetch', fetchMock)
  URL.createObjectURL = vi.fn(() => 'blob:out')
  URL.revokeObjectURL = vi.fn()
  clicks = 0
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
    clicks++
  })
  vi.spyOn(window, 'open').mockReturnValue({ opener: {}, location: { href: '' }, close: vi.fn() })
  assigned = []
  originalLocation = window.location
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      set href(v) {
        assigned.push(v)
      },
    },
  })
  replaceSharedFiles.mockClear()
})

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('DownloadButton ohne Dateidialog (B2)', () => {
  it('lädt die Datei einmal und erlaubt einen zweiten Download', async () => {
    const wrapper = mountButton()
    await wrapper.get('[data-testid="download-output"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="download-output"]').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(clicks).toBe(2)
    expect(assigned).toEqual([])
  })

  it('Weitergabe nach dem Download nutzt den Zwischenspeicher', async () => {
    const wrapper = mountButton()
    await wrapper.get('[data-testid="download-output"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="share-to-player"]').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(replaceSharedFiles).toHaveBeenCalledTimes(1)
  })

  it('über 1 GB: direkter Download, danach Hinweis statt Fehlerseite', async () => {
    useConverterStore().outputFileSize = 2 * 1024 * 1024 * 1024
    const toast = useToastStore()
    const info = vi.spyOn(toast, 'info')
    const wrapper = mountButton()
    await wrapper.get('[data-testid="download-output"]').trigger('click')
    await flushPromises()
    expect(assigned).toEqual(['/api/download/abc'])
    expect(wrapper.find('[data-testid="download-gone"]').exists()).toBe(true)
    // zweiter Klick und Weitergabe: kein erneuter Abruf, keine Navigation
    await wrapper.get('[data-testid="download-output"]').trigger('click')
    await wrapper.get('[data-testid="share-to-player"]').trigger('click')
    await flushPromises()
    expect(assigned).toHaveLength(1)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(window.open).not.toHaveBeenCalled()
    expect(info).toHaveBeenCalledTimes(2)
  })

  it('Session schon gelöscht: Hinweis statt Wechsel auf die Fehlerseite', async () => {
    fetchMock.mockImplementation(async () => ({ ok: false, status: 404 }))
    const toast = useToastStore()
    const error = vi.spyOn(toast, 'error')
    const wrapper = mountButton()
    await wrapper.get('[data-testid="download-output"]').trigger('click')
    await flushPromises()
    expect(assigned).toEqual([])
    expect(error).toHaveBeenCalledTimes(1)
  })
})
