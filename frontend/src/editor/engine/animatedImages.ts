import { FabricImage, Group, type FabricObject, type StaticCanvas } from 'fabric'

const GIF = 'image/gif'
const GIF_HEADER = /^GIF8[79]a$/

function couldBeGif(src: string): boolean {
  return /^(blob:|data:image\/gif[;,])/i.test(src) || /\.gif(?:[?#]|$)/i.test(src)
}

async function isGif(blob: Blob): Promise<boolean> {
  return GIF_HEADER.test(await blob.slice(0, 6).text())
}

class GifPlayback {
  private readonly abort = new AbortController()
  private readonly getSrc: FabricImage['getSrc']
  private frameCanvas?: HTMLCanvasElement
  private decoder?: ImageDecoder
  private frameRequest = 0

  constructor(
    private readonly image: FabricImage,
    readonly original: HTMLImageElement,
    private readonly canvas: StaticCanvas,
  ) {
    this.getSrc = image.getSrc
    void this.start().catch(() => this.stop())
  }

  get replaced(): boolean {
    const element = this.image._originalElement
    return element !== this.original && element !== this.frameCanvas
  }

  private async start(): Promise<void> {
    const { signal } = this.abort
    const response = await fetch(this.original.currentSrc || this.original.src, { signal })
    if (!response.ok) return
    const mime = response.headers.get('content-type')?.split(';', 1)[0]
    if (mime?.startsWith('image/') && mime !== GIF) return
    const blob = await response.blob()
    if (!(await isGif(blob)) || signal.aborted || this.replaced) return

    const decoder = new ImageDecoder({ type: GIF, data: blob.stream() })
    this.decoder = decoder
    await Promise.all([decoder.tracks.ready, decoder.completed])
    const track = decoder.tracks.selectedTrack
    if (!track?.animated || track.frameCount < 2 || signal.aborted || this.replaced) {
      this.stop()
      return
    }

    const frameCanvas = document.createElement('canvas')
    frameCanvas.width = this.original.naturalWidth
    frameCanvas.height = this.original.naturalHeight
    const context = frameCanvas.getContext('2d')
    if (!context) {
      this.stop()
      return
    }

    let frame = 0
    let repeats = track.repetitionCount
    const paintFrame = async (index: number): Promise<void> => {
      const { image: pixels } = await decoder.decode({ frameIndex: index })
      let delay: number
      try {
        if (signal.aborted || this.replaced) return
        context.clearRect(0, 0, frameCanvas.width, frameCanvas.height)
        context.drawImage(pixels, 0, 0, frameCanvas.width, frameCanvas.height)
        delay = Math.max(20, (pixels.duration ?? 100_000) / 1000)
      } finally {
        pixels.close()
      }

      if (!this.frameCanvas) {
        this.frameCanvas = frameCanvas
        // Keep serialization and source-based editing pointed at the uploaded file.
        this.image.getSrc = (filtered) => this.image._originalElement === frameCanvas && !filtered
          ? this.original.src
          : this.getSrc.call(this.image, filtered)
        this.image.setElement(frameCanvas, { width: this.image.width, height: this.image.height })
      } else if (this.image.filters.length) {
        this.image.removeTexture(this.image.cacheKey)
        this.image.applyFilters()
      }
      for (let object: FabricObject | undefined = this.image; object; object = object.group) object.set('dirty', true)
      this.canvas.requestRenderAll()

      frame = index + 1
      if (frame === track.frameCount) {
        if (repeats === 0) {
          decoder.close()
          this.decoder = undefined
          return
        }
        repeats--
        frame = 0
      }
      const nextAt = performance.now() + delay
      const tick = (time: number): void => {
        if (time < nextAt) this.frameRequest = requestAnimationFrame(tick)
        else void paintFrame(frame).catch(() => this.stop())
      }
      this.frameRequest = requestAnimationFrame(tick)
    }

    await paintFrame(0)
  }

  stop(): void {
    this.abort.abort()
    cancelAnimationFrame(this.frameRequest)
    this.decoder?.close()
    this.decoder = undefined
    if (this.frameCanvas) {
      this.image.getSrc = this.getSrc
      if (this.image._originalElement === this.frameCanvas) {
        this.image.setElement(this.original, { width: this.image.width, height: this.image.height })
        this.image.set('dirty', true)
      }
      this.frameCanvas = undefined
    }
  }
}

/** Only live Fabric pages play. Reopening, redoing, replacing and removing images all use the same lifecycle. */
export class AnimatedImages {
  private readonly items = new Map<FabricImage, GifPlayback>()

  constructor(private readonly canvas: StaticCanvas) {}

  sync(): void {
    if (typeof ImageDecoder === 'undefined') return
    const live = new Set<FabricImage>()
    const visit = (object: FabricObject): void => {
      if (!object.visible) return
      if (object instanceof Group) object.getObjects().forEach(visit)
      if (!(object instanceof FabricImage)) return
      const player = this.items.get(object)
      if (player && !player.replaced) {
        live.add(object)
        return
      }
      player?.stop()
      this.items.delete(object)
      const element = object._originalElement
      if (element instanceof HTMLImageElement && couldBeGif(element.currentSrc || element.src)) {
        this.items.set(object, new GifPlayback(object, element, this.canvas))
        live.add(object)
      }
    }
    this.canvas.getObjects().forEach(visit)
    if (this.canvas.backgroundImage) visit(this.canvas.backgroundImage)
    for (const [image, playback] of this.items) {
      if (live.has(image)) continue
      playback.stop()
      this.items.delete(image)
    }
  }

  dispose(): void {
    for (const playback of this.items.values()) playback.stop()
    this.items.clear()
  }
}
