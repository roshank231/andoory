import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { createUrl, describeSize } from '@/features/presets'
import { msg } from '@/i18n/catalog'
import { getSizePresets } from '@/lib/sizePresets'
import { PresetShape } from '@/lib/sizePresets/PresetShape'
import { Select } from '@/ui'
import styles from './AndroidHomePage.module.css'

export default function AndroidSocialSizesPage() {
  const platforms = getSizePresets().groups.find((group) => group.slug === 'social')?.children ?? []
  const [selected, setSelected] = useState(platforms[0]?.slug ?? '')
  const platform = platforms.find((group) => group.slug === selected)

  return (
    <main id="main" className={styles.home} tabIndex={-1}>
      <section className={styles.create} aria-labelledby="social-sizes-heading">
        <Link className={styles.custom} to="/">
          <ArrowLeft size={19} aria-hidden="true" /> {msg('My designs')}
        </Link>
        <h1 id="social-sizes-heading">{msg('Social media sizes')}</h1>
        <Select
          label={msg('Platform')}
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
          options={platforms.map(({ slug, label }) => ({ value: slug, label }))}
        />
        <ul className={styles.formats} aria-label={platform?.label}>
          {platform?.presets.map((preset) => (
            <li key={preset.id}>
              <Link className={styles.format} to={createUrl({ presetId: preset.id })}>
                <span className={styles.formatShape} aria-hidden="true"><PresetShape preset={preset} size={32} /></span>
                <span><strong>{preset.label}</strong><small>{describeSize(preset)}</small></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
