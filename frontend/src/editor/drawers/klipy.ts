import { registerPlugin } from '@capacitor/core'
import { safeGetItem, safeSetItem } from '@/lib/storage'
import { uuid } from '@/lib/uuid'
import { MAX_UPLOAD_BYTES } from '../engine/assets'

export interface GifPreferences {
  disabled: boolean
  key?: string
  needsKey?: boolean
}

export const gifSettings = registerPlugin<{
  read(): Promise<GifPreferences>
  write(options: GifPreferences): Promise<void>
  connection(): Promise<{ online: boolean }>
}>('GifSettings')

interface FileInfo {
  url?: string
  size?: number
}

interface Item {
  slug?: string
  type?: string
  title?: string
  url?: string
  username?: string
  source?: string
  user?: { username?: string }
  file?: Record<string, { gif?: FileInfo }>
}

export interface KlipyGif {
  url: string
  preview: string
  name: string
  pageUrl?: string
  credit: string
}

export interface GifResults {
  items: KlipyGif[]
  next?: number
}

function gifUrl(info?: FileInfo): string | undefined {
  if (!info?.url || (info.size ?? 0) > MAX_UPLOAD_BYTES) return
  try {
    const url = new URL(info.url)
    if (url.protocol === 'https:' && url.hostname.endsWith('.klipy.com') && !url.username && !url.password
      && !url.port && /\.gif$/i.test(url.pathname)) return url.href
  } catch {
    return
  }
}

function toGif(item: Item): KlipyGif[] {
  if (item.type && item.type !== 'gif') return []
  const files = ['hd', 'md', 'sm', 'xs'].map((size) => gifUrl(item.file?.[size]?.gif))
  const url = files.find(Boolean)
  if (!url) return []
  const preview = files[2] ?? files[3] ?? files[1] ?? url
  const name = item.title || item.slug || 'GIF'
  const credit = item.user?.username || item.username || item.source
  const pageUrl = item.url && /^https:\/\/(?:www\.)?klipy\.com\//i.test(item.url) ? item.url : undefined
  return [{ name, url, preview, pageUrl, credit: typeof credit === 'string' ? credit : '' }]
}

function customerId(): string {
  const storageKey = 'andoory.klipy.customer'
  const saved = safeGetItem(storageKey)
  if (saved) return saved
  const id = uuid()
  safeSetItem(storageKey, id)
  return id
}

export class GifRequestError extends Error {
  constructor(readonly reason: 'key' | 'limit' | 'network' | 'service') {
    super(reason)
  }
}

/** Only the API request carries the key. Project files reference the public CDN URL. */
export async function searchKlipy(key: string, query: string, page: number, signal: AbortSignal): Promise<GifResults> {
  if (!key || /[\s/?#\\]/.test(key) || key === '.' || key === '..') throw new GifRequestError('key')
  const endpoint = query ? 'search' : 'trending'
  const { language, region } = new Intl.Locale(navigator.language).maximize()
  const locale = language.length === 2 && region?.length === 2 ? `${language}_${region}` : 'en_US'
  const url = new URL(`https://api.klipy.com/api/v1/${encodeURIComponent(key)}/gifs/${endpoint}`)
  url.search = new URLSearchParams({
    page: String(page), per_page: '16', customer_id: customerId(), format_filter: 'gif',
    locale, ...(query ? { q: query } : {}),
  }).toString()
  let response: Response
  try {
    response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error', signal })
  } catch {
    throw new GifRequestError('network')
  }
  // KLIPY returns HTTP 404 for an unrecognized app key.
  if ([401, 403, 404].includes(response.status)) throw new GifRequestError('key')
  if (response.status === 429) throw new GifRequestError('limit')
  if (!response.ok) throw new GifRequestError('service')
  const body = await response.json() as { result: boolean; data?: { data?: Item[]; has_next?: boolean } }
  if (!body.result || !Array.isArray(body.data?.data)) throw new GifRequestError('service')
  return { items: body.data.data.flatMap(toGif), next: body.data.has_next ? page + 1 : undefined }
}
