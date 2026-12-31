import type { CSSProperties } from 'react'
import bunnyMark from '@/assets/bunny-mark.webp'
import androidMark from '@/assets/bunny-android-onesie.webp'
import { ANDROID_BUILD, APP_NAME } from '@/lib/android'
import { cx } from '@/lib/cx'
import styles from './Logo.module.css'

export interface LogoProps {
  variant?: 'full' | 'mark' | 'word'
  height?: number
  className?: string
  title?: string
}

/** The Doory mark: the bunny sticker, plus the italic wordmark. */
export function Logo({ variant = 'full', height = 28, className, title = APP_NAME }: LogoProps) {
  return (
    <span
      className={cx(styles.logo, className)}
      style={{ '--logo-h': `${height}px` } as CSSProperties}
      role="img"
      aria-label={title}
    >
      {variant !== 'word' ? <img className={styles.mark} src={ANDROID_BUILD ? androidMark : bunnyMark} alt="" width={height} height={height} draggable={false} /> : null}
      {variant !== 'mark' ? (
        <span className={styles.word} aria-hidden="true">
          {APP_NAME}
        </span>
      ) : null}
    </span>
  )
}
