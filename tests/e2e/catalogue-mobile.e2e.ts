/**
 * Catalogue on phones: 1 / 2 / 4 grid views (saved per browser), sticky
 * search with instant results, filters, admin order, tablet and desktop.
 */
import type { Browser, BrowserContext, Page } from "playwright-core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { service } from "../helpers/fixtures"
import { BASE, chromium, findLeaks, noHorizontalOverflow } from "./helpers"

let browser: Browser
const SEED = [
  // [slug suffix, brand, model, category, order, stock]
  ["01", "GridBrand", "Grid 01", "Skuter", 1005, "ready_stock"],
  ["02", "GridBrand", "Grid 02", "Kapcai", 1001, "pre_order"],
  ["03", "GridBrand", "Grid 03", "Skuter", 1007, "out_of_stock"],
  ["04", "GridBrand", "Grid 04 Super Panjang Edisi Istimewa 2026", "Kapcai", 1003, "ready_stock"],
  ["05", "OtherBrand", "Other 05", "Skuter", 1002, null],
  ["06", "OtherBrand", "Other 06", "Kapcai", 1006, "ready_stock"],
  ["07", "OtherBrand", "Other 07", "Skuter", 1004, "pre_order"],
] as const

beforeAll(async () => {
  browser = await chromium.launch()
  await service.from("motorcycles").delete().like("slug", "test-grid-%")
  const { data, error } = await service.from("motorcycles").insert(SEED.map(([s, brand, model, category, display_order, stock_status], i) => ({
    slug: `test-grid-${s}`, brand, model, category, display_order, stock_status, is_active: true,
    short_description: "Motosikal ujian paparan grid",
    deposit_min_sen: 50_000, deposit_max_sen: 300_000, deposit_step_sen: 10_000,
    cash_price_sen: 600_000 + i * 10_000, cash_discount_sen: i % 2 ? 20_000 : 0,
  }))).select("id")
  if (error) throw error
  await service.from("motorcycle_prices").insert(data.map((m, i) => ({ motorcycle_id: m.id, selling_price_sen: 650_000 + i * 10_000 })))
})
afterAll(async () => {
  await service.from("motorcycles").delete().like("slug", "test-grid-%")
  await browser.close()
})

const PHONES = [{ width: 360, height: 740 }, { width: 390, height: 844 }, { width: 430, height: 932 }]

async function open(viewport: { width: number; height: number }, ctx?: BrowserContext): Promise<{ ctx: BrowserContext; page: Page }> {
  const c = ctx ?? await browser.newContext({ baseURL: BASE, viewport, isMobile: viewport.width < 640, hasTouch: viewport.width < 640 })
  const page = await c.newPage()
  await page.goto("/katalog")
  await ready(page)
  return { ctx: c, page }
}

/** Waits until the catalogue is interactive (React has hydrated it). */
const ready = (page: Page) => page.locator("[data-ready]").waitFor({ state: "attached" })
const columns = (page: Page) => page.getByTestId("catalogue-grid").evaluate((g) => getComputedStyle(g).gridTemplateColumns.split(" ").length)
const count = async (page: Page) => Number((await page.getByTestId("result-count").innerText()).match(/\d+/)![0])
const names = (page: Page) => page.getByTestId("moto-card").locator("h3").allInnerTexts()
const pressed = (page: Page) => page.getByTestId("grid-switcher").locator("[aria-pressed=true]").getAttribute("data-grid-option")
const choose = (page: Page, g: "1" | "2" | "4") => page.locator(`[data-grid-option="${g}"]`).click()
const activeTotal = async () => (await service.from("motorcycles").select("id", { count: "exact", head: true }).eq("is_active", true)).count!

/** Every card's content stays inside the card (nothing cut off sideways) and key items are visible. */
async function cardsIntact(page: Page) {
  return page.getByTestId("moto-card").evaluateAll((cards) => cards.slice(0, 8).flatMap((card) => {
    const box = card.getBoundingClientRect()
    const problems: string[] = []
    for (const el of card.querySelectorAll<HTMLElement>("*")) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || getComputedStyle(el).position === "absolute" && el.classList.contains("sr-only")) continue
      if (r.right > box.right + 1 || r.left < box.left - 1) problems.push(`${card.querySelector("h3")?.textContent}: ${el.tagName}.${el.className.toString().slice(0, 40)} overflows`)
    }
    const price = card.querySelector<HTMLElement>("[data-testid=card-cash-price]")
    if (price && price.scrollWidth > price.clientWidth + 1) problems.push("cash price clipped")
    const wa = card.querySelector<HTMLAnchorElement>("a[href*='wa.me']")
    if (wa) {
      const w = wa.getBoundingClientRect()
      if (w.width < 44 || w.height < 44) problems.push(`WhatsApp button too small ${w.width}x${w.height}`)
    }
    return problems
  }))
}

describe("catalogue on phones", () => {
  it("1 / 2 / 4 views at 360, 390 and 430 px: columns, no sideways scroll, readable cards, 2 × 2 fits a screen", async () => {
    for (const vp of PHONES) {
      const { ctx, page } = await open(vp)
      // default: 2 per row
      expect(await columns(page)).toBe(2)
      expect(await pressed(page)).toBe("2")
      expect(await noHorizontalOverflow(page)).toBe(true)
      expect(await cardsIntact(page)).toEqual([])

      await choose(page, "1")
      expect(await columns(page)).toBe(1)
      expect(await pressed(page)).toBe("1")
      expect(await noHorizontalOverflow(page)).toBe(true)
      expect(await cardsIntact(page)).toEqual([])
      // large card: image nearly full width
      const img1 = (await page.getByTestId("moto-card").first().locator("a").first().boundingBox())!
      expect(img1.width).toBeGreaterThan(vp.width - 40)

      await choose(page, "4")
      expect(await columns(page)).toBe(2)
      expect(await pressed(page)).toBe("4")
      expect(await noHorizontalOverflow(page)).toBe(true)
      expect(await cardsIntact(page)).toEqual([])
      // two rows of compact cards fit under the header + search bar
      const bar = (await page.getByTestId("catalogue-toolbar").boundingBox())!
      const heights = await page.getByTestId("moto-card").evaluateAll((c) => c.slice(0, 4).map((e) => e.getBoundingClientRect().height))
      expect(Math.max(...heights) * 2 + 8).toBeLessThanOrEqual(vp.height - (64 + bar.height))

      // compact cards still show stock label, prices and a working WhatsApp button
      const card = page.getByTestId("moto-card").filter({ hasText: "Grid 02" })
      expect(await card.getByTestId("stock-badge").innerText()).toBe("PRE-ORDER")
      expect(await card.getByTestId("card-cash-price").innerText()).toMatch(/Tunai\s*RM5,900\.00\s*RM6,100\.00/)
      expect(await card.innerText()).toMatch(/RM[\d,]+\.\d\d\s*\/bln/)
      expect(await card.locator("a[href*='wa.me']").getAttribute("aria-label")).toBe("WhatsApp tentang GridBrand Grid 02")
    // official WhatsApp glyph on every WhatsApp button (card, header, floating)
    expect(await card.locator("a[href*='wa.me'] svg[data-icon=whatsapp]").count()).toBe(1)
    expect(await page.locator("a[href*='wa.me']:not(:has(svg[data-icon=whatsapp]))").count()).toBe(0)
      // the 2 view is roomier than the 2 × 2 view but still not too tall
      await choose(page, "2")
      const h2 = await page.getByTestId("moto-card").evaluateAll((c) => Math.max(...c.slice(0, 4).map((e) => e.getBoundingClientRect().height)))
      expect(h2).toBeGreaterThanOrEqual(Math.max(...heights))
      expect(h2).toBeLessThan(vp.height * 0.7)
      await ctx.close()
    }
  })

  it("remembers the chosen view after reload, applies it before paint (no layout jump), and only for this browser", async () => {
    const vp = PHONES[1]
    const { ctx, page } = await open(vp)
    await choose(page, "4")
    expect(await page.evaluate(() => localStorage.getItem("fr-katalog-grid"))).toBe("4")

    const errors: string[] = []
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()) })
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value
      }).observe({ type: "layout-shift", buffered: true })
    })
    await page.reload({ waitUntil: "domcontentloaded" })
    // set by the inline script while the HTML was parsed, i.e. before hydration
    expect(await page.locator("[data-catalogue]").getAttribute("data-grid")).toBe("4")
    await ready(page)
    expect(await columns(page)).toBe(2)
    expect(await pressed(page)).toBe("4")
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05)
    expect(errors.filter((e) => /hydrat/i.test(e))).toEqual([])

    // another visitor (separate browser storage) still gets the default view
    const other = await open(vp)
    expect(await pressed(other.page)).toBe("2")
    expect(await other.page.locator("[data-catalogue]").getAttribute("data-grid")).toBeNull()
    await other.ctx.close()

    // switching changes only the cards below the switcher: the switcher itself does not move
    const sw = (await page.getByTestId("grid-switcher").boundingBox())!.y
    await choose(page, "1")
    expect(Math.abs((await page.getByTestId("grid-switcher").boundingBox())!.y - sw)).toBeLessThan(1)
    await ctx.close()
  })

  it("sticky search: reachable while scrolling, instant results without reload, clear, no results, works with every view, keeps admin order", async () => {
    const { ctx, page } = await open(PHONES[0])
    const total = await activeTotal()
    expect(await count(page)).toBe(total)

    // admin "Susunan Katalog" order is respected
    const { data: ordered } = await service.from("motorcycles").select("brand, model").eq("is_active", true).order("display_order").order("brand").order("model")
    await choose(page, "1")
    expect(await names(page)).toEqual(ordered!.map((m) => m.model))

    // scrolled to the bottom: header and search bar both still on screen, not overlapping
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const header = (await page.locator("header").first().boundingBox())!
    const bar = (await page.getByTestId("catalogue-toolbar").boundingBox())!
    expect(header.y).toBe(0)
    expect(bar.y).toBeGreaterThanOrEqual(header.y + header.height - 1)
    expect(bar.y).toBeLessThan(header.height + 2)
    expect(bar.height).toBeLessThanOrEqual(64)

    // instant search, no page reload
    await page.evaluate(() => { (window as unknown as { __same: boolean }).__same = true })
    const search = page.getByTestId("catalogue-search")
    await search.fill("grid 03")
    await expect.poll(() => count(page)).toBe(1)
    expect(await names(page)).toEqual(["Grid 03"])
    expect(page.url()).toContain("q=grid+03")
    expect(await page.evaluate(() => (window as unknown as { __same?: boolean }).__same)).toBe(true)
    // brand and combined words, any case
    await search.fill("OTHERBRAND")
    await expect.poll(() => count(page)).toBe(3)
    await search.fill("otherbrand 06")
    await expect.poll(() => names(page)).toEqual(["Other 06"])
    // the search bar is still on screen after scrolling, and usable without scrolling back up
    expect((await search.boundingBox())!.y).toBeLessThan(140)

    // the one-tap view button in the sticky bar works while scrolled down (2 → 4 → 1 → 2)
    await choose(page, "2")
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    for (const g of ["4", "1", "2"]) {
      await page.getByTestId("grid-cycle").click()
      expect(await page.locator("[data-catalogue]").getAttribute("data-grid")).toBe(g)
      expect(await page.getByTestId("grid-cycle").getAttribute("aria-label")).toContain(g === "4" ? "4 model" : `${g} model sebaris`)
      expect((await page.getByTestId("grid-cycle").boundingBox())!.y).toBeLessThan(140)
    }
    expect(await page.evaluate(() => localStorage.getItem("fr-katalog-grid"))).toBe("2")
    // the floating WhatsApp button is hidden on the phone catalogue (it covered the cards' buttons); header WhatsApp stays
    expect(await page.locator(".floating-wa").isVisible()).toBe(false)
    expect(await page.locator("header a[href*='wa.me']").isVisible()).toBe(true)

    // switch views while a search is active
    await search.fill("grid")
    await expect.poll(() => count(page)).toBe(4)
    for (const g of ["4", "2", "1"] as const) {
      await choose(page, g)
      expect(await count(page)).toBe(4)
      expect(await search.inputValue()).toBe("grid")
      // the 2 × 2 view prefixes the brand to the model name
      expect((await names(page)).map((n) => n.replace(/^GridBrand /, ""))).toEqual(ordered!.filter((m) => m.brand === "GridBrand").map((m) => m.model))
    }

    // clear button
    await page.getByTestId("search-clear").click()
    expect(await search.inputValue()).toBe("")
    await expect.poll(() => count(page)).toBe(total)
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))).toBe("catalogue-search")
    expect(page.url()).not.toContain("q=")

    // no results → message + reset
    await search.fill("tiada-model-zzz")
    await expect.poll(() => page.getByTestId("no-results").isVisible()).toBe(true)
    await page.getByRole("button", { name: "Padam carian & tapisan" }).click()
    await expect.poll(() => count(page)).toBe(total)

    // brand / promo filters next to the search
    await page.getByTestId("filter-toggle").click()
    await page.getByTestId("filter-brand").selectOption("OtherBrand")
    await expect.poll(() => count(page)).toBe(3)
    expect(await page.getByTestId("filter-toggle").getAttribute("aria-label")).toBe("Tapis (1 aktif)")
    await page.getByLabel("Promosi sahaja").check()
    await expect.poll(() => count(page)).toBe(0)
    await page.getByRole("button", { name: "Set semula" }).click()
    await expect.poll(() => count(page)).toBe(total)

    // a shared link restores the search
    await page.goto("/katalog?q=other&brand=OtherBrand")
    await ready(page)
    expect(await count(page)).toBe(3)
    expect(await search.inputValue()).toBe("other")
    expect(findLeaks(await page.content())).toEqual([])
    await ctx.close()
  })

  it("compact card links to the motorcycle page, whose calculator and WhatsApp still work", async () => {
    const { ctx, page } = await open(PHONES[0])
    await choose(page, "4")
    await page.getByTestId("moto-card").filter({ hasText: "Alpha 150" }).getByRole("link", { name: "Butiran" }).click()
    await page.waitForURL(/\/motor\/test-alpha-150$/)
    // (not "networkidle": Next.js link prefetches can stay pending)
    await page.getByTestId("selected-plan").first().waitFor()
    expect(await page.getByTestId("selected-plan").count()).toBeGreaterThan(0)
    expect(await page.locator("a[href*='wa.me']").count()).toBeGreaterThan(0)
    // outside the catalogue the floating WhatsApp button is back
    expect(await page.locator(".floating-wa").isVisible()).toBe(true)
    await ctx.close()
  })
})

describe("catalogue on tablet and desktop", () => {
  it("tablet uses 2 columns, desktop keeps 3 columns with inline filters; neither shows the phone view switcher", async () => {
    for (const [vp, cols] of [[{ width: 768, height: 1024 }, 2], [{ width: 1280, height: 800 }, 3]] as const) {
      const { ctx, page } = await open(vp)
      // a phone preference saved in this browser must not change tablet/desktop
      await page.evaluate(() => localStorage.setItem("fr-katalog-grid", "1"))
      await page.reload()
      await ready(page)
      expect(await columns(page)).toBe(cols)
      expect(await page.getByTestId("grid-switcher").isVisible()).toBe(false)
      expect(await page.getByTestId("grid-cycle").isVisible()).toBe(false)
      expect(await page.locator(".floating-wa").isVisible()).toBe(true)
      // tablet uses the menu button (the full menu no longer squeezes onto two lines)
      expect(await page.getByRole("navigation", { name: "Navigasi utama" }).isVisible()).toBe(vp.width >= 1024)
      expect(await noHorizontalOverflow(page)).toBe(true)
      expect(await page.getByTestId("filter-toggle").isVisible()).toBe(vp.width < 1024)
      expect(await page.getByTestId("filter-brand").isVisible()).toBe(vp.width >= 1024)
      // full card text on larger screens
      expect(await page.getByTestId("moto-card").first().getByRole("link", { name: /Lihat Butiran/ }).isVisible()).toBe(true)
      await page.getByTestId("catalogue-search").fill("grid 0")
      await expect.poll(() => count(page)).toBe(4)
      await ctx.close()
    }
  })
})
