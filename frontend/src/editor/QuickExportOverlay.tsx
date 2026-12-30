import { useState } from 'react'
import { File, FolderOpen } from 'lucide-react'
import { msg } from '@/i18n/catalog'
import { useBlobUrl } from '@/lib/useBlobUrl'
import type { ExportFile } from './engine/export/registry'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import styles from './TopBar.module.css'

export type QuickExportState = { progress: number | null } | { file: ExportFile; openFolder?: () => Promise<void> }

export function QuickExportOverlay({ state, onClose }: { state: QuickExportState; onClose: () => void }) {
  const file = 'file' in state ? state.file : null
  const openFolder = 'file' in state ? state.openFolder : undefined
  const url = useBlobUrl(file && /^(image|video)\//.test(file.blob.type) ? file.blob : null)
  const [opening, setOpening] = useState(false)
  const [folderError, setFolderError] = useState(false)
  const showFolder = async (): Promise<void> => {
    if (!openFolder) return
    setOpening(true)
    setFolderError(false)
    try {
      await openFolder()
    } catch {
      setFolderError(true)
    } finally {
      setOpening(false)
    }
  }
  return (
    <Dialog
      title={file ? msg('Export saved') : msg('Exporting your design')}
      width={440}
      onClose={onClose}
      footer={openFolder ? <Button variant="primary" icon={<FolderOpen size={18} />} disabled={opening} onClick={() => void showFolder()}>{msg('Open folder')}</Button> : undefined}
    >
      <div className={styles.quickContent} data-testid="ed-quick-export-overlay">
        {url && file?.blob.type.startsWith('video/') ? <video className={styles.quickPreview} src={url} autoPlay loop muted playsInline controls aria-label={msg('Export preview')} />
          : url ? <img className={styles.quickPreview} src={url} alt={msg('Export preview')} />
            : file ? <File size={44} aria-hidden="true" /> : null}
        {file ? <p className={styles.quickFilename} role="status">{file.filename}</p>
          : <progress max={1} value={'progress' in state ? state.progress ?? undefined : undefined} aria-label={msg('Export progress')} />}
        {folderError ? <p role="alert">{msg('Couldn’t open the file browser.')}</p> : null}
      </div>
    </Dialog>
  )
}
