import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { uuid } from './uuid'

const AndroidSave = registerPlugin<{
  save(options: { cacheName: string; filename: string; mime: string; quick: boolean; backup?: boolean }): Promise<{ saved: boolean; documentUri?: string }>
  share(options: { cacheName: string; filename: string; mime: string }): Promise<void>
  openFolder(options: { documentUri?: string }): Promise<void>
  folderSettings(): Promise<{ export: string; upload: string }>
  chooseFolder(options: { purpose: 'export' | 'upload' | 'backup' }): Promise<{ selected: boolean; name?: string }>
  clearFolder(options: { purpose: 'export' | 'upload' }): Promise<void>
  pickUploads(options: { multiple: boolean }): Promise<{ files: Array<{ path: string; cacheName: string; name?: string; mime?: string }> }>
  openExternal(options: { url: string }): Promise<void>
  resetApp(): Promise<void>
}>('AndroidSave')

export const getAndroidFolders = () => AndroidSave.folderSettings()
export const chooseAndroidFolder = (purpose: 'export' | 'upload' | 'backup') => AndroidSave.chooseFolder({ purpose })
export const clearAndroidFolder = (purpose: 'export' | 'upload') => AndroidSave.clearFolder({ purpose })
export const resetAndroidApp = () => AndroidSave.resetApp()

export async function openExternalLink(url: string): Promise<void> {
  const link = new URL(url)
  if (link.protocol !== 'https:' || link.username || link.password) throw new Error('This link can’t be opened.')
  if (Capacitor.isNativePlatform()) await AndroidSave.openExternal({ url: link.href })
  else window.open(link.href, '_blank', 'noopener,noreferrer')
}

export async function pickFromAndroidUploadFolder(multiple: boolean): Promise<File[] | null> {
  if (!Capacitor.isNativePlatform() || !(await AndroidSave.folderSettings()).upload) return null
  const { files } = await AndroidSave.pickUploads({ multiple })
  try {
    const result: File[] = []
    for (const entry of files) {
      const response = await fetch(Capacitor.convertFileSrc(entry.path))
      if (!response.ok) throw new Error('Couldn’t read an image from the chosen folder.')
      result.push(new File([await response.blob()], entry.name || 'Upload', { type: entry.mime || 'application/octet-stream' }))
    }
    return result
  } finally {
    await Promise.allSettled(files.map(({ cacheName }) => Filesystem.deleteFile({ path: cacheName, directory: Directory.Cache })))
  }
}

/** Store an opaque import for a future plugin format. There is no loader or execution path. */
export async function storeAndroidPlugin(file: File): Promise<{ id: string; name: string }> {
  if (!file.size || file.size > 25 * 1024 * 1024) throw new Error('Choose a non-empty plugin file smaller than 25 MiB.')
  const id = uuid()
  await Filesystem.writeFile({ path: `plugins/${id}.bin`, directory: Directory.Data, data: await base64(file), recursive: true })
  return { id, name: file.name }
}

export function openAndroidExportFolder(documentUri?: string): Promise<void> {
  return AndroidSave.openFolder({ documentUri })
}

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function stageExport<T>(blob: Blob, filename: string, signal: AbortSignal | undefined, deliver: (file: { cacheName: string; filename: string; mime: string }) => Promise<T>): Promise<T> {
  const path = `doory-export-${uuid()}.tmp`
  const chunkSize = 512 * 1024
  try {
    // Transfer bounded chunks across the WebView bridge, including when a design is exported as a large video.
    for (let offset = 0; offset < Math.max(1, blob.size); offset += chunkSize) {
      signal?.throwIfAborted()
      const data = await base64(blob.slice(offset, offset + chunkSize))
      const options = { path, data, directory: Directory.Cache }
      if (offset === 0) await Filesystem.writeFile(options)
      else await Filesystem.appendFile(options)
    }
    signal?.throwIfAborted()
    return await deliver({ cacheName: path, filename, mime: blob.type || 'application/octet-stream' })
  } finally {
    await Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => undefined)
  }
}

export function saveToAndroid(blob: Blob, filename: string, signal?: AbortSignal, quick = false) {
  return stageExport(blob, filename, signal, (file) => AndroidSave.save({ ...file, quick }))
}

export function saveAndroidBackup(blob: Blob, filename: string) {
  return stageExport(blob, filename, undefined, (file) => AndroidSave.save({ ...file, quick: false, backup: true }))
}

export function shareToAndroid(blob: Blob, filename: string, signal: AbortSignal): Promise<void> {
  return stageExport(blob, filename, signal, (file) => AndroidSave.share(file))
}
