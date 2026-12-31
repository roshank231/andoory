import { Capacitor, registerPlugin } from '@capacitor/core'
import { ANDROID_BUILD } from './android'

const TouchFeedback = registerPlugin<{ pulse(options: { hold: boolean }): Promise<void> }>('TouchFeedback')

export function touchFeedback(hold = false): void {
  if (ANDROID_BUILD && Capacitor.getPlatform() === 'android') {
    void TouchFeedback.pulse({ hold }).catch(() => undefined)
  }
}

/** Android WebView may send compatibility mouse events when a held touch is lifted over a new menu. */
export function guardHoldRelease(): () => void {
  const releases = ['mousedown', 'mouseup', 'click'] as const
  const clear = (): void => {
    releases.forEach((event) => document.removeEventListener(event, swallow, true))
    document.removeEventListener('pointerdown', clear, true)
    document.removeEventListener('keydown', clear, true)
  }
  const swallow = (event: MouseEvent): void => {
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.type === 'click') clear()
  }
  releases.forEach((event) => document.addEventListener(event, swallow, true))
  document.addEventListener('pointerdown', clear, true)
  document.addEventListener('keydown', clear, true)
  return clear
}
