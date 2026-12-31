import { ArrowLeft, Moon, Plus, Sun } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import androidOnesie from '@/assets/bunny-android-onesie.webp'
import { LocalDesignsStrip } from '@/features/landing/LocalDesignsStrip'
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
  if (library) return (
    <main id="main" className={styles.home} tabIndex={-1} data-android-home="">
      <header className={styles.header}>
        <Link className={styles.homeBack} to="/" aria-label={msg('Back to Home')}><ArrowLeft size={19} />{msg('Home')}</Link>
      </header>
      <LocalDesignsStrip full />
    </main>
  )
  return (
    <main id="main" className={styles.home} tabIndex={-1} data-android-home="">
      <header className={styles.header}>
        <Logo variant="word" height={36} />
        <div className={styles.headerTools}>
          <IconButton label={msg('Dark mode')} pressed={dark} variant="secondary" size="lg" icon={dark ? <Sun size={20} /> : <Moon size={20} />} onClick={() => { touchFeedback(); toggleAndroidTheme() }} />
          <img className={styles.mascot} src={androidOnesie} alt={msg('Doory wearing an Android mascot onesie')} width={46} height={54} draggable={false} />
        </div>
      </header>
      <div className={styles.create}>
        <SocialSizePicker />
        <Button className={styles.customDesign} leftIcon={<Plus size={19} aria-hidden="true" />} onClick={() => { touchFeedback(); setCustomOpen(true) }}>
          {msg('Custom design')}
        </Button>
      </div>
      <LocalDesignsStrip />
      <LocalDesignsStrip templates />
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
