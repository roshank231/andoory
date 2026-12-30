import type { DocObject, DocPage } from '@/types/document'
import type { LoadContext } from '../../serialization'
import { inspectGif } from './inspect'

export interface GifAsset {
  bytes: Uint8Array<ArrayBuffer>
  ends: number[]
  duration: number
  loops: number | null
}

export type GifAssets = ReadonlyMap<string, GifAsset>

export function gifCandidate(src: string): boolean {
  return /^(idb:|blob:|data:image\/gif[;,])/i.test(src) || /\.gif(?:[?#]|$)/i.test(src)
}

export function gifSources(page: DocPage): string[] {
  const found = new Set<string>()
  const add = (src: unknown): void => {
    if (typeof src === 'string' && gifCandidate(src)) found.add(src)
  }
  const visit = (object: DocObject): void => {
    if (object.visible === false) return
    add(object.src)
    if (Array.isArray(object.objects)) object.objects.forEach(visit)
  }
  page.objects.forEach(visit)
  if (page.background.type === 'image') add(page.background.src)
  return [...found]
}

export async function loadGifAssets(pages: readonly DocPage[], context: LoadContext, signal?: AbortSignal): Promise<GifAssets> {
  const assets = new Map<string, GifAsset>()
  const sources = new Set(pages.flatMap(gifSources))
  for (const source of sources) {
    signal?.throwIfAborted()
    const url = await context.resolveSrc(source).catch((error: unknown) => {
      // A missing local still is handled by the existing missing-image path. An explicitly named GIF must not flatten.
      if (/\.gif(?:[?#]|$)/i.test(source)) throw error
      return null
    })
    if (!url) continue
    const response = await fetch(url, { signal })
    if (!response.ok) throw new Error('An image could not be read for export.')
    const mime = response.headers.get('content-type')?.split(';', 1)[0]
    if (mime?.startsWith('image/') && mime !== 'image/gif') {
      await response.body?.cancel()
      continue
    }
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (!/^GIF8[79]a$/.test(new TextDecoder().decode(bytes.subarray(0, 6)))) continue
    const info = inspectGif(bytes)
    if (info.frames < 2) continue
    let duration = 0
    const ends = info.delaysCs.map((delay) => (duration += delay < 2 ? 100 : delay * 10))
    assets.set(source, { bytes, ends, duration, loops: info.loop })
  }
  return assets
}

export function gifDuration(page: DocPage, assets: GifAssets): number {
  return Math.max(0, ...gifSources(page).map((src) => assets.get(src)?.duration ?? 0))
}

/** A decoder and at most one live frame for each distinct GIF on an exported page. */
export class GifFrameSource {
  private readonly decoder: ImageDecoder
  private index = -1
  frame: VideoFrame | null = null

  constructor(private readonly asset: GifAsset) {
    if (typeof ImageDecoder === 'undefined') throw new Error('Update Android System WebView to export animated GIF images.')
    this.decoder = new ImageDecoder({ type: 'image/gif', data: asset.bytes })
  }

  async seek(ms: number): Promise<void> {
    const { ends, duration, loops } = this.asset
    const time = Math.max(0, ms)
    const ended = loops !== 0 && time >= duration * ((loops ?? 0) + 1)
    const index = ended ? ends.length - 1 : ends.findIndex((end) => time % duration < end)
    if (index === this.index) return
    const { image } = await this.decoder.decode({ frameIndex: index })
    this.frame?.close()
    this.frame = image
    this.index = index
  }

  dispose(): void {
    this.frame?.close()
    this.frame = null
    this.decoder.close()
  }
}
