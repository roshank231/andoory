import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { CustomSizeForm } from '@/features/create/CustomSizeForm'
import { createUrl } from '@/features/presets'
import { msg } from '@/i18n/catalog'
import styles from './AndroidHomePage.module.css'

export default function AndroidCustomSizePage() {
  const navigate = useNavigate()
  return (
    <main id="main" className={styles.home} tabIndex={-1}>
      <section className={styles.create} aria-labelledby="custom-size-heading">
        <Link className={styles.custom} to="/">
          <ArrowLeft size={19} aria-hidden="true" /> {msg('My designs')}
        </Link>
        <h1 id="custom-size-heading">{msg('Custom size')}</h1>
        <CustomSizeForm onSubmit={(size) => {
          navigate(createUrl(size), { replace: true })
        }} />
      </section>
    </main>
  )
}
