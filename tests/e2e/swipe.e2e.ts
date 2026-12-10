/**
 * Swipe navigation with REAL touch input (Chromium touch emulation via CDP,
 * so touch-action, scrolling and pointer events behave as on a touchscreen).
 * Photos: swipe inside the photo = next/previous photo of the same model.
 * Models: swipe outside the photo on the model page = next/previous model.
 */
import type { Browser, BrowserContext, CDPSession, Locator, Page } from "playwright-core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { service } from "../helpers/fixtures"
import { BASE, chromium, findLeaks, noHorizontalOverflow } from "./helpers"

let browser: Browser
// [slug, model, photos]; brand "SwipeBrand", appended at the end of the catalogue in this order
const SEED = [["test-swipe-a", "Swipe A", 3], ["test-swipe-b", "Swipe B", 1], ["test-swipe-c", "Swipe C", 2], ["test-swipe-d", "Swipe D", 0]] as const
const COLOURS = ["#dc2626", "#2563eb", "#16a34a"]

beforeAll(async () => {
  browser = await chromium.launch()
  await service.from("motorcycles").delete().like("slug", "test-swipe-%")
  const pngs: Buffer[] = []
  const p = await browser.newPage({ viewport: { width: 400, height: 300 } })
  for (const c of COLOURS) {
    await p.setContent(`<body style="margin:0"><div style="width:400px;height:300px;background:${c}"></div></body>`)
    pngs.push(await p.screenshot())
  }
  await p.close()
  for (const [i, [slug, model, photos]] of SEED.entries()) {
    const { data: m, error } = await service.from("motorcycles").insert({
      slug, brand: "SwipeBrand", model, category: "Skuter", is_active: true, display_order: 5001 + i,
      deposit_min_sen: 50_000, deposit_max_sen: 300_000, deposit_step_sen: 10_000, cash_price_sen: 700_000,
    }).select("id").single()
    if (error) throw error
    await service.from("motorcycle_prices").insert({ motorcycle_id: m.id, selling_price_sen: 750_000 })
    for (let k = 0; k < photos; k++) {
      const path = `motorcycles/${m.id}/${crypto.randomUUID()}.png`
      const up = await service.storage.from("motorcycle-images").upload(path, pngs[k], { contentType: "image/png" })
      if (up.error) throw up.error
      await service.from("motorcycle_images").insert({ motorcycle_id: m.id, storage_path: path, alt_text: `${model} gambar ${k + 1}`, is_primary: k === 0, sort_order: k })
    }
  }
})
afterAll(async () => {
  const { data } = await service.from("motorcycle_images").select("storage_path, motorcycles!inner(slug)").like("motorcycles.slug", "test-swipe-%")
  if (data?.length) await service.storage.from("motorcycle-images").remove(data.map((d) => d.storage_path))
  await service.from("motorcycles").delete().like("slug", "test-swipe-%")
  await browser.close()
})

type Touch = { ctx: BrowserContext; page: Page; cdp: CDPSession }
async function touchPage(path: string, viewport = { width: 390, height: 844 }): Promise<Touch> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport, hasTouch: true, isMobile: viewport.width < 700 })
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await page.goto(path)
  await page.waitForLoadState("load")
  await page.waitForTimeout(400) // hydration
  return { ctx, page, cdp }
}

/** A real finger gesture: touchstart, moves over `ms`, touchend. */
async function swipe({ page, cdp }: Touch, from: { x: number; y: number }, dx: number, dy = 0, ms = 250, steps = 10) {
  const pt = (k: number) => ({ x: Math.round(from.x + (dx * k) / steps), y: Math.round(from.y + (dy * k) / steps) })
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt(0)] })
  for (let k = 1; k <= steps; k++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [pt(k)] })
    await page.waitForTimeout(ms / steps)
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await page.waitForTimeout(450) // let the transition / navigation settle
}
async function centre(l: Locator) {
  await l.scrollIntoViewIfNeeded()
  const b = (await l.boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
const counter = (scope: Locator | Page) => scope.getByTestId("image-counter").first().innerText().then((t) => t.replace(/\s|Gambar/g, ""))
const path = (page: Page) => new URL(page.url()).pathname
const activeOrder = async () => (await service.from("motorcycles").select("slug").eq("is_active", true).order("display_order").order("brand").order("model")).data!.map((m) => m.slug)

describe("photo swipe on catalogue cards", () => {
  it("changes only that card's photo in every grid view, stops at first/last photo, never opens or changes a model", async () => {
    for (const grid of ["2", "1", "4"]) {
      const t = await touchPage("/katalog?q=swipe")
      await t.page.evaluate((g) => { localStorage.setItem("fr-katalog-grid", g) }, grid)
      await t.page.reload(); await t.page.waitForTimeout(500)
      const cardA = t.page.getByTestId("moto-card").filter({ hasText: "Swipe A" })
      const photoA = cardA.getByTestId("image-carousel")
      const before = await t.page.getByTestId("moto-card").locator("h3").allInnerTexts()
      expect(await counter(cardA)).toBe("1/3")

      // right swipe on the first photo: stays on photo 1 (no wrap, no other model)
      await swipe(t, await centre(photoA), 120)
      expect(await counter(cardA)).toBe("1/3")
      // left, left: photo 2 then 3
      await swipe(t, await centre(photoA), -120)
      expect(await counter(cardA)).toBe("2/3")
      await swipe(t, await centre(photoA), -120)
      expect(await counter(cardA)).toBe("3/3")
      // past the last photo: stays on 3/3 and does NOT move to model B
      await swipe(t, await centre(photoA), -120)
      expect(await counter(cardA)).toBe("3/3")
      expect(path(t.page)).toBe("/katalog")
      // other cards untouched, order unchanged
      expect(await counter(t.page.getByTestId("moto-card").filter({ hasText: "Swipe C" }))).toBe("1/2")
      expect(await t.page.getByTestId("moto-card").locator("h3").allInnerTexts()).toEqual(before)
      // too short a move: nothing happens
      await swipe(t, await centre(photoA), 25, 0, 600)
      expect(await counter(cardA)).toBe("3/3")
      expect(await noHorizontalOverflow(t.page)).toBe(true)
      await t.ctx.close()
    }
  })

  it("vertical swipe on a photo scrolls the page; a tap on the photo still opens the model", async () => {
    const t = await touchPage("/katalog?q=swipe")
    const cardA = t.page.getByTestId("moto-card").filter({ hasText: "Swipe A" })
    const start = await centre(cardA.getByTestId("image-carousel"))
    const y0 = await t.page.evaluate(() => window.scrollY)
    await swipe(t, start, 0, -250)
    expect(await t.page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 100)
    expect(await counter(cardA)).toBe("1/3")
    await cardA.getByTestId("image-carousel").tap()
    await t.page.waitForURL(/\/motor\/test-swipe-a\?q=swipe$/)
    await t.ctx.close()
  })
})

describe("model page: photo swipe vs model swipe", () => {
  it("photo swipe changes only the photo; swipe outside the photo changes the model (search results order); first/last limits", async () => {
    const t = await touchPage("/motor/test-swipe-a?q=swipe")
    const { page } = t
    expect(await page.getByTestId("model-position").innerText()).toMatch(/1 \/ 4/)
    const gallery = page.getByTestId("image-carousel")
    const title = page.locator("h1")

    // A. gesture starts on the photo → photo changes, model stays
    await swipe(t, await centre(gallery), -150)
    expect(await counter(page)).toBe("2/3")
    expect(path(page)).toBe("/motor/test-swipe-a")
    expect(await page.locator("[data-testid=thumb][aria-current=true]").getAttribute("aria-label")).toBe("Gambar 2")
    await swipe(t, await centre(gallery), -150)
    await swipe(t, await centre(gallery), -150) // past the last photo
    expect(await counter(page)).toBe("3/3")
    expect(path(page)).toBe("/motor/test-swipe-a")
    await swipe(t, await centre(gallery), 150)
    await swipe(t, await centre(gallery), 150)
    await swipe(t, await centre(gallery), 150) // past the first photo
    expect(await counter(page)).toBe("1/3")
    expect(path(page)).toBe("/motor/test-swipe-a")

    // first model: swipe right outside the photo stays (no jump to the last model)
    await swipe(t, await centre(title), 160)
    expect(path(page)).toBe("/motor/test-swipe-a")
    expect(await page.getByTestId("model-edge").innerText()).toBe("Ini model pertama")

    // B. gesture starts outside the photo → next model, photo index untouched
    await swipe(t, await centre(title), -160)
    await page.waitForURL(/\/motor\/test-swipe-b\?q=swipe$/)
    await page.waitForTimeout(400)
    expect(await page.locator("h1").innerText()).toBe("SwipeBrand Swipe B")
    expect(await page.getByTestId("model-position").innerText()).toMatch(/2 \/ 4/)
    // and back
    await swipe(t, await centre(page.locator("h1")), 160)
    await page.waitForURL(/\/motor\/test-swipe-a\?q=swipe$/)
    await page.waitForTimeout(400)
    expect(await counter(page)).toBe("1/3")

    // next-button path to the last result, then swipe left stays
    for (const s of ["b", "c", "d"]) {
      await page.getByTestId("model-next").click()
      await page.waitForURL(new RegExp(`/motor/test-swipe-${s}\\?q=swipe$`))
    }
    await page.waitForTimeout(400)
    expect(await page.getByTestId("model-position").innerText()).toMatch(/4 \/ 4/)
    expect(await page.getByTestId("model-next").count()).toBe(0)
    await swipe(t, await centre(page.locator("h1")), -160)
    expect(path(page)).toBe("/motor/test-swipe-d")
    expect(await page.getByTestId("model-edge").innerText()).toBe("Ini model terakhir")
    // model with no photo: the placeholder still belongs to the photos (swipe there does nothing)
    await swipe(t, await centre(page.locator("[data-swipe-zone]").first()), 160)
    expect(path(page)).toBe("/motor/test-swipe-d")
    // previous button
    await page.getByTestId("model-prev").click()
    await page.waitForURL(/\/motor\/test-swipe-c\?q=swipe$/)
    // back to the search results
    expect(await page.getByRole("link", { name: "Hasil carian" }).getAttribute("href")).toBe("/katalog?q=swipe")
    expect(findLeaks(await page.content())).toEqual([])
    await t.ctx.close()
  })

  it("without a search, follows the admin catalogue order", async () => {
    const order = await activeOrder()
    const i = order.indexOf("test-swipe-b")
    const t = await touchPage("/motor/test-swipe-b")
    expect(await t.page.getByTestId("model-position").innerText()).toMatch(new RegExp(`${i + 1} / ${order.length}`))
    await swipe(t, await centre(t.page.locator("h1")), 160)
    await t.page.waitForURL(new RegExp(`/motor/${order[i - 1]}$`))
    await t.ctx.close()
  })

  it("vertical scrolling, the deposit slider, typing and the open menu never change the model", async () => {
    const t = await touchPage("/motor/test-swipe-b?q=swipe")
    const { page } = t
    // vertical scroll outside the photo
    const y0 = await page.evaluate(() => window.scrollY)
    await swipe(t, await centre(page.locator("h1")), 0, -300)
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 100)
    expect(path(page)).toBe("/motor/test-swipe-b")
    // a diagonal, mostly vertical move is a scroll too
    await swipe(t, await centre(page.locator("h1")), -70, -110)
    expect(path(page)).toBe("/motor/test-swipe-b")

    // horizontal drag on the deposit slider moves the slider, not the model
    const slider = page.locator("input[type=range]").first()
    const before = await slider.inputValue()
    const sb = (await slider.boundingBox())!
    await slider.scrollIntoViewIfNeeded()
    const s2 = (await slider.boundingBox())!
    await swipe(t, { x: s2.x + 12, y: s2.y + s2.height / 2 }, Math.min(200, sb.width - 30))
    expect(await slider.inputValue()).not.toBe(before)
    expect(path(page)).toBe("/motor/test-swipe-b")

    // typing in a field: swipe is ignored
    const deposit = page.getByRole("spinbutton").first()
    if (await deposit.count()) {
      await deposit.focus()
      await swipe(t, await centre(page.locator("h1")), -160)
      expect(path(page)).toBe("/motor/test-swipe-b")
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    }

    // menu open: swipe is ignored
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.getByRole("button", { name: "Buka menu" }).click()
    await swipe(t, await centre(page.locator("h1")), -160)
    expect(path(page)).toBe("/motor/test-swipe-b")
    await page.getByRole("button", { name: "Tutup menu" }).click()
    // menu closed again: swipe works
    await swipe(t, await centre(page.locator("h1")), -160)
    await page.waitForURL(/\/motor\/test-swipe-c\?q=swipe$/)
    await t.ctx.close()
  })

  it("works on a tablet (768 × 1024, touch) and phones (360 / 430)", async () => {
    for (const vp of [{ width: 768, height: 1024 }, { width: 360, height: 740 }, { width: 430, height: 932 }]) {
      const t = await touchPage("/motor/test-swipe-a?q=swipe", vp)
      await swipe(t, await centre(t.page.getByTestId("image-carousel")), -150)
      expect(await counter(t.page)).toBe("2/3")
      expect(path(t.page)).toBe("/motor/test-swipe-a")
      await swipe(t, await centre(t.page.locator("h1")), -160)
      await t.page.waitForURL(/\/motor\/test-swipe-b\?q=swipe$/)
      expect(await noHorizontalOverflow(t.page)).toBe(true)
      await t.ctx.close()
    }
  })
})

describe("desktop (mouse)", () => {
  it("keeps thumbnails and arrows; mouse drags never change the model; next/previous buttons do", async () => {
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 } })
    const page = await ctx.newPage()
    await page.goto("/motor/test-swipe-a?q=swipe")
    await page.waitForTimeout(500)
    await page.getByTestId("thumb").nth(2).click()
    expect(await counter(page)).toBe("3/3")
    await page.getByTestId("photo-prev").click()
    expect(await counter(page)).toBe("2/3")
    // text selection drag across the title does not navigate
    const h = (await page.locator("h1").boundingBox())!
    await page.mouse.move(h.x + h.width - 5, h.y + h.height / 2)
    await page.mouse.down()
    await page.mouse.move(h.x + 5, h.y + h.height / 2, { steps: 10 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    expect(path(page)).toBe("/motor/test-swipe-a")
    await page.getByTestId("model-next").click()
    await page.waitForURL(/\/motor\/test-swipe-b\?q=swipe$/)
    // catalogue cards: arrows appear on hover and change the photo
    await page.goto("/katalog?q=swipe")
    await page.waitForTimeout(500)
    const cardA = page.getByTestId("moto-card").filter({ hasText: "Swipe A" })
    await cardA.getByTestId("image-carousel").hover()
    await cardA.getByTestId("photo-next").click()
    expect(await counter(cardA)).toBe("2/3")
    expect(path(page)).toBe("/katalog")
    await ctx.close()
  })
})
