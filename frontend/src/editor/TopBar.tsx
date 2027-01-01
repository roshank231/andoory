import { ChevronDown, Copy, Download, Eye, Folder, History, Menu as MenuIcon, Moon, PencilLine, Presentation, Share2, SlidersHorizontal, Users } from 'lucide-react'
import { ANDROID_BUILD } from '@/lib/android'
import { toggleAndroidTheme, useAndroidDarkMode } from '@/lib/androidTheme'
import { msg } from '@/i18n/catalog'
import { useContrast } from '@/lib/contrast'
import { useSizePresets } from '@/lib/sizePresets'
import { touchFeedback } from '@/lib/touchFeedback'
import { safeGetItem, safeSetItem } from '@/lib/storage'
import { getPageSize } from './engine/pageSizes'
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useCollabState } from './collab/context'
import { PresenceStack } from './chrome/PresenceStack'
import { openAccountDialog } from './chrome/accountGate'
import { I } from './chrome/icons'
import { useChrome, useOpenTool } from './chrome/ChromeContext'
import { useEditor, useEditorState } from './context'
import { commands, isCommandEnabled } from './commands'
import { contextMenuItems } from './contextMenuItems'
import { DEFAULT_EXPORT_OPTIONS, exportFormats } from './engine/export/registry'
import { type ExportChoice, describeChoice, designPreset, loadLastExport, saveLastExport, suggestionFor } from './engine/export/choices'
import { copyPageAsPng, downloadFiles, runExport, saveQuickExport, shareQuickExport } from './engine/export/exporter'
import { bestMotionChoice, quickStillChoice, QUICK_QUALITIES, QUICK_QUALITY_KEY, type QuickQuality } from './engine/export/quickChoice'
import { formatBytes } from './engine/export/video/estimate'
import { loadGifAssets } from './engine/export/video/gifSource'
import { withFormat } from './engine/export/video/options'
import { useExportGifs } from './hooks/useExportGifs'
import { useNotesOpen } from './panels/notesVisibility'
import { useTimelineView } from './workspace/timelineVisibility'
import { type PanelDefinition } from './panels/registry'
import { preloadDialog } from './dialogs/registry'
import { useVisiblePanels } from './panels/useVisiblePanels'
import { SaveStatus } from './SaveStatus'
import { QuickExportOverlay, type QuickExportState } from './QuickExportOverlay'
import { t } from './strings'
import { Menu, type MenuItem } from './ui/Menu'
import { Tooltip } from './ui/Tooltip'
import ed from './chrome/ed.module.css'
import styles from './TopBar.module.css'

interface TopBarProps {
  start?: ReactNode
  end?: ReactNode
  onTitle: (title: string) => void
  onPresent: () => void
}

/** Below this bar width File, Edit and View become one menu and the title moves into the left-hand group. */
const NARROW_BAR = 760

function TitleField({ onTitle }: { onTitle: (title: string) => void }) {
  const editor = useEditor()
  const title = useEditorState((s) => s.title)
  const locked = useEditorState((s) => s.readOnly)
  const cannotRename = useCollabState((s) => !s.canRename) === true
  const readOnly = locked || cannotRename
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (value: string): void => {
    setDraft(null)
    editor.setTitle(value)
    onTitle(editor.state.title)
  }
  return (
    <input
      className={styles.title}
      value={draft ?? title}
      readOnly={readOnly}
      aria-label={t.topbar.title}
      data-testid="ed-topbar-title"
      maxLength={120}
      spellCheck={false}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => commit(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setDraft(null)
          e.currentTarget.blur()
        }
      }}
    />
  )
}

/** A tool that lives as an icon button at the right end of the bar (Comments). */
function EndTool({ panel, open, onToggle }: { panel: PanelDefinition; open: boolean; onToggle: () => void }) {
  const chrome = useChrome()
  const ref = useCallback((el: HTMLButtonElement | null) => chrome.setAnchor(panel.id, el), [chrome, panel.id])
  return (
    <Tooltip label={panel.label}>
      <button ref={ref} type="button" className={`${ed.btn} ${ed.iconOnly} ${ed.ghost} ${open ? ed.pressed : ''}`} aria-label={panel.label} aria-pressed={open} data-testid={`ed-end-${panel.id}`} onPointerEnter={panel.preload} onFocus={panel.preload} onClick={onToggle}>
        {panel.icon}
      </button>
    </Tooltip>
  )
}

/** A text button in the bar that opens a menu (File, Edit, View). */
function MenuButton({ label, items, testId, icon, onOpen }: { label: string; items: MenuItem[]; testId: string; icon?: ReactNode; onOpen?: () => void }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={`${styles.menuBtn} ${icon ? styles.menuIcon : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={icon ? label : undefined}
        data-testid={testId}
        onPointerEnter={onOpen}
        onClick={() => {
          touchFeedback()
          setOpen(!open)
        }}
      >
        {icon ?? label}
      </button>
      {open ? <Menu label={label} items={items} anchorRef={anchor} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/**
 * The one primary action: sharing with people, downloading and presenting live in a single menu, so the bar
 * keeps one call to action instead of three buttons side by side.
 */
function ShareMenu({ onPresent }: { onPresent: () => void }) {
  const editor = useEditor()
  const doc = useEditorState((s) => s.doc)
  const mode = useEditorState((s) => s.mode)
  const readOnly = useEditorState((s) => s.readOnly)
  const formats = useSyncExternalStore(exportFormats.subscribe, exportFormats.getSnapshot)
  // Re-read when the server's size presets arrive: they make the suggestion.
  useSizePresets()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [quality, setQuality] = useState<QuickQuality>(() => {
    const saved = safeGetItem(QUICK_QUALITY_KEY)
    return QUICK_QUALITIES.find((item) => item === saved) ?? 'default'
  })
  const changeQuality = (value: QuickQuality) => {
    touchFeedback()
    setQuality(value)
    safeSetItem(QUICK_QUALITY_KEY, value)
  }
  const scan = useExportGifs(editor, doc, ANDROID_BUILD && open)
  const [overlay, setOverlay] = useState<QuickExportState | null>(null)
  const quickAbort = useRef<AbortController | null>(null)
  const anchor = useRef<HTMLButtonElement>(null)
  // The account dialog may take a moment to load; a second pick of "Share with people" meanwhile is ignored.
  const sharing = useRef(false)
  const canShare = !ANDROID_BUILD && !readOnly && (mode === 'guest' || !!editor.adapter.services.sharing)

  useEffect(() => () => quickAbort.current?.abort(), [])

  const closeQuick = useCallback(() => {
    quickAbort.current?.abort()
    setOverlay(null)
  }, [])

  const quick = useCallback(
    async (choice: ExportChoice, direct?: 'save' | 'post', level: QuickQuality = quality): Promise<void> => {
      if (!direct && exportFormats.get(choice.formatId)?.controls.video) {
        editor.openDialog('download', { format: choice.formatId })
        return
      }
      setBusy(true)
      const notes: string[] = []
      const controller = new AbortController()
      let rendered = false
      if (direct) {
        quickAbort.current = controller
        setOverlay({ progress: null })
      }
      try {
        const signal = controller.signal
        const gifs = direct
          ? scan?.gifs ?? await loadGifAssets(doc.pages, editor.loadContext, signal)
          : undefined
        const picked = gifs ? bestMotionChoice(doc, doc.pages.map((page, index) => ({ page, index })), gifs, level) ?? choice : choice
        const run = (selected: ExportChoice) => runExport(editor, {
          formatId: selected.formatId, pages: { kind: 'all' }, options: selected.options, signal, gifs,
          onNote: (note) => notes.push(note),
          onProgress: direct ? (progress) => { if (!signal.aborted) setOverlay({ progress }) } : undefined,
        })
        rendered = true
        const files = await run(picked).catch((error: unknown) => {
          if (direct && picked.formatId === 'mp4' && picked.options.video && (error as { code?: string })?.code === 'unsupported') {
            return run({ formatId: 'webm', options: { ...picked.options, video: withFormat(picked.options.video, 'webm') } })
          }
          throw error
        })
        signal.throwIfAborted()
        if (direct) {
          const file = files[0]
          if (!file) return
          if (direct === 'post') await shareQuickExport(file, signal)
          else {
            const saved = await saveQuickExport(file, signal)
            if (!saved || signal.aborted) return
            setOverlay({ file, openFolder: saved.openFolder })
          }
        } else {
          if (!(await downloadFiles(files, signal))) return
          editor.toast(notes[0] ?? t.dialog.downloadDone, notes.length > 0 ? 'info' : 'success')
        }
        saveLastExport(picked)
      } catch (err) {
        if (!controller.signal.aborted && (err as { name?: string })?.name !== 'AbortError') {
          if (direct && level === 'highest' && !rendered && scan?.gifs) {
            setOverlay({ retry: direct, error: err instanceof Error ? err.message : t.dialog.downloadFailed })
          } else editor.toast(err instanceof Error && err.message ? err.message : t.dialog.downloadFailed, 'error')
        }
      } finally {
        if (direct) {
          quickAbort.current = null
          setOverlay((current) => current && !('progress' in current) ? current : null)
        }
        setBusy(false)
      }
    },
    [doc, editor, quality, scan],
  )

  const copy = (): void => {
    copyPageAsPng(editor).then(
      () => editor.toast(t.dialog.downloadCopied, 'success'),
      (err: unknown) => editor.toast(err instanceof Error && err.message ? err.message : t.dialog.downloadFailed, 'error'),
    )
  }

  const share = (): void => {
    if (sharing.current) return
    sharing.current = true
    void openAccountDialog(editor, 'share', 'share', (x) => !!x.adapter.services.sharing, t.share.unavailable).finally(() => {
      sharing.current = false
    })
  }

  const presentNotes = commands.get('file.presentNotes')
  const usable = (id: string): boolean => formats.some((f) => f.id === id && (!f.available || f.available(editor)))
  const preset = open ? designPreset(editor) : null
  const suggested = preset ? suggestionFor(editor, preset) : null
  const scanGifs = scan?.gifs
  const motion = ANDROID_BUILD && open && scanGifs ? bestMotionChoice(doc, doc.pages.map((page, index) => ({ page, index })), scanGifs, quality) : null
  const direct = ANDROID_BUILD && open ? motion ?? quickStillChoice(editor, suggested ?? undefined, quality) : null
  const quickHint = direct && scan ? `${describeChoice(direct)} · ${direct.dimensions}` : msg('Checking for motion…')
  const labels = { low: msg('Low'), default: msg('Default'), highest: msg('Highest') }
  const last = open ? loadLastExport(editor) : null
  const tile = (id: keyof typeof t.topbar.formatHint): MenuItem[] => {
    if (!usable(id)) return []
    const options = id === 'png' ? { ...DEFAULT_EXPORT_OPTIONS, transparent: true } : DEFAULT_EXPORT_OPTIONS
    return [{ id, label: exportFormats.get(id)?.label ?? id, hint: t.topbar.formatHint[id], tile: true, onSelect: () => void quick({ formatId: id, options }) }]
  }
  const fileExports = ANDROID_BUILD
    ? ['file.notesMarkdown', 'file.notesText', ...(mode === 'guest' ? ['file.exportProject'] : [])].flatMap((id) => {
        const command = commands.get(id)
        if (!command || !isCommandEnabled(command, { editor, state: editor.state })) return []
        return [{ id, label: command.label, icon: command.icon, onSelect: () => void command.run(editor) }]
      })
    : []
  const items: MenuItem[] = [
    ...(canShare ? [{ id: 'share-people', label: t.topbar.shareWithPeople, hint: t.topbar.shareWithPeopleHint, icon: <Users size={16} aria-hidden="true" />, onSelect: share }, { id: 's-share', separator: true }] : []),
    { id: 'h-download', label: t.topbar.downloadHeading, heading: true },
    ...(direct ? [{
      id: 'quick-quality',
      control: <div className={styles.exportQuality}>
        <label htmlFor="quick-quality">{msg('Quick export quality')}</label>
        <input id="quick-quality" type="range" min={0} max={2} step={1} value={QUICK_QUALITIES.indexOf(quality)}
          aria-valuetext={labels[quality]} aria-describedby="quick-quality-size" onChange={(event) => {
            changeQuality(QUICK_QUALITIES[Number(event.target.value)])
          }} />
        <div className={styles.qualityStops}>
          {QUICK_QUALITIES.map((level) => <button type="button" key={level} aria-pressed={quality === level}
            onClick={() => { if (quality !== level) changeQuality(level) }}>{labels[level]}</button>)}
        </div>
        <p id="quick-quality-size" role="status">
          {!scan ? msg('Checking for motion…') : !scan.gifs ? msg('An estimated size is unavailable.')
            : msg('{pixels} px · About {size}', { pixels: direct.dimensions, size: formatBytes(direct.bytes ?? 0) })}
          {scan?.gifs && direct.reduced ? <small>{direct.reduced === 'size'
            ? msg('Reduced to keep the GIF shareable.') : msg('Reduced for rendering on this device.')}</small> : null}
        </p>
      </div>,
    }] : []),
    ...(direct ? [{
      id: 'suggested',
      label: msg('Quick export'),
      hint: quickHint,
      feature: exportFormats.get(direct.formatId)?.label ?? direct.formatId,
      icon: <Download size={16} aria-hidden="true" />,
      disabled: !scan,
      onSelect: () => void quick(direct, 'save'),
    }, {
      id: 'export-and-post',
      label: msg('Export and post'),
      hint: quickHint,
      feature: exportFormats.get(direct.formatId)?.label ?? direct.formatId,
      icon: <Share2 size={16} aria-hidden="true" />,
      accent: 'warm' as const,
      disabled: !scan,
      onSelect: () => void quick(direct, 'post'),
    }] : preset && suggested
      ? [
          {
            id: 'suggested',
            label: t.topbar.suggestedFor(preset.label),
            hint: `${describeChoice(suggested)} · ${preset.width} × ${preset.height}`,
            feature: exportFormats.get(suggested.formatId)?.label ?? suggested.formatId,
            icon: <Download size={16} aria-hidden="true" />,
            onSelect: () => void quick(suggested),
          },
        ]
      : []),
    ...tile('png'),
    ...tile('jpg'),
    ...tile('webp'),
    ...tile('pdf'),
    ...tile('svg'),
    ...(formats.some((f) => f.controls.video) ? [{ id: 'video', label: t.topbar.videoDownload, hint: t.topbar.videoDownloadHint, tile: true, onSelect: () => editor.openDialog('download', { format: motion?.formatId ?? 'mp4' }) }] : []),
    ...(last && !motion && usable(last.formatId) ? [{ id: 'last', label: t.topbar.lastUsed, hint: describeChoice(last), icon: <History size={16} aria-hidden="true" />, onSelect: () => void quick(last) }] : []),
    { id: 'more', label: t.topbar.moreDownloadOptions, icon: <SlidersHorizontal size={16} aria-hidden="true" />, shortcut: commands.get('file.download')?.shortcut, onSelect: () => editor.openDialog('download', ANDROID_BUILD ? { preferMotion: true } : undefined) },
    ...(!ANDROID_BUILD ? [{ id: 'copy', label: t.topbar.copyImage, icon: <Copy size={16} aria-hidden="true" />, onSelect: copy }] : []),
    ...fileExports,
    { id: 's-present', separator: true },
    { id: 'h-present', label: t.topbar.presentHeading, heading: true },
    { id: 'present', label: t.topbar.presentFull, icon: <Presentation size={16} aria-hidden="true" />, onSelect: onPresent },
    ...(!ANDROID_BUILD && presentNotes ? [{ id: 'present-notes', label: presentNotes.label, icon: presentNotes.icon, onSelect: () => void presentNotes.run(editor) }] : []),
  ]
  const label = busy ? t.dialog.downloadWorking : canShare ? t.topbar.share : t.dialog.downloadButton
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={`${ed.btn} ${ed.primary} ${styles.share}`}
        aria-haspopup="menu"
        aria-label={label}
        aria-expanded={open}
        disabled={busy}
        data-testid="ed-share"
        onPointerEnter={() => {
          preloadDialog('download')
          if (canShare) preloadDialog('share')
        }}
        onFocus={() => preloadDialog('download')}
        onClick={() => setOpen((o) => !o)}
      >
        {canShare ? <Share2 size={15} aria-hidden="true" /> : I.download}
        <span className={styles.btnLabel}>{label}</span>
        <ChevronDown size={14} aria-hidden="true" className={styles.chevron} />
      </button>
      {open ? <Menu label={label} items={items} anchorRef={anchor} onClose={() => setOpen(false)} className={styles.shareMenu} /> : null}
      {overlay ? <QuickExportOverlay state={overlay} onClose={closeQuick} onRetry={'retry' in overlay ? () => {
        changeQuality('default')
        const still = quickStillChoice(editor, suggestionForCurrentCanvas(), 'default')
        void quick(still, overlay.retry, 'default')
      } : undefined} /> : null}
    </>
  )

  function suggestionForCurrentCanvas(): ExportChoice | undefined {
    const current = designPreset(editor)
    return current ? suggestionFor(editor, current) : undefined
  }
}

function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return width
}

/**
 * The bar: the design's menus, history and save state on the left, its title in the middle, and the people,
 * comments and the one Share menu on the right. The tools that add to the design live in the rail (ToolRail).
 */
export function TopBar({ start, end, onTitle, onPresent }: TopBarProps) {
  const editor = useEditor()
  const history = useEditorState((s) => s.history)
  const selection = useEditorState((s) => s.selection)
  const readOnly = useEditorState((s) => s.readOnly)
  const mode = useEditorState((s) => s.mode)
  const ui = useEditorState((s) => s.ui)
  const notesOpen = useNotesOpen()
  const timelineOpen = useTimelineView().open
  const highContrast = useContrast().effective === 'more'
  const dark = useAndroidDarkMode()
  const guideCount = useEditorState((s) => s.doc.pages.find((p) => p.id === s.activePageId)?.guides?.length ?? 0)
  // Re-read when the server's size presets arrive: they say which sizes have a safe zone.
  useSizePresets()
  const hasSafeZone = useEditorState((s) => {
    const size = getPageSize(s.doc, s.activePageId)
    return editor.safeZoneFor(size.width, size.height) !== null
  })
  const visible = useVisiblePanels()
  const { openId, toggle } = useOpenTool()
  const barRef = useRef<HTMLElement>(null)
  const barWidth = useWidth(barRef)
  const narrow = ANDROID_BUILD || (barWidth > 0 && barWidth < NARROW_BAR)
  const compact = ANDROID_BUILD && barWidth > 0 && barWidth < 370

  const endTools = visible.filter((p) => p.slot === 'end' && (!readOnly || p.readOnly))

  const cmd = (id: string, label?: string): MenuItem => {
    const c = commands.get(id)
    return {
      id,
      label: label ?? c?.label ?? id,
      shortcut: c?.shortcut,
      icon: c?.icon,
      disabled: c ? !isCommandEnabled(c, { editor, state: editor.state }) : true,
      onSelect: () => c && void c.run(editor),
    }
  }
  const fileDownloads: MenuItem[] = ANDROID_BUILD ? [] : [cmd('file.download'), cmd('file.notesMarkdown'), cmd('file.notesText')]
  const fileItems: MenuItem[] = readOnly
    ? fileDownloads
    : [
        cmd('file.rename'),
        cmd('file.resize'),
        ...(!ANDROID_BUILD ? [cmd('file.bulkCreate'), cmd('file.history')] : []),
        cmd('file.save'),
        { id: 'f1', separator: true },
        cmd('page.add', t.menu.newPage),
        ...(!ANDROID_BUILD ? [
          { id: 'f2', separator: true },
          ...fileDownloads,
          ...(mode === 'guest' ? [cmd('file.exportProject')] : []),
        ] : []),
        { id: 'f3', separator: true },
        cmd('file.reset'),
      ]
  const editItems: MenuItem[] = [
    cmd('edit.undo'),
    cmd('edit.redo'),
    { id: 'edit-history-sep', separator: true },
    ...contextMenuItems(editor, selection, false),
    ...(selection.ids.length > 0 ? [{ id: 'edit-selection-sep', separator: true }, cmd('edit.selectAll'), cmd('edit.deselect')] : []),
  ]
  const viewItems: MenuItem[] = [
    ...(readOnly
      ? []
      : [
          { id: 'rulers', label: t.menu.rulers, checked: ui.rulers, onSelect: () => editor.patchUi({ rulers: !ui.rulers }) },
          { id: 'grid', label: t.menu.grid, checked: ui.grid, onSelect: () => editor.patchUi({ grid: !ui.grid }) },
          { id: 'guides', label: t.menu.guides, checked: ui.guides, onSelect: () => editor.patchUi({ guides: !ui.guides }) },
          { id: 'snap', label: t.menu.snapping, checked: ui.snapping, onSelect: () => editor.patchUi({ snapping: !ui.snapping }) },
          { id: 'bleed', label: t.menu.bleed, checked: ui.bleed, onSelect: () => editor.patchUi({ bleed: !ui.bleed }) },
          ...(hasSafeZone ? [{ id: 'safe-zone', label: t.menu.safeZone, checked: ui.safeZone, onSelect: () => editor.patchUi({ safeZone: !ui.safeZone }) }] : []),
          ...(guideCount > 0 ? [{ id: 'clear-guides', label: t.design.clearGuides(guideCount), onSelect: () => editor.pages.setGuides(editor.state.activePageId, []) }] : []),
          { id: 'v1', separator: true },
        ]),
    { ...cmd('view.notes'), checked: notesOpen },
    { ...cmd('view.timeline'), checked: timelineOpen },
    cmd('view.playPage'),
    { ...cmd('view.highContrast'), checked: highContrast },
    ...(ANDROID_BUILD ? [
      { ...cmd('tool.hand'), checked: ui.tool === 'hand' },
      { ...cmd('tool.select'), checked: ui.tool === 'select' },
      { id: 'dark-mode', label: msg('Dark mode'), icon: <Moon size={16} aria-hidden="true" />, checked: dark, onSelect: () => { touchFeedback(); toggleAndroidTheme() } },
    ] : [{ id: 'v2', separator: true }, cmd('file.shortcuts')]),
  ]
  /** Phone widths: one menu with a heading per group, and Comments joins it so the bar keeps room for the title. */
  const combinedItems: MenuItem[] = [
    ...endTools.map((p) => ({ id: `tool-${p.id}`, label: p.label, icon: p.icon, checked: openId === p.id || undefined, onSelect: () => toggle(p.id) })),
    ...(endTools.length > 0 ? [{ id: 'c0', separator: true }] : []),
    { id: 'h-file', label: t.topbar.file, heading: true },
    ...fileItems,
    { id: 'c1', separator: true },
    ...(!readOnly ? [{ id: 'h-edit', label: t.topbar.edit, heading: true }, ...editItems, { id: 'c-edit', separator: true }] : []),
    { id: 'h-view', label: t.topbar.view, heading: true },
    ...viewItems,
  ]

  useEffect(() => {
    if (readOnly) editor.patchUi({ panelId: null })
  }, [readOnly, editor])

  return (
    <header ref={barRef} className={styles.bar} data-testid="ed-topbar" data-narrow={narrow || undefined} data-compact={compact || undefined}>
      <div className={styles.left}>
        {start}
        {narrow && !ANDROID_BUILD ? (
          <MenuButton label={t.topbar.menu} items={combinedItems} testId="ed-more" icon={<MenuIcon size={18} aria-hidden="true" />} onOpen={() => preloadDialog('download')} />
        ) : (
          <nav className={styles.menus} aria-label={t.topbar.menus}>
            {fileItems.length ? <MenuButton label={t.topbar.file} items={fileItems} testId="ed-menu-file" icon={ANDROID_BUILD ? <Folder size={19} aria-hidden="true" /> : undefined}
              onOpen={ANDROID_BUILD ? undefined : () => preloadDialog('download')} /> : null}
            {!readOnly ? <MenuButton label={t.topbar.edit} items={editItems} testId="ed-menu-edit" icon={ANDROID_BUILD ? <PencilLine size={19} aria-hidden="true" /> : undefined} /> : null}
            <MenuButton label={t.topbar.view} items={viewItems} testId="ed-menu-view" icon={ANDROID_BUILD ? <Eye size={19} aria-hidden="true" /> : undefined} />
          </nav>
        )}
        {readOnly ? null : (
          <span className={styles.history}>
            <Tooltip label={history.undoLabel ? `${t.topbar.undo} ${history.undoLabel.toLowerCase()}` : t.topbar.undo} shortcut="Mod+Z" disabled={!history.canUndo}>
              <button type="button" className={`${ed.btn} ${ed.iconOnly} ${ed.ghost}`} aria-label={t.topbar.undo} disabled={!history.canUndo} data-testid="ed-undo" onClick={() => void editor.undo()}>
                {I.undo}
              </button>
            </Tooltip>
            <Tooltip label={history.redoLabel ? `${t.topbar.redo} ${history.redoLabel.toLowerCase()}` : t.topbar.redo} shortcut="Mod+Shift+Z" disabled={!history.canRedo}>
              <button type="button" className={`${ed.btn} ${ed.iconOnly} ${ed.ghost}`} aria-label={t.topbar.redo} disabled={!history.canRedo} data-testid="ed-redo" onClick={() => void editor.redo()}>
                {I.redo}
              </button>
            </Tooltip>
          </span>
        )}
        {narrow ? <TitleField onTitle={onTitle} /> : null}
        <SaveStatus />
      </div>

      {narrow ? null : (
        <div className={styles.center}>
          <TitleField onTitle={onTitle} />
        </div>
      )}

      <div className={styles.right}>
        <div className={styles.presence}>
          <PresenceStack />
        </div>
        {!narrow ? endTools.map((p) => <EndTool key={p.id} panel={p} open={openId === p.id} onToggle={() => toggle(p.id)} />) : null}
        {end ? <div className={styles.end}>{end}</div> : null}
        <ShareMenu onPresent={onPresent} />
      </div>
    </header>
  )
}
