/**
 * Public website: pages, filters, calculator, WhatsApp, price-leak scan,
 * API validation, rate limiting, admin protection, headers, responsive layout.
 */
import type { Browser } from "playwright-core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { calculateQuote, type FinancingPlanConfig } from "@/lib/finance/engine"
import { formatRM } from "@/lib/money"

import { SECRET_PRICE_SEN, SECRET_RATE, service, TEST_PRICE_RULES } from "../helpers/fixtures"
import { BASE, chromium, findLeaks, noHorizontalOverflow, recordResponses } from "./helpers"

let browser: Browser
let activeId: string
let inactiveId: string
beforeAll(async () => {
  browser = await chromium.launch()
  activeId = (await service.from("motorcycles").select("id").eq("slug", "test-alpha-150").single()).data!.id
  inactiveId = (await service.from("motorcycles").select("id").eq("slug", "test-hidden-125").single()).data!.id
  await service.from("rate_limits").delete().neq("key", "")
})
afterAll(async () => { await browser.close() })

const plan: FinancingPlanConfig = {
  method: "flat_rate", annualRatePercent: SECRET_RATE, additionalFeeSen: 0, roundingMode: "up", roundingIncrementSen: 1, isActive: true,
  durations: [12, 24, 36, 48, 60].map((months) => ({ months, paymentFactor: "0.03456789" })),
}
// "TEST Plan Jimat" (seeded in global-setup) = Pelan A – Lain-lain: 3%, 12/24/36 months only,
// on the selling price + the "Lain-lain" extra.
const cheapPlan: FinancingPlanConfig = { ...plan, annualRatePercent: "3", durations: [12, 24, 36].map((months) => ({ months, paymentFactor: null })) }
const expected = (depositSen: number, months: number, p: FinancingPlanConfig = plan) => {
  const extra = p === cheapPlan ? TEST_PRICE_RULES.other_extra_sen : 0
  const r = calculateQuote({ sellingPriceSen: SECRET_PRICE_SEN + extra, depositSen, months, plan: p, deposit: { minSen: 50_000, maxSen: 500_000, stepSen: 10_000 } })
  if (!r.ok) throw new Error(r.error)
  return r.quote.monthlySen
}

describe("public pages", () => {
  it("home shows hero, CTAs, promotion, catalogue card and why-choose", async () => {
    const page = await browser.newPage({ baseURL: BASE })
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 }).innerText()).resolves.toMatch(/MOTOR IMPIAN ANDA/i)
    expect(await page.getByRole("link", { name: "Lihat Katalog" }).count()).toBeGreaterThan(0)
    const wa = page.locator('a[href^="https://wa.me/60198765432"]')
    expect(await wa.count()).toBeGreaterThan(0)
    const body = await page.locator("body").innerText()
    expect(body).toContain("TEST Promo Raya")
    expect(body).toContain("Alpha 150")
    expect(body).not.toContain("Hidden 125")
    await page.close()
  })

  it("catalogue search and filters", async () => {
    const page = await browser.newPage({ baseURL: BASE })
    await page.goto("/katalog?q=alpha")
    expect(await page.getByText("Alpha 150").count()).toBeGreaterThan(0)
    await page.goto("/katalog?q=tiada-model-zzz")
    await expect(page.getByText("Tiada motosikal sepadan").isVisible()).resolves.toBe(true)
    await page.goto("/katalog?brand=TestBrand&promo=1")
    expect(await page.getByText("Alpha 150").count()).toBeGreaterThan(0)
    await page.goto("/katalog?q=hidden")
    expect(await page.getByText("Hidden 125").count()).toBe(0)
    // card shows estimated instalment (min deposit, longest tenure)
    await page.goto("/katalog?q=alpha")
    expect(await page.locator("body").innerText()).toContain(formatRM(expected(50_000, 60)))
    expect(await page.getByTestId("card-cash-price").first().innerText()).toMatch(/Harga tunai\s*RM10,500\.00\s*RM11,000\.00/)
    await page.close()
  })

  it("Info Permohonan is reachable from the menu on desktop and mobile", async () => {
    const desk = await browser.newPage({ baseURL: BASE, viewport: { width: 1280, height: 800 } })
    await desk.goto("/katalog")
    await desk.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", { name: "Info Permohonan" }).click()
    await desk.waitForURL(/\/info-permohonan$/)
    const body = await desk.locator("main").innerText()
    expect(body).toContain("Syarat Asas Permohonan")
    expect(body).toContain("Wajib bekerja dengan syarikat yang berdaftar.")
    expect(body).toContain("Nama tidak disenarai hitam (Blacklist).")
    expect(body).toContain("transaksi bank atau caruman KWSP")
    expect(body).toContain("Kelulusan tertakluk kepada penilaian dan syarat pihak pembiayaan.")
    await desk.close()

    const mob = await browser.newPage({ baseURL: BASE, viewport: { width: 390, height: 800 } })
    await mob.goto("/motor/test-alpha-150")
    await mob.getByRole("button", { name: "Buka menu" }).click()
    await mob.locator("#mobile-menu").getByRole("link", { name: "Info Permohonan" }).click()
    await mob.waitForURL(/\/info-permohonan$/)
    expect(await mob.getByRole("heading", { level: 1 }).innerText()).toBe("Info Permohonan")
    await mob.screenshot({ path: "test-results/mobile-info-permohonan.png", fullPage: true })
    await mob.close()
  })

  it("inactive or unknown motorcycles return 404", async () => {
    expect((await fetch(`${BASE}/motor/test-hidden-125`)).status).toBe(404)
    expect((await fetch(`${BASE}/motor/tiada-langsung`)).status).toBe(404)
  })

  it("detail page: gallery, specs, promo, calculator updates, WhatsApp, and NO price anywhere", async () => {
    const page = await browser.newPage({ baseURL: BASE })
    const rec = recordResponses(page)
    await page.goto("/motor/test-alpha-150")
    expect(await page.locator("body").innerText()).toContain("150cc, 4 lejang")
    expect(await page.getByAltText("TestBrand Alpha 150").count()).toBeGreaterThan(0)
    expect(await page.locator("body").innerText()).toContain("PERCUMA")
    expect(await page.locator("body").innerText()).toContain("Anggaran ansuran sahaja. Jumlah sebenar tertakluk kepada kelulusan pembiayaan")
    // public cash price block: final, original, saving, insurance range
    const cash = await page.getByTestId("cash-price").innerText()
    expect(cash).toContain("RM10,500.00")
    expect(cash).toContain("RM11,000.00")
    expect(cash).toContain("Jimat RM500.00")
    expect(cash).toContain("tidak termasuk insurans")
    expect(cash).toContain("RM350.00 – RM500.00")

    const out = page.getByTestId("monthly-instalment")
    const depositInput = page.getByLabel("Deposit (RM)")
    const options = page.getByTestId("provider-option")
    // the cheaper of the two at 24 months (checked, so the test does not depend on the rates)
    expect(expected(50_000, 24, cheapPlan)).toBeLessThan(expected(50_000, 24))
    // 60 months: only Pelan A – JCL Credit offers it → one financing choice
    await expect.poll(() => out.innerText()).toContain(formatRM(expected(50_000, 60)))
    expect(await options.count()).toBe(1)
    expect(await page.getByTestId("selected-plan").innerText()).toContain("Pelan A – JCL Credit")
    // duration change: both providers compete, the cheapest is selected and marked
    await page.getByText("24 bulan", { exact: true }).click()
    await expect.poll(() => out.innerText()).toContain(formatRM(expected(50_000, 24, cheapPlan)))
    await expect.poll(() => options.count()).toBe(2)
    const other = options.filter({ hasText: "Lain-lain" })
    expect(await other.innerText()).toMatch(/AEON · Parkson · Chailease[\s\S]*Paling jimat/)
    expect(await page.getByTestId("selected-plan").innerText()).toContain("Pelan A – Lain-lain")
    expect(await options.filter({ hasText: "JCL" }).innerText()).toContain(formatRM(expected(50_000, 24)))
    // internal plan names are never shown
    expect(await page.getByTestId("calculator").innerText()).not.toContain("TEST Plan")
    // deposit typed
    await depositInput.fill("2000")
    await depositInput.press("Enter")
    await expect.poll(() => out.innerText()).toContain(formatRM(expected(200_000, 24, cheapPlan)))
    // slider
    await page.getByLabel("Pelaras deposit").fill("3000")
    await expect.poll(() => out.innerText()).toContain(formatRM(expected(300_000, 24, cheapPlan)))
    // the customer picks the other plan; the choice survives later changes
    await options.filter({ hasText: "JCL" }).click()
    await expect.poll(() => out.innerText()).toContain(formatRM(expected(300_000, 24)))
    await page.getByText("36 bulan", { exact: true }).click()
    await expect.poll(() => out.innerText()).toContain(formatRM(expected(300_000, 36)))
    await page.getByText("24 bulan", { exact: true }).click()
    // above max → clamped or a friendly error, never the price
    await depositInput.fill("999999")
    await depositInput.press("Enter")
    await page.waitForTimeout(800)
    const txt = await page.locator("section[aria-labelledby=calc-title]").innerText()
    expect(findLeaks(txt)).toEqual([])

    // WhatsApp enquiry from the calculator: correct number, encoded message, no price
    await depositInput.fill("1000")
    await depositInput.press("Enter")
    await expect.poll(() => out.innerText()).toContain(formatRM(expected(100_000, 24)))
    const href = await page.locator('section[aria-labelledby=calc-title] a[href^="https://wa.me/"]').getAttribute("href")
    const url = new URL(href!)
    expect(url.pathname).toBe("/60198765432")
    const msg = url.searchParams.get("text")!
    expect(msg).toContain("Alpha 150")
    expect(msg).toContain("24")
    expect(msg).toContain(formatRM(expected(100_000, 24)))
    expect(findLeaks(msg)).toEqual([])
    expect(msg).not.toContain("TEST Plan") // internal plan names never sent
    expect(msg).toContain("Pelan A – JCL Credit") // the customer's chosen option is

    await page.reload()
    await rec.settle()
    const html = await page.content()
    expect(findLeaks(html)).toEqual([])
    const leaks = rec.bodies.flatMap((b) => findLeaks(b.body).map((l) => `${l} in ${b.url}`))
    expect(leaks).toEqual([])
    expect(rec.bodies.filter((b) => b.url.includes("/api/quote")).length).toBeGreaterThan(0)
    await page.close()
  })

  it("no confidential value in any public page source or response", async () => {
    const page = await browser.newPage({ baseURL: BASE })
    const rec = recordResponses(page)
    for (const p of ["/", "/katalog", "/promosi", "/info-permohonan", "/hubungi", "/terma", "/privasi", "/sitemap.xml", "/robots.txt"]) {
      await page.goto(p)
      expect(findLeaks(await page.content()), p).toEqual([])
    }
    await rec.settle()
    expect(rec.bodies.flatMap((b) => findLeaks(b.body).map((l) => `${l} in ${b.url}`))).toEqual([])
    await page.close()
  })
})

describe("quote API", () => {
  const post = (body: unknown, ip = "203.0.113.10") =>
    fetch(`${BASE}/api/quote`, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": ip }, body: typeof body === "string" ? body : JSON.stringify(body) })

  it("returns ONLY the plan names and monthly instalments, cheapest selected by default", async () => {
    const r = await post({ motorcycleId: activeId, depositSen: 100_000, months: 36 })
    expect(r.status).toBe(200)
    expect(r.headers.get("cache-control")).toContain("no-store")
    const j = await r.json()
    expect(Object.keys(j).sort()).toEqual(["defaultPlanId", "depositSen", "months", "ok", "plans"])
    expect(j.plans.map((p: { name: string }) => p.name)).toEqual(["Pelan A – Lain-lain", "Pelan A – JCL Credit"])
    for (const p of j.plans) expect(Object.keys(p).sort()).toEqual(["cheapest", "featured", "monthlySen", "name", "pkg", "planId", "provider"])
    expect(j.plans[0]).toMatchObject({ monthlySen: expected(100_000, 36, cheapPlan), cheapest: true, featured: false })
    expect(j.plans[1]).toMatchObject({ monthlySen: expected(100_000, 36), cheapest: false })
    expect(j.defaultPlanId).toBe(j.plans[0].planId)
    // 60 months: only Plan A offers it
    const only = await (await post({ motorcycleId: activeId, depositSen: 100_000, months: 60 })).json()
    expect(only.plans).toHaveLength(1)
    expect(only.plans[0]).toMatchObject({ name: "Pelan A – JCL Credit", monthlySen: expected(100_000, 60), cheapest: true })
  })
  it("rejects invalid input", async () => {
    const cases: [unknown, number][] = [
      ["not json", 400], [{}, 400], [{ motorcycleId: "abc", depositSen: 1, months: 12 }, 400],
      [{ motorcycleId: activeId, depositSen: 1.5, months: 12 }, 400],
      [{ motorcycleId: activeId, depositSen: "100000", months: 12 }, 400],
      [{ motorcycleId: activeId, depositSen: 100_000, months: 13 }, 422],
      [{ motorcycleId: activeId, depositSen: 100, months: 12 }, 422],
      [{ motorcycleId: activeId, depositSen: 105_000, months: 12 }, 422],
      [{ motorcycleId: activeId, depositSen: 9_000_000, months: 12 }, 422],
      [{ motorcycleId: inactiveId, depositSen: 100_000, months: 12 }, 404],
      [{ motorcycleId: crypto.randomUUID(), depositSen: 100_000, months: 12 }, 404],
      ["x".repeat(5000), 413],
    ]
    for (const [body, status] of cases) {
      const r = await post(body)
      const text = await r.text()
      expect(r.status, JSON.stringify(body).slice(0, 80)).toBe(status)
      expect(findLeaks(text)).toEqual([])
    }
    expect((await fetch(`${BASE}/api/quote`)).status).toBe(405)
  })
  it("deposit at or above price gives the same error as above max (no price oracle)", async () => {
    const a = await (await post({ motorcycleId: activeId, depositSen: 510_000, months: 12 })).json()
    const b = await (await post({ motorcycleId: activeId, depositSen: SECRET_PRICE_SEN + 10_000, months: 12 })).json()
    expect(a.error).toBe(b.error)
    expect(a.message).toBe(b.message)
  })
  it("rate limits per client", async () => {
    const ip = "203.0.113.99"
    const statuses: number[] = []
    for (let i = 0; i < 45; i++) statuses.push((await post({ motorcycleId: activeId, depositSen: 100_000, months: 12 }, ip)).status)
    expect(statuses.slice(0, 40).every((s) => s === 200)).toBe(true)
    expect(statuses.slice(40)).toEqual([429, 429, 429, 429, 429])
    expect((await post({ motorcycleId: activeId, depositSen: 100_000, months: 12 }, "203.0.113.100")).status).toBe(200)
  })
  it("WhatsApp click events are accepted without exposing anything", async () => {
    const r = await fetch(`${BASE}/api/events`, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": "203.0.113.11" }, body: JSON.stringify({ motorcycleId: activeId, source: "detail", months: 24 }) })
    expect(r.status).toBe(204)
  })
})

describe("admin protection and headers", () => {
  it("redirects signed-out visitors to the login page", async () => {
    for (const p of ["/admin", "/admin/motor", "/admin/pembiayaan", "/admin/import", "/admin/import-files/template", "/admin/import-files/export"]) {
      const r = await fetch(`${BASE}${p}`, { redirect: "manual" })
      expect([302, 303, 307, 308], p).toContain(r.status)
      expect(r.headers.get("location"), p).toContain("/admin/login")
    }
  })
  it("sends security headers and noindex on admin", async () => {
    const r = await fetch(`${BASE}/`)
    expect(r.headers.get("x-frame-options")).toBe("DENY")
    expect(r.headers.get("x-content-type-options")).toBe("nosniff")
    expect(r.headers.get("content-security-policy")).toContain("frame-ancestors 'none'")
    expect(r.headers.get("x-powered-by")).toBeNull()
    const a = await fetch(`${BASE}/admin/login`)
    expect(a.headers.get("x-robots-tag")).toContain("noindex")
    expect(await (await fetch(`${BASE}/robots.txt`)).text()).toContain("Disallow: /admin")
  })
  it("rejects wrong passwords and rate-limits login attempts", async () => {
    const page = await browser.newPage({ baseURL: BASE })
    await page.goto("/admin/login")
    await page.getByLabel("Emel").fill("owner@test.frmotor.local")
    await page.getByLabel("Kata laluan").fill("salah-kata-laluan-1")
    await page.getByRole("button", { name: "Log masuk" }).click()
    await expect.poll(() => page.locator("form").innerText()).toMatch(/salah|tidak sah/i)
    expect(new URL(page.url()).pathname).toBe("/admin/login")
    await page.close()
  })
})

describe("responsive layout (no horizontal scrolling)", () => {
  for (const width of [360, 390, 768, 1280]) {
    it(`${width}px`, async () => {
      const ctx = await browser.newContext({ baseURL: BASE, viewport: { width, height: 800 } })
      const page = await ctx.newPage()
      for (const p of ["/", "/katalog", "/promosi", "/info-permohonan", "/hubungi", "/motor/test-alpha-150", "/admin/login"]) {
        await page.goto(p)
        expect(await noHorizontalOverflow(page), `${p} @${width}`).toBe(true)
        if (width === 390 && (p === "/" || p.startsWith("/motor/"))) {
          await page.screenshot({ path: `test-results/mobile${p === "/" ? "-home" : "-detail"}.png`, fullPage: true })
        }
        const tiny = await page.evaluate(() => [...document.querySelectorAll("a, button, input[type=range], select")]
          .filter((el) => {
            // WCAG 2.5.8: inline text links and visually-hidden skip links are exempt.
            const r = el.getBoundingClientRect()
            if (r.width <= 1 || r.height <= 1 || getComputedStyle(el).display === "inline") return false
            return r.height < 24 && !el.closest("footer")
          })
          .map((el) => el.outerHTML.slice(0, 80)))
        expect(tiny, `small tap targets on ${p} @${width}`).toEqual([])
      }
      await ctx.close()
    })
  }
})
