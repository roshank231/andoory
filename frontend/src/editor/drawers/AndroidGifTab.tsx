import { Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { msg } from '@/i18n/catalog'
import { touchFeedback } from '@/lib/touchFeedback'
import { useEditor } from '../context'
import type { PanelProps } from '../panels/registry'
import ed from '../chrome/ed.module.css'
import { type CommonsGif, fetchCommonsGif, searchCommonsGifs } from './commonsGifs'
import styles from './Drawers.module.css'

export function AndroidGifTab({ close }: PanelProps) {
  const editor = useEditor()
  const [query, setQuery] = useState('')
  const [term, setTerm] = useState('')
  const [gifs, setGifs] = useState<CommonsGif[]>([])
  const [next, setNext] = useState<number>()
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState<string | null>(null)
  const [error, setError] = useState('')
  const searchRequest = useRef<AbortController | null>(null)
  const importRequest = useRef<AbortController | null>(null)
  useEffect(() => () => { searchRequest.current?.abort(); importRequest.current?.abort() }, [])

  const search = async (text: string, offset?: number): Promise<void> => {
    const value = text.trim()
    if (!value) return
    searchRequest.current?.abort()
    const request = new AbortController()
    searchRequest.current = request
    if (offset === undefined) {
      setTerm(value)
      setGifs([])
      setNext(undefined)
    }
    setError('')
    setLoading(true)
    try {
      const result = await searchCommonsGifs(value, request.signal, offset)
      if (request.signal.aborted) return
      setGifs((previous) => [...new Map([...previous, ...result.gifs].map((gif) => [gif.url, gif])).values()])
      setNext(result.next)
    } catch {
      if (!request.signal.aborted) setError(msg('GIF search is unavailable. Try again in a moment.'))
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }

  const add = async (gif: CommonsGif): Promise<void> => {
    if (importRequest.current) return
    const request = new AbortController()
    importRequest.current = request
    const pageId = editor.state.activePageId
    setAdding(gif.url)
    setError('')
    try {
      const file = await fetchCommonsGif(gif, request.signal)
      if (request.signal.aborted) return
      if ((await editor.insert.imageFiles([file], undefined, pageId)).length > 0 && !request.signal.aborted) {
        touchFeedback()
        close()
      }
    } catch {
      if (!request.signal.aborted) setError(msg('Couldn’t add that GIF. Try again.'))
    } finally {
      importRequest.current = null
      if (!request.signal.aborted) setAdding(null)
    }
  }

  return (
    <>
      <form className={styles.gifSearch} onSubmit={(event) => { event.preventDefault(); void search(query) }}>
        <input type="search" autoComplete="off" maxLength={100} placeholder={msg('Search GIFs')} aria-label={msg('Search GIFs')} value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="submit" className={`${ed.btn} ${ed.primary}`} aria-label={msg('Search')} disabled={!query.trim()}><Search size={17} /></button>
      </form>
      <p className={styles.gridHelp}>{msg('Public-domain and CC0 GIFs from Wikimedia Commons.')}</p>
      {gifs.length === 0 && !term ? <div className={styles.sources}>
        {['Anime', 'Reaction', 'Cat', 'Loop'].map((example) => <button type="button" key={example} className={styles.source} onClick={() => { setQuery(example); void search(example) }}>{msg(example)}</button>)}
      </div> : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {loading || adding ? <p className={styles.status} role="status">{adding ? msg('Adding GIF…') : msg('Searching GIFs…')}</p> : null}
      {!error && !loading && term && gifs.length === 0 ? <p className={styles.note}>{next === undefined ? msg('No reusable GIFs found. Try another search.') : msg('No reusable GIFs on this page. Try another search or load more.')}</p> : null}
      {gifs.length ? <div className={styles.gifResults}>{gifs.map((gif) => (
        <div className={styles.gifResult} key={gif.url}>
          <button type="button" className={styles.gifTile} aria-label={msg('Add {name}', { name: gif.name })} disabled={adding !== null} onClick={() => void add(gif)}>
            <img src={gif.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" />
            <span title={gif.name}>{gif.name}</span>
          </button>
          <a href={gif.source} target="_blank" rel="noreferrer">{gif.license}</a>
        </div>
      ))}</div> : null}
      {next !== undefined ? <button type="button" className={ed.btn} disabled={loading} onClick={() => void search(term, next)}>{msg('Load more')}</button> : null}
    </>
  )
}
