import { msg } from '@/i18n/catalog'
import { ArchiveRestore, CheckSquare, Copy, FilePlus2, PencilLine, Pin, PinOff, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { prepareLocalEditor } from '@/features/editor/openLocalEditor'
import { signupOpen } from '@/features/auth/siteAccess'
import { Accent } from '@/features/marketing/PageIntro'
import { ANDROID_BUILD } from '@/lib/android'
import { deleteLocalDesign, localRepository, type LocalDesignSummary } from '@/lib/local'
import { importLocalProject } from '@/lib/local/projectArchive'
import { backupAndroidProjects } from '@/lib/local/androidBackup'
import { formatRelative } from '@/lib/time'
import { guardHoldRelease, touchFeedback } from '@/lib/touchFeedback'
import { useBlobUrl } from '@/lib/useBlobUrl'
import { Button, ConfirmDialog, Dialog, IconButton, Input, Menu, MenuItem, MenuLabel, MenuSeparator, Thumbnail, useToast } from '@/ui'
import styles from './LocalDesignsStrip.module.css'

export type LibrarySelection = 'designs' | 'templates'

function LocalCard({ design, onDelete, onActions, actionsOpen, onOpen, selected, template }: {
  design: LocalDesignSummary
  onDelete(design: LocalDesignSummary): void
  onActions(design: LocalDesignSummary, anchor: HTMLElement): void
  actionsOpen: boolean
  onOpen?: () => void
  selected?: boolean
  template?: boolean
}) {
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
      releaseGuard.current?.()
      releaseGuard.current = guardHoldRelease()
    }
    touchFeedback(true)
    onActions(design, anchor)
  }
  return (
    <li className={styles.card} data-pinned={design.pinnedAt !== undefined || undefined} data-actions-open={actionsOpen || undefined}
      data-selected={selected === undefined ? undefined : String(selected)}>
      <Link ref={link} to={template ? '/' : `/local/${design.id}`} className={styles.link}
        role={selected === undefined ? undefined : 'button'} aria-pressed={selected} {...(ANDROID_BUILD ? {
        'aria-keyshortcuts': 'Shift+F10 ContextMenu',
        onPointerDown: (event: React.PointerEvent) => {
          if (!event.isPrimary) return
          ignoreClick.current = false
          if (selected !== undefined) return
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
        onContextMenu: (event: React.MouseEvent) => { event.preventDefault(); if (selected === undefined) showActions(press.current !== null) },
        onDragStart: (event: React.DragEvent) => event.preventDefault(),
        onClick: (event: React.MouseEvent) => {
          if (ignoreClick.current && event.detail !== 0) {
            event.preventDefault()
          } else if (onOpen) {
            event.preventDefault()
            onOpen()
          }
        },
        onKeyDown: (event: React.KeyboardEvent) => {
          if (selected !== undefined) {
            if (event.key === ' ') { event.preventDefault(); onOpen?.() }
            return
          }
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
      {selected !== undefined ? <span className={styles.selectMark} aria-hidden="true">{selected ? '✓' : ''}</span> : null}
      {ANDROID_BUILD ? null : <button type="button" className={styles.delete} aria-label={`Delete ${title}`} title={msg("Delete")} onClick={() => onDelete(design)}>
        <Trash2 size={15} aria-hidden="true" />
      </button>}
    </li>
  )
}

export function RestoreProjectButton({ quiet = false, iconOnly = false }: { quiet?: boolean; iconOnly?: boolean }) {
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
            if (ANDROID_BUILD) await prepareLocalEditor(design.id, design)
            toast({ title: msg("Project restored"), description: ANDROID_BUILD ? msg('A new copy was saved on this device.') : msg("A new local copy was saved in this browser."), variant: 'success' })
            navigate(`/${ANDROID_BUILD && design.kind === 'template' ? 'local-template' : 'local'}/${design.id}`)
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
export function LocalDesignsStrip({ full = false, templates = false, selection, onSelection }: {
  full?: boolean; templates?: boolean; selection?: LibrarySelection; onSelection?: (mode: LibrarySelection | undefined) => void
}) {
  const { config } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [designs, setDesigns] = useState<LocalDesignSummary[]>([])
  const [pending, setPending] = useState<LocalDesignSummary | null>(null)
  const [actionMenu, setActionMenu] = useState<{ design: LocalDesignSummary; anchor: HTMLElement } | null>(null)
  const actions = actionMenu?.design
  const [renaming, setRenaming] = useState<LocalDesignSummary | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())
  const [bulkDelete, setBulkDelete] = useState(false)
  const [backupProgress, setBackupProgress] = useState('')
  const opening = useRef(false)
  const scope = templates ? 'templates' : 'designs'
  const selecting = selection === scope
  const nameInput = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    try {
      setDesigns(await localRepository.listDesigns(templates ? 'template' : undefined))
    } catch {
      setDesigns([])
    }
  }, [templates])

  useEffect(() => {
    let active = true
    const update = () => {
      void localRepository.listDesigns(templates ? 'template' : undefined)
        .then((list) => active && setDesigns(list))
        .catch(() => active && setDesigns([]))
    }
    update()
    const unsubscribe = localRepository.subscribe(update)
    return () => {
      active = false
      unsubscribe()
    }
  }, [templates])

  const change = async (work: () => Promise<void>, message: string): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    touchFeedback()
    try {
      await work()
      await refresh()
      if (message) toast({ title: message, variant: 'success' })
      return true
    } catch {
      toast({ title: templates ? msg('Couldn’t update the template') : msg('Couldn’t update the design'), description: msg('Please try again.'), variant: 'error' })
      return false
    } finally {
      setBusy(false)
    }
  }

  const leaveSelection = () => {
    setSelectedIds(new Set())
    onSelection?.(undefined)
    touchFeedback()
  }
  const toggleSelected = (id: string) => {
    touchFeedback()
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const enter = (id: string, kind: 'design' | 'template' | 'copy', title?: string) => {
    if (opening.current) return
    opening.current = true
    touchFeedback()
    void (async () => {
      try {
        const copy = kind === 'copy' ? await localRepository.copyAs(id, title || msg('Untitled design')) : undefined
        const target = copy?.id ?? id
        await prepareLocalEditor(target, copy)
        navigate(`/${kind === 'template' ? 'local-template' : 'local'}/${target}`)
      } catch {
        toast({ title: msg('Couldn’t open this project'), variant: 'error' })
      } finally { opening.current = false }
    })()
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
    <section id={templates ? 'local-templates' : 'local-designs'} className={styles.section}
      inert={!!selection && !selecting} data-library-selection={selecting || undefined}
      aria-labelledby={templates ? 'local-templates-title' : 'local-designs-title'}>
      <div className={styles.panel}>
        <div className={styles.headerRow} data-local-android={ANDROID_BUILD || undefined}>
          <header className={styles.header}>
            {ANDROID_BUILD ? null : <p className={styles.eyebrow}>{msg("on this device")}</p>}
            <h2 id={templates ? 'local-templates-title' : 'local-designs-title'} className={styles.heading}>
              {templates ? msg('Templates') : ANDROID_BUILD ? msg('My designs') : <>{msg("Pick up where you ")}<Accent>{msg("left off")}</Accent></>}
            </h2>
            {!ANDROID_BUILD ? <p className={styles.lead}>
              {msg("These designs are saved in this browser.")}
              {!ANDROID_BUILD && signupOpen(config) ? (
                <>
                  {' '}
                  <Link to="/signup" className={styles.signup}>
                    {msg("Sign up")}</Link>{' '}
                  {msg("to keep them in your account and open them anywhere.")}
                </>
              ) : null}</p> : null}
          </header>
          {!ANDROID_BUILD && !templates ? <RestoreProjectButton /> : null}
        </div>
        {selecting ? <div className={styles.selectTools}>
          <span role="status">{backupProgress || msg('{count} selected', { count: String(selectedIds.size) })}</span>
          <Button variant="ghost" size="sm" disabled={busy} onClick={leaveSelection} data-exit-library-selection>{msg('Done')}</Button>
          <Button variant="secondary" size="sm" disabled={busy || !selectedIds.size} onClick={() => void change(async () => {
            try {
              const result = await backupAndroidProjects([...selectedIds], (done, total) => setBackupProgress(
                msg('Backing up {done} of {total}', { done: String(done), total: String(total) }),
              ))
              if (result) toast({ title: msg('{count} project backups saved', { count: String(result.saved) }),
                description: result.failed ? msg('{count} backups failed', { count: String(result.failed) }) : undefined,
                variant: result.failed ? 'warning' : 'success' })
            } finally { setBackupProgress('') }
          }, '')}>{msg('Back up selected')}</Button>
          <Button variant="danger" size="sm" disabled={busy || !selectedIds.size} onClick={() => { touchFeedback(); setBulkDelete(true) }}>{msg('Delete selected')}</Button>
        </div> : null}
        {designs.length ? <ul className={styles.grid}>
          {(ANDROID_BUILD && !full && !templates && !selecting ? designs.slice(0, 4) : designs).map((design) => (
            <LocalCard key={design.id} design={design} onDelete={setPending} actionsOpen={actions?.id === design.id}
              onActions={(selected, anchor) => setActionMenu({ design: selected, anchor })}
              template={templates}
              selected={selecting ? selectedIds.has(design.id) : undefined}
              onOpen={selecting ? () => toggleSelected(design.id)
                : ANDROID_BUILD ? () => enter(design.id, templates ? 'copy' : 'design', design.title) : undefined} />
          ))}
        </ul> : templates ? <p className={styles.lead}>{msg('Hold a design and choose Create template to save it here.')}</p> : null}
        {ANDROID_BUILD && !full && !templates && !selecting && designs.length > 4
          ? <Link className={styles.viewAll} to="/my-designs" onClick={() => touchFeedback()}>{msg('View all designs')}</Link> : null}
      </div>
      {actionMenu && actions ? (
        <Menu open compact anchor={actionMenu.anchor} placement="top-start" label={actions.title || msg('Untitled design')}
          onOpenChange={() => setActionMenu(null)}>
          <MenuLabel>{actions.title || msg('Untitled design')}</MenuLabel>
          {templates ? <MenuItem disabled={busy} icon={<PencilLine size={16} />} onSelect={() => {
            enter(actions.id, 'template')
          }}>{msg('Edit template')}</MenuItem> : null}
          <MenuItem disabled={busy} icon={<Copy size={16} />} onSelect={() => {
            const title = msg('{title} copy', { title: actions.title || msg('Untitled design') })
            void change(async () => {
              if (templates) await localRepository.copyAs(actions.id, title, 'template')
              else await localRepository.duplicateDesign(actions.id, title)
            }, templates ? msg('Template cloned') : msg('Design duplicated'))
          }}>{templates ? msg('Clone template') : msg('Duplicate')}</MenuItem>
          <MenuItem disabled={busy} icon={<PencilLine size={16} />} onSelect={() => {
            touchFeedback()
            setName(actions.title)
            setRenaming(actions)
          }}>{templates ? msg('Rename template') : msg('Rename')}</MenuItem>
          {!templates ? <MenuItem disabled={busy} icon={actions.pinnedAt !== undefined ? <PinOff size={16} /> : <Pin size={16} />} onSelect={() => {
            const pinned = actions.pinnedAt === undefined
            void change(() => localRepository.setDesignPinned(actions.id, pinned), pinned ? msg('Design pinned') : msg('Design unpinned'))
          }}>{actions.pinnedAt !== undefined ? msg('Unpin') : msg('Pin')}</MenuItem> : null}
          {!templates ? <MenuItem disabled={busy} icon={<FilePlus2 size={16} />} onSelect={() => {
            void change(async () => { await localRepository.copyAs(actions.id, actions.title, 'template') }, msg('Template created'))
          }}>{msg('Create template')}</MenuItem> : null}
          {onSelection ? <MenuItem disabled={busy} icon={<CheckSquare size={16} />} onSelect={() => {
            touchFeedback()
            setSelectedIds(new Set([actions.id]))
            onSelection(scope)
          }}>{msg('Select')}</MenuItem> : null}
          <MenuSeparator />
          <MenuItem danger disabled={busy} icon={<Trash2 size={16} />} onSelect={() => {
            touchFeedback()
            setPending(actions)
          }}>{templates ? msg('Delete template') : msg('Delete')}</MenuItem>
        </Menu>
      ) : null}
      <ConfirmDialog open={bulkDelete} title={templates ? msg('Delete selected templates?') : msg('Delete selected designs?')}
        description={msg('This permanently deletes the selected items from Andoory. Uploads will be kept.')}
        confirmLabel={msg('Delete selected')} tone="danger" loading={busy} onCancel={() => setBulkDelete(false)}
        onConfirm={async () => {
          const removed = await change(async () => {
            for (const id of selectedIds) await deleteLocalDesign(id)
          }, templates ? msg('Selected templates deleted') : msg('Selected designs deleted'))
          if (removed) { setBulkDelete(false); leaveSelection() }
        }} />
      {renaming ? (
        <Dialog open size="sm" title={templates ? msg('Rename template') : msg('Rename design')} onClose={() => setRenaming(null)} dismissible={!busy} initialFocusRef={nameInput}
          footer={<Button type="submit" form="rename-local-design" loading={busy} disabled={!name.trim()}>{msg('Save')}</Button>}>
          <form id="rename-local-design" onSubmit={async (event) => {
            event.preventDefault()
            const title = name.trim()
            if (title && await change(() => localRepository.renameDesign(renaming.id, title), templates ? msg('Template renamed') : msg('Design renamed'))) setRenaming(null)
          }}>
            <Input ref={nameInput} label={templates ? msg('Template name') : msg('Design name')} value={name} onChange={(event) => setName(event.target.value)} maxLength={160} />
          </form>
        </Dialog>
      ) : null}
      <ConfirmDialog
        open={pending !== null}
        title={`Delete “${pending?.title || 'Untitled design'}”?`}
        description={templates ? msg('This removes the template from this device. Designs made from it are kept.') : ANDROID_BUILD ? msg('This removes the design from this device.') : msg("It’s stored only in this browser, so it can’t be recovered once deleted.")}
        confirmLabel={templates ? msg('Delete template') : msg('Delete design')}
        tone="danger"
        loading={busy}
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          if (!pending) return
          if (await change(() => deleteLocalDesign(pending.id), templates ? msg('Template deleted') : msg('Design deleted'))) setPending(null)
        }}
      />
    </section>
  )
}
