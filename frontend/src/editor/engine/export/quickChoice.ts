import type { DocPage, DoryDocument } from '@/types/document'
import type { EditorEngine } from '../editor'
import { pageSize } from '../docOps'
import { pageTiming } from '../../animation/model'
import { isAudible, readTracks } from '../../audio/model'
import { playableTransition } from '../../animation/sampler'
import type { ExportChoice } from './choices'
import { DEFAULT_EXPORT_OPTIONS } from './registry'
import { contentClass, estimateOutput, GIF_WARN_BYTES } from './video/estimate'
import { frameSize, MAX_FRAME_PIXELS, MAX_FRAME_SIDE, type Size } from './video/geometry'
import { gifDuration, type GifAssets } from './video/gifSource'
import { defaultVideoOptions, FORMAT_RULES, type Resolution, type VideoOptions } from './video/options'
import { compileTimeline } from './video/timeline'
import { scaledPixels } from './size'

export const QUICK_QUALITIES = ['low', 'default', 'highest'] as const
export type QuickQuality = typeof QUICK_QUALITIES[number]
export const QUICK_QUALITY_KEY = 'andoory.quick-export-quality'

export interface MotionChoice extends ExportChoice {
  dimensions: string
  bytes?: number
  reduced?: 'size' | 'frame'
}

function practicalScale(size: Size): number {
  return Math.min(1, MAX_FRAME_SIDE / Math.max(size.width, size.height), Math.sqrt(MAX_FRAME_PIXELS / (size.width * size.height)))
}

export function bestMotionChoice(doc: DoryDocument, pages: readonly { page: DocPage; index: number }[], gifs: GifAssets, quality?: QuickQuality): MotionChoice | null {
  if (!pages.length) return null
  const timings = pages.map(({ page }) => pageTiming(page))
  const video = timings.some((timing) => timing.clips > 0)
  const hasGif = pages.some(({ page }) => gifDuration(page, gifs) > 0)
  const moving = hasGif || timings.some((timing) => timing.endMs > 0 || timing.loops)
    || pages.slice(1).some(({ page }) => playableTransition(page.transition))
  if (!moving) return null
  let format = hasGif || !video ? 'gif' as const : 'mp4' as const
  const sized = pages.map((ref) => ({ ...ref, size: pageSize(doc, ref.page) }))
  const timeline = compileTimeline(sized, { pageSeconds: null, gifs })
  if (timeline.totalMs > FORMAT_RULES.gif.maxMs) format = 'mp4'
  const base: VideoOptions = { ...defaultVideoOptions(format), quality: 'high', resolution: 'design' }
  const first = sized[0].size
  if (quality) {
    let scale = quality === 'highest' ? 1 : practicalScale(first)
    let reduced: MotionChoice['reduced'] = scale < 1 ? 'frame' : undefined
    if (quality === 'low') {
      scale = Math.min(scale, 0.75)
      base.fps = format === 'gif' ? 10 : 24
      base.quality = 'small'
      base.dither = false
    }
    const sound = format !== 'gif' && (timings.some((timing) => timing.clips > 0) || readTracks(doc).some(isAudible))
    const estimate = (factor: number) => estimateOutput(timeline, base, frameSize(first, 'design', format, factor), sound).bytes
    const budget = quality === 'low' ? 8 * 1024 * 1024 : GIF_WARN_BYTES
    if (format === 'gif' && quality !== 'highest' && estimate(scale) > budget) {
      // Find the largest size within the estimated budget while keeping the canvas aspect ratio.
      let lower = 0
      let upper = scale
      for (let step = 0; step < 16; step++) {
        const mid = (lower + upper) / 2
        if (estimate(mid) <= budget) lower = mid
        else upper = mid
      }
      scale = lower || upper
      reduced = 'size'
    }
    base.quickFrame = { scale, highest: quality === 'highest' }
    const frame = frameSize(first, 'design', format, scale)
    return {
      formatId: format, options: { ...DEFAULT_EXPORT_OPTIONS, video: base },
      dimensions: `${frame.width} × ${frame.height}`, bytes: estimate(scale), reduced,
    }
  }
  if (format === 'gif') {
    // Pick the largest actual frame within the shareable file-size budget, without enlarging the design.
    const first = sized[0].size
    const preferred = frameSize(first, 'design', 'gif')
    const candidates: Resolution[] = ['design', 720, 480, 360, 240]
    const sizes = candidates.map((resolution) => ({ resolution, frame: frameSize(first, resolution, 'gif') }))
      .filter(({ frame }) => frame.width <= preferred.width && frame.height <= preferred.height)
      .sort((a, b) => b.frame.width * b.frame.height - a.frame.width * a.frame.height)
    const best = sizes.find(({ frame }) => estimateOutput(timeline, base, frame, false).bytes <= GIF_WARN_BYTES) ?? sizes.at(-1)
    base.resolution = best?.resolution ?? 'design'
  }
  const frame = frameSize(sized[0].size, base.resolution, format)
  return { formatId: format, options: { ...DEFAULT_EXPORT_OPTIONS, video: base }, dimensions: `${frame.width} × ${frame.height}` }
}

export function quickStillChoice(engine: EditorEngine, choice: ExportChoice | undefined, quality: QuickQuality): MotionChoice {
  const doc = engine.state.doc
  const sizes = doc.pages.map((page) => pageSize(doc, page))
  const preferred = choice?.formatId
  const formatId = preferred && ['jpg', 'png', 'webp'].includes(preferred) ? preferred : 'png'
  const lossy = formatId !== 'png'
  const frameScale = quality === 'highest' ? 1 : Math.min(...sizes.map(practicalScale))
  const scale = quality === 'low' && !lossy ? Math.min(frameScale, 0.75) : frameScale
  const compression = quality === 'low' ? 0.7 : quality === 'default' ? 0.94 : 1
  const first = scaledPixels(sizes[0].width, sizes[0].height, scale)
  // Rough estimates for a flattened page. Text-heavy pages usually compress better than photos.
  const bytes = doc.pages.reduce((total, page, index) => {
    const size = sizes[index]
    const pixels = size.width * size.height * scale ** 2
    const kind = contentClass(page)
    const density = lossy
      ? (kind === 'photo' ? 0.38 : kind === 'gradient' ? 0.12 : 0.07) * compression ** 2
      : kind === 'photo' ? 1.55 : kind === 'gradient' ? 0.24 : 0.06
    return total + 1000 + pixels * density
  }, 0)
  return {
    formatId,
    options: { ...DEFAULT_EXPORT_OPTIONS, scale, quality: compression, exactRasterSize: quality === 'highest' },
    dimensions: `${first.width} × ${first.height}`,
    bytes,
    reduced: frameScale < 1 ? 'frame' : undefined,
  }
}
