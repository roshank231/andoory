import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { msg } from '@/i18n/catalog'
import type { PresetGroup } from '@/lib/sizePresets/catalogue'
import { touchFeedback } from '@/lib/touchFeedback'
import styles from './AndroidHomePage.module.css'

const logos = import.meta.glob<string>('./platform-icons/*.svg', { eager: true, query: '?url', import: 'default' })

/** A native scrolling list with a copy on each side, so either end can wrap while it is idle. */
export function SocialPlatformWheel({ platforms, initialIndex = 0, onSelect }: { platforms: PresetGroup[]; initialIndex?: number; onSelect(index: number): void }) {
  const count = platforms.length
  const scroller = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const current = useRef(count + initialIndex)
  const [center, setCenter] = useState(count + initialIndex)
  const onSelectRef = useRef(onSelect)
  const moveTo = useCallback((position: number, smooth: boolean): void => {
    const view = scroller.current
    const child = track.current?.children[position] as HTMLElement | undefined
    if (!view || !child) return
    const left = child.offsetLeft + (child.offsetWidth - view.clientWidth) / 2
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    view.scrollTo({ left, behavior: smooth && !reduce ? 'smooth' : 'instant' })
  }, [])

  useLayoutEffect(() => { onSelectRef.current = onSelect }, [onSelect])
  useLayoutEffect(() => {
    const view = scroller.current
    const row = track.current
    if (!view || !row || !count) return
    let timer = 0
    let frame = 0
    let lastFeedback = -Infinity
    const logicalIndex = (position: number): number => position % count

    const update = (): void => {
      const first = row.children[0] as HTMLElement
      const second = row.children[1] as HTMLElement
      const step = second.offsetLeft - first.offsetLeft
      if (!step) return
      const offset = view.scrollLeft + view.clientWidth / 2 - first.offsetLeft - first.offsetWidth / 2
      const next = Math.min(row.children.length - 1, Math.max(0, Math.round(offset / step)))
      if (next === current.current) return
      const changed = logicalIndex(next) !== logicalIndex(current.current)
      current.current = next
      setCenter(next)
      if (!changed) return
      onSelectRef.current(logicalIndex(next))
      const now = performance.now()
      if (now - lastFeedback >= 65) {
        touchFeedback()
        lastFeedback = now
      }
    }
    const settle = (): void => {
      update()
      if (current.current >= count && current.current < count * 2) return
      current.current = logicalIndex(current.current) + count
      setCenter(current.current)
      moveTo(current.current, false)
    }
    const supportsScrollEnd = 'onscrollend' in view
    const onScroll = (): void => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; update() })
      if (!supportsScrollEnd) {
        window.clearTimeout(timer)
        timer = window.setTimeout(settle, 150)
      }
    }
    moveTo(current.current, false)
    let width = view.clientWidth
    const resize = new ResizeObserver(() => {
      if (view.clientWidth === width) return
      width = view.clientWidth
      moveTo(current.current, false)
    })
    resize.observe(view)
    view.addEventListener('scroll', onScroll, { passive: true })
    view.addEventListener('scrollend', settle)
    return () => {
      resize.disconnect()
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      view.removeEventListener('scroll', onScroll)
      view.removeEventListener('scrollend', settle)
    }
  }, [count, moveTo])

  return (
    <div ref={scroller} className={styles.wheel} role="group" aria-label={msg('Platform')}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        moveTo(current.current + (event.key === 'ArrowLeft' ? -1 : 1), true)
      }}>
      <div ref={track} className={styles.wheelTrack}>
        {[...platforms, ...platforms, ...platforms].map((platform, position) => {
          const logo = logos[`./platform-icons/${platform.slug}.svg`]
          const original = position >= count && position < count * 2
          const distance = Math.abs(center - position)
          return (
            <button key={position} type="button" className={styles.platformIcon} aria-label={platform.label}
              aria-hidden={original ? undefined : true} aria-pressed={center % count === position % count}
              tabIndex={original ? 0 : -1} data-distance={Math.min(distance, 3)} data-platform={platform.slug}
              onMouseDown={(event) => { if (!original) event.preventDefault() }} onClick={() => moveTo(position, true)}>
              {logo ? <span className={styles.platformLogo} style={{ maskImage: `url("${logo}")` }} aria-hidden="true" />
                : <span className={styles.platformMonogram} aria-hidden="true">{platform.slug === 'linkedin' ? 'in' : platform.label[0]}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
