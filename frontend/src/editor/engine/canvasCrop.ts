import { Point, util, type FabricImage } from 'fabric'
import { asDory } from './objects/dory'
import { applyMask } from './objects/masks'

type PageSize = { width: number; height: number }

function clipAt(points: Point[], axis: 'x' | 'y', edge: number, side: 1 | -1): Point[] {
  const result: Point[] = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    const insideA = (a[axis] - edge) * side >= 0
    const insideB = (b[axis] - edge) * side >= 0
    if (insideA) result.push(a)
    if (insideA !== insideB) result.push(a.lerp(b, (edge - a[axis]) / (b[axis] - a[axis])))
  }
  return result
}

export function canvasIntersection(image: FabricImage, page: PageSize): Point[] | undefined {
  const { width, height } = image
  const original = asDory(image).canvasCrop
  const corners = original?.map((p) => new Point(p.x * width, p.y * height)) ?? [
    new Point(-width / 2, -height / 2), new Point(width / 2, -height / 2),
    new Point(width / 2, height / 2), new Point(-width / 2, height / 2),
  ]
  const matrix = image.calcTransformMatrix()
  const points = corners.map((p) => p.transform(matrix))
  const tolerance = 0.02
  if (points.every(({ x, y }) => x >= -tolerance && x <= page.width + tolerance && y >= -tolerance && y <= page.height + tolerance)) return
  const visible = clipAt(clipAt(clipAt(clipAt(points, 'x', 0, 1), 'x', page.width, -1), 'y', 0, 1), 'y', page.height, -1)
  if (visible.length < 3) return
  const inverse = util.invertTransform(matrix)
  return visible.map((p) => p.transform(inverse))
}

/** Trim in source pixels. A polygon keeps rotated cuts exact without replacing the GIF or photo. */
export function cropToCanvas(image: FabricImage, page: PageSize): boolean {
  const points = canvasIntersection(image, page)
  if (!points) return false
  const object = asDory(image)
  if (object.maskShape) {
    object.canvasCrop = points.map(({ x, y }) => ({ x: x / image.width, y: y / image.height }))
  } else {
    const left = Math.max(-image.width / 2, Math.min(...points.map((p) => p.x)))
    const right = Math.min(image.width / 2, Math.max(...points.map((p) => p.x)))
    const top = Math.max(-image.height / 2, Math.min(...points.map((p) => p.y)))
    const bottom = Math.min(image.height / 2, Math.max(...points.map((p) => p.y)))
    const width = right - left
    const height = bottom - top
    if (width < 1 || height < 1) return false
    const center = new Point((left + right) / 2, (top + bottom) / 2)
    const worldCenter = center.transform(image.calcTransformMatrix())
    const corners = [new Point(left, top), new Point(right, top), new Point(right, bottom), new Point(left, bottom)]
    object.canvasCrop = corners.every((corner) => points.some((point) => point.distanceFrom(corner) < 1e-5))
      ? undefined : points.map(({ x, y }) => ({ x: (x - center.x) / width, y: (y - center.y) / height }))
    image.set({ cropX: (image.cropX || 0) + left + image.width / 2, cropY: (image.cropY || 0) + top + image.height / 2, width, height })
    image.setPositionByOrigin(worldCenter, 'center', 'center')
  }
  applyMask(image)
  image.setCoords()
  return true
}
