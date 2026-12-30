import type { DocPage, DoryDocument } from '@/types/document'
import type { EditorEngine } from '../editor'
import { pageSize } from '../docOps'
import { pageTiming } from '../../animation/model'
import { playableTransition } from '../../animation/sampler'
import type { ExportChoice } from './choices'
import { DEFAULT_EXPORT_OPTIONS } from './registry'
import { estimateOutput, GIF_WARN_BYTES } from './video/estimate'
import { frameSize } from './video/geometry'
import { gifDuration, type GifAssets } from './video/gifSource'
import { defaultVideoOptions, FORMAT_RULES, type Resolution, type VideoOptions } from './video/options'
import { compileTimeline } from './video/timeline'

export interface MotionChoice extends ExportChoice {
  dimensions: string
}

export function bestMotionChoice(doc: DoryDocument, pages: readonly { page: DocPage; index: number }[], gifs: GifAssets): MotionChoice | null {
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

export function quickStillChoice(engine: EditorEngine, choice?: ExportChoice): MotionChoice {
  const size = engine.pageSizeOf(engine.state.doc.pages[0].id)
  return {
    formatId: choice?.formatId ?? 'png',
    options: { ...(choice?.options ?? DEFAULT_EXPORT_OPTIONS), quality: 1, qualityPreset: 'original' },
    dimensions: `${size.width} × ${size.height}`,
  }
}
