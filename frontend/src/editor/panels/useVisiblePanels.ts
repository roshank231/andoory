import { useSyncExternalStore } from 'react'
import { ANDROID_BUILD } from '@/lib/android'
import { useEditor, useEditorStateShallow } from '../context'
import { panels } from './registry'

const hostedPanels = new Set(['templates', 'elements', 'brand', 'videos'])

/** Panels visible for the current editor state (some need an account service or edit rights). */
export function useVisiblePanels() {
  const editor = useEditor()
  const all = useSyncExternalStore(panels.subscribe, panels.getSnapshot)
  return useEditorStateShallow((state) =>
    all.filter((p) => !(ANDROID_BUILD && hostedPanels.has(p.id)) && (!p.requires || p.requires({ editor, state }))),
  )
}
