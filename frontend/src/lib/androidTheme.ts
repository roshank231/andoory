import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { useSyncExternalStore } from 'react'
import { safeGetItem, safeSetItem } from './storage'

const KEY = 'doory.android.theme'
const listeners = new Set<() => void>()
let dark = false

function applyTheme(): void {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  if (Capacitor.getPlatform() === 'android') {
    void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined)
  }
}

export function initAndroidTheme(): void {
  dark = safeGetItem(KEY) === 'dark'
  applyTheme()
}

export function toggleAndroidTheme(): void {
  dark = !dark
  safeSetItem(KEY, dark ? 'dark' : 'light')
  applyTheme()
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAndroidDarkMode(): boolean {
  return useSyncExternalStore(subscribe, () => dark)
}
