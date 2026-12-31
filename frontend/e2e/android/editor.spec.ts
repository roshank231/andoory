import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

interface TestObject {
  left: number
  top: number
  width: number
  height: number
  angle: number
  flipX: boolean
  lockMovementX: boolean
  getCenterPoint(): { x: number; y: number }
  setCoords(): void
  calcTransformMatrix(): [number, number, number, number, number, number]
  getElement?: () => unknown
}

interface TestEditor {
  state: { activePageId: string; zoom: number; selection: { ids: string[] } }
  pageSizeOf(id: string): { width: number; height: number }
  clearSelection(): void
  getDocument(): { pages: Array<{ objects: Array<{ src?: string }> }> }
  activeView(): {
    setLayout(zoom: number, win: { x: number; y: number; width: number; height: number }): void
    canvas: { getObjects(): TestObject[]; renderAll(): void; getRetinaScaling(): number; lowerCanvasEl: HTMLCanvasElement }
  } | undefined
}

declare global {
  interface Window {
    __doory_collab?: { engine: TestEditor }
  }
}

const gif = Buffer.from('R0lGODlhDAAMAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFgAAACwAAAAADAAMAAAIFgABCBxIsKDBgwgTKlzIsKHDhxARBgQAIfkEARYAAQAsAAAAAAwADACBAAD/AAAAAAAAAAAACBYAAQgcSLCgwYMIEypcyLChw4cQEQYEADs=', 'base64')

async function openSquare(page: Page) {
  await page.goto('/')
  await createSquare(page)
}

async function createSquare(page: Page) {
  await page.getByRole('button', { name: 'Custom design' }).tap()
  const custom = page.getByRole('dialog', { name: 'Custom design' })
  await custom.getByRole('button', { name: /^Square/ }).tap()
  await custom.getByRole('button', { name: 'Create design' }).tap()
  await expect(page.locator('canvas.upper-canvas')).toBeVisible()
}

test('creates a design at the recommended offline social size', async ({ page }) => {
  await page.route('**/api/v1/**', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Social media sizes' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Andoory', exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveCSS('scrollbar-width', 'none')
  expect(await page.locator('html').evaluate((root) => root.scrollWidth)).toBe(await page.locator('html').evaluate((root) => root.clientWidth))
  const mascot = page.getByRole('img', { name: 'Doory wearing an Android mascot onesie' })
  await expect(mascot).toBeVisible()
  await expect.poll(() => mascot.evaluate((image: HTMLImageElement) => image.naturalHeight)).toBe(160)
  const formats = page.getByRole('list', { name: 'Instagram' }).getByRole('link')
  await expect(formats).toHaveCount(3)
  await page.getByRole('button', { name: 'All 6 sizes' }).tap()
  await expect(formats).toHaveCount(6)
  await page.getByRole('button', { name: 'Fewer sizes' }).tap()
  await expect(formats).toHaveCount(3)
  const wheel = page.getByRole('group', { name: 'Platform' })
  const centered = async (platform: string) => {
    await expect.poll(() => wheel.evaluate((view, slug) => {
      const selected = view.querySelector(`[data-platform="${slug}"][data-distance="0"]`)
      if (!selected) return Number.POSITIVE_INFINITY
      const outer = view.getBoundingClientRect()
      const inner = selected.getBoundingClientRect()
      return Math.abs(inner.x + inner.width / 2 - outer.x - outer.width / 2)
    }, platform)).toBeLessThan(6)
  }
  const tapNearby = async (platform: string, distance: number) => {
    const tile = wheel.locator(`[data-platform="${platform}"][data-distance="${distance}"]`)
    const box = (await tile.boundingBox())!
    // Read its onscreen position without auto-scrolling the looping track to a different copy.
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  }
  await expect(wheel.getByRole('button')).toHaveCount(16)
  await expect(page.getByRole('heading', { name: 'Instagram' })).toBeVisible()
  await wheel.getByRole('button', { name: 'Instagram' }).press('ArrowLeft')
  await expect(page.getByRole('heading', { name: 'Mastodon' })).toBeVisible()
  await centered('mastodon')
  await tapNearby('instagram', 1)
  await expect(page.getByRole('heading', { name: 'Instagram' })).toBeVisible()
  await centered('instagram')
  await tapNearby('youtube', 2)
  await expect(page.getByRole('heading', { name: 'YouTube' })).toBeVisible()
  await centered('youtube')
  await expect(page.getByRole('button', { name: 'Custom design' })).toBeVisible()
  await page.getByRole('link', { name: /3840 × 2160/ }).tap()
  await expect.poll(() => page.evaluate(() => {
    const engine = window.__doory_collab?.engine
    return engine && engine.pageSizeOf(engine.state.activePageId)
  })).toEqual({ width: 3840, height: 2160 })
})

test('persists dark mode and keeps category menus usable on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/')
  const theme = page.getByRole('button', { name: 'Dark mode' })
  await theme.tap()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(theme).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Custom design' }).tap()
  const custom = page.getByRole('dialog', { name: 'Custom design' })
  await custom.getByRole('button', { name: /^Story/ }).tap()
  await expect(custom.getByRole('textbox', { name: 'Height' })).toHaveValue('1920')
  await custom.getByRole('button', { name: /^Square/ }).tap()
  await expect(custom.getByRole('textbox', { name: 'Height' })).toHaveValue('1080')
  await custom.getByRole('button', { name: 'Create design' }).tap()
  const top = page.getByTestId('ed-topbar')
  await expect(top).toHaveAttribute('data-compact', 'true')
  expect(await top.evaluate((bar) => bar.scrollWidth)).toBeLessThanOrEqual(320)
  const file = top.getByRole('button', { name: 'File', exact: true })
  const edit = top.getByRole('button', { name: 'Edit', exact: true })
  const view = top.getByRole('button', { name: 'View', exact: true })
  await file.tap()
  await expect(page.getByRole('menuitem', { name: /Rename/ })).toBeVisible()
  await edit.tap()
  await expect(page.getByRole('menuitem', { name: /Undo/ })).toBeVisible()
  await view.tap()
  await expect(page.getByRole('menuitem', { name: /Keyboard shortcuts/ })).toHaveCount(0)
  await page.setViewportSize({ width: 740, height: 400 })
  const viewMenu = page.getByRole('menu', { name: 'View' })
  await expect.poll(async () => {
    const box = await viewMenu.boundingBox()
    return !!box && box.x >= 0 && box.x + box.width <= 740 && box.y >= 0 && box.y + box.height <= 400
  }).toBe(true)
  await page.getByRole('menuitemcheckbox', { name: 'Dark mode' }).tap()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(top.getByRole('button', { name: 'Download' })).toBeInViewport()
})

test('long-presses a local design to rename, duplicate, pin, and confirm deletion', async ({ page, context }) => {
  await openSquare(page)
  await expect(page.getByRole('status', { name: 'Saved on this device' })).toBeAttached()
  await page.goto('/')
  const section = page.getByRole('region', { name: 'My designs' })
  await expect(section.getByRole('button', { name: 'Restore project' })).toBeVisible()
  await expect(section.getByRole('button', { name: /Delete/ })).toHaveCount(0)
  const session = await context.newCDPSession(page)
  const card = (title: string) => section.getByText(title, { exact: true })
  const openActions = async (title: string) => {
    await card(title).scrollIntoViewIfNeeded()
    const box = (await card(title).boundingBox())!
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] })
    const menu = page.getByRole('menu', { name: title, exact: true })
    await expect(menu).toBeVisible()
    await menu.dispatchEvent('mousedown', { bubbles: true })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(menu).toBeVisible()
    await expect(page.locator('[data-doory-modal]')).toHaveCount(0)
    const popup = (await menu.boundingBox())!
    const viewport = page.viewportSize()!
    expect(popup.width).toBeLessThanOrEqual(185)
    expect(popup.y + popup.height).toBeLessThanOrEqual(viewport.height)
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('')
    return menu
  }
  await (await openActions('Untitled design')).getByRole('menuitem', { name: 'Rename', exact: true }).tap()
  await page.getByRole('textbox', { name: 'Design name' }).fill('Weekend poster')
  await page.getByRole('button', { name: 'Save', exact: true }).tap()
  await expect(card('Weekend poster')).toBeVisible()
  await (await openActions('Weekend poster')).getByRole('menuitem', { name: 'Duplicate', exact: true }).tap()
  await expect(card('Weekend poster copy')).toBeVisible()
  await expect(section.getByRole('link').first()).toContainText('Weekend poster copy')
  await (await openActions('Weekend poster')).getByRole('menuitem', { name: 'Pin', exact: true }).tap()
  await expect(section.locator('[data-pinned]')).toHaveCount(1)
  await page.reload()
  await expect(section.getByRole('link').first()).toHaveText(/Weekend poster(?! copy)/)
  await (await openActions('Weekend poster copy')).getByRole('menuitem', { name: 'Delete', exact: true }).tap()
  const confirmation = page.getByRole('alertdialog')
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).tap()
  await expect(card('Weekend poster copy')).toBeVisible()
  await (await openActions('Weekend poster copy')).getByRole('menuitem', { name: 'Delete', exact: true }).tap()
  await confirmation.getByRole('button', { name: 'Delete design' }).tap()
  await expect(card('Weekend poster copy')).toHaveCount(0)
  await expect(card('Weekend poster')).toBeVisible()
})

test('drags a newly inserted GIF immediately and keeps it animated after reopening', async ({ page, context }) => {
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
  const art = (await page.locator('[data-artboard]').boundingBox())!
  const before = await page.evaluate(({ x, y }) => {
    const editor = window.__doory_collab!.engine
    const image = editor.activeView()!.canvas.getObjects()[0]
    const center = image.getCenterPoint()
    return { left: image.left, x: x + center.x * editor.state.zoom, y: y + center.y * editor.state.zoom }
  }, art)
  const session = await context.newCDPSession(page)
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: before.x, y: before.y }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: before.x + 32, y: before.y + 24 }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => page.evaluate(() => window.__doory_collab!.engine.activeView()!.canvas.getObjects()[0].left)).toBeGreaterThan(before.left + 10)
  expect((await page.locator('[data-artboard]').boundingBox())?.x).toBeCloseTo(art.x, 2)
  await expect(page.getByRole('status', { name: 'Saved on this device' })).toBeAttached()
  await page.goto('/')
  await page.getByRole('link', { name: /Untitled design/ }).tap()
  await checkFrames()
})

test('pans over an unselected shape, drags after a tap, and pinches without moving the shape', async ({ page, context }) => {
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
  const initialBoard = (await artboard.boundingBox())!
  await drag(center.x, center.y, 15, 17)
  await expect.poll(async () => (await artboard.boundingBox())!.x).toBeGreaterThan(initialBoard.x + 10)
  expect(await geometry()).toEqual(initial)
  center = await shapeCenter()
  await touch('touchStart', [{ ...center, id: 1 }])
  await touch('touchEnd', [])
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

test('offers still formats and plays the GIF in both export previews', async ({ page }) => {
  await page.goto('/create?w=192&h=192')
  await expect(page.locator('canvas.upper-canvas')).toBeVisible()
  await page.getByTestId('ed-add-entry-image').tap()
  const chosen = page.waitForEvent('filechooser')
  await page.getByTestId('upload-zone').tap()
  await (await chosen).setFiles({ name: 'color-loop.gif', mimeType: 'image/gif', buffer: gif })
  await page.getByRole('button', { name: 'color-loop.gif' }).tap()
  await page.getByTestId('ed-share').tap()
  const quick = page.getByRole('menuitem', { name: /Quick export/ })
  await expect(quick).toContainText('GIF · 192 × 192')
  for (const id of ['png', 'jpg', 'webp', 'pdf', 'svg', 'video']) {
    await expect(page.locator(`[data-item="${id}"]`)).toBeVisible()
  }
  const still = page.waitForEvent('download')
  await page.locator('[data-item="png"]').tap()
  expect((await still).suggestedFilename()).toMatch(/\.png$/)
  await page.getByTestId('ed-share').tap()
  await page.locator('[data-item="more"]').tap()
  const preview = page.getByTestId('download-animated-preview')
  await expect(preview).toBeVisible()
  const previewColors = new Set<string>()
  await expect.poll(async () => {
    const color = await preview.evaluate((element: HTMLCanvasElement) => {
      const pixels = element.getContext('2d')!.getImageData(element.width / 2, element.height / 2, 1, 1)
      return [...pixels.data].join(',')
    })
    previewColors.add(color)
    return [...previewColors].sort()
  }, { intervals: [70, 100, 130] }).toEqual(['0,0,255,255', '255,0,0,255'])
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).tap()

  await page.getByTestId('ed-share').tap()
  const downloaded = page.waitForEvent('download')
  await quick.tap()
  const overlay = page.getByRole('dialog', { name: 'Export saved' })
  await expect(overlay.getByRole('img', { name: 'Export preview' })).toBeVisible()
  const file = await downloaded
  expect(file.suggestedFilename()).toMatch(/\.gif$/)
  const bytes = await readFile(await file.path())
  const pixels = await page.evaluate(async (bytes) => {
    const decoder = new ImageDecoder({ type: 'image/gif', data: new Uint8Array(bytes) })
    await decoder.tracks.ready
    const count = decoder.tracks.selectedTrack?.frameCount ?? 0
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 192
    const ctx = canvas.getContext('2d')!
    const colors = new Set<string>()
    try {
      for (let i = 0; i < Math.min(count, 12); i++) {
        const { image } = await decoder.decode({ frameIndex: i })
        ctx.drawImage(image, 0, 0)
        image.close()
        colors.add([...ctx.getImageData(96, 96, 1, 1).data].join(','))
      }
      return [...colors].sort()
    } finally {
      decoder.close()
    }
  }, [...bytes])
  expect(pixels).toEqual(['0,0,255,255', '255,0,0,255'])
  await overlay.getByRole('button', { name: 'Close', exact: true }).tap()
  await expect(overlay).toHaveCount(0)
})

test('opens the compact image actions, snaps to the painted edge, and saves on Android Back', async ({ page, context }) => {
  await page.goto('/create?w=192&h=192')
  await expect(page.locator('canvas.upper-canvas')).toBeVisible()
  await page.getByTestId('ed-add-entry-image').tap()
  const chosen = page.waitForEvent('filechooser')
  await page.getByTestId('upload-zone').tap()
  // A valid GIF comment extension pushes the fixture above the former 10 MiB Android cap.
  const comment = Buffer.alloc(11 * 1024 * 1024)
  for (let index = 0; index < comment.length; index += 256) comment[index] = 255
  const largeGif = Buffer.concat([gif.subarray(0, -1), Buffer.from([0x21, 0xfe]), comment, Buffer.from([0, 0x3b])])
  await (await chosen).setFiles({ name: 'large-loop.gif', mimeType: 'application/octet-stream', buffer: largeGif })
  await page.getByRole('button', { name: 'large-loop.gif' }).tap()
  const imageInfo = () => page.evaluate(() => {
    const engine = window.__doory_collab!.engine
    const objects = engine.activeView()!.canvas.getObjects()
    const image = objects[0]
    if (!image) return null
    const board = document.querySelector('[data-artboard]')!.getBoundingClientRect()
    const [a, b, , d, x, y] = image.calcTransformMatrix()
    return {
      x: board.left + x * engine.state.zoom, y: board.top + y * engine.state.zoom,
      right: x + Math.abs(a) * image.width / 2,
      bottom: y + (Math.abs(b) * image.width + Math.abs(d) * image.height) / 2,
      zoom: engine.state.zoom, angle: image.angle, flipX: image.flipX, locked: image.lockMovementX, count: objects.length,
    }
  })
  await expect.poll(imageInfo).not.toBeNull()
  const session = await context.newCDPSession(page)
  const info = (await imageInfo())!
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: info.x, y: info.y }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{
    x: info.x + (192 - info.right) * info.zoom - 2, y: info.y + (192 - info.bottom) * info.zoom - 2,
  }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(async () => (await imageInfo())!.right).toBeCloseTo(192, 3)
  await expect.poll(async () => (await imageInfo())!.bottom).toBeCloseTo(192, 3)

  const menu = page.getByRole('menu', { name: 'Image actions' })
  const openMenu = async () => {
    const { x, y } = (await imageInfo())!
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await expect(menu).toBeVisible()
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(menu).toBeVisible()
    await expect(page.locator('[data-doory-modal]')).toHaveCount(0)
  }
  await openMenu()
  await menu.getByRole('menuitem', { name: 'Mirror' }).tap()
  await expect.poll(async () => (await imageInfo())!.flipX).toBe(true)
  await openMenu()
  await menu.getByRole('menuitem', { name: /Rotate/ }).tap()
  await expect.poll(async () => (await imageInfo())!.angle).toBe(90)
  await openMenu()
  await menu.getByRole('menuitem', { name: 'Lock', exact: true }).tap()
  await expect.poll(async () => (await imageInfo())!.locked).toBe(true)
  await openMenu()
  await menu.getByRole('menuitem', { name: 'Unlock' }).tap()
  await expect.poll(async () => (await imageInfo())!.locked).toBe(false)
  await openMenu()
  await menu.getByRole('menuitem', { name: 'Duplicate' }).tap()
  await expect.poll(async () => (await imageInfo())!.count).toBe(2)
  // The duplicate is offset to the bottom right and overlaps the original's centre.
  await openMenu()
  await menu.getByRole('menuitem', { name: 'Delete' }).tap()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect.poll(async () => (await imageInfo())!.count).toBe(1)
  await openMenu()
  const back = () => page.evaluate(() => { window.dispatchEvent(new Event('doory:android-back')) })
  await back()
  await expect(page.locator('canvas.upper-canvas')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.__doory_collab!.engine.state.selection.ids.length)).toBe(0)
  await back()
  await expect(page.getByRole('heading', { name: 'Social media sizes' })).toBeVisible()
  await page.getByRole('region', { name: 'My designs' }).getByRole('link').first().tap()
  await expect(page.locator('canvas.upper-canvas')).toBeVisible()
  await expect.poll(async () => (await imageInfo())?.count).toBe(1)
})

test('paints a GIF through the last pixel at all four page edges at high zoom', async ({ page }) => {
  await openSquare(page)
  await page.getByTestId('ed-add-entry-image').tap()
  const chosen = page.waitForEvent('filechooser')
  await page.getByTestId('upload-zone').tap()
  await (await chosen).setFiles({ name: 'edge-loop.gif', mimeType: 'image/gif', buffer: gif })
  await page.getByRole('button', { name: 'edge-loop.gif' }).tap()
  await expect.poll(() => page.evaluate(() => window.__doory_collab?.engine.activeView()?.canvas.getObjects()[0]?.getElement?.() instanceof HTMLCanvasElement)).toBe(true)
  const corners = await page.evaluate(() => {
    const engine = window.__doory_collab!.engine
    engine.clearSelection()
    const view = engine.activeView()!
    const { canvas } = view
    const size = engine.pageSizeOf(engine.state.activePageId)
    const dpr = canvas.getRetinaScaling()
    const image = canvas.getObjects()[0]
    // Move the opaque GIF to each corner and inspect the live viewport after the page mask is applied.
    return [1, 4, 8].flatMap((zoom) => [false, true].flatMap((right) => [false, true].map((bottom) => {
      const [a, , , d] = image.calcTransformMatrix()
      const width = image.width * a
      const height = image.height * d
      image.left = right ? size.width - width / 2 : width / 2
      image.top = bottom ? size.height - height / 2 : height / 2
      image.setCoords()
      const x = (right ? size.width * zoom : 0) - 64
      const y = (bottom ? size.height * zoom : 0) - 64
      view.setLayout(zoom, { x, y, width: 128, height: 128 })
      canvas.renderAll()
      const edge = Math.round(64 * dpr)
      const ctx = canvas.lowerCanvasEl.getContext('2d')!
      const rgba = [...ctx.getImageData(edge - Number(right), edge - Number(bottom), 1, 1).data]
      return { zoom, right, bottom, rgba }
    })))
  })
  for (const { rgba, ...corner } of corners) {
    expect([rgba[1], rgba[3]], JSON.stringify({ ...corner, rgba })).toEqual([0, 255])
  }
})

test('imports a reusable search result and shares a moving export', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => true })
    Object.defineProperty(navigator, 'share', {
      value: async ({ files }: ShareData) => {
        const file = files![0]
        const decoder = new ImageDecoder({ type: file.type, data: await file.arrayBuffer() })
        await decoder.tracks.ready
        document.body.dataset.sharedExport = `${file.name}|${file.type}|${decoder.tracks.selectedTrack?.frameCount}`
        decoder.close()
      },
    })
  })
  const url = 'https://upload.wikimedia.org/wikipedia/commons/test/Test_loop.gif'
  const thumb = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/test/Test_loop.gif/250px-Test_loop.gif'
  const searchInfo = {
    mime: 'image/gif', size: gif.length, url, thumburl: thumb, metadata: [{ name: 'frameCount', value: 2 }],
    descriptionurl: 'https://commons.wikimedia.org/wiki/File:Test_loop.gif',
  }
  await page.route('https://commons.wikimedia.org/w/api.php?*', (route) => route.fulfill({
    json: { query: { pages: [
      { title: 'File:Test_loop.gif', imageinfo: [{ ...searchInfo, extmetadata: { License: { value: 'cc0' } } }] },
      { title: 'File:Restricted.gif', imageinfo: [{ ...searchInfo, extmetadata: { License: { value: 'cc-by-sa-4.0' } } }] },
      { title: 'File:Still.gif', imageinfo: [{ ...searchInfo, metadata: [{ name: 'frameCount', value: 1 }], extmetadata: { License: { value: 'cc0' } } }] },
    ] } },
    headers: { 'Access-Control-Allow-Origin': '*' },
  }))
  await page.route(url, (route) => route.fulfill({ body: gif, contentType: 'image/gif', headers: { 'Access-Control-Allow-Origin': '*' } }))
  await page.route(thumb, (route) => route.fulfill({ body: gif, contentType: 'image/gif' }))
  await page.goto('/create?w=192&h=192')
  await expect(page.locator('canvas.upper-canvas')).toBeVisible()
  await page.getByTestId('ed-add-entry-image').tap()
  await page.getByRole('tab', { name: 'GIFs' }).tap()
  await page.getByRole('searchbox', { name: 'Search GIFs' }).fill('loop')
  await page.getByRole('button', { name: 'Search', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Add Restricted' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add Still' })).toHaveCount(0)
  const result = page.getByRole('button', { name: 'Add Test loop' })
  await expect(result.locator('img')).toHaveAttribute('src', thumb)
  await result.tap()
  await expect.poll(() => page.evaluate(() => window.__doory_collab?.engine.getDocument().pages[0].objects[0]?.src)).toMatch(/^idb:\/\//)
  await page.getByTestId('ed-share').tap()
  const post = page.getByRole('menuitem', { name: /Export and post/ })
  await expect(post).toContainText('GIF · 192 × 192')
  await post.tap()
  await expect(page.locator('body')).toHaveAttribute('data-shared-export', /\.gif\|image\/gif\|[2-9]/)
})
