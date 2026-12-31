import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { createUrl, describeSize } from '@/features/presets'
import { msg } from '@/i18n/catalog'
import { getSizePresets } from '@/lib/sizePresets'
import { PresetShape } from '@/lib/sizePresets/PresetShape'
import { touchFeedback } from '@/lib/touchFeedback'
import { safeGetItem } from '@/lib/storage'
import styles from './AndroidHomePage.module.css'
import { SocialPlatformWheel } from './SocialPlatformWheel'

const INITIAL_SIZES = 3
export const LAST_SOCIAL_PLATFORM = 'andoory.last-social-platform'

export function SocialSizePicker() {
  const platforms = getSizePresets().groups.find((group) => group.slug === 'social')?.children ?? []
  const [selected, setSelected] = useState(() => Math.max(0, platforms.findIndex(({ slug }) => slug === safeGetItem(LAST_SOCIAL_PLATFORM))))
  const [expanded, setExpanded] = useState(false)
  const platform = platforms[selected]
  const presets = platform?.presets ?? []
  const visible = expanded ? presets : presets.slice(0, INITIAL_SIZES)
  const prefix = platform ? `${platform.label} ` : ''

  return (
    <section aria-label={msg('Social media sizes')}>
      <div className={styles.platformPicker}>
        <SocialPlatformWheel platforms={platforms} initialIndex={selected} onSelect={(index) => { setSelected(index); setExpanded(false) }} />
        <h2 className={styles.platformLabel} aria-live="polite">{platform?.label}</h2>
        <ul className={styles.formats} id="social-format-list" aria-label={platform?.label}>
          {visible.map((preset) => (
            <li key={preset.id}>
              <Link className={styles.format} to={createUrl({ presetId: preset.id })} onClick={() => touchFeedback()}>
                <span className={styles.formatShape} aria-hidden="true"><PresetShape preset={preset} size={22} /></span>
                <strong>{prefix && preset.label.startsWith(prefix) ? preset.label.slice(prefix.length) : preset.label}</strong>
                <small>{describeSize(preset)}</small>
                <ChevronRight size={15} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        {presets.length > INITIAL_SIZES ? <button className={styles.allSizes} type="button" aria-expanded={expanded} aria-controls="social-format-list" onClick={() => { touchFeedback(); setExpanded(!expanded) }}>
          {expanded ? msg('Fewer sizes') : msg('All {count} sizes', { count: String(presets.length) })}{' '}
          <ChevronDown size={15} aria-hidden="true" />
        </button> : null}
      </div>
    </section>
  )
}
