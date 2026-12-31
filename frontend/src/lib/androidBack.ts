import { Capacitor, registerPlugin } from '@capacitor/core'

export const ANDROID_BACK = 'doory:android-back'
export const EDITOR_BACK = 'doory:editor-back'

const Navigation = registerPlugin<{ minimize(): Promise<void> }>('AndroidNavigation')

export function minimizeAndroid(): void {
  if (Capacitor.getPlatform() === 'android') void Navigation.minimize().catch(() => undefined)
}
