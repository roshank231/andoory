import { Capacitor } from '@capacitor/core'
import { ANDROID_BUILD } from './android'

export function usesAndroidFilePicker(): boolean {
  return ANDROID_BUILD && Capacitor.getPlatform() === 'android'
}

/** Starts a browser download and releases its temporary object URL after the browser has taken it. */
export async function downloadBlob(blob: Blob, filename: string, signal?: AbortSignal, quick = false): Promise<boolean> {
  if (usesAndroidFilePicker()) {
    const { saveToAndroid } = await import('./androidSave')
    return saveToAndroid(blob, filename, signal, quick)
  }
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}
