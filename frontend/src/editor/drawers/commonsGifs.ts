import { MAX_UPLOAD_BYTES } from '../engine/assets'

const COMMONS = 'https://commons.wikimedia.org'
const MEDIA_HOST = 'upload.wikimedia.org'
const THUMB_HOST = 'thumb.wikimedia.org'
const REUSABLE = new Set(['cc0', 'cc-zero', 'pd', 'pdm', 'public domain'])

interface CommonsImageInfo {
  mime?: string
  size?: number
  url?: string
  thumburl?: string
  descriptionurl?: string
  metadata?: { name: string; value: unknown }[]
  extmetadata?: Record<string, { value?: string }>
}

export interface CommonsGif {
  name: string
  url: string
  thumb: string
  source: string
  license: string
}

function onHost(value: string | undefined, host: string): string | null {
  if (!value) return null
  try {
    const url = new URL(value, COMMONS)
    return url.protocol === 'https:' && url.host === host && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

export async function searchCommonsGifs(query: string, signal: AbortSignal, offset?: number): Promise<{ gifs: CommonsGif[]; next?: number }> {
  const url = new URL('/w/api.php', COMMONS)
  const conditions = 'filemime:"image/gif"'
  url.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'search', gsrnamespace: '6', gsrlimit: '20',
    gsrsearch: `${query.trim().slice(0, 100)} ${conditions}`, prop: 'imageinfo', iiprop: 'url|mime|size|metadata|extmetadata', iiurlwidth: '176',
    iiextmetadatafilter: 'License|LicenseShortName|Restrictions', ...(offset === undefined ? {} : { gsroffset: String(offset) }),
  }).toString()
  const response = await fetch(url, { signal, credentials: 'omit', headers: { 'Api-User-Agent': 'DooryAndroid/0.5 (https://github.com/roshank231/doory-android)' } })
  if (!response.ok) throw new Error('GIF search is unavailable.')
  const result = await response.json() as {
    error?: unknown
    continue?: { gsroffset?: number }
    query?: { pages?: { title: string; index?: number; imageinfo?: CommonsImageInfo[] }[] }
  }
  if (result.error) throw new Error('GIF search is unavailable.')
  const pages = (result.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
  const gifs = pages.flatMap(({ title, imageinfo }) => {
    const info = imageinfo?.[0]
    const license = info?.extmetadata?.License?.value?.toLowerCase()
    const licenseName = info?.extmetadata?.LicenseShortName?.value?.toLowerCase()
    const frameCount = info?.metadata?.find(({ name }) => name === 'frameCount')?.value
    if (info?.mime !== 'image/gif' || !info.size || info.size > MAX_UPLOAD_BYTES || info.extmetadata?.Restrictions?.value) return []
    if (typeof frameCount !== 'number' || frameCount < 2) return []
    if (!REUSABLE.has(license ?? '') && !REUSABLE.has(licenseName ?? '')) return []
    const url = onHost(info.url, MEDIA_HOST)
    const thumb = onHost(info.thumburl, THUMB_HOST) ?? onHost(info.thumburl, MEDIA_HOST) ?? (info.size < 1024 * 1024 ? url : null)
    const source = onHost(info.descriptionurl, new URL(COMMONS).host)
    if (!url || !thumb || !source) return []
    const name = title.replace(/^File:/, '').replace(/\.gif$/i, '').replaceAll('_', ' ')
    return [{ name, url, thumb, source, license: license === 'cc-zero' || license === 'cc0' || licenseName === 'cc0' ? 'CC0' : 'Public domain' }]
  })
  return { gifs, next: result.continue?.gsroffset }
}

export async function fetchCommonsGif(result: CommonsGif, signal: AbortSignal): Promise<File> {
  const response = await fetch(result.url, { signal, credentials: 'omit' })
  if (!response.ok || response.headers.get('Content-Type')?.split(';')[0] !== 'image/gif') throw new Error('Couldn’t load that GIF.')
  if (Number(response.headers.get('Content-Length')) > MAX_UPLOAD_BYTES) {
    await response.body?.cancel()
    throw new Error('That GIF is larger than 25 MB.')
  }
  const blob = await response.blob()
  if (blob.size > MAX_UPLOAD_BYTES) throw new Error('That GIF is larger than 25 MB.')
  const signature = await blob.slice(0, 6).text()
  if (signature !== 'GIF87a' && signature !== 'GIF89a') throw new Error('Couldn’t read that GIF.')
  return new File([blob], `${result.name}.gif`, { type: 'image/gif' })
}
