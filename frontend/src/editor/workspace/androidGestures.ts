import type { EditorEngine } from '../engine/editor'
import type { PageCanvas } from '../engine/pageCanvas'
import { clampZoom } from '../engine/zoom'

const DRAG_SLOP = 5
const MIN_PINCH_DISTANCE = 12

type Point = { x: number; y: number }
type Pan = { id: number; start: Point; left: number; top: number; moved: boolean; deselect: boolean }
type Pinch = { distance: number; zoom: number; center: Point }

const point = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY })
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

/** The workspace owns touch pans and pinches. Fabric receives only a single editing pointer. */
export function bindAndroidGestures(scroller: HTMLDivElement, editor: EditorEngine): () => void {
  const fingers = new Map<number, PointerEvent>()
  let editing: { id: number; view: PageCanvas } | undefined
  let pan: Pan | undefined
  let pinch: Pinch | undefined
  let frame = 0

  const startPan = (event: PointerEvent, deselect: boolean): Pan => ({
    id: event.pointerId,
    start: point(event),
    left: scroller.scrollLeft,
    top: scroller.scrollTop,
    moved: false,
    deselect,
  })

  const pair = (): { center: Point; distance: number } => {
    const [first, second] = fingers.values()
    const a = point(first!)
    const b = point(second!)
    return { center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, distance: Math.max(MIN_PINCH_DISTANCE, distance(a, b)) }
  }

  const applyPinch = (): void => {
    frame = 0
    if (!pinch || fingers.size < 2) return
    const next = pair()
    const zoom = clampZoom(pinch.zoom * next.distance / pinch.distance)
    if (Math.abs(zoom - editor.state.zoom) < 0.00001) {
      scroller.scrollLeft += pinch.center.x - next.center.x
      scroller.scrollTop += pinch.center.y - next.center.y
    } else {
      editor.view.setZoom(zoom, {
        clientX: pinch.center.x, clientY: pinch.center.y,
        targetClientX: next.center.x, targetClientY: next.center.y,
      })
    }
    pinch.center = next.center
  }

  const finishEditing = (): void => {
    if (!editing) return
    const last = fingers.get(editing.id)
    if (last && !editing.view.isDisposed()) editing.view.finishTouch(last)
    editing = undefined
  }

  const consume = (event: PointerEvent): void => {
    event.preventDefault()
    event.stopPropagation()
  }

  const down = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') return
    if (fingers.size === 0 && (event.target as Element | null)?.closest('button, input, select, textarea, a, [contenteditable="true"]')) return
    fingers.set(event.pointerId, event)

    if (fingers.size > 1) {
      consume(event)
      if (fingers.size === 2) {
        finishEditing()
        pan = undefined
        pinch = { ...pair(), zoom: editor.state.zoom }
        for (const id of fingers.keys()) scroller.setPointerCapture(id)
      } else scroller.setPointerCapture(event.pointerId)
      return
    }

    const { ui, readOnly } = editor.state
    const hand = ui.tool === 'hand' || ui.spaceDown
    const view = editor.allViews().find(({ canvas }) => canvas.upperCanvasEl === event.target)
    if (!hand && !readOnly && view && (ui.tool === 'text' || view.canvas.findTarget(event).target)) {
      editing = { id: event.pointerId, view }
      return
    }

    consume(event)
    pan = startPan(event, !hand)
    scroller.setPointerCapture(event.pointerId)
  }

  const move = (event: PointerEvent): void => {
    if (!fingers.has(event.pointerId)) return
    fingers.set(event.pointerId, event)
    if (pinch) {
      consume(event)
      if (!frame) frame = requestAnimationFrame(applyPinch)
    } else if (pan?.id === event.pointerId) {
      consume(event)
      const at = point(event)
      if (!pan.moved && distance(pan.start, at) < DRAG_SLOP) return
      pan.moved = true
      scroller.scrollLeft = pan.left - (at.x - pan.start.x)
      scroller.scrollTop = pan.top - (at.y - pan.start.y)
    }
  }

  const up = (event: PointerEvent): void => {
    if (!fingers.has(event.pointerId)) return
    if (editing?.id === event.pointerId) {
      if (event.type === 'pointercancel') {
        finishEditing()
        consume(event)
      } else editing = undefined
      fingers.delete(event.pointerId)
      return
    }
    consume(event)
    if (frame) {
      cancelAnimationFrame(frame)
      applyPinch()
    }
    fingers.delete(event.pointerId)
    if (pinch) {
      if (fingers.size >= 2) pinch = { ...pair(), zoom: editor.state.zoom }
      else {
        pinch = undefined
        const remaining = fingers.values().next().value
        if (remaining) pan = startPan(remaining, false)
      }
    } else if (pan?.id === event.pointerId) {
      if (pan.deselect && !pan.moved && event.type === 'pointerup') {
        editor.clearSelection()
        editor.patchUi({ contextMenu: null })
      }
      pan = undefined
    }
  }

  scroller.addEventListener('pointerdown', down, true)
  scroller.addEventListener('pointermove', move, true)
  scroller.addEventListener('pointerup', up, true)
  scroller.addEventListener('pointercancel', up, true)
  return () => {
    cancelAnimationFrame(frame)
    scroller.removeEventListener('pointerdown', down, true)
    scroller.removeEventListener('pointermove', move, true)
    scroller.removeEventListener('pointerup', up, true)
    scroller.removeEventListener('pointercancel', up, true)
  }
}
