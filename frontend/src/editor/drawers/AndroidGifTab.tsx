import { ExternalLink, Search, Settings2, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { msg } from '@/i18n/catalog'
import { touchFeedback } from '@/lib/touchFeedback'
import { useOnline } from '@/lib/useOnline'
import type { Asset } from '@/types/api'
import { useEditor } from '../context'
import { useAsyncList } from '../hooks/useAsyncList'
import { useResolvedSrc } from '../hooks/useResolvedSrc'
import type { PanelProps } from '../panels/registry'
import ed from '../chrome/ed.module.css'
import { GifRequestError, gifSettings, searchKlipy, type GifPreferences, type GifResults, type KlipyGif } from './klipy'
import styles from './Drawers.module.css'

function LocalTile({ asset, close }: { asset: Asset; close: () => void }) {
  const editor = useEditor()
  const url = useResolvedSrc(asset.url)
  return (
    <button type="button" className={styles.gifTile} aria-label={msg('Add {name}', { name: asset.name })} onClick={() => {
      touchFeedback()
      const { id, name, width, height, url } = asset
      void editor.insert.imageFromAsset({ id, name, width, height, url, kind: 'image', thumbUrl: url })
      close()
    }}>
      {url ? <img src={url} alt="" loading="lazy" /> : null}
      <span>{asset.name}</span>
    </button>
  )
}

function RecentGifs({ close }: { close: () => void }) {
  const editor = useEditor()
  const library = useAsyncList<Asset>((page) => editor.adapter.services.assets.list({ kind: 'image', page }), 'local-gifs')
  const gifs = library.items.filter((asset) => asset.mime === 'image/gif' || /\.gif$/i.test(asset.name))
  const [limit, setLimit] = useState(16)
  return (
    <section aria-label={msg('Recent GIFs')}>
      <h3 className={ed.sectionTitle}>{msg('Recent GIFs')}</h3>
      {library.error ? <p role="alert" className={styles.error}>{msg('Couldn’t load your GIFs.')}</p>
        : library.loading ? <p role="status" className={styles.status}>{msg('Loading GIFs…')}</p>
        : !gifs.length ? <p className={styles.note}>{msg('Add a GIF in Uploads to see it here.')}</p> : null}
      <div className={styles.gifResults}>
        {gifs.slice(0, limit).map((asset) => <LocalTile key={asset.id} asset={asset} close={close} />)}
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
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [term, setTerm] = useState('')
  const [results, setResults] = useState<GifResults>()
  const [busy, setBusy] = useState<'saving' | 'searching' | 'adding' | null>(null)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)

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
        setConnected(false)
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
        setConnected(false)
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

  const add = async (gif: KlipyGif) => {
    if (request.current || offline || disabled) return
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
      {offline || disabled ? (
        <div className={styles.gifHeading}>
          {offline ? <span><WifiOff size={15} />{msg('Offline')}</span> : <span>{msg('Online GIFs off')}</span>}
          {offline ? <button type="button" className={ed.btn} disabled={!online} onClick={() => {
            void gifSettings.connection().then((status) => setConnected(status.online), () => setConnected(navigator.onLine))
          }}>{msg('Retry')}</button> : (
            <button type="button" className={ed.btn} disabled={!!busy} onClick={() => void save({ disabled: false })}>{msg('Enable online GIFs')}</button>
          )}
        </div>
      ) : setup ? (
        <form className={styles.gifSetup} onSubmit={(event) => {
          event.preventDefault()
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
          <form className={styles.gifSearch} onSubmit={(event) => { event.preventDefault(); void search(query) }}>
            <input type="search" autoComplete="off" maxLength={100} placeholder={msg('Search GIFs')} aria-label={msg('Search GIFs')} value={query} onChange={(event) => setQuery(event.target.value)} />
            <button type="submit" className={`${ed.btn} ${ed.primary}`} aria-label={msg('Search')} disabled={!!busy}><Search size={17} /></button>
          </form>
          <div className={styles.sources}>
            {['Trending', 'Anime', 'Reactions'].map((label) => <button type="button" key={label} className={styles.source} disabled={!!busy}
              onClick={() => void search(label === 'Trending' ? '' : label)}>{msg(label)}</button>)}
            {results ? <button type="button" className={styles.source} disabled={!!busy} onClick={() => { setResults(undefined); setQuery(''); setError('') }}>{msg('Recent GIFs')}</button> : null}
          </div>
          {busy === 'adding' || busy === 'searching' ? <p role="status" className={styles.status}>{busy === 'adding' ? msg('Adding GIF…') : msg('Searching GIFs…')}</p> : null}
          {results && !results.items.length ? <p className={styles.note}>{msg('No GIFs found. Try another search.')}</p> : null}
          {results ? <>
            <div className={styles.gifResults}>{results.items.map((gif) => (
              <button key={gif.url} type="button" className={styles.gifTile} aria-label={msg('Add {name}', { name: gif.name })} disabled={!!busy} onClick={() => void add(gif)}>
                <img src={gif.preview} alt="" loading="lazy" referrerPolicy="no-referrer" />
                <span>{gif.name}</span>
                {gif.credit ? <span>{gif.credit}</span> : null}
              </button>
            ))}</div>
            {results.next ? <button type="button" className={ed.btn} disabled={!!busy} onClick={() => void search(term, results.next)}>{msg('Load more')}</button> : null}
          </> : null}
        </>
      )}
      {error && !offline ? <p role="alert" className={styles.error}>{error}</p> : null}
      {offline || disabled || setup || (!results && !busy) ? <RecentGifs close={close} /> : null}
    </div>
  )
}
