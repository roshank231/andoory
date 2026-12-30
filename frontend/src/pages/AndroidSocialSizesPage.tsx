import { ArrowLeft, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { createUrl, describeSize } from '@/features/presets'
import { msg } from '@/i18n/catalog'
import { getSizePresets } from '@/lib/sizePresets'
import { PresetShape } from '@/lib/sizePresets/PresetShape'
import { touchFeedback } from '@/lib/touchFeedback'
import styles from './AndroidHomePage.module.css'
import { SocialPlatformWheel } from './SocialPlatformWheel'

export default function AndroidSocialSizesPage() {
  const platforms = getSizePresets().groups.find((group) => group.slug === 'social')?.children ?? []
  const [selected, setSelected] = useState(0)
  const platform = platforms[selected]

  return (
    <main id="main" className={styles.home} tabIndex={-1}>
      <section className={`${styles.create} ${styles.social}`} aria-labelledby="social-sizes-heading">
        <Link className={styles.custom} to="/">
          <ArrowLeft size={19} aria-hidden="true" /> {msg('My designs')}
        </Link>
        <h1 id="social-sizes-heading">{msg('Social media sizes')}</h1>
        <div className={styles.platformPicker}>
          <SocialPlatformWheel platforms={platforms} onSelect={setSelected} />
          <h2 className={styles.platformLabel} aria-live="polite">{platform?.label}</h2>
        </div>
        <ul className={styles.formats} aria-label={platform?.label}>
          {platform?.presets.map((preset) => (
            <li key={preset.id}>
              <Link className={styles.format} to={createUrl({ presetId: preset.id })} onClick={() => touchFeedback()}>
                <span className={styles.formatShape} aria-hidden="true"><PresetShape preset={preset} size={32} /></span>
                <span><strong>{preset.label}</strong><small>{describeSize(preset)}</small></span>
              </Link>
            </li>
          ))}
        </ul>
        <Link className={`${styles.custom} ${styles.customSocial}`} to="/custom" onClick={() => touchFeedback()}>
          <Plus size={19} aria-hidden="true" /> {msg('Custom size')}
        </Link>
      </section>
    </main>
  )
}
