<script setup lang="ts">
  import { computed, ref, onBeforeUnmount } from 'vue'
  import { useConverterStore } from '../stores/converter'
  import { useToastStore } from '../stores/toast'
  import { useI18n } from 'vue-i18n'
  import { formatBytes } from '../utils/format'
  import { OUTPUT_FORMATS, SHARE_TARGETS } from '../constants'
  import type { ShareTarget } from '../constants'
  import { replaceSharedFiles } from '../utils/sharedFileRepository'
  import {
    buildCueSheet,
    buildM3u,
    buildPls,
    buildTracklistJson,
    buildTracklistText,
    sourceFileNames,
  } from '../utils/tracklist'
  import { errorName } from '../utils/errors'
  import StatusIcon from './StatusIcon.vue'
  import { logger } from '../utils/logger'

  const store = useConverterStore()
  const toast = useToastStore()
  const { t } = useI18n()

  // Der Server löscht die Session nach dem ersten vollständigen Download.
  // Einmal geladen, wird die Datei deshalb hier vorgehalten, damit Download
  // und Weitergabe (Musikplayer, Normalisierer) in beliebiger Reihenfolge
  // funktionieren. Nach dem Speichern per Dateidialog ist das die gespeicherte
  // Datei auf der Festplatte (File), kein Puffer im Arbeitsspeicher.
  let outputBlob: Blob | null = null
  let outputBlobPromise: Promise<Blob> | null = null
  let savingPromise: Promise<void> | null = null
  let objectUrl: string | null = null

  /**
   * Ohne Dateidialog (Firefox, Safari) wird die Ausgabe bis zu dieser Größe erst
   * in den Zwischenspeicher geladen (B2): So funktionieren ein zweiter Download
   * und die Weitergabe auch, nachdem der Server die Datei gelöscht hat.
   */
  const BLOB_DOWNLOAD_LIMIT = 1024 * 1024 * 1024

  /** Direkter Download ist gelaufen: Die Datei liegt nicht mehr auf dem Server. */
  const downloadedDirect = ref(false)
  /** Datei wird für den Download in den Zwischenspeicher geladen. */
  const preparing = ref(false)

  /** Download-URL der fertigen Datei (die Komponente erscheint erst im Status done). */
  function downloadUrl(): string {
    return store.downloadUrl ?? ''
  }

  /** Ausgabe für die Weitergabe; läuft gerade das Speichern, dessen Ergebnis nutzen. */
  async function fetchOutputBlob(): Promise<Blob> {
    if (savingPromise) await savingPromise.catch(() => {})
    return loadOutputBlob()
  }

  /** Ausgabe als Blob (einmal geladen, danach aus dem Zwischenspeicher). */
  function loadOutputBlob(): Promise<Blob> {
    if (outputBlob) return Promise.resolve(outputBlob)
    if (!outputBlobPromise) {
      outputBlobPromise = fetch(downloadUrl())
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          return response.blob()
        })
        .then((blob) => {
          outputBlob = blob
          return blob
        })
        .finally(() => {
          outputBlobPromise = null
        })
    }
    return outputBlobPromise
  }

  /**
   * Fertige Datei in die gewählte Datei schreiben. Ist sie noch nicht geladen,
   * fließt sie direkt vom Server auf die Festplatte (F10: auch mehrere GB ohne
   * kompletten Puffer im Arbeitsspeicher).
   */
  async function saveToHandle(fileHandle: FileSystemFileHandle) {
    const writable = await fileHandle.createWritable()
    try {
      if (outputBlob || outputBlobPromise) {
        await writable.write(await loadOutputBlob())
        await writable.close()
        return
      }
      const response = await fetch(downloadUrl())
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)
      // pipeTo schließt die Datei bei Erfolg und bricht sie bei Fehlern ab
      await response.body.pipeTo(writable)
      outputBlob = await fileHandle.getFile()
    } catch (err) {
      await writable.abort().catch(() => {})
      throw err
    }
  }

  function downloadCachedBlob(blob: Blob, filename: string) {
    if (!objectUrl) objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  onBeforeUnmount(() => {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  })

  /** Direkter Link (große Dateien, Fehler-Fallback); danach ist die Session weg. */
  function directDownload() {
    downloadedDirect.value = true
    window.location.href = downloadUrl()
  }

  /** Download ohne Dateidialog: bis 1 GB über den Zwischenspeicher, sonst direkt. */
  async function downloadWithoutPicker(filename: string) {
    if (outputBlob) {
      // Datei schon geladen (Download oder Weitergabe) – Session ist evtl. schon weg
      downloadCachedBlob(outputBlob, filename)
      return
    }
    if (downloadedDirect.value) {
      toast.info(t('download.alreadyDownloaded'), 6000)
      return
    }
    const size = store.outputFileSize ?? 0
    if (size <= 0 || size > BLOB_DOWNLOAD_LIMIT) {
      directDownload()
      return
    }
    preparing.value = true
    try {
      downloadCachedBlob(await loadOutputBlob(), filename)
    } catch (err) {
      logger.error('Download fehlgeschlagen:', err)
      if (err instanceof Error && err.message === 'HTTP 404') {
        // Session schon gelöscht: nicht auf die Fehlerseite des Servers wechseln
        toast.error(t('download.alreadyDownloaded'), 6000)
      } else {
        directDownload()
      }
    } finally {
      preparing.value = false
    }
  }

  const currentFormat = computed(() => store.outputFormat || 'mp3')
  const formatConfig = computed(() => OUTPUT_FORMATS[currentFormat.value] ?? OUTPUT_FORMATS.mp3)

  async function handleDownload() {
    const config = formatConfig.value
    const filename = store.outputFileName

    try {
      // Prüfe ob File System Access API verfügbar ist
      if (window.showSaveFilePicker) {
        // Moderne Browser: Zeige "Speichern unter"-Dialog
        const fileHandle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [
            {
              description: config.description,
              accept: { [config.mimeType]: ['.' + config.extension] },
            },
          ],
        })

        savingPromise = saveToHandle(fileHandle)
        try {
          await savingPromise
        } finally {
          savingPromise = null
        }

        logger.info('Datei gespeichert')
      } else {
        await downloadWithoutPicker(filename)
      }
    } catch (err) {
      // Benutzer hat den Dialog abgebrochen oder Fehler aufgetreten
      if (errorName(err) !== 'AbortError') {
        logger.error('Download fehlgeschlagen:', err)
        // Fallback bei Fehler
        if (outputBlob) downloadCachedBlob(outputBlob, filename)
        else directDownload()
      }
    }
  }

  type TracklistKind = 'txt' | 'cue' | 'm3u' | 'pls' | 'json'

  interface TracklistFormat {
    kind: TracklistKind
    labelKey: string
    mimeType: string
  }

  /** Formate der Tracklist in der Reihenfolge der Links. */
  const TRACKLIST_FORMATS: readonly TracklistFormat[] = [
    { kind: 'txt', labelKey: 'download.tracklistText', mimeType: 'text/plain' },
    { kind: 'cue', labelKey: 'download.tracklistCue', mimeType: 'text/plain' },
    { kind: 'm3u', labelKey: 'download.tracklistM3u', mimeType: 'audio/x-mpegurl' },
    { kind: 'pls', labelKey: 'download.tracklistPls', mimeType: 'audio/x-scpls' },
    { kind: 'json', labelKey: 'download.tracklistJson', mimeType: 'application/json' },
  ]

  /**
   * M3U/PLS verweisen auf die Originaldateien: im selben Ordner wie die
   * Einzeltracks gespeichert, spielt jeder Player die Playlist ab.
   */
  function sourceFiles(): string[] {
    return sourceFileNames(
      store.chapters,
      store.files.map((f) => f.name),
    )
  }

  function buildTracklist(kind: TracklistKind, fileName: string, baseName: string): string {
    const chapters = store.chapters
    const title = store.tags.title.trim() || baseName
    const performer = store.tags.artist.trim() || undefined
    switch (kind) {
      case 'txt':
        return buildTracklistText(chapters)
      case 'cue':
        return buildCueSheet(chapters, { fileName, title, performer })
      case 'm3u':
        return buildM3u(chapters, { files: sourceFiles(), title })
      case 'pls':
        return buildPls(chapters, { files: sourceFiles(), title })
      case 'json':
        return buildTracklistJson(chapters, { files: sourceFiles(), title, performer, fileName })
      default: {
        const unknown: never = kind
        throw new Error(`Unbekanntes Tracklist-Format: ${String(unknown)}`)
      }
    }
  }

  /** Tracklist (N2) als Datei speichern (Text, CUE-Sheet, M3U, PLS oder JSON). */
  function downloadTracklist({ kind, mimeType }: TracklistFormat) {
    const fileName = store.outputFileName
    const baseName = fileName.replace(/\.[^.]+$/, '')
    const content = buildTracklist(kind, fileName, baseName)
    const url = URL.createObjectURL(new Blob([content], { type: `${mimeType};charset=utf-8` }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${baseName}.${kind}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  /** Ziel, an das gerade übergeben wird (sperrt beide Buttons). */
  const sharingId = ref<ShareTarget['id'] | null>(null)

  /**
   * Übergibt die konvertierte Playlist über die gemeinsame IndexedDB an ein
   * anderes KodiniTools-Werkzeug (Musikplayer, Normalisierer) und öffnet es
   * in einem neuen Tab.
   */
  async function handleShare(target: ShareTarget) {
    if (sharingId.value) return
    if (downloadedDirect.value && !outputBlob) {
      // Nach einem direkten Download (große Datei) ist sie auf dem Server gelöscht (B2)
      toast.info(t('download.alreadyDownloaded'), 6000)
      return
    }
    sharingId.value = target.id

    // Tab synchron im Klick öffnen, sonst blockiert der Popup-Blocker.
    const targetWindow = window.open('about:blank', '_blank')

    try {
      const blob = await fetchOutputBlob()
      await replaceSharedFiles([
        { blob, name: store.outputFileName, mimeType: formatConfig.value.mimeType },
      ])

      if (targetWindow) {
        targetWindow.opener = null
        targetWindow.location.href = target.url
      } else {
        window.location.href = target.url
      }
    } catch (err) {
      logger.error(`Weitergabe (${target.id}) fehlgeschlagen:`, err)
      targetWindow?.close()
      toast.error(t('download.shareError', { tool: t(target.toolKey) }))
    } finally {
      sharingId.value = null
    }
  }
</script>

<template>
  <section
    class="converter-result rounded-lg border border-line bg-surface-1 p-4 text-center sm:p-6"
  >
    <StatusIcon type="success" class="mx-auto mb-3 h-12 w-12 sm:mb-4 sm:h-16 sm:w-16" />
    <h3 class="mb-2 text-xl font-semibold text-ink">
      {{ t('download.title') }}
    </h3>
    <p class="converter-result-name mb-2 text-md text-ink-2 sm:text-lg">
      {{ t('download.subtitle') }}
    </p>
    <p v-if="store.outputFileSize" class="mb-6 text-sm tabular-nums text-ink-3">
      {{ t('download.fileSize') }}: {{ formatBytes(store.outputFileSize) }}
    </p>
    <p v-else class="mb-6 text-sm text-ink-3">&nbsp;</p>

    <button
      type="button"
      class="inline-flex h-control-lg items-center rounded-md bg-accent-fill px-6 text-md font-semibold text-on-accent-fill transition-colors hover:bg-accent-fill-hover disabled:cursor-wait disabled:opacity-60"
      :disabled="preparing"
      :aria-busy="preparing"
      data-testid="download-output"
      @click="handleDownload"
    >
      {{
        preparing ? t('download.preparing') : t('download.button', { name: store.outputFileName })
      }}
    </button>
    <p v-if="downloadedDirect" class="mt-3 text-sm text-ink-2" data-testid="download-gone">
      {{ t('download.alreadyDownloaded') }}
    </p>

    <div class="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
      <button
        v-for="target in SHARE_TARGETS"
        :key="target.id"
        type="button"
        class="inline-flex h-control-lg items-center rounded-md border border-line bg-surface-1 px-6 text-md font-semibold text-ink transition-colors hover:bg-surface-2 disabled:cursor-wait disabled:opacity-60"
        :disabled="sharingId !== null"
        :aria-busy="sharingId === target.id"
        :data-testid="`share-to-${target.id}`"
        @click="handleShare(target)"
      >
        {{ sharingId === target.id ? t('download.sharing') : t(target.labelKey) }}
      </button>
    </div>

    <p v-if="store.chapters.length > 1" class="mt-4 text-sm text-ink-2" data-testid="tracklist">
      {{ t('download.tracklist', { n: store.chapters.length }) }}
      <template v-for="(format, i) in TRACKLIST_FORMATS" :key="format.kind"
        ><span v-if="i > 0" aria-hidden="true">·</span
        ><button
          type="button"
          class="rounded-sm px-1 font-medium text-link hover:underline"
          :data-tracklist="format.kind"
          @click="downloadTracklist(format)"
        >
          {{ t(format.labelKey) }}
        </button></template
      >
    </p>

    <button
      type="button"
      class="mx-auto mt-4 block rounded-sm px-2 text-md text-ink-2 transition-colors hover:text-ink hover:underline"
      @click="store.reset"
    >
      {{ t('download.newConversion') }}
    </button>
  </section>
</template>
