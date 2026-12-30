import { useEffect, useRef } from 'react'
import type { DocPage } from '@/types/document'
import type { FrameRenderer } from '../../animation/frameRenderer'
import type { EditorEngine } from '../../engine/editor'
import type { GifAssets } from '../../engine/export/video/gifSource'
import styles from './download.module.css'

const MAX_SIDE = 480
const FRAME_INTERVAL = 50

interface Props {
  page: DocPage
  size: { width: number; height: number }
  editor: EditorEngine
  gifs: GifAssets
  duration: number
}

/** Plays the composed page at preview resolution, using the same GIF frames as a motion export. */
export function AnimatedPagePreview({ page, size: { width, height }, editor, gifs, duration }: Props) {
  const output = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = output.current!
    host.hidden = true
    let renderer: FrameRenderer | undefined
    let cancelled = false
    let frame = 0

    const play = async (): Promise<void> => {
      const { createFrameRenderer } = await import('../../animation/frameRenderer')
      if (cancelled) return
      const active = await createFrameRenderer(page, { width, height }, editor.loadContext, {
        gifs, multiplier: Math.min(1, MAX_SIDE / Math.max(width, height)),
      })
      if (cancelled) {
        active.dispose()
        return
      }
      renderer = active
      active.canvas.dataset.testid = 'download-animated-preview'
      host.replaceChildren(active.canvas)
      const period = active.timing.introMs + duration
      const start = performance.now()
      let last = -Infinity
      const tick = (now: number): void => {
        if (now - last < FRAME_INTERVAL) {
          frame = requestAnimationFrame(tick)
          return
        }
        last = now
        const time = Math.max(0, now - start) % period
        void active.prepare(time).then(() => {
          if (cancelled) return
          active.render(time)
          host.hidden = false
          frame = requestAnimationFrame(tick)
        }).catch(() => { if (!cancelled) host.hidden = true })
      }
      frame = requestAnimationFrame(tick)
    }
    void play().catch(() => { if (!cancelled) host.hidden = true })
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      renderer?.dispose()
      host.replaceChildren()
    }
  }, [page, width, height, editor, gifs, duration])

  return <div ref={output} className={`${styles.checker} ${styles.motionLayer}`} aria-hidden="true" hidden />
}
