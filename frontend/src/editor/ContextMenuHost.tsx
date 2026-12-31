import { Bookmark, Copy, FlipHorizontal2, Lock, LockOpen, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { msg } from '@/i18n/catalog'
import { touchFeedback } from '@/lib/touchFeedback'
import { Menu as ActionMenu, MenuItem, MenuLabel, MenuSeparator } from '@/ui'
import { currentMyTemplatesOwner, saveMyTemplate } from '@/lib/myTemplates'
import { useLocale } from '@/i18n/useLocale'
import { contextMenuItems } from './contextMenuItems'
import { useEditor, useEditorState } from './context'
import { selectionTemplate } from './panels/templateOps'
import { t } from './strings'
import { Menu } from './ui/Menu'

/** Right-click menu built from the command registry. */
export function ContextMenuHost() {
  useLocale()
  const editor = useEditor()
  const menu = useEditorState((s) => s.ui.contextMenu)
  const [pointAnchor, setPointAnchor] = useState<HTMLSpanElement | null>(null)
  const selection = useEditorState((s) => s.selection)
  // Built on every render (not memoized), so the labels follow a language change.
  const items = menu ? contextMenuItems(editor, selection) : []

  // From the page, not `selection.objects`: in a multi-selection those are placed relative to its centre.
  const selected = menu && selection.pageId ? (editor.getPage(selection.pageId)?.objects.filter((object) => selection.ids.includes(object.id)) ?? []) : []

  function saveSelectionAsTemplate(): void {
    const box = editor.activeView()?.canvas.getActiveObject()?.getBoundingRect()
    if (!box || selected.length === 0) return
    const templateDocument = selectionTemplate(selected, box)
    const title = `${editor.state.title?.trim() || t.untitled} (${t.templates.selection})`
    const result = saveMyTemplate(currentMyTemplatesOwner(), { title, document: templateDocument })
    if (result.ok) editor.toast(t.templates.savedSelection, 'success')
    else if (result.reason === 'too-large') editor.toast(t.templates.selectionTooLarge, 'error')
    else editor.toast(t.templates.saveFailed, 'error')
  }

  if (menu && selected.length > 0) {
    items.push({ id: 'my-template-sep', separator: true })
    items.push({ id: 'my-template.save', label: t.templates.saveSelection, icon: <Bookmark size={16} />, onSelect: saveSelectionAsTemplate })
  }

  if (!menu) return null
  if (menu.quickImage) {
    const close = (): void => editor.patchUi({ contextMenu: null })
    const run = (action: () => void | Promise<void>) => () => { touchFeedback(); void action() }
    return (
      <>
        <span ref={setPointAnchor} aria-hidden="true" style={{ position: 'fixed', left: menu.x, top: menu.y, pointerEvents: 'none' }} />
        {pointAnchor ? <ActionMenu compact open anchor={pointAnchor} placement="top-start" label={msg('Image actions')} onOpenChange={close}>
          <MenuLabel>{msg('Image actions')}</MenuLabel>
          <MenuItem icon={<Copy size={16} />} disabled={selection.locked} onSelect={run(() => editor.arrange.duplicate())}>{msg('Duplicate')}</MenuItem>
          <MenuItem icon={selection.locked ? <LockOpen size={16} /> : <Lock size={16} />} onSelect={run(() => editor.arrange.toggleLock())}>{selection.locked ? msg('Unlock') : msg('Lock')}</MenuItem>
          <MenuItem icon={<FlipHorizontal2 size={16} />} disabled={selection.locked} onSelect={run(() => editor.arrange.flip('horizontal'))}>{msg('Mirror')}</MenuItem>
          <MenuItem icon={<RotateCw size={16} />} disabled={selection.locked} onSelect={run(() => editor.arrange.rotateBy(90))}>{msg('Rotate 90°')}</MenuItem>
          <MenuSeparator />
          <MenuItem icon={<Trash2 size={16} />} disabled={selection.locked} danger onSelect={run(() => editor.arrange.delete())}>{msg('Delete')}</MenuItem>
        </ActionMenu> : null}
      </>
    )
  }
  return <Menu label={t.context.copy} items={items} at={{ x: menu.x, y: menu.y }} onClose={() => editor.patchUi({ contextMenu: null })} />
}
