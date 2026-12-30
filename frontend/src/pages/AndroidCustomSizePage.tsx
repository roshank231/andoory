import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { CustomSizeForm } from '@/features/create/CustomSizeForm'
import { createUrl } from '@/features/presets'
import { msg } from '@/i18n/catalog'
import { touchFeedback } from '@/lib/touchFeedback'
import styles from './AndroidHomePage.module.css'

export function AndroidCustomDesignForm() {
  const navigate = useNavigate()
  return <CustomSizeForm suggestions={[
    { label: msg('Square'), width: 1080, height: 1080 },
    { label: msg('Story'), width: 1080, height: 1920 },
    { label: msg('Landscape'), width: 1920, height: 1080 },
  ]} onSubmit={(size) => {
    touchFeedback()
    navigate(createUrl(size))
  }} />
}

export default function AndroidCustomSizePage() {
  return (
    <main id="main" className={styles.home} tabIndex={-1}>
      <section className={styles.create} aria-labelledby="custom-size-heading">
        <Link className={styles.custom} to="/">
          <ArrowLeft size={19} aria-hidden="true" /> {msg('My designs')}
        </Link>
        <h1 id="custom-size-heading">{msg('Custom size')}</h1>
        <AndroidCustomDesignForm />
      </section>
    </main>
  )
}
