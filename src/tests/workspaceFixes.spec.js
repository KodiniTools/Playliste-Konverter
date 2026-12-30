/**
 * Befunde B3, B4, B6, B7, B8: Dateien auf der ganzen App-Fläche ablegen und
 * Rückfrage beim Schließen, 500-MB-Vorprüfung, Ziehen in Firefox, durchgehender
 * Fortschritt, Einfüge-Taste je Sprache.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '../i18n'
import App from '../App.vue'
import FileList from '../components/FileList.vue'
import FileUploader from '../components/FileUploader.vue'
import ConversionProgress from '../components/ConversionProgress.vue'
import { useConverterStore } from '../stores/converter'
import { useToastStore } from '../stores/toast'
import { filesFromDataTransfer, hasDraggedFiles } from '../utils/dropFiles'

vi.mock('../utils/audioDuration', () => ({ probeDuration: vi.fn(() => new Promise(() => {})) }))

let pinia

function mountWith(component, options = {}) {
  return mount(component, { global: { plugins: [pinia, i18n], ...options } })
}

function audio(name, size = 1000) {
  const file = new File(['x'], name, { type: 'audio/mpeg' })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

/** Drop-Ereignis mit Dateien wie aus dem Dateimanager. */
function fileDropEvent(type, files) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  event.dataTransfer = { types: ['Files'], files, items: [], dropEffect: 'none' }
  return event
}

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  i18n.global.locale.value = 'de'
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('B3: Dateien neben dem Ablagefeld', () => {
  it('hasDraggedFiles unterscheidet Dateien von einer gezogenen Trackzeile', () => {
    expect(hasDraggedFiles({ types: ['Files'] })).toBe(true)
    expect(hasDraggedFiles({ types: ['text/plain'] })).toBe(false)
    expect(hasDraggedFiles(null)).toBe(false)
  })

  it('filesFromDataTransfer nimmt ohne Entry-API die flache Liste', async () => {
    const files = [audio('a.mp3')]
    const warn = { fileAccess: vi.fn(), directoryAccess: vi.fn() }
    expect(await filesFromDataTransfer({ items: [], files }, warn)).toEqual(files)
    expect(await filesFromDataTransfer(null, warn)).toEqual([])
  })

  it('übernimmt Dateien, die irgendwo auf der App abgelegt werden', async () => {
    const wrapper = mountWith(App, { stubs: { StickyPlayer: true } })
    const store = useConverterStore()
    const over = fileDropEvent('dragover', [])
    window.dispatchEvent(over)
    expect(over.defaultPrevented).toBe(true)

    const drop = fileDropEvent('drop', [audio('neben.mp3')])
    document.body.dispatchEvent(drop)
    await flushPromises()
    expect(drop.defaultPrevented).toBe(true)
    expect(store.files.map((f) => f.name)).toEqual(['neben.mp3'])
    wrapper.unmount()
  })

  it('während der Konvertierung: Datei wird nicht geöffnet und nicht hinzugefügt', async () => {
    const wrapper = mountWith(App, { stubs: { StickyPlayer: true } })
    const store = useConverterStore()
    store.status = 'converting'
    const drop = fileDropEvent('drop', [audio('spaet.mp3')])
    window.dispatchEvent(drop)
    await flushPromises()
    expect(drop.defaultPrevented).toBe(true)
    expect(store.files).toHaveLength(0)
    wrapper.unmount()
  })

  it('Rückfrage beim Schließen nur während Upload oder Konvertierung', () => {
    const wrapper = mountWith(App, { stubs: { StickyPlayer: true } })
    const store = useConverterStore()
    const ask = () => {
      const e = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    expect(ask()).toBe(false)
    store.status = 'uploading'
    expect(ask()).toBe(true)
    store.status = 'converting'
    expect(ask()).toBe(true)
    store.status = 'done'
    expect(ask()).toBe(false)
    wrapper.unmount()
  })
})

describe('B4: Dateien über 500 MB', () => {
  it('markiert die Zeile, warnt beim Hinzufügen und sperrt das Konvertieren', () => {
    const store = useConverterStore()
    const warning = vi.spyOn(useToastStore(), 'warning')
    store.addFiles([audio('gross.wav', 501 * 1024 * 1024), audio('klein.mp3')])
    expect(warning).toHaveBeenCalledWith(
      '1 Datei ist größer als 500 MB und kann nicht konvertiert werden',
      6000,
    )
    expect(store.canConvert).toBe(false)
    const wrapper = mountWith(FileList)
    const badges = wrapper.findAll('[data-testid="too-large"]')
    expect(badges).toHaveLength(1)
    expect(badges[0].text()).toContain('Zu groß (max. 500 MB)')
    store.removeFile(store.files[0].id)
    expect(store.canConvert).toBe(true)
  })

  it('genau 500 MB ist erlaubt', () => {
    const store = useConverterStore()
    store.addFiles([audio('grenze.wav', 500 * 1024 * 1024)])
    expect(store.oversizedIds.size).toBe(0)
  })
})

describe('B6: Reihenfolge per Ziehen', () => {
  it('setzt beim Start Daten (Firefox) und schließt die Ablage auf einer Zeile ab', async () => {
    const store = useConverterStore()
    store.files = [
      { id: 1, name: 'a.mp3', size: 1 },
      { id: 2, name: 'b.mp3', size: 1 },
    ]
    const wrapper = mountWith(FileList)
    const rows = wrapper.findAll('[draggable="true"]')
    const dataTransfer = { setData: vi.fn(), effectAllowed: 'all' }
    await rows[0].trigger('dragstart', { dataTransfer })
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', '0')
    expect(dataTransfer.effectAllowed).toBe('move')
    await rows[1].trigger('dragover')
    expect(store.files.map((f) => f.name)).toEqual(['b.mp3', 'a.mp3'])
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    rows[1].element.dispatchEvent(drop)
    expect(drop.defaultPrevented).toBe(true)
  })
})

describe('B7: Fortschritt', () => {
  it('zeigt beim Upload den Gesamtfortschritt (0–30 %)', () => {
    const store = useConverterStore()
    store.status = 'uploading'
    store.uploadProgress = 50
    const wrapper = mountWith(ConversionProgress)
    expect(wrapper.text()).toContain('15%')
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('15')
  })
})

describe('B8: Einfüge-Taste', () => {
  it('Strg auf Deutsch, Ctrl auf Englisch, ⌘ auf dem Mac', async () => {
    const wrapper = mountWith(FileUploader)
    expect(wrapper.get('[data-testid="paste-modifier"]').text()).toBe('Strg')
    i18n.global.locale.value = 'en'
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="paste-modifier"]').text()).toBe('Ctrl')
    wrapper.unmount()

    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
    const mac = mountWith(FileUploader)
    expect(mac.get('[data-testid="paste-modifier"]').text()).toBe('⌘')
  })
})

describe('Fehlerzustand', () => {
  const show = async (status, errorMessage = null) => {
    const wrapper = mountWith(App, { stubs: { StickyPlayer: true } })
    const store = useConverterStore()
    store.files = [{ id: 1, name: 'a.mp3', size: 1 }]
    store.status = status
    store.errorMessage = errorMessage
    await wrapper.vm.$nextTick()
    return { wrapper, store }
  }

  it('zeigt nach einem Fehler nur die Meldung, keinen Fortschritt und kein Ergebnis', async () => {
    const { wrapper, store } = await show('error', 'Kaputt')
    expect(wrapper.find('.converter-progress').exists()).toBe(false)
    expect(wrapper.find('.converter-result').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('Kaputt')

    // „Zurücksetzen“ führt zurück zur unveränderten Playlist
    const reset = wrapper.findAll('[role="alert"] button').at(-1)
    await reset.trigger('click')
    expect(store.status).toBe('idle')
    expect(store.files).toHaveLength(1)
    expect(wrapper.find('.converter-track-list').exists()).toBe(true)
    wrapper.unmount()
  })

  it.each(['uploading', 'converting'])('zeigt den Fortschritt bei %s', async (status) => {
    const { wrapper } = await show(status)
    expect(wrapper.find('.converter-progress').exists()).toBe(true)
    wrapper.unmount()
  })
})

describe('Dateiname in der Playlist', () => {
  it('steht vollständig im Tooltip, falls er gekürzt wird', () => {
    const name = 'Ein sehr langer Dateiname mit vielen Wörtern – Kapitel 12.mp3'
    useConverterStore().files = [{ id: 1, name, size: 1 }]
    const wrapper = mountWith(FileList)
    expect(wrapper.get('[data-testid="track-name"]').attributes('title')).toBe(name)
  })
})
