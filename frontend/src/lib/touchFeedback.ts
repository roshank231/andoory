import { Capacitor, registerPlugin } from '@capacitor/core'
import { ANDROID_BUILD } from './android'

const TouchFeedback = registerPlugin<{ pulse(options: { hold: boolean }): Promise<void> }>('TouchFeedback')

export function touchFeedback(hold = false): void {
  if (ANDROID_BUILD && Capacitor.getPlatform() === 'android') {
    void TouchFeedback.pulse({ hold }).catch(() => undefined)
  }
}
