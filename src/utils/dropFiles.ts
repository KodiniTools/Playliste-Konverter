/**
 * Dateien aus einem Drop-Ereignis lesen, Ordner rekursiv (Ablagefeld und ganze
 * App-Fläche, B3). webkitGetAsEntry wird synchron im Ereignis aufgerufen; erst
 * danach wird auf das Lesen der Einträge gewartet.
 */

export interface DropWarnings {
  fileAccess: () => void
  directoryAccess: () => void
}

/** Zieht der Nutzer Dateien (nicht z. B. eine Trackzeile der Playlist)? */
export function hasDraggedFiles(dt: DataTransfer | null | undefined): boolean {
  return Array.from(dt?.types ?? []).includes('Files')
}

function readFileEntry(entry: FileSystemFileEntry, files: File[], warn: DropWarnings) {
  return new Promise<void>((resolve) => {
    entry.file(
      (f) => {
        files.push(f)
        resolve()
      },
      () => {
        warn.fileAccess()
        resolve()
      },
    )
  })
}

function readDirectoryEntries(
  dirEntry: FileSystemDirectoryEntry,
  files: File[],
  warn: DropWarnings,
): Promise<void> {
  return new Promise<void>((resolve) => {
    const reader = dirEntry.createReader()
    const readBatch = () => {
      reader.readEntries(
        (entries) => {
          if (!entries.length) {
            resolve()
            return
          }
          const promises = entries.map((entry) => {
            if (entry.isDirectory)
              return readDirectoryEntries(entry as FileSystemDirectoryEntry, files, warn)
            if (entry.isFile) return readFileEntry(entry as FileSystemFileEntry, files, warn)
            return Promise.resolve()
          })
          Promise.all(promises).then(readBatch)
        },
        () => {
          warn.directoryAccess()
          resolve()
        },
      )
    }
    readBatch()
  })
}

/** Alle abgelegten Dateien, Ordner aufgelöst; ohne Entry-API die flache Dateiliste. */
export async function filesFromDataTransfer(
  dt: DataTransfer | null | undefined,
  warn: DropWarnings,
): Promise<File[]> {
  const items = dt?.items
  if (items && items.length > 0) {
    const files: File[] = []
    const promises: Promise<void>[] = []
    for (const item of items) {
      const entry = item.webkitGetAsEntry?.()
      if (entry?.isDirectory) {
        promises.push(readDirectoryEntries(entry as FileSystemDirectoryEntry, files, warn))
      } else if (entry?.isFile) {
        promises.push(readFileEntry(entry as FileSystemFileEntry, files, warn))
      }
    }
    await Promise.all(promises)
    if (files.length > 0) return files
  }
  return dt?.files?.length ? Array.from(dt.files) : []
}
