/**
 * Six financing options (Pelan A/B/C × JCL/Lain-lain) and shared free gifts,
 * end to end in a real browser against the local Supabase.
 *
 * Each of the six combinations is checked on its own: the right gifts, the
 * right monthly instalment (selling price + package extra + provider extra,
 * at that plan's rate), JCL and Lain-lain share the gifts of their package,
 * changing one package does not touch another, and admin changes (gifts,
 * price extras, poster) reach the public page.
 *
 * Rates below are TEST VALUES ONLY.
 */
import type { Browser, Page } from "playwright-core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { calculateQuote, type FinancingPlanConfig } from "@/lib/finance/engine"
import { optionLabel, PACKAGES, planExtraSen, PROVIDERS, type PackageCode, type ProviderGroup } from "@/lib/finance/plan-pricing"
import { formatRM } from "@/lib/money"

import { SECRET_PRICE_SEN, SECRET_RATE, service, TEST_PRICE_RULES } from "../helpers/fixtures"
import { BASE, chromium, findLeaks, login, noHorizontalOverflow } from "./helpers"

let browser: Browser
const MONTHS = 36
const DEPOSIT = 50_000 // the motorcycle's minimum deposit (RM500)
const rules = { planBExtraSen: TEST_PRICE_RULES.plan_b_extra_sen, planCExtraSen: TEST_PRICE_RULES.plan_c_extra_sen, otherExtraSen: TEST_PRICE_RULES.other_extra_sen }

// A–JCL = "TEST Plan A" (SECRET_RATE) and A–Lain-lain = "TEST Plan Jimat" (3%) come from global-setup.
// B/C rates are above A–JCL so Pelan A stays the default everywhere else in the suite.
const RATES: Record<`${PackageCode}-${ProviderGroup}`, string> = {
  "A-jcl": SECRET_RATE, "A-other": "3", "B-jcl": "8", "B-other": "8.5", "C-jcl": "9", "C-other": "9.5",
}
const GIFTS: Record<PackageCode, string[]> = {
  A: ["TEST Helmet A", "TEST Kunci A"],
  B: ["TEST Helmet B"],
  C: ["TEST Beg C", "TEST Servis C"],
}
const createdPlans: string[] = []

const cfg = (rate: string): FinancingPlanConfig => ({
  method: "flat_rate", annualRatePercent: rate, additionalFeeSen: 0, roundingMode: "up", roundingIncrementSen: 1, isActive: true,
  durations: [MONTHS].map((months) => ({ months, paymentFactor: null })),
})
function expectedMonthly(pkg: PackageCode, prov: ProviderGroup, extraRules = rules): number {
  const r = calculateQuote({
    sellingPriceSen: SECRET_PRICE_SEN + planExtraSen(extraRules, pkg, prov),
    depositSen: DEPOSIT, months: MONTHS, plan: cfg(RATES[`${pkg}-${prov}`]),
    deposit: { minSen: 50_000, maxSen: 500_000, stepSen: 10_000 },
  })
  if (!r.ok) throw new Error(r.error)
  return r.quote.monthlySen
}

beforeAll(async () => {
  browser = await chromium.launch()
  await service.from("rate_limits").delete().neq("key", "")
  for (const pkg of ["B", "C"] as const) {
    for (const prov of PROVIDERS) {
      const { data, error } = await service.from("financing_plans").insert({
        name: `TEST Plan ${pkg} ${prov}`, method: "flat_rate", annual_rate_percent: Number(RATES[`${pkg}-${prov}`]),
        rounding_mode: "up", rounding_increment_sen: 1, provider_group: prov, gift_package: pkg,
      }).select("id").single()
      if (error) throw error
      createdPlans.push(data.id)
      await service.from("financing_durations").insert([12, 24, 36, 48, 60].map((months) => ({ plan_id: data.id, months })))
    }
  }
})
afterAll(async () => {
  await service.from("financing_plans").delete().in("id", createdPlans)
  const { data: pics } = await service.from("gift_items").select("image_path").like("name", "TEST %").not("image_path", "is", null)
  if (pics?.length) await service.storage.from("motorcycle-images").remove(pics.map((p) => p.image_path!))
  await service.from("gift_items").delete().like("name", "TEST %")
  const { data: packs } = await service.from("gift_packages").select("poster_path").not("poster_path", "is", null)
  if (packs?.length) await service.storage.from("motorcycle-images").remove(packs.map((p) => p.poster_path!))
  await service.from("gift_packages").update({ poster_path: null }).neq("code", "")
  await service.from("financing_price_rules").update(TEST_PRICE_RULES).eq("id", true)
  // refresh the cached public pages for the next test files (any admin save revalidates)
  const { ctx, page } = await login(browser, "owner@test.frmotor.local")
  await page.goto("/admin/pembiayaan")
  await page.getByRole("button", { name: "Simpan tambahan harga" }).click()
  await page.getByText(/Tambahan harga disimpan/).waitFor({ timeout: 15_000 })
  await ctx.close()
  await browser.close()
})

async function addGiftInAdmin(page: Page, pkg: PackageCode, name: string) {
  await page.goto(`/admin/hadiah?pelan=${pkg}`)
  await page.getByLabel("Nama hadiah baharu").fill(name)
  await page.getByRole("button", { name: "Tambah hadiah" }).click()
  await expect.poll(() => page.getByTestId("gift-row").filter({ hasText: name }).count(), { timeout: 15_000 }).toBe(1)
}

/** Opens the detail page until package `pkg` shows `gift` (cached pages are refreshed by admin saves). */
async function openDetail(page: Page, pkg: PackageCode, gift: string) {
  await expect.poll(async () => {
    await page.goto("/motor/test-alpha-150")
    await page.getByTestId("package-tab").filter({ hasText: `Pelan ${pkg}` }).click()
    return (await page.getByTestId("gift-list").count()) ? page.getByTestId("gift-list").innerText() : ""
  }, { timeout: 20_000 }).toContain(gift)
  await page.getByText(`${MONTHS} bulan`, { exact: true }).click()
  // wait for the new figures (all six options offer 36 months)
  await expect.poll(() => page.getByTestId("provider-option").count(), { timeout: 15_000 }).toBe(2)
  await expect.poll(() => page.getByLabel("Mengira").count(), { timeout: 15_000 }).toBe(0)
}

async function choose(page: Page, pkg: PackageCode, prov: ProviderGroup) {
  await page.getByTestId("package-tab").filter({ hasText: `Pelan ${pkg}` }).click()
  await page.locator(`[data-testid="provider-option"][data-provider="${prov}"]`).click()
}

describe("free gifts are managed once per package", () => {
  it("owner adds the gifts of Pelan A, B and C in the admin", async () => {
    const { ctx, page } = await login(browser, "owner@test.frmotor.local")
    for (const pkg of PACKAGES) for (const g of GIFTS[pkg]) await addGiftInAdmin(page, pkg, g)
    // shown once per package, used by both providers
    await page.goto("/admin/hadiah?pelan=B")
    expect(await page.locator("main").innerText()).toMatch(/Pelan B – JCL Credit[\s\S]*Pelan B – Lain-lain/)
    expect(await page.getByTestId("gift-row").count()).toBe(1)
    const rows = await service.from("gift_items").select("package_code, name").like("name", "TEST %")
    expect(rows.data).toHaveLength(5) // each gift stored once, not per provider
    await ctx.close()
  })

  it("staff can manage gifts too, but never the price extras", async () => {
    const { ctx, page } = await login(browser, "staff@test.frmotor.local")
    await addGiftInAdmin(page, "C", "TEST Topi C")
    GIFTS.C.push("TEST Topi C")
    // reorder by dragging the handle: TEST Topi C (last) to the top, saved without any extra click
    const position = async () => (await page.getByTestId("gift-row").allInnerTexts()).findIndex((t) => t.includes("TEST Topi C"))
    const dbOrder = async () => ((await service.from("gift_items").select("name").eq("package_code", "C").order("sort_order")).data ?? []).map((g) => g.name)
    expect(await position()).toBe(2)
    await page.waitForLoadState("networkidle")
    const rows = page.getByTestId("gift-row")
    const hb = (await rows.last().getByTestId("gift-drag").boundingBox())!
    const tb = (await rows.first().boundingBox())!
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
    await page.mouse.down()
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 - 10, { steps: 5 })
    await page.mouse.move(hb.x + hb.width / 2, tb.y + 5, { steps: 20 })
    await page.mouse.up()
    await expect.poll(position).toBe(0)
    expect(await rows.first().getByTestId("gift-position").innerText()).toBe("1")
    await expect.poll(dbOrder, { timeout: 15_000 }).toEqual(["TEST Topi C", "TEST Beg C", "TEST Servis C"])
    await page.getByText("Susunan disimpan.").waitFor({ timeout: 15_000 })
    // arrow buttons do the same, one place at a time, and are saved too
    await page.getByRole("button", { name: "Turunkan TEST Topi C" }).click()
    await expect.poll(dbOrder, { timeout: 15_000 }).toEqual(["TEST Beg C", "TEST Topi C", "TEST Servis C"])
    await expect.poll(() => page.getByRole("button", { name: "Naikkan TEST Topi C" }).isEnabled(), { timeout: 15_000 }).toBe(true)
    await page.getByRole("button", { name: "Naikkan TEST Topi C" }).click()
    await expect.poll(dbOrder, { timeout: 15_000 }).toEqual(["TEST Topi C", "TEST Beg C", "TEST Servis C"])
    // persists after reload
    await page.reload()
    expect(await position()).toBe(0)
    GIFTS.C = ["TEST Topi C", "TEST Beg C", "TEST Servis C"]
    await page.goto("/admin/pembiayaan")
    expect(page.url()).toContain("error=owner_only")
    expect((await service.from("financing_price_rules").select("other_extra_sen").single()).data?.other_extra_sen).toBe(43_000)
    await ctx.close()
  })
})

describe("customer: six combinations, each checked on its own", () => {
  for (const pkg of PACKAGES) {
    for (const prov of PROVIDERS) {
      it(`${optionLabel(pkg, prov)}: correct gifts and instalment`, async () => {
        const page = await browser.newPage({ baseURL: BASE })
        await openDetail(page, "C", "TEST Topi C")
        await choose(page, pkg, prov)
        const want = formatRM(expectedMonthly(pkg, prov))
        await expect.poll(() => page.getByTestId("monthly-instalment").innerText(), { timeout: 15_000 }).toContain(want)
        expect(await page.getByTestId("selected-plan").innerText()).toContain(`${optionLabel(pkg, prov)} · ${MONTHS} bulan`)

        // gifts of THIS package only, in the admin order
        const gifts = await page.getByTestId("gift-list").locator("li").allInnerTexts()
        expect(gifts.map((g) => g.trim())).toEqual(GIFTS[pkg])
        const others = PACKAGES.filter((p) => p !== pkg).flatMap((p) => GIFTS[p])
        const listText = await page.getByTestId("gift-list").innerText()
        for (const g of others) expect(listText).not.toContain(g)

        // the other provider of the same package: same gifts, its own instalment
        const otherProv = prov === "jcl" ? "other" : "jcl"
        const card = page.locator(`[data-testid="provider-option"][data-provider="${otherProv}"]`)
        expect(await card.innerText()).toContain(formatRM(expectedMonthly(pkg, otherProv)))

        // WhatsApp names the option; no confidential value anywhere
        const href = await page.locator('[data-testid="calculator"] a[href^="https://wa.me/"]').getAttribute("href")
        const msg = new URL(href!).searchParams.get("text")!
        expect(msg).toContain(optionLabel(pkg, prov))
        expect(msg).toContain(want)
        expect(findLeaks(msg)).toEqual([])
        expect(findLeaks(await page.content())).toEqual([])
        await page.close()
      })
    }
  }

  it("price rule: B = A + 280, C = B + 180, Lain-lain = JCL + 430", () => {
    // sanity check of the rule itself: B = A + 280, C = B + 180, Lain-lain = JCL + 430
    expect(planExtraSen(rules, "C", "other") - planExtraSen(rules, "C", "jcl")).toBe(43_000)
    expect(planExtraSen(rules, "C", "jcl") - planExtraSen(rules, "B", "jcl")).toBe(18_000)
    expect(planExtraSen(rules, "B", "jcl") - planExtraSen(rules, "A", "jcl")).toBe(28_000)
  })
})

describe("admin changes reach the public page", () => {
  it("editing Pelan B's gift changes B for both providers and leaves A and C alone", async () => {
    const { ctx, page } = await login(browser, "owner@test.frmotor.local")
    await page.goto("/admin/hadiah?pelan=B")
    await page.getByRole("button", { name: "Sunting TEST Helmet B" }).click()
    await page.getByLabel("Nama hadiah", { exact: true }).fill("TEST Helmet B Premium")
    await page.getByRole("button", { name: "Simpan", exact: true }).click()
    await expect.poll(() => page.getByTestId("gift-row").first().innerText(), { timeout: 15_000 }).toContain("TEST Helmet B Premium")
    await ctx.close()
    GIFTS.B = ["TEST Helmet B Premium"]

    const pub = await browser.newPage({ baseURL: BASE })
    await openDetail(pub, "B", "TEST Helmet B Premium")
    for (const prov of PROVIDERS) {
      await choose(pub, "B", prov)
      expect((await pub.getByTestId("gift-list").locator("li").allInnerTexts()).map((g) => g.trim())).toEqual(["TEST Helmet B Premium"])
    }
    for (const p of ["A", "C"] as const) {
      await choose(pub, p, "jcl")
      expect((await pub.getByTestId("gift-list").locator("li").allInnerTexts()).map((g) => g.trim())).toEqual(GIFTS[p])
    }
    await pub.close()
  })

  it("changing the Lain-lain extra changes only the Lain-lain instalments", async () => {
    const { ctx, page } = await login(browser, "owner@test.frmotor.local")
    await page.goto("/admin/pembiayaan")
    await page.getByLabel("Lain-lain lebih mahal daripada JCL Credit (RM)").fill("500")
    await page.getByRole("button", { name: "Simpan tambahan harga" }).click()
    await expect.poll(async () => (await service.from("financing_price_rules").select("other_extra_sen").single()).data?.other_extra_sen, { timeout: 15_000 }).toBe(50_000)
    await ctx.close()

    const moto = (await service.from("motorcycles").select("id").eq("slug", "test-alpha-150").single()).data!.id
    const q = await (await fetch(`${BASE}/api/quote`, {
      method: "POST", headers: { "content-type": "application/json", "x-real-ip": "203.0.113.91" },
      body: JSON.stringify({ motorcycleId: moto, depositSen: DEPOSIT, months: MONTHS }),
    })).json()
    const newRules = { ...rules, otherExtraSen: 50_000 }
    for (const pkg of PACKAGES) for (const prov of PROVIDERS) {
      const got = q.plans.find((p: { pkg: string; provider: string }) => p.pkg === pkg && p.provider === prov)
      expect(got?.monthlySen, `${pkg}-${prov}`).toBe(expectedMonthly(pkg, prov, newRules))
    }
    // JCL unchanged
    expect(q.plans.find((p: { pkg: string; provider: string }) => p.pkg === "B" && p.provider === "jcl").monthlySen).toBe(expectedMonthly("B", "jcl"))
    // only the monthly figure leaves the server
    expect(findLeaks(JSON.stringify(q))).toEqual([])
    expect(JSON.stringify(q)).not.toMatch(/extra|rate|price/i)
  })

  it("poster: uploaded in the admin, opened on request by the customer", async () => {
    const { ctx, page } = await login(browser, "owner@test.frmotor.local")
    await page.goto("/admin/hadiah?pelan=A")
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 300, height: 420 } })
    await page.getByTestId("poster-input").setInputFiles({ name: "poster-a.png", mimeType: "image/png", buffer: png })
    await expect.poll(async () => (await service.from("gift_packages").select("poster_path").eq("code", "A").single()).data?.poster_path, { timeout: 20_000 }).toMatch(/^gifts\//)
    await ctx.close()

    const pub = await browser.newPage({ baseURL: BASE, viewport: { width: 390, height: 844 } })
    await expect.poll(async () => {
      await pub.goto("/motor/test-alpha-150")
      return pub.getByTestId("poster-open").count()
    }, { timeout: 20_000 }).toBe(1)
    // the poster image is not downloaded until asked for
    expect(await pub.locator('img[src*="gifts"]').count()).toBe(0)
    await pub.getByTestId("poster-open").click()
    const dialog = pub.getByRole("dialog", { name: "Poster Pelan A" })
    await dialog.waitFor()
    expect(await dialog.locator("img").count()).toBe(1)
    await pub.keyboard.press("Escape")
    await expect.poll(() => dialog.count()).toBe(0)
    // Pelan B has no poster → no button
    await choose(pub, "B", "jcl")
    expect(await pub.getByTestId("poster-open").count()).toBe(0)
    await pub.close()
  })

  it("copy gifts from another plan: same order, no duplicates, own copy of the picture", async () => {
    const { ctx, page } = await login(browser, "owner@test.frmotor.local")
    page.on("dialog", (d) => void d.accept())
    // give one Pelan C gift a picture
    await page.goto("/admin/hadiah?pelan=C")
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 120, height: 120 } })
    await page.getByLabel("Gambar untuk TEST Beg C").setInputFiles({ name: "beg.png", mimeType: "image/png", buffer: png })
    const imageOf = async (pkg: string, name: string) => (await service.from("gift_items").select("image_path").eq("package_code", pkg).eq("name", name).maybeSingle()).data?.image_path
    await expect.poll(() => imageOf("C", "TEST Beg C"), { timeout: 20_000 }).toMatch(/^gifts\//)
    const cImage = (await imageOf("C", "TEST Beg C"))!

    await page.goto("/admin/hadiah?pelan=A")
    const names = async () => page.getByTestId("gift-name").allInnerTexts()
    expect(await names()).toEqual(GIFTS.A)
    await page.getByRole("button", { name: /Salin daripada Pelan C/ }).click()
    await page.getByText("3 hadiah disalin daripada Pelan C.").waitFor({ timeout: 15_000 })
    await expect.poll(names, { timeout: 15_000 }).toEqual([...GIFTS.A, ...GIFTS.C])
    // the copy has its own picture file
    const aImage = await imageOf("A", "TEST Beg C")
    expect(aImage).toMatch(/^gifts\//)
    expect(aImage).not.toBe(cImage)
    // copying again adds nothing
    await page.getByRole("button", { name: /Salin daripada Pelan C/ }).click()
    await page.getByText(/Tiada hadiah baharu/).waitFor({ timeout: 15_000 })
    expect((await service.from("gift_items").select("id").eq("package_code", "A")).data).toHaveLength(GIFTS.A.length + GIFTS.C.length)
    // deleting the copy keeps the original and its picture
    await page.getByRole("button", { name: "Padam TEST Beg C" }).click()
    await expect.poll(() => imageOf("A", "TEST Beg C"), { timeout: 15_000 }).toBeUndefined()
    expect(await imageOf("C", "TEST Beg C")).toBe(cImage)
    expect((await service.storage.from("motorcycle-images").download(cImage)).error).toBeNull()
    // the public page shows the copied gifts under Pelan A
    const pub = await browser.newPage({ baseURL: BASE })
    await openDetail(pub, "A", "TEST Topi C")
    expect((await pub.getByTestId("gift-list").locator("li").allInnerTexts()).map((g) => g.trim())).toEqual([...GIFTS.A, "TEST Topi C", "TEST Servis C"])
    await pub.close()
    await ctx.close()
  })

  it("fits a phone: no sideways scroll, tappable package and provider choices", async () => {
    for (const width of [360, 390, 768]) {
      const page = await browser.newPage({ baseURL: BASE, viewport: { width, height: 800 } })
      await page.goto("/motor/test-alpha-150")
      await page.getByTestId("calculator").waitFor()
      expect(await noHorizontalOverflow(page), `${width}px`).toBe(true)
      for (const el of [...(await page.getByTestId("package-tab").all()), ...(await page.getByTestId("provider-option").all())]) {
        const box = (await el.boundingBox())!
        expect(box.height, `${width}px tap target`).toBeGreaterThanOrEqual(44)
      }
      await page.close()
    }
  })
})
