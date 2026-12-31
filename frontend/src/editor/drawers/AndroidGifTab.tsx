import { ChevronLeft, ExternalLink, Search, Settings2, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { msg } from '@/i18n/catalog'
import { EDITOR_BACK } from '@/lib/androidBack'
import { openExternalLink } from '@/lib/androidSave'
import { touchFeedback } from '@/lib/touchFeedback'
import { useOnline } from '@/lib/useOnline'
import type { Asset } from '@/types/api'
import { useEditor } from '../context'
import { useAsyncList } from '../hooks/useAsyncList'
import type { PanelProps } from '../panels/registry'
import ed from '../chrome/ed.module.css'
import { GifRequestError, gifSettings, searchKlipy, type GifPreferences, type GifResults } from './klipy'
import { MediaTile } from './MediaTile'
import { loadMediaHistory, readMediaHistory, toggleMediaPin } from './mediaHistory'
import styles from './Drawers.module.css'

type GifEntry = { name: string; url: string; id?: string; preview?: string; pageUrl?: string }

function RecentGifs({ available, add, busy }: { available: boolean; add: (gif: GifEntry) => void; busy: boolean }) {
  const editor = useEditor()
  const library = useAsyncList<Asset>((page) => editor.adapter.services.assets.list({ kind: 'image', page }), 'local-gifs')
  const [history, setHistory] = useState(readMediaHistory)
  useEffect(() => {
    let active = true
    void loadMediaHistory().then((next) => { if (active) setHistory(next) }).catch(() => undefined)
    return () => { active = false }
  }, [])
  const local = new Map(library.items.map((asset) => [asset.url, asset]))
  const gifs = history.gifs.filter((gif) => !gif.url.startsWith('idb://') || local.has(gif.url))
    .sort((a, b) => (history.pins[b.url] ?? 0) - (history.pins[a.url] ?? 0) || b.usedAt - a.usedAt)
  const [limit, setLimit] = useState(16)
  return (
    <section aria-label={msg('Recent GIFs')}>
      <h3 className={ed.sectionTitle}>{msg('Recent GIFs')}</h3>
      {library.error ? <p role="alert" className={styles.error}>{msg('Couldn’t load your GIFs.')}</p>
        : library.loading ? <p role="status" className={styles.status}>{msg('Loading GIFs…')}</p>
        : !gifs.length ? <p className={styles.note}>{msg('GIFs you add to designs will appear here.')}</p> : null}
      <div className={styles.gifResults}>
        {gifs.slice(0, limit).map((gif) => <MediaTile key={gif.url} name={gif.name} src={gif.preview ?? gif.url}
          pinned={!!history.pins[gif.url]} onPin={() => setHistory(toggleMediaPin(gif.url))}
          onOpenLink={local.has(gif.url) ? undefined : () => void openExternalLink(gif.pageUrl ?? gif.url).catch(() => {
            editor.toast(msg('Couldn’t open the GIF link.'), 'error')
          })}
          disabled={busy} unavailable={!available && !local.has(gif.url)}
          onAdd={() => add({ ...gif, id: local.get(gif.url)?.id })} />)}
      </div>
      {limit < gifs.length ? <button type="button" className={ed.btn} onClick={() => setLimit(limit + 16)}>{msg('Show more GIFs')}</button> : null}
    </section>
  )
}

function requestMessage(error: unknown): string {
  if (error instanceof GifRequestError) {
    if (error.reason === 'key') return msg('KLIPY rejected this key. Check the app key in your partner dashboard.')
    if (error.reason === 'limit') return msg('KLIPY’s request limit was reached. Try again later.')
  }
  return msg('KLIPY is unavailable. Try again in a moment.')
}

export function AndroidGifTab({ close }: PanelProps) {
  const editor = useEditor()
  const online = useOnline()
  const [preferences, setPreferences] = useState<GifPreferences>()
  const [connected, setConnected] = useState<boolean>()
  const [editing, setEditing] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [term, setTerm] = useState('')
  const [results, setResults] = useState<GifResults>()
  const [busy, setBusy] = useState<'saving' | 'searching' | 'adding' | null>(null)
  const [error, setError] = useState('')
  const [pins, setPins] = useState(() => readMediaHistory().pins)
  const request = useRef<AbortController | null>(null)
  const searchButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!expanded) return
    const root = document.querySelector('[data-editor-root]')
    const collapse = (): void => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      request.current?.abort('close')
      setExpanded(false)
      setEditing(false)
      setDraft('')
      setError('')
      requestAnimationFrame(() => searchButton.current?.focus({ preventScroll: true }))
    }
    const back = (event: Event): void => {
      if (document.querySelector('#image-panel-gifs [data-menu-open]')) return
      event.preventDefault()
      collapse()
    }
    // Android can consume Back to dismiss its keyboard before the activity receives the press.
    const keyboardDismissed = (): void => {
      if (!request.current && document.activeElement?.matches('#image-panel-gifs input')) collapse()
    }
    root?.addEventListener(EDITOR_BACK, back, true)
    window.addEventListener('andoory:keyboard-dismissed', keyboardDismissed)
    return () => {
      root?.removeEventListener(EDITOR_BACK, back, true)
      window.removeEventListener('andoory:keyboard-dismissed', keyboardDismissed)
    }
  }, [expanded])

  useEffect(() => {
    let active = true
    gifSettings.read().then((saved) => {
      if (!active) return
      setPreferences(saved)
      if (saved.needsKey) setError(msg('Enter your KLIPY key again on this device.'))
    }, () => {
      if (!active) return
      setPreferences({ disabled: false })
      setError(msg('Couldn’t read GIF settings.'))
    })
    return () => {
      active = false
      request.current?.abort()
    }
  }, [])

  useEffect(() => {
    let active = true
    const check = async () => {
      const status = await gifSettings.connection().catch(() => ({ online: navigator.onLine }))
      if (!active) return
      setConnected(status.online)
      if (!status.online) request.current?.abort()
    }
    void check()
    window.addEventListener('focus', check)
    window.addEventListener('andoory:gif-connection', check)
    return () => {
      active = false
      window.removeEventListener('focus', check)
      window.removeEventListener('andoory:gif-connection', check)
      request.current?.abort()
    }
  }, [online])

  const offline = !online || connected === false
  const disabled = preferences?.disabled
  const setup = !offline && !disabled && (editing || !preferences?.key)

  const save = async (change: GifPreferences) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy('saving')
    setError('')
    const timer = window.setTimeout(() => controller.abort('timeout'), 12000)
    try {
      const trending = change.key ? await searchKlipy(change.key, '', 1, controller.signal) : undefined
      controller.signal.throwIfAborted()
      await gifSettings.write(change)
      setPreferences({ disabled: change.disabled, key: change.key ?? preferences?.key })
      setResults(trending)
      setEditing(false)
      setDraft('')
      setTerm('')
      setQuery('')
      touchFeedback()
    } catch (reason) {
      if (controller.signal.reason === 'timeout' || (reason instanceof GifRequestError && reason.reason === 'network')) {
        if (!controller.signal.aborted || controller.signal.reason === 'timeout') setConnected(false)
      } else if (!controller.signal.aborted) {
        setError(reason instanceof GifRequestError ? requestMessage(reason) : msg('Couldn’t save GIF settings. Try again.'))
      }
    } finally {
      window.clearTimeout(timer)
      request.current = null
      setBusy(null)
    }
  }

  const search = async (text: string, page = 1) => {
    if (!preferences?.key || request.current || offline || disabled) return
    const value = text.trim()
    const controller = new AbortController()
    request.current = controller
    const timer = window.setTimeout(() => controller.abort('timeout'), 12000)
    setError('')
    setQuery(value)
    setBusy('searching')
    if (page === 1) setResults(undefined)
    try {
      const found = await searchKlipy(preferences.key, value, page, controller.signal)
      controller.signal.throwIfAborted()
      const items = page === 1 ? found.items : [...(results?.items ?? []), ...found.items]
      setResults({ items: [...new Map(items.map((gif) => [gif.url, gif])).values()], next: found.next })
      setTerm(value)
    } catch (reason) {
      if (controller.signal.reason === 'timeout' || (reason instanceof GifRequestError && reason.reason === 'network')) {
        if (!controller.signal.aborted || controller.signal.reason === 'timeout') setConnected(false)
      } else if (!controller.signal.aborted) {
        if (reason instanceof GifRequestError && reason.reason === 'key') setEditing(true)
        setError(requestMessage(reason))
      }
    } finally {
      window.clearTimeout(timer)
      request.current = null
      setBusy(null)
    }
  }

  const add = async (gif: GifEntry) => {
    if (request.current || ((offline || disabled) && !gif.id)) return
    const controller = new AbortController()
    request.current = controller
    setBusy('adding')
    setError('')
    try {
      await editor.insert.placeImage(gif, undefined, editor.state.activePageId, controller.signal)
      touchFeedback()
      close()
    } catch {
      if (!controller.signal.aborted) setError(msg('Couldn’t open this GIF. Try another result.'))
    } finally {
      request.current = null
      setBusy(null)
    }
  }

  if (!preferences || connected === undefined) return <p className={styles.status} role="status">{msg('Loading GIFs…')}</p>
  return (
    <div className={styles.gifPanel}>
      {expanded && !offline && !disabled ? <button type="button" className={`${ed.btn} ${styles.gifToggle}`}
        onClick={() => {
          request.current?.abort('close')
          setExpanded(false)
          setEditing(false)
          setDraft('')
          setError('')
          touchFeedback()
        }}><ChevronLeft size={17} />{msg('Recent GIFs')}</button> : null}
      {offline || disabled ? (
        <div className={styles.gifHeading}>
          {offline ? <span><WifiOff size={15} />{msg('Offline')}</span> : <span>{msg('Online GIFs off')}</span>}
          {offline ? <button type="button" className={ed.btn} disabled={!online} onClick={() => {
            void gifSettings.connection().then((status) => setConnected(status.online), () => setConnected(navigator.onLine))
          }}>{msg('Retry')}</button> : (
            <button type="button" className={ed.btn} disabled={!!busy} onClick={() => { setExpanded(true); void save({ disabled: false }) }}>{msg('Enable online GIFs')}</button>
          )}
        </div>
      ) : !expanded ? (
        <button ref={searchButton} type="button" className={`${ed.btn} ${styles.gifToggle}`} aria-expanded={false}
          onClick={() => {
            touchFeedback()
            setExpanded(true)
            if (preferences.key && !results) void search('')
          }}><Search size={17} />{msg('Search GIFs')}</button>
      ) : setup ? (
        <form className={styles.gifSetup} onSubmit={(event) => {
          event.preventDefault()
          if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
          if (draft.trim()) void save({ disabled: false, key: draft.trim() })
        }}>
          <div className={styles.gifHeading}>
            <label htmlFor="klipy-key">{msg('KLIPY API key')}</label>
            <a href="https://partner.klipy.com/" target="_blank" rel="noreferrer">{msg('Get a key')} <ExternalLink size={14} /></a>
          </div>
          <input id="klipy-key" type="password" autoComplete="off" spellCheck={false} autoCapitalize="none" maxLength={256}
            placeholder={preferences.key ? msg('Enter a replacement key') : msg('Paste your app key')} value={draft}
            onChange={(event) => setDraft(event.target.value)} disabled={!!busy} />
          <p className={styles.note}>{msg('Your key is saved on this device. KLIPY GIFs need internet to reopen.')}</p>
          <button type="submit" className={`${ed.btn} ${ed.primary}`} disabled={!!busy || !draft.trim()}>{busy === 'saving' ? msg('Checking key…') : msg('Save key')}</button>
          <button type="button" className={ed.btn} disabled={!!busy} onClick={() => void save({ disabled: true })}>{msg('Disable online GIFs')}</button>
          {preferences.key ? <div className={styles.gifHeading}>
            <button type="button" className={ed.btn} disabled={!!busy} onClick={() => { setEditing(false); setDraft(''); setError('') }}>{msg('Cancel')}</button>
            <button type="button" className={ed.btn} disabled={!!busy} onClick={() => void save({ disabled: false, key: '' })}>{msg('Remove key')}</button>
          </div> : null}
        </form>
      ) : (
        <>
          <div className={styles.gifHeading}>
            <a href="https://klipy.com/" target="_blank" rel="noreferrer">{msg('Powered by KLIPY')}</a>
            <button type="button" className={ed.btn} disabled={!!busy} onClick={() => { setEditing(true); setError('') }}><Settings2 size={16} />{msg('GIF settings')}</button>
          </div>
          <form className={styles.gifSearch} onSubmit={(event) => {
            event.preventDefault()
            if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
            void search(query)
          }}>
            <input type="search" autoComplete="off" maxLength={100} placeholder={msg('Search GIFs')} aria-label={msg('Search GIFs')} value={query} onChange={(event) => setQuery(event.target.value)} />
            <button type="submit" className={`${ed.btn} ${ed.primary}`} aria-label={msg('Search')} disabled={!!busy}><Search size={17} /></button>
          </form>
          <div className={styles.sources}>
            {['Trending', 'Anime', 'Reactions'].map((label) => <button type="button" key={label} className={styles.source} disabled={!!busy}
              onClick={() => void search(label === 'Trending' ? '' : label)}>{msg(label)}</button>)}
          </div>
          {busy === 'adding' || busy === 'searching' ? <p role="status" className={styles.status}>{busy === 'adding' ? msg('Adding GIF…') : msg('Searching GIFs…')}</p> : null}
          {results && !results.items.length ? <p className={styles.note}>{msg('No GIFs found. Try another search.')}</p> : null}
          {results ? <>
            <div className={styles.gifResults}>{results.items.map((gif) => (
              <MediaTile key={gif.url} name={gif.name} src={gif.preview} disabled={!!busy} onAdd={() => void add(gif)}
                pinned={!!pins[gif.url]} onPin={() => setPins(toggleMediaPin(gif.url, gif).pins)}
                onOpenLink={() => void openExternalLink(gif.pageUrl ?? gif.url).catch(() => setError(msg('Couldn’t open the GIF link.')))} />
            ))}</div>
            {results.next ? <button type="button" className={ed.btn} disabled={!!busy} onClick={() => void search(term, results.next)}>{msg('Load more')}</button> : null}
          </> : null}
        </>
      )}
      {error && !offline ? <p role="alert" className={styles.error}>{error}</p> : null}
      {offline || disabled || !expanded || setup ? <RecentGifs available={!offline && !disabled} add={(gif) => void add(gif)} busy={!!busy} /> : null}
    </div>
  )
}
