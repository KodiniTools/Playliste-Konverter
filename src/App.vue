<script setup lang="ts">
  import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
  import { useConverterStore } from './stores/converter'
  import { useUIStore } from './stores/ui'
  import { useI18n } from 'vue-i18n'
  import FileUploader from './components/FileUploader.vue'
  import FileList from './components/FileList.vue'
  import FormatSelector from './components/FormatSelector.vue'
  import OutputDetails from './components/OutputDetails.vue'
  import MixOptions from './components/MixOptions.vue'
  import ConversionProgress from './components/ConversionProgress.vue'
  import DownloadButton from './components/DownloadButton.vue'
  import PlaylistImage from './components/PlaylistImage.vue'
  import SizeWarning from './components/SizeWarning.vue'
  import ToastContainer from './components/ToastContainer.vue'
  import StickyPlayer from './components/StickyPlayer.vue'
  import StatusIcon from './components/StatusIcon.vue'
  import { getSharedFiles, clearSharedFiles } from './utils/sharedFileRepository'
  import { logger } from './utils/logger'
  import { ACCEPTED_AUDIO_EXTENSIONS, MAX_PLAYLIST_SIZE, isSharedSource } from './constants'
  import { filesFromDataTransfer, hasDraggedFiles } from './utils/dropFiles'
  import { useToastStore } from './stores/toast'

  const store = useConverterStore()

  // Kopfzeile und Formatleiste des Eingangs-Bildschirms (Konsolen-Look)
  const maxSizeLabel = `${MAX_PLAYLIST_SIZE / 1024 ** 3} GB`
  const INPUT_FORMAT_LABELS = ACCEPTED_AUDIO_EXTENSIONS.map((ext) => ext.slice(1).toUpperCase())
  const uiStore = useUIStore()
  const { t, locale } = useI18n()

  // Sticky-Player anzeigen, solange Tracks in der Playlist bearbeitet werden
  const showPlayer = computed(() => store.status === 'idle' && store.files.length > 0)

  // vue-i18n Locale mit UI-Store synchronisieren (gesteuert von SSI-Navigation)
  watch(
    () => uiStore.locale,
    (newLocale) => {
      locale.value = newLocale
    },
    { immediate: true },
  )

  // --- Empfang geteilter Dateien (?source=audionormalizer|audiokonverter, N8) ---
  type BannerType = 'success' | 'error' | 'warning' | 'info'
  const sharedBanner = ref<{ type: BannerType; message: string } | null>(null)

  const BANNER_EDGE_CLASSES: Record<BannerType, string> = {
    success: 'border-l-success',
    error: 'border-l-danger',
    warning: 'border-l-warning',
    info: 'border-l-info',
  }
  const bannerEdgeClass = computed(() => BANNER_EDGE_CLASSES[sharedBanner.value?.type ?? 'info'])
  let sharedHandled = false

  async function loadSharedFiles() {
    if (sharedHandled) return
    sharedHandled = true

    try {
      const records = await getSharedFiles()
      if (!records?.length) {
        sharedBanner.value = { type: 'warning', message: t('sharedFiles.empty') }
        setTimeout(() => {
          sharedBanner.value = null
        }, 5000)
        return
      }

      sharedBanner.value = {
        type: 'info',
        message: t('sharedFiles.loading', records.length),
      }

      const files = records.map(
        (r) => new File([r.blob], r.name, { type: r.mimeType || r.blob.type }),
      )
      store.addFiles(files)
      await clearSharedFiles()

      sharedBanner.value = {
        type: 'success',
        message: t('sharedFiles.loaded', files.length),
      }
    } catch (err) {
      logger.error('Geteilte Dateien konnten nicht geladen werden:', err)
      sharedBanner.value = { type: 'error', message: t('sharedFiles.error') }
    }

    setTimeout(() => {
      sharedBanner.value = null
    }, 6000)
  }

  // --- Dateien auf der ganzen App-Fläche ablegen (B3) ---
  // Ohne diese Handler öffnet der Browser eine neben das Ablagefeld gezogene
  // Datei im Tab, und die Playlist ist verloren.
  const toastStore = useToastStore()

  function onWindowDragOver(e: DragEvent) {
    if (!hasDraggedFiles(e.dataTransfer)) return
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = store.status === 'idle' ? 'copy' : 'none'
  }

  async function onWindowDrop(e: DragEvent) {
    // Ablagefeld hat die Dateien schon übernommen
    if (e.defaultPrevented || !hasDraggedFiles(e.dataTransfer)) return
    e.preventDefault()
    if (store.status !== 'idle') return
    try {
      const files = await filesFromDataTransfer(e.dataTransfer, {
        fileAccess: () => toastStore.warning(t('uploader.errorFileAccess')),
        directoryAccess: () => toastStore.warning(t('uploader.errorDirectoryAccess')),
      })
      if (files.length > 0) store.addFiles(files)
    } catch {
      toastStore.error(t('uploader.errorDrop'))
    }
  }

  /** Rückfrage beim Schließen/Neuladen, solange hochgeladen oder konvertiert wird (B3). */
  function onBeforeUnload(e: BeforeUnloadEvent) {
    if (store.status !== 'uploading' && store.status !== 'converting') return
    e.preventDefault()
    e.returnValue = ''
  }

  onMounted(() => {
    window.addEventListener('dragover', onWindowDragOver)
    window.addEventListener('drop', onWindowDrop)
    window.addEventListener('beforeunload', onBeforeUnload)
    const source = new URLSearchParams(window.location.search).get('source')
    if (isSharedSource(source)) loadSharedFiles()
  })

  onUnmounted(() => {
    window.removeEventListener('dragover', onWindowDragOver)
    window.removeEventListener('drop', onWindowDrop)
    window.removeEventListener('beforeunload', onBeforeUnload)
  })
</script>

<template>
  <ToastContainer />
  <div class="converter-shell min-h-screen py-4 sm:py-8" :class="{ 'pb-28 sm:pb-24': showPlayer }">
    <div class="converter-content mx-auto">
      <header class="converter-app-header">
        <nav class="converter-nav" :aria-label="t('app.title')">
          <div class="converter-nav-links">
            <a href="./" class="converter-brand">
              <span>{{ t('nav.home') }}</span>
            </a>
            <span aria-current="page" class="nav-link">{{ t('nav.converter') }}</span>
            <a href="./faq.html" class="nav-link">FAQ</a>
            <a href="./funktion.html" class="nav-link">{{ t('nav.guide') }}</a>
          </div>
        </nav>
        <!-- Titel zweifarbig wie Startseite und MP3 Konverter: Gold, dann Blau -->
        <h1 class="converter-title">
          <span class="converter-title-gold">{{ t('app.titleGold') }}</span
          ><span class="converter-title-blue">{{ t('app.titleBlue') }}</span>
        </h1>
      </header>

      <!-- Shared files banner -->
      <div
        v-if="sharedBanner"
        :role="sharedBanner.type === 'error' ? 'alert' : 'status'"
        :class="[
          'mb-4 flex items-center gap-3 rounded-md border border-l-[3px] border-line bg-surface-1 px-4 py-3 text-md font-medium text-ink',
          bannerEdgeClass,
        ]"
      >
        <StatusIcon :type="sharedBanner.type" class="h-4 w-4" />
        <span>{{ sharedBanner.message }}</span>
      </div>

      <!-- Konsolen-Look des MP3 Konverters: links die dunkle Konsole (Eingang,
           Einstellungen, Konvertieren), rechts Playliste und Ausgabe -->
      <div v-if="store.status === 'idle'" class="converter-workspace converter-workbench">
        <div class="converter-console">
          <div class="converter-tracks converter-screen">
            <div class="converter-screen-head">
              <span class="converter-screen-label" aria-hidden="true">{{ t('app.input') }}</span>
              <h2>{{ t('app.upload') }}</h2>
              <span class="converter-screen-max">{{
                t('app.maxSize', { size: maxSizeLabel })
              }}</span>
            </div>
            <FileUploader />
            <div class="converter-screen-axis" aria-hidden="true">
              <span v-for="format in INPUT_FORMAT_LABELS" :key="format">{{ format }}</span>
            </div>
          </div>

          <div v-if="store.files.length > 0" class="converter-options">
            <FormatSelector />
            <MixOptions />
          </div>

          <div class="converter-job">
            <SizeWarning />

            <button
              v-if="store.files.length > 0"
              type="button"
              :disabled="!store.canConvert"
              class="converter-submit w-full rounded-md bg-accent-fill py-3 text-lg font-semibold text-on-accent-fill transition-colors hover:bg-accent-fill-hover disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-accent-fill"
              @click="store.convert"
            >
              <span class="inline-flex items-center justify-center gap-2">
                <svg
                  class="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                {{ store.files.length }} {{ t('button.convert') }}
              </span>
            </button>
          </div>
        </div>

        <aside class="converter-side">
          <FileList v-if="store.files.length > 0" />
          <section
            v-else
            class="converter-empty rounded-lg border border-line bg-surface-1"
            aria-labelledby="playlist-empty-heading"
          >
            <h2 id="playlist-empty-heading">{{ t('fileList.title') }}</h2>
            <p>{{ t('app.emptyPlaylist') }}</p>
          </section>
          <OutputDetails v-if="store.files.length > 0" />
        </aside>
      </div>

      <!-- Bei einem Fehler läuft nichts mehr: dann steht nur die Fehlermeldung unten -->
      <ConversionProgress
        v-else-if="store.status === 'uploading' || store.status === 'converting'"
      />

      <div v-else-if="store.status === 'done'" class="space-y-6">
        <DownloadButton />
        <PlaylistImage />
      </div>

      <div
        v-if="store.errorMessage"
        role="alert"
        class="mt-4 flex items-start gap-3 rounded-md border border-l-[3px] border-line border-l-danger bg-surface-1 p-4"
      >
        <StatusIcon type="error" class="mt-0.5 h-5 w-5" />
        <div class="flex-1">
          <p class="text-md text-ink">{{ store.errorMessage }}</p>
          <div class="mt-2 flex flex-wrap items-center gap-4">
            <button
              v-if="store.canResume"
              type="button"
              data-testid="resume-upload"
              class="inline-flex h-control-sm items-center rounded-md bg-accent-fill px-4 text-md font-semibold text-on-accent-fill transition-colors hover:bg-accent-fill-hover"
              @click="store.resumeUpload"
            >
              {{ t('error.resume') }}
            </button>
            <button
              type="button"
              class="text-md font-medium text-link underline transition-colors hover:text-accent"
              @click="store.resetJob"
            >
              {{ t('error.reset') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Dauerhaft sichtbarer Sticky-Player am unteren Rand -->
  <StickyPlayer v-if="showPlayer" />
</template>
