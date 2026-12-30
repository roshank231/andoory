import { useEffect, useRef, type PointerEvent, type MouseEvent } from 'react'
import { useLatest } from './useLatest'

/** One step per tap. Hold a button to step faster, with the same behaviour for a mouse, pen, or touch. */
export function usePressRepeat(step: () => void, disabled = false) {
  const latest = useLatest(step)
  const timer = useRef<number | undefined>(undefined)
  const repeated = useRef(false)
  const stop = (): void => window.clearTimeout(timer.current)
  useEffect(() => {
    if (disabled) stop()
    window.addEventListener('blur', stop)
    return () => {
      stop()
      window.removeEventListener('blur', stop)
    }
  }, [disabled])

  return {
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (!event.isPrimary || event.button !== 0 || disabled) return
      stop()
      repeated.current = false
      event.currentTarget.setPointerCapture?.(event.pointerId)
      const began = performance.now()
      const tick = (): void => {
        repeated.current = true
        latest.current()
        const elapsed = performance.now() - began
        timer.current = window.setTimeout(tick, elapsed < 750 ? 170 : elapsed < 1400 ? 95 : 50)
      }
      timer.current = window.setTimeout(tick, 350)
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
    onContextMenu(event: MouseEvent<HTMLButtonElement>) { event.preventDefault() },
    onClick(event: MouseEvent<HTMLButtonElement>) {
      if (!disabled && (!repeated.current || event.detail === 0)) latest.current()
      repeated.current = false
    },
  }
}
