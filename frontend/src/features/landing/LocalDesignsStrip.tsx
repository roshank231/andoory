import { msg } from '@/i18n/catalog'
import { ArchiveRestore, Copy, PencilLine, Pin, PinOff, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { signupOpen } from '@/features/auth/siteAccess'
import { Accent } from '@/features/marketing/PageIntro'
import { ANDROID_BUILD } from '@/lib/android'
import { deleteLocalDesign, listLocalDesigns, localRepository, type LocalDesignSummary } from '@/lib/local'
import { importLocalProject } from '@/lib/local/projectArchive'
import { formatRelative } from '@/lib/time'
import { touchFeedback } from '@/lib/touchFeedback'
import { useBlobUrl } from '@/lib/useBlobUrl'
import { Button, ConfirmDialog, Dialog, IconButton, Input, Menu, MenuItem, MenuLabel, MenuSeparator, Thumbnail, useToast } from '@/ui'
import styles from './LocalDesignsStrip.module.css'

function LocalCard({ design, onDelete, onActions, actionsOpen }: { design: LocalDesignSummary; onDelete(design: LocalDesignSummary): void; onActions(design: LocalDesignSummary, anchor: HTMLElement): void; actionsOpen: boolean }) {
  const url = useBlobUrl(design.thumbnail)
  const title = design.title || 'Untitled design'
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  const link = useRef<HTMLAnchorElement>(null)
  const ignoreClick = useRef(false)
  const releaseGuard = useRef<(() => void) | null>(null)
  const cancelPress = (): void => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
    link.current?.removeAttribute('data-holding')
  }
  useEffect(() => () => { cancelPress(); releaseGuard.current?.() }, [])
  const showActions = (fromHold = false): void => {
    cancelPress()
    const anchor = link.current
    if (ignoreClick.current || !anchor) return
    ignoreClick.current = true
    const selection = window.getSelection()
    if (selection?.anchorNode && anchor.contains(selection.anchorNode)) selection.removeAllRanges()
    if (fromHold) {
      // WebView may send mouse events on touch release, after the dialog has appeared under the finger.
      const releaseEvents = ['mousedown', 'mouseup', 'click'] as const
      const clear = (): void => {
        releaseEvents.forEach((type) => document.removeEventListener(type, swallow, true))
        document.removeEventListener('pointerdown', clear, true)
        document.removeEventListener('keydown', clear, true)
        releaseGuard.current = null
      }
      const swallow = (event: MouseEvent): void => {
        event.preventDefault()
        event.stopImmediatePropagation()
        if (event.type === 'click') clear()
      }
      releaseGuard.current?.()
      releaseGuard.current = clear
      releaseEvents.forEach((type) => document.addEventListener(type, swallow, true))
      document.addEventListener('pointerdown', clear, true)
      document.addEventListener('keydown', clear, true)
    }
    touchFeedback(true)
    onActions(design, anchor)
  }
  return (
    <li className={styles.card} data-pinned={design.pinnedAt !== undefined || undefined} data-actions-open={actionsOpen || undefined}>
      <Link ref={link} to={`/local/${design.id}`} className={styles.link} {...(ANDROID_BUILD ? {
        'aria-keyshortcuts': 'Shift+F10 ContextMenu',
        onPointerDown: (event: React.PointerEvent) => {
          if (!event.isPrimary) return
          ignoreClick.current = false
          if (event.button !== 0) return
          cancelPress()
          event.currentTarget.setAttribute('data-holding', '')
          press.current = { x: event.clientX, y: event.clientY, timer: window.setTimeout(() => showActions(true), 480) }
        },
        onPointerMove: (event: React.PointerEvent) => {
          if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 10) cancelPress()
        },
        onPointerUp: cancelPress,
        onPointerCancel: cancelPress,
        onPointerLeave: cancelPress,
        onContextMenu: (event: React.MouseEvent) => { event.preventDefault(); showActions(press.current !== null) },
        onDragStart: (event: React.DragEvent) => event.preventDefault(),
        onClick: (event: React.MouseEvent) => {
          if (ignoreClick.current && event.detail !== 0) event.preventDefault()
        },
        onKeyDown: (event: React.KeyboardEvent) => {
          if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
          event.preventDefault()
          ignoreClick.current = false
          showActions()
        },
      } : {})}>
        <Thumbnail src={url} alt={`${title} preview`} aspect={4 / 3} fit="contain" className={styles.thumb} />
        <span className={styles.titleRow}>
          <span className={styles.title}>{title}</span>
          {design.pinnedAt !== undefined ? <Pin size={14} className={styles.pin} aria-label={msg('Pinned')} /> : null}
        </span>
        <span className={styles.meta}>{msg("edited ")}{formatRelative(design.updatedAt)}</span>
      </Link>
      {ANDROID_BUILD ? null : <button type="button" className={styles.delete} aria-label={`Delete ${title}`} title={msg("Delete")} onClick={() => onDelete(design)}>
        <Trash2 size={15} aria-hidden="true" />
      </button>}
    </li>
  )
}

function RestoreProjectButton({ quiet = false, iconOnly = false }: { quiet?: boolean; iconOnly?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const { toast } = useToast()
  const [restoring, setRestoring] = useState(false)

  return (
    <>
      {iconOnly ? <IconButton className={styles.restoreIcon} label={msg('Restore project')} title={msg('Restore project')} variant="secondary" disabled={restoring} aria-busy={restoring} icon={<ArchiveRestore size={19} aria-hidden="true" />} onClick={() => { touchFeedback(); input.current?.click() }} />
        : <Button variant={quiet ? 'ghost' : 'secondary'} size={quiet ? 'sm' : 'md'} loading={restoring} leftIcon={<ArchiveRestore size={17} aria-hidden="true" />} onClick={() => input.current?.click()}>
          {msg("Restore project")}</Button>}
      <input
        ref={input}
        type="file"
        accept=".doory,application/vnd.doory.project+zip,application/zip"
        hidden
        onChange={async (event) => {
          const inputElement = event.currentTarget
          const file = inputElement.files?.[0]
          if (!file) return
          setRestoring(true)
          try {
            const design = await importLocalProject(file)
            toast({ title: msg("Project restored"), description: ANDROID_BUILD ? msg('A new copy was saved on this device.') : msg("A new local copy was saved in this browser."), variant: 'success' })
            navigate(`/local/${design.id}`)
          } catch (error) {
            toast({ title: msg("Couldn’t restore this project"), description: error instanceof Error ? error.message : 'Choose a valid Doory project backup and try again.', variant: 'error', duration: 9000 })
          } finally {
            inputElement.value = ''
            setRestoring(false)
          }
        }}
      />
    </>
  )
}

/** Guests can’t reach a dashboard, so designs saved in this browser are listed on the landing page. */
export function LocalDesignsStrip() {
  const { config } = useAuth()
  const { toast } = useToast()
  const [designs, setDesigns] = useState<LocalDesignSummary[]>([])
  const [pending, setPending] = useState<LocalDesignSummary | null>(null)
  const [actionMenu, setActionMenu] = useState<{ design: LocalDesignSummary; anchor: HTMLElement } | null>(null)
  const actions = actionMenu?.design
  const [renaming, setRenaming] = useState<LocalDesignSummary | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const nameInput = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    try {
      setDesigns(await listLocalDesigns())
    } catch {
      setDesigns([])
    }
  }, [])

  useEffect(() => {
    let active = true
    listLocalDesigns()
      .then((list) => active && setDesigns(list))
      .catch(() => active && setDesigns([]))
    return () => {
      active = false
    }
  }, [])

  const change = async (work: () => Promise<void>, message: string): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    touchFeedback()
    try {
      await work()
      await refresh()
      toast({ title: message, variant: 'success' })
      return true
    } catch {
      toast({ title: msg('Couldn’t update the design'), description: msg('Please try again.'), variant: 'error' })
      return false
    } finally {
      setBusy(false)
    }
  }

  if (designs.length === 0 && !ANDROID_BUILD) {
    return (
      <p className={styles.restoreLine}>
        <span>
          {msg("Have a ")}<code>.doory</code> {msg("backup?")}</span>
        <RestoreProjectButton quiet />
      </p>
    )
  }

  return (
    <section id="local-designs" className={styles.section} aria-labelledby="local-designs-title">
      <div className={styles.panel}>
        <div className={styles.headerRow}>
          <header className={styles.header}>
            {ANDROID_BUILD ? null : <p className={styles.eyebrow}>{msg("on this device")}</p>}
            <h2 id="local-designs-title" className={styles.heading}>
              {ANDROID_BUILD ? msg('My designs') : <>{msg("Pick up where you ")}<Accent>{msg("left off")}</Accent></>}
            </h2>
            <p className={styles.lead}>
              {ANDROID_BUILD
                ? designs.length ? msg('Touch and hold a design for options.') : msg('Create a design or restore a Doory project.')
                : msg("These designs are saved in this browser.")}
              {!ANDROID_BUILD && signupOpen(config) ? (
                <>
                  {' '}
                  <Link to="/signup" className={styles.signup}>
                    {msg("Sign up")}</Link>{' '}
                  {msg("to keep them in your account and open them anywhere.")}
                </>
              ) : null}</p>
          </header>
          <RestoreProjectButton iconOnly={ANDROID_BUILD} />
        </div>
        {designs.length ? <ul className={styles.grid}>
          {designs.map((design) => (
            <LocalCard key={design.id} design={design} onDelete={setPending} actionsOpen={actions?.id === design.id}
              onActions={(selected, anchor) => setActionMenu({ design: selected, anchor })} />
          ))}
        </ul> : null}
      </div>
      {actionMenu && actions ? (
        <Menu open anchor={actionMenu.anchor} placement="top-start" label={actions.title || msg('Untitled design')}
          className={styles.designActions} onOpenChange={() => setActionMenu(null)}>
          <MenuLabel>{actions.title || msg('Untitled design')}</MenuLabel>
          <MenuItem disabled={busy} icon={<Copy size={16} />} onSelect={() => {
            const title = msg('{title} copy', { title: actions.title || msg('Untitled design') })
            void change(() => localRepository.duplicateDesign(actions.id, title), msg('Design duplicated'))
          }}>{msg('Duplicate')}</MenuItem>
          <MenuItem disabled={busy} icon={<PencilLine size={16} />} onSelect={() => {
            touchFeedback()
            setName(actions.title)
            setRenaming(actions)
          }}>{msg('Rename')}</MenuItem>
          <MenuItem disabled={busy} icon={actions.pinnedAt !== undefined ? <PinOff size={16} /> : <Pin size={16} />} onSelect={() => {
            const pinned = actions.pinnedAt === undefined
            void change(() => localRepository.setDesignPinned(actions.id, pinned), pinned ? msg('Design pinned') : msg('Design unpinned'))
          }}>{actions.pinnedAt !== undefined ? msg('Unpin') : msg('Pin')}</MenuItem>
          <MenuSeparator />
          <MenuItem danger disabled={busy} icon={<Trash2 size={16} />} onSelect={() => {
            touchFeedback()
            setPending(actions)
          }}>{msg('Delete')}</MenuItem>
        </Menu>
      ) : null}
      {renaming ? (
        <Dialog open size="sm" title={msg('Rename design')} onClose={() => setRenaming(null)} dismissible={!busy} initialFocusRef={nameInput}
          footer={<Button type="submit" form="rename-local-design" loading={busy} disabled={!name.trim()}>{msg('Save')}</Button>}>
          <form id="rename-local-design" onSubmit={async (event) => {
            event.preventDefault()
            const title = name.trim()
            if (title && await change(() => localRepository.renameDesign(renaming.id, title), msg('Design renamed'))) setRenaming(null)
          }}>
            <Input ref={nameInput} label={msg('Design name')} value={name} onChange={(event) => setName(event.target.value)} maxLength={160} />
          </form>
        </Dialog>
      ) : null}
      <ConfirmDialog
        open={pending !== null}
        title={`Delete “${pending?.title || 'Untitled design'}”?`}
        description={ANDROID_BUILD ? msg('This removes the design from this device.') : msg("It’s stored only in this browser, so it can’t be recovered once deleted.")}
        confirmLabel="Delete design"
        tone="danger"
        loading={busy}
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          if (!pending) return
          if (await change(() => deleteLocalDesign(pending.id), msg('Design deleted'))) setPending(null)
        }}
      />
    </section>
  )
}
