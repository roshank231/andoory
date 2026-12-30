import { expect, test, type Page } from '@playwright/test'

interface TestObject {
  left: number
  top: number
  getCenterPoint(): { x: number; y: number }
  getElement?: () => unknown
}

interface TestEditor {
  state: { activePageId: string; zoom: number }
  pageSizeOf(id: string): { width: number; height: number }
  clearSelection(): void
  getDocument(): { pages: Array<{ objects: Array<{ src?: string }> }> }
  activeView(): { canvas: { getObjects(): TestObject[] } } | undefined
}

declare global {
  interface Window {
    __doory_collab?: { engine: TestEditor }
  }
}

const gif = Buffer.from('R0lGODlhDAAMAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFgAAACwAAAAADAAMAAAIFgABCBxIsKDBgwgTKlzIsKHDhxARBgQAIfkEARYAAQAsAAAAAAwADACBAAD/AAAAAAAAAAAACBYAAQgcSLCgwYMIEypcyLChw4cQEQYEADs=', 'base64')

async function openSquare(page: Page) {
  await page.goto('/')
  await page.getByRole('link', { name: /Square/ }).tap()
  await expect(page.locator('canvas.upper-canvas')).toBeVisible()
}

test('creates a design at the recommended offline social size', async ({ page }) => {
  await page.route('**/api/v1/**', (route) => route.abort())
  await page.goto('/')
  await page.getByRole('link', { name: 'Social media sizes' }).tap()
  const platform = page.getByLabel('Platform')
  await expect(platform.locator('option')).toHaveCount(16)
  await platform.selectOption('youtube')
  await page.getByRole('link', { name: /3840 × 2160/ }).tap()
  await expect.poll(() => page.evaluate(() => {
    const engine = window.__doory_collab?.engine
    return engine && engine.pageSizeOf(engine.state.activePageId)
  })).toEqual({ width: 3840, height: 2160 })
})

test('animates an uploaded GIF and keeps the original file when reopening', async ({ page }) => {
  await openSquare(page)
  await page.getByTestId('ed-add-entry-image').tap()
  const chosen = page.waitForEvent('filechooser')
  await page.getByTestId('upload-zone').tap()
  await (await chosen).setFiles({ name: 'color-loop.gif', mimeType: 'image/gif', buffer: gif })
  await page.getByRole('button', { name: 'color-loop.gif' }).tap()

  const checkFrames = async () => {
    const colors = new Set<string>()
    await expect.poll(async () => {
      const color = await page.evaluate(() => {
        const image = window.__doory_collab?.engine.activeView()?.canvas.getObjects()[0]
        const frame = image?.getElement?.()
        return frame instanceof HTMLCanvasElement
          ? [...(frame.getContext('2d')?.getImageData(5, 5, 1, 1).data ?? [])].join(',')
          : ''
      })
      if (color) colors.add(color)
      return [...colors].sort()
    }).toEqual(['0,0,255,255', '255,0,0,255'])
    const src = await page.evaluate(() => window.__doory_collab?.engine.getDocument().pages[0].objects[0]?.src)
    expect(src).toMatch(/^idb:\/\//)
  }
  await checkFrames()
  await page.getByRole('link', { name: 'Doory home' }).tap()
  await page.getByRole('link', { name: /Untitled design/ }).tap()
  await checkFrames()
})

test('drags an unselected shape, pans from both surfaces, then pinches without moving the shape', async ({ page, context }) => {
  await openSquare(page)
  await page.getByTestId('ed-add-entry-shapes').tap()
  await page.getByTestId('shape-rect').tap()
  await expect(page.getByTestId('sheet-shapes')).toHaveCount(0)
  await page.evaluate(() => window.__doory_collab?.engine.clearSelection())

  const session = await context.newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<{ x: number; y: number; id: number }>) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints })
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await touch('touchStart', [{ x, y, id: 1 }])
    await touch('touchMove', [{ x: x + dx, y: y + dy, id: 1 }])
    await touch('touchEnd', [])
  }
  const artboard = page.locator('[data-artboard]')
  const shapeCenter = async () => {
    const art = (await artboard.boundingBox())!
    return page.evaluate(({ x, y }) => {
      const engine = window.__doory_collab!.engine
      const shape = engine.activeView()!.canvas.getObjects()[0]
      const p = shape.getCenterPoint()
      return { x: x + p.x * engine.state.zoom, y: y + p.y * engine.state.zoom }
    }, art)
  }
  const geometry = () => page.evaluate(() => {
    const engine = window.__doory_collab!.engine
    const shape = engine.activeView()!.canvas.getObjects()[0]
    return { left: shape.left, top: shape.top, zoom: engine.state.zoom }
  })

  const initial = await geometry()
  let center = await shapeCenter()
  await drag(center.x, center.y, 25, 20)
  await expect.poll(async () => (await geometry()).left).toBeGreaterThan(initial.left + 18)
  const moved = await geometry()

  const before = (await artboard.boundingBox())!
  await drag(before.x + 12, before.y + 12, 22, 18)
  await expect.poll(async () => (await artboard.boundingBox())!.x).toBeGreaterThan(before.x + 12)
  const inside = (await artboard.boundingBox())!
  await drag(inside.x - 12, inside.y + 38, -18, 13)
  await expect.poll(async () => (await artboard.boundingBox())!.y).toBeGreaterThan(inside.y + 7)
  expect(await geometry()).toEqual(moved)

  center = await shapeCenter()
  const first = { ...center, id: 1 }
  const second = { x: center.x - 60, y: center.y, id: 2 }
  await touch('touchStart', [first])
  await touch('touchStart', [first, second])
  await touch('touchMove', [{ ...first, x: first.x + 28 }, { ...second, x: second.x - 22 }])
  await expect.poll(async () => (await geometry()).zoom).toBeGreaterThan(moved.zoom * 1.4)
  await touch('touchEnd', [])
  const after = await geometry()
  expect(after.left).toBeCloseTo(moved.left, 4)
  expect(after.top).toBeCloseTo(moved.top, 4)
})
