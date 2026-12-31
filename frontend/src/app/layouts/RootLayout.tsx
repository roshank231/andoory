import { msg } from '@/i18n/catalog'
import { useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { OfflineBanner } from '@/app/OfflineBanner'
import { AuthModalProvider } from '@/features/auth/AuthModalProvider'
import { ANDROID_BUILD } from '@/lib/android'
import { ANDROID_BACK, EDITOR_BACK, minimizeAndroid } from '@/lib/androidBack'
import { scrollToFragment } from '@/lib/navigation'
import styles from './RootLayout.module.css'

/** Skip link, offline banner, the sign-in modal host, and focus/scroll management on route changes. */
export function RootLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const lastPath = useRef(location.pathname)

  useEffect(() => {
    if (!ANDROID_BUILD) return
    const back = (): void => {
      const editor = document.querySelector('[data-editor-root]')
      if (editor && !editor.dispatchEvent(new Event(EDITOR_BACK, { cancelable: true }))) return
      const exitSelection = document.querySelector<HTMLButtonElement>('[data-library-selection] [data-exit-library-selection]')
      if (exitSelection) { exitSelection.click(); return }
      // LocalEditorPage blocks leaving with dirty changes until its IndexedDB save completes.
      if (location.pathname !== '/') void navigate('/', { replace: true })
      else minimizeAndroid()
    }
    window.addEventListener(ANDROID_BACK, back)
    return () => window.removeEventListener(ANDROID_BACK, back)
  }, [location.pathname, navigate])

  useEffect(() => {
    // A link to `/#faq` or `#features` must scroll there; React Router changes the address but leaves the scrolling to us.
    if (location.hash) {
      lastPath.current = location.pathname
      return scrollToFragment(location.hash)
    }
    // Only a real navigation moves focus (StrictMode re-running this effect must not).
    if (lastPath.current === location.pathname) return undefined
    lastPath.current = location.pathname
    window.scrollTo(0, 0)
    const main = document.getElementById('main')
    main?.focus({ preventScroll: true })
    return undefined
  }, [location.pathname, location.hash, location.key])

  return (
    <AuthModalProvider>
      <a href="#main" className={styles.skip}>
        {msg("Skip to content")}</a>
      {ANDROID_BUILD ? null : <OfflineBanner />}
      <Outlet />
    </AuthModalProvider>
  )
}
