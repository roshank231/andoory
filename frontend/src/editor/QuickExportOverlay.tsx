import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Check, X } from 'lucide-react'
import { msg } from '@/i18n/catalog'
import { useBlobUrl } from '@/lib/useBlobUrl'
import { usePortalRoot } from './context'
import type { ExportFile } from './engine/export/registry'
import styles from './TopBar.module.css'

export type QuickExportState = { progress: number | null } | { file: ExportFile }

export function QuickExportOverlay({ state, onClose }: { state: QuickExportState; onClose: () => void }) {
  const root = usePortalRoot()
  const file = 'file' in state ? state.file : null
  const url = useBlobUrl(file && /^(image|video)\//.test(file.blob.type) ? file.blob : null)
  useEffect(() => {
    if (!file) return
    const timer = window.setTimeout(onClose, 5000)
    return () => window.clearTimeout(timer)
  }, [file, onClose])
  if (!root) return null
  return createPortal(
    <div className={styles.quickOverlay} data-testid="ed-quick-export-overlay">
      {url && file?.blob.type.startsWith('video/') ? <video className={styles.quickPreview} src={url} autoPlay loop muted playsInline />
        : url ? <img className={styles.quickPreview} src={url} alt="" />
          : file ? <Check size={20} aria-hidden="true" /> : null}
      <div className={styles.quickInfo}>
        <strong role="status">{file ? msg('Export saved') : msg('Exporting your design')}</strong>
        {file ? <small>{file.filename}</small> : <progress max={1} value={'progress' in state ? state.progress ?? undefined : undefined} aria-label={msg('Export progress')} />}
      </div>
      <button type="button" className={styles.quickDismiss} onClick={onClose} aria-label={file ? msg('Close preview') : msg('Cancel export')}><X size={18} /></button>
    </div>,
    root,
  )
}
