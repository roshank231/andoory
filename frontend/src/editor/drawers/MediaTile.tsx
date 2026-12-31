import { ImageOff, Pin, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { msg } from '@/i18n/catalog'
import { touchFeedback } from '@/lib/touchFeedback'
import { useResolvedSrc } from '../hooks/useResolvedSrc'
import styles from './Drawers.module.css'

export function MediaTile({ name, src, onAdd, onPin, pinned, unavailable, disabled, upload }: {
  name: string
  src?: string
  onAdd(): void
  onPin?(): void
  pinned?: boolean
  unavailable?: boolean
  disabled?: boolean
  upload?: boolean
}) {
  const url = useResolvedSrc(unavailable ? undefined : src)
  const [contain, setContain] = useState(false)
  const [failed, setFailed] = useState<string>()
  return (
    <div className={styles.mediaTile}>
      <button type="button" className={styles.mediaAdd} aria-label={upload ? name : msg('Add {name}', { name })}
        data-testid={upload ? 'uploaded-thumb' : undefined} disabled={unavailable || disabled} onClick={onAdd}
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
      {onPin ? <button type="button" className={styles.mediaPin} aria-label={msg('Pin {name}', { name })}
        aria-pressed={!!pinned} onClick={() => { touchFeedback(); onPin() }}>
        <span><Pin size={15} fill={pinned ? 'currentColor' : 'none'} aria-hidden="true" /></span>
      </button> : null}
    </div>
  )
}
