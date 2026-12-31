import { localRepository } from '@/lib/local'
import { safeGetItem, safeSetItem } from '@/lib/storage'
import { gifSources } from '../engine/export/video/gifSource'

type GifReference = { url: string; name: string; preview?: string; pageUrl?: string }
type UsedGif = GifReference & { usedAt: number }
type MediaHistory = { seeded?: boolean; pins: Record<string, number>; gifs: UsedGif[] }
const STORAGE_KEY = 'andoory.media-history'
const empty = (): MediaHistory => ({ pins: {}, gifs: [] })

export function readMediaHistory(): MediaHistory {
  try {
    const value = JSON.parse(safeGetItem(STORAGE_KEY) ?? 'null') as MediaHistory | null
    return value && Array.isArray(value.gifs) && value.pins ? value : empty()
  } catch {
    return empty()
  }
}

function save(history: MediaHistory): void {
  const sorted = history.gifs.sort((a, b) => b.usedAt - a.usedAt)
  const pins = sorted.filter((gif) => history.pins[gif.url])
  const recent = sorted.filter((gif) => !history.pins[gif.url]).slice(0, 120)
  safeSetItem(STORAGE_KEY, JSON.stringify({ ...history, gifs: [...pins, ...recent] }))
}

export function toggleMediaPin(url: string, ref?: GifReference): MediaHistory {
  const history = readMediaHistory()
  if (history.pins[url]) delete history.pins[url]
  else {
    history.pins[url] = Date.now()
    if (ref && !history.gifs.some((gif) => gif.url === url)) history.gifs.push({ ...ref, usedAt: 0 })
  }
  history.gifs = history.gifs.filter((gif) => gif.usedAt || history.pins[gif.url])
  save(history)
  return history
}

function isKlipyGif(source: string): boolean {
  return /^https:\/\/[a-z\d.-]+\.klipy\.com\/[^?#]+\.gif(?:[?#]|$)/i.test(source)
}

export async function recordGifUse(ref: GifReference): Promise<void> {
  if (!isKlipyGif(ref.url)) {
    if (!ref.url.startsWith('idb://')) return
    const asset = await localRepository.getAsset(ref.url.slice(6))
    if (!asset || (asset.mime !== 'image/gif' && !/\.gif$/i.test(asset.name))) return
  }
  const history = readMediaHistory()
  const existing = history.gifs.find((gif) => gif.url === ref.url)
  history.gifs = history.gifs.filter((gif) => gif.url !== ref.url)
  history.gifs.push({ url: ref.url, name: ref.name, preview: ref.preview ?? existing?.preview, pageUrl: ref.pageUrl ?? existing?.pageUrl, usedAt: Date.now() })
  save(history)
}

/** Estimate past use from the edit dates available on existing designs. Only store links and local asset IDs. */
export async function loadMediaHistory(): Promise<MediaHistory> {
  if (readMediaHistory().seeded) return readMediaHistory()
  const [assets, designs] = await Promise.all([localRepository.listAssets(), localRepository.listMediaHistorySources()])
  const local = new Map(assets.filter((asset) => asset.mime === 'image/gif' || /\.gif$/i.test(asset.name))
    .map((asset) => [`idb://${asset.id}`, asset.name]))
  const history = readMediaHistory()
  const gifs = new Map(history.gifs.map((gif) => [gif.url, gif]))
  for (const design of designs.sort((a, b) => b.updatedAt - a.updatedAt)) {
    for (const url of design.document.pages.flatMap(gifSources)) {
      const name = local.get(url) ?? (isKlipyGif(url) ? 'KLIPY GIF' : undefined)
      if (name && !gifs.has(url)) gifs.set(url, { url, name, usedAt: design.updatedAt })
    }
  }
  const updated = { ...history, seeded: true, gifs: [...gifs.values()] }
  save(updated)
  return updated
}
