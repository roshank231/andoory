import { ExternalLink, ImageOff, Pin, PinOff, Trash2, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { msg } from '@/i18n/catalog'
import { EDITOR_BACK } from '@/lib/androidBack'
import { guardHoldRelease, touchFeedback } from '@/lib/touchFeedback'
import { Menu, MenuItem } from '@/ui'
import { useResolvedSrc } from '../hooks/useResolvedSrc'
import styles from './Drawers.module.css'

export function MediaTile({ name, src, onAdd, onPin, onDelete, onOpenLink, pinned, unavailable, disabled, upload }: {
  name: string
  src?: string
  onAdd(): void
  onPin?(): void
  onDelete?(): void
  onOpenLink?(): void
  pinned?: boolean
  unavailable?: boolean
  disabled?: boolean
  upload?: boolean
}) {
  const url = useResolvedSrc(unavailable ? undefined : src)
  const [contain, setContain] = useState(false)
  const [failed, setFailed] = useState<string>()
  const [menuAnchor, setMenuAnchor] = useState<HTMLDivElement>()
  const anchor = useRef<HTMLDivElement>(null)
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  const ignoreClick = useRef(false)
  const release = useRef<(() => void) | null>(null)
  const hasMenu = !!(onPin || onDelete || onOpenLink)
  const scale = /^upscaled-([24])x-\d+x\d+\./i.exec(name)?.[1]
  const cancel = () => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
    anchor.current?.removeAttribute('data-holding')
  }
  useEffect(() => () => { cancel(); release.current?.() }, [])
  useEffect(() => {
    if (!menuAnchor) return
    const root = menuAnchor.closest('[data-editor-root]')
    const closeMenu = (event: Event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      setMenuAnchor(undefined)
      menuAnchor.querySelector('button')?.focus({ preventScroll: true })
    }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') closeMenu(event) }
    window.addEventListener('keydown', escape, true)
    root?.addEventListener(EDITOR_BACK, closeMenu, true)
    return () => {
      window.removeEventListener('keydown', escape, true)
      root?.removeEventListener(EDITOR_BACK, closeMenu, true)
    }
  }, [menuAnchor])
  const show = (fromHold = false) => {
    cancel()
    if (ignoreClick.current) return
    ignoreClick.current = true
    if (fromHold) {
      release.current?.()
      release.current = guardHoldRelease()
    }
    touchFeedback(true)
    if (anchor.current) setMenuAnchor(anchor.current)
  }
  return (
    <div ref={anchor} className={styles.mediaTile} data-pinned={pinned || undefined} data-menu-open={!!menuAnchor || undefined}
      onPointerDown={(event) => {
        if (!hasMenu || !event.isPrimary || event.button !== 0 || !event.currentTarget.contains(event.target as Node)) return
        ignoreClick.current = false
        cancel()
        event.currentTarget.setAttribute('data-holding', '')
        press.current = { x: event.clientX, y: event.clientY, timer: window.setTimeout(() => show(true), 480) }
      }}
      onPointerMove={(event) => {
        const start = press.current
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancel()
      }}
      onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}
      onContextMenu={(event) => { if (hasMenu) { event.preventDefault(); show(press.current !== null) } }}>
      <button type="button" className={styles.mediaAdd} aria-label={upload ? name : msg('Add {name}', { name })}
        data-testid={upload ? 'uploaded-thumb' : undefined} aria-disabled={unavailable || disabled || undefined}
        aria-haspopup={hasMenu ? 'menu' : undefined} aria-expanded={hasMenu ? !!menuAnchor : undefined}
        aria-keyshortcuts={hasMenu ? 'Shift+F10 ContextMenu' : undefined}
        onKeyDown={(event) => {
          if (!hasMenu || (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10'))) return
          event.preventDefault()
          ignoreClick.current = false
          show()
        }}
        onClick={(event) => { if ((!ignoreClick.current || event.detail === 0) && !unavailable && !disabled) onAdd() }}
        title={unavailable ? msg('Internet required') : name}>
        {!unavailable && url && failed !== url ? <img src={url} alt="" loading="lazy" draggable={false}
          referrerPolicy="no-referrer" data-contain={contain || undefined}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget
            setContain(naturalWidth / naturalHeight > 1.85 || naturalHeight / naturalWidth > 1.85)
          }} onError={() => setFailed(url)} />
          : unavailable ? <><WifiOff aria-hidden="true" size={20} /><small>{msg('Internet required')}</small></>
            : <ImageOff aria-hidden="true" size={20} />}
      </button>
      {scale ? <span className={styles.upscaleBadge} aria-label={msg('Upscaled {scale} times', { scale })}>{scale}×</span> : null}
      {menuAnchor ? <Menu open compact anchor={menuAnchor} placement="top-start" label={msg('Actions for {name}', { name })}
        onOpenChange={() => setMenuAnchor(undefined)}>
        {onPin ? <MenuItem icon={pinned ? <PinOff size={16} /> : <Pin size={16} />} onSelect={onPin}>{pinned ? msg('Unpin') : msg('Pin')}</MenuItem> : null}
        {!upload ? <MenuItem disabled={!onOpenLink} icon={<ExternalLink size={16} />} onSelect={onOpenLink}>
          {onOpenLink ? msg('Open link') : msg('Open link (local file)')}
        </MenuItem> : null}
        {onDelete ? <MenuItem danger icon={<Trash2 size={16} />} onSelect={onDelete}>{msg('Delete')}</MenuItem> : null}
      </Menu> : null}
    </div>
  )
}
