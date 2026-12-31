import { flushSync } from 'react-dom'
import { guardHoldRelease, touchFeedback } from '@/lib/touchFeedback'
import type { EditorEngine } from '../engine/editor'
import { asDory } from '../engine/objects/dory'
import { kindOfLive } from '../engine/objects/kinds'
import type { PageCanvas } from '../engine/pageCanvas'
import { clampZoom } from '../engine/zoom'

const DRAG_SLOP = 5
const MIN_PINCH_DISTANCE = 12

type Point = { x: number; y: number }
type Hit = { view: PageCanvas; element: HTMLCanvasElement }
type Pan = { id: number; start: Point; left: number; top: number; moved: boolean; deselect: boolean; hit?: Hit }
type Pinch = { distance: number; zoom: number; center: Point; pageId: string; pageX: number; pageY: number }

const point = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY })
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

/** The workspace owns touch pans and pinches. Fabric receives only a single editing pointer. */
export function bindAndroidGestures(scroller: HTMLDivElement, editor: EditorEngine): () => void {
  const fingers = new Map<number, PointerEvent>()
  let editing: { id: number; view: PageCanvas } | undefined
  let pan: Pan | undefined
  let pinch: Pinch | undefined
  let frame = 0
  let replayingTap = false
  let hold: { start: Point; timer: number } | undefined
  let releaseGuard: (() => void) | undefined

  const cancelHold = (): void => {
    if (hold) window.clearTimeout(hold.timer)
    hold = undefined
  }

  const startPan = (event: PointerEvent, deselect: boolean, hit?: Hit): Pan => ({
    id: event.pointerId,
    start: point(event),
    left: scroller.scrollLeft,
    top: scroller.scrollTop,
    moved: false,
    deselect,
    hit,
  })

  const pair = (): { center: Point; distance: number } => {
    const [first, second] = fingers.values()
    const a = point(first!)
    const b = point(second!)
    return { center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, distance: Math.max(MIN_PINCH_DISTANCE, distance(a, b)) }
  }

  const startPinch = (): Pinch | undefined => {
    const next = pair()
    const boards = [...scroller.querySelectorAll<HTMLElement>('[data-artboard]')]
      .map((element) => ({ id: element.dataset.pageId!, bounds: element.getBoundingClientRect() }))
    const offset = (rect: DOMRect): number => Math.max(rect.top - next.center.y, next.center.y - rect.bottom, 0)
    const board = boards.reduce<typeof boards[number] | undefined>((best, entry) =>
      !best || offset(entry.bounds) < offset(best.bounds) ? entry : best, undefined)
    if (!board) return
    const zoom = editor.state.zoom
    return {
      ...next, zoom, pageId: board.id,
      pageX: (next.center.x - board.bounds.left) / zoom,
      pageY: (next.center.y - board.bounds.top) / zoom,
    }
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
      const { center, pageId, pageX, pageY } = pinch
      flushSync(() => editor.view.setZoom(zoom, {
        clientX: center.x, clientY: center.y,
        targetClientX: next.center.x, targetClientY: next.center.y,
        pageId, pageX, pageY,
      }))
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
    if (event.pointerType !== 'touch' || replayingTap) return
    if (fingers.size === 0 && (event.target as Element | null)?.closest('button, input, select, textarea, a, [contenteditable="true"]')) return
    fingers.set(event.pointerId, event)

    if (fingers.size > 1) {
      cancelHold()
      consume(event)
      if (fingers.size === 2) {
        finishEditing()
        pan = undefined
        pinch = startPinch()
        for (const id of fingers.keys()) scroller.setPointerCapture(id)
      } else scroller.setPointerCapture(event.pointerId)
      return
    }

    const { ui, readOnly } = editor.state
    const hand = ui.tool === 'hand' || ui.spaceDown
    const view = editor.allViews().find(({ canvas }) => canvas.upperCanvasEl === event.target)
    const object = view?.canvas.findTarget(event).target
    const active = view?.canvas.getActiveObject()
    const handle = active?.findControl(view!.canvas.getViewportPoint(event), true)
    if (!hand && !readOnly && !ui.cropping && !handle && view && object && kindOfLive(object) === 'image') {
      const id = asDory(object).id
      if (id) {
        hold = { start: point(event), timer: window.setTimeout(() => {
          cancelHold()
          if (view.isDisposed() || view.getById(id) !== object) return
          finishEditing()
          pan = undefined
          scroller.setPointerCapture(event.pointerId)
          releaseGuard?.()
          releaseGuard = guardHoldRelease()
          editor.select([id], view.pageId)
          editor.patchUi({ contextMenu: { x: event.clientX, y: event.clientY, pageId: view.pageId, quickImage: true } })
          touchFeedback(true)
        }, 480) }
      }
    }
    if (!hand && !readOnly && view && (handle || (active && object === active))) {
      editing = { id: event.pointerId, view }
      return
    }

    consume(event)
    const hit = !hand && !readOnly && view && (object || ui.tool === 'text')
      ? { view, element: view.canvas.upperCanvasEl }
      : undefined
    pan = startPan(event, !hand, hit)
    scroller.setPointerCapture(event.pointerId)
  }

  const move = (event: PointerEvent): void => {
    if (!fingers.has(event.pointerId)) return
    fingers.set(event.pointerId, event)
    if (hold && distance(hold.start, point(event)) >= DRAG_SLOP) cancelHold()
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
    cancelHold()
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
      if (fingers.size >= 2) pinch = startPinch()
      else {
        pinch = undefined
        const remaining = fingers.values().next().value
        if (remaining) pan = startPan(remaining, false)
      }
    } else if (pan?.id === event.pointerId) {
      const { hit, moved, deselect } = pan
      pan = undefined
      if (event.type === 'pointerup' && !moved) {
        if (hit && !hit.view.isDisposed()) {
          // The gesture stayed a tap. Let Fabric see both events now so a drag over an unselected object never picks it up.
          const init = { bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY, pointerId: event.pointerId, pointerType: 'touch', isPrimary: true }
          replayingTap = true
          try {
            hit.element.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }))
            hit.element.dispatchEvent(new PointerEvent('pointerup', init))
          } finally {
            replayingTap = false
          }
        } else if (deselect) {
          editor.clearSelection()
          editor.patchUi({ contextMenu: null })
        }
      }
    }
  }

  scroller.addEventListener('pointerdown', down, true)
  scroller.addEventListener('pointermove', move, true)
  scroller.addEventListener('pointerup', up, true)
  scroller.addEventListener('pointercancel', up, true)
  const contextMenu = (event: MouseEvent): void => {
    if (!hold && !editor.state.ui.contextMenu?.quickImage) return
    event.preventDefault()
    event.stopPropagation()
  }
  scroller.addEventListener('contextmenu', contextMenu, true)
  return () => {
    cancelHold()
    releaseGuard?.()
    cancelAnimationFrame(frame)
    scroller.removeEventListener('pointerdown', down, true)
    scroller.removeEventListener('pointermove', move, true)
    scroller.removeEventListener('pointerup', up, true)
    scroller.removeEventListener('pointercancel', up, true)
    scroller.removeEventListener('contextmenu', contextMenu, true)
  }
}
