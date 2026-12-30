import { registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { uuid } from './uuid'

const AndroidSave = registerPlugin<{
  save(options: { cacheName: string; filename: string; mime: string; quick: boolean }): Promise<{ saved: boolean; documentUri?: string }>
  openFolder(options: { documentUri?: string }): Promise<void>
}>('AndroidSave')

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

export async function saveToAndroid(blob: Blob, filename: string, signal?: AbortSignal, quick = false) {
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
    return await AndroidSave.save({ cacheName: path, filename, mime: blob.type || 'application/octet-stream', quick })
  } finally {
    await Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => undefined)
  }
}
