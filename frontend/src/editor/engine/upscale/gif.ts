import { createGifSink } from '../export/video/gifSink'
import { inspectGif } from '../export/video/inspect'
import { type Size, UpscaleError } from './types'

/** Resize the decoded frames in order. ImageDecoder composites disposal and subframes for us. */
export async function upscaleGif(bytes: ArrayBuffer, size: Size, maxBytes: number, onProgress?: (percent: number) => void, signal?: AbortSignal): Promise<Blob> {
  if (typeof ImageDecoder === 'undefined') throw new UpscaleError('Update Android System WebView to upscale animated GIFs.')
  const source = inspectGif(new Uint8Array(bytes))
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new UpscaleError('This device couldn’t resize the GIF.')
  context.imageSmoothingQuality = 'high'
  const decoder = new ImageDecoder({ data: bytes, type: 'image/gif' })
  let sink: Awaited<ReturnType<typeof createGifSink>> | undefined
  try {
    await decoder.tracks.ready
    const frames = decoder.tracks.selectedTrack?.frameCount ?? 0
    if (!frames || frames !== source.frames) throw new UpscaleError('The GIF could not be decoded completely.')
    const loops = source.loop === null ? 1 : source.loop === 0 ? 0 : source.loop + 1
    sink = await createGifSink({ ...size, loops, maxBytes, dither: false, preserveTransparency: true })
    for (let index = 0; index < frames; index++) {
      signal?.throwIfAborted()
      const { image } = await decoder.decode({ frameIndex: index })
      try {
        context.clearRect(0, 0, size.width, size.height)
        context.drawImage(image, 0, 0, size.width, size.height)
      } finally { image.close() }
      const pixels = context.getImageData(0, 0, size.width, size.height).data
      await sink.push(pixels, source.delaysCs[index] ?? 0)
      onProgress?.(Math.floor((index + 1) * 95 / frames))
    }
    signal?.throwIfAborted()
    const result = (await sink.finish()).blob
    if (result.size > maxBytes) throw new UpscaleError('This GIF is too large at this scale.')
    onProgress?.(100)
    return result
  } finally {
    decoder.close()
    sink?.dispose()
    canvas.width = canvas.height = 1
  }
}
