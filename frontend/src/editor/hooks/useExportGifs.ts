import { useEffect, useState } from 'react'
import type { DoryDocument } from '@/types/document'
import type { EditorEngine } from '../engine/editor'
import { loadGifAssets, type GifAssets } from '../engine/export/video/gifSource'

export function useExportGifs(editor: EditorEngine, doc: DoryDocument, enabled: boolean) {
  const [scan, setScan] = useState<{ doc: DoryDocument; gifs?: GifAssets } | null>(null)
  useEffect(() => {
    if (!enabled || scan?.doc === doc) return
    const controller = new AbortController()
    void loadGifAssets(doc.pages, editor.loadContext, controller.signal).then(
      (gifs) => { if (!controller.signal.aborted) setScan({ doc, gifs }) },
      () => { if (!controller.signal.aborted) setScan({ doc }) },
    )
    return () => controller.abort()
  }, [doc, editor, enabled, scan?.doc])
  return scan?.doc === doc ? scan : null
}
