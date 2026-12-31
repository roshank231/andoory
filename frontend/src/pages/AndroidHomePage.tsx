import { ArrowLeft, Moon, Plus, Settings, Sun } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import androidOnesie from '@/assets/bunny-android-onesie.webp'
import { LocalDesignsStrip, type LibrarySelection } from '@/features/landing/LocalDesignsStrip'
import { msg } from '@/i18n/catalog'
import { toggleAndroidTheme, useAndroidDarkMode } from '@/lib/androidTheme'
import { touchFeedback } from '@/lib/touchFeedback'
import { Button, Dialog, IconButton, Logo } from '@/ui'
import { AndroidCustomDesignForm } from './AndroidCustomSizePage'
import { SocialSizePicker } from './SocialSizePicker'
import styles from './AndroidHomePage.module.css'

export default function AndroidHomePage({ library = false }: { library?: boolean }) {
  const dark = useAndroidDarkMode()
  const [customOpen, setCustomOpen] = useState(false)
  const [selection, setSelection] = useState<LibrarySelection>()
  if (library) return (
    <main id="main" className={styles.home} tabIndex={-1} data-android-home="">
      <header className={styles.header}>
        <Link className={styles.homeBack} to="/" aria-label={msg('Back to Home')}><ArrowLeft size={19} />{msg('Home')}</Link>
      </header>
      <LocalDesignsStrip full selection={selection} onSelection={setSelection} />
    </main>
  )
  return (
    <main id="main" className={styles.home} tabIndex={-1} data-android-home="">
      <header className={styles.header}>
        <div className={styles.brand}>
          <Logo variant="word" height={36} />
          <img className={styles.mascot} src={androidOnesie} alt={msg('Doory wearing an Android mascot onesie')} width={46} height={54} draggable={false} />
        </div>
        <div className={styles.headerTools}>
          <Link className={styles.settingsLink} to="/settings" aria-label={msg('Settings')} onClick={() => touchFeedback()}>
            <Settings size={20} aria-hidden="true" />
          </Link>
          <IconButton label={msg('Dark mode')} pressed={dark} variant="secondary" size="lg" icon={dark ? <Sun size={20} /> : <Moon size={20} />} onClick={() => { touchFeedback(); toggleAndroidTheme() }} />
        </div>
      </header>
      <div className={styles.create}>
        <SocialSizePicker />
        <Button className={styles.customDesign} leftIcon={<Plus size={19} aria-hidden="true" />} onClick={() => { touchFeedback(); setCustomOpen(true) }}>
          {msg('Custom design')}
        </Button>
      </div>
      <LocalDesignsStrip selection={selection} onSelection={setSelection} />
      <LocalDesignsStrip templates selection={selection} onSelection={setSelection} />
      <footer className={styles.credit}>
        {msg('Doory by Siam, creator and maintainer of Doory ·')}{' '}
        <a href="https://github.com/shaongitbd/doory" target="_blank" rel="noreferrer">GitHub</a>
      </footer>
      <Dialog open={customOpen} onClose={() => setCustomOpen(false)} title={msg('Custom design')} size="sm">
        <AndroidCustomDesignForm />
      </Dialog>
    </main>
  )
}
