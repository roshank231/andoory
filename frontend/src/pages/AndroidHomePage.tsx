import { LayoutGrid, Moon, Plus, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LocalDesignsStrip } from '@/features/landing/LocalDesignsStrip'
import { createUrl } from '@/features/presets'
import { msg } from '@/i18n/catalog'
import { toggleAndroidTheme, useAndroidDarkMode } from '@/lib/androidTheme'
import { touchFeedback } from '@/lib/touchFeedback'
import { IconButton, Logo } from '@/ui'
import styles from './AndroidHomePage.module.css'

const sizes = [
  { name: 'Square', width: 1080, height: 1080 },
  { name: 'Story', width: 1080, height: 1920 },
  { name: 'Landscape', width: 1920, height: 1080 },
]

export default function AndroidHomePage() {
  const dark = useAndroidDarkMode()
  return (
    <main id="main" className={styles.home} tabIndex={-1}>
      <header className={styles.header}>
        <div className={styles.headerActions}>
          <Logo height={32} />
          <IconButton label={msg('Dark mode')} pressed={dark} variant="secondary" size="lg" icon={dark ? <Sun size={20} /> : <Moon size={20} />} onClick={() => { touchFeedback(); toggleAndroidTheme() }} />
        </div>
        <p className={styles.credit}>
          {msg('Doory by Siam, creator and maintainer of Doory ·')}{' '}
          <a href="https://github.com/shaongitbd/doory" target="_blank" rel="noreferrer">GitHub</a>
        </p>
      </header>
      <section className={styles.create} aria-labelledby="new-design-heading">
        <h1 id="new-design-heading">{msg('New design')}</h1>
        <div className={styles.sizes}>
          {sizes.map(({ name, width, height }) => (
            <Link className={styles.size} key={name} to={createUrl({ width, height, unit: 'px' })}>
              <span className={styles.preview} aria-hidden="true">
                <span style={{ width: 54 * width / Math.max(width, height), height: 54 * height / Math.max(width, height) }} />
              </span>
              <strong>{msg(name)}</strong>
              <small>{width} × {height}</small>
            </Link>
          ))}
        </div>
        <div className={styles.actions}>
          <Link className={styles.custom} to="/social">
            <LayoutGrid size={19} aria-hidden="true" /> {msg('Social media sizes')}
          </Link>
          <Link className={styles.custom} to="/custom">
            <Plus size={19} aria-hidden="true" /> {msg('Custom size')}
          </Link>
        </div>
      </section>
      <LocalDesignsStrip />
    </main>
  )
}
