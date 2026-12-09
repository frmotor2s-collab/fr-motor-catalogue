/**
 * Admin end-to-end: role separation, motorcycle CRUD, images, promotions,
 * financing plans, WhatsApp settings, Excel template/import/rollback.
 */
import { readSheet } from "read-excel-file/node"
import type { Browser, Page } from "playwright-core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { IMPORT_COLUMNS } from "@/lib/excel/columns"
import { buildXlsx } from "@/lib/excel/xlsx-writer"

import { PASSWORD, service } from "../helpers/fixtures"
import { BASE, chromium, findLeaks, login } from "./helpers"

let browser: Browser
beforeAll(async () => {
  browser = await chromium.launch()
  await service.from("rate_limits").delete().neq("key", "")
})
afterAll(async () => { await browser.close() })

const motoId = async (slug: string) => (await service.from("motorcycles").select("id").eq("slug", slug).maybeSingle()).data?.id
const status = async (p: string) => (await fetch(`${BASE}${p}`)).status
const message = (page: Page, re: RegExp) => expect.poll(() => page.locator("main").innerText(), { timeout: 15_000 }).toMatch(re)

describe("staff role", () => {
  it("can manage content but never sees prices, financing, imports or users", async () => {
    const { ctx, page } = await login(browser, "staff@test.frmotor.local")
    const pages: string[] = []
    page.on("response", (r) => { void r.text().then((t) => pages.push(`${r.url()}\n${t}`), () => undefined) })

    await page.goto("/admin/motor")
    await page.getByRole("link", { name: /Alpha 150/ }).first().click()
    await page.waitForURL(/\/admin\/motor\/[0-9a-f-]{36}/)
    const body = await page.locator("main").innerText()
    expect(body).not.toMatch(/Harga jualan dalaman/)
    expect(findLeaks(await page.content())).toEqual([])
    expect(findLeaks(pages.join("\n"))).toEqual([])

    for (const p of ["/admin/pembiayaan", "/admin/import", "/admin/pengguna", "/admin/audit", "/admin/whatsapp"]) {
      await page.goto(p)
      expect(page.url(), p).toContain("error=owner_only")
    }
    for (const p of ["/admin/import-files/template", "/admin/import-files/export"]) {
      expect((await page.request.get(p)).status(), p).toBe(403)
    }
    await ctx.close()
  })
})

describe("owner", () => {
  let page: Page
  beforeAll(async () => { page = (await login(browser, "owner@test.frmotor.local")).page })

  it("creates a motorcycle, sets pricing, specs and image, activates, duplicates, deactivates and deletes it", async () => {
    await page.goto("/admin/motor/baru")
    await page.getByLabel("Jenama *").fill("TestBrand")
    await page.getByLabel("Model *").fill("Gamma 200")
    await page.getByLabel("Slug URL").fill("test-gamma-200")
    await page.getByLabel("Kategori").fill("Skuter")
    await page.getByLabel("Penerangan ringkas (kad katalog)").fill("Skuter ujian e2e")
    await page.getByRole("button", { name: "Cipta motosikal" }).click()
    await page.waitForURL(/created=1/)
    const id = (await motoId("test-gamma-200"))!
    expect(id).toBeTruthy()

    // pricing (owner only)
    await page.getByLabel("Harga jualan dalaman (RM) *").fill("15000")
    await page.getByLabel("Deposit minimum (RM)").fill("500")
    await page.getByLabel("Deposit maksimum (RM)").fill("5000")
    await page.getByLabel("Gandaan deposit (RM)").fill("100")
    // no per-motorcycle plan any more: the owner sees every active plan side by side
    await expect.poll(() => page.locator("table").filter({ hasText: "TEST Plan Jimat" }).filter({ hasText: "TEST Plan A" }).count()).toBe(1)
    await page.getByLabel("Harga tunai asal (RM)").fill("14000")
    await page.getByLabel("Diskaun tunai (RM)").fill("700")
    expect(await page.getByTestId("cash-final-preview").innerText()).toBe("RM13,300.00")
    await page.getByLabel("Anggaran insurans minimum (RM)").fill("350")
    await page.getByLabel("Anggaran insurans maksimum (RM)").fill("500")
    await page.getByRole("button", { name: "Simpan harga & pembiayaan" }).click()
    await message(page, /Harga dan pembiayaan disimpan/)
    expect((await service.from("motorcycles").select("cash_final_sen, insurance_min_sen, insurance_max_sen").eq("id", id).single()).data)
      .toEqual({ cash_final_sen: 1_330_000, insurance_min_sen: 35_000, insurance_max_sen: 50_000 })
    expect((await service.from("motorcycle_prices").select("selling_price_sen").eq("motorcycle_id", id).single()).data?.selling_price_sen).toBe(1_500_000)

    // invalid pricing is refused with a clear message
    await page.getByLabel("Deposit maksimum (RM)").fill("20000")
    await page.getByRole("button", { name: "Simpan harga & pembiayaan" }).click()
    await message(page, /Sila semak|kurang daripada harga|mesti/i)
    expect((await service.from("motorcycles").select("deposit_max_sen").eq("id", id).single()).data?.deposit_max_sen).toBe(500_000)

    // specifications
    await page.getByLabel("Label 1").fill("Enjin")
    await page.getByLabel("Nilai 1").fill("200cc")
    await page.getByRole("button", { name: "Simpan spesifikasi" }).click()
    await expect.poll(async () => (await service.from("motorcycle_specifications").select("value").eq("motorcycle_id", id)).data?.[0]?.value).toBe("200cc")

    // image upload (resized in the browser, verified on the server)
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 600, height: 400 } })
    await page.getByTestId("image-input").setInputFiles({ name: "gamma.png", mimeType: "image/png", buffer: png })
    await expect.poll(async () => (await service.from("motorcycle_images").select("storage_path").eq("motorcycle_id", id)).data?.length ?? 0, { timeout: 20_000 }).toBe(1)
    const img = (await service.from("motorcycle_images").select("storage_path, is_primary").eq("motorcycle_id", id).single()).data!
    expect(img.storage_path).toMatch(new RegExp(`^motorcycles/${id}/[0-9a-f-]{36}\\.webp$`))
    expect(img.is_primary).toBe(true)
    // a non-image disguised as an image is rejected and removed
    await page.getByTestId("image-input").setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<script>alert(1)</script>") })
    await page.waitForTimeout(2500)
    expect((await service.from("motorcycle_images").select("id").eq("motorcycle_id", id)).data).toHaveLength(1)

    // activate → visible publicly
    expect(await status("/motor/test-gamma-200")).toBe(404)
    await page.getByRole("button", { name: "Aktifkan" }).click()
    await expect.poll(() => status("/motor/test-gamma-200"), { timeout: 15_000 }).toBe(200)
    expect(await (await fetch(`${BASE}/katalog?q=gamma`)).text()).toContain("Gamma 200")

    // duplicate → inactive copy, then delete the copy
    await page.getByRole("button", { name: "Duplikasi" }).click()
    await page.waitForURL(/duplicated=1/)
    const copy = (await service.from("motorcycles").select("id, is_active, slug").eq("slug", "test-gamma-200-salinan").single()).data!
    expect(copy.is_active).toBe(false)
    page.once("dialog", (d) => d.accept())
    await page.getByRole("button", { name: "Padam kekal" }).click()
    await page.waitForURL(/deleted=1/)
    expect(await motoId("test-gamma-200-salinan")).toBeUndefined()

    // deactivate → hidden publicly
    await page.goto(`/admin/motor/${id}`)
    await page.waitForLoadState("networkidle") // wait for hydration before clicking a JS button
    await page.getByRole("button", { name: /Nyahaktif/ }).click()
    await expect.poll(async () => (await service.from("motorcycles").select("is_active").eq("id", id).single()).data?.is_active).toBe(false)
    await expect.poll(() => status("/motor/test-gamma-200"), { timeout: 15_000 }).toBe(404)

    // delete → row, price and stored image are gone
    page.once("dialog", (d) => d.accept())
    await page.getByRole("button", { name: "Padam kekal" }).click()
    await page.waitForURL(/deleted=1/)
    expect(await motoId("test-gamma-200")).toBeUndefined()
    const { data: left } = await service.storage.from("motorcycle-images").list(`motorcycles/${id}`)
    expect(left ?? []).toEqual([])
  })

  it("creates a promotion linked to a motorcycle and shows it publicly", async () => {
    await page.goto("/admin/promosi/baru")
    await page.getByLabel("Tajuk promosi *").fill("TEST Promo Admin")
    await page.getByLabel("Label lencana *").fill("DISKAUN")
    await page.getByLabel("Penerangan").fill("Diskaun istimewa ujian")
    await page.getByLabel(/TestBrand Alpha 150/).check()
    await page.getByRole("button", { name: "Cipta promosi" }).click()
    await page.waitForURL(/created=1/)
    await expect.poll(async () => (await (await fetch(`${BASE}/promosi`)).text()).includes("TEST Promo Admin"), { timeout: 15_000 }).toBe(true)
  })

  it("creates a financing plan", async () => {
    await page.goto("/admin/pembiayaan/baru")
    await page.getByLabel("Nama pelan *").fill("TEST Plan B")
    await page.getByLabel("Kadar faedah/keuntungan tahunan (%) *").fill("5.5")
    for (const m of [12, 24, 36]) {
      const box = page.locator(`input[name=months][value="${m}"]`)
      if (!(await box.isChecked())) await page.getByText(`${m} bulan`, { exact: true }).click()
    }
    // "Bump" this plan: selected first in the public calculator even though Plan Jimat is cheaper.
    await page.getByLabel("Disyorkan (bump)").check()
    await page.getByRole("button", { name: "Cipta pelan" }).click()
    await page.waitForURL(/created=1/)
    const plan = (await service.from("financing_plans").select("id, annual_rate_percent, is_featured, financing_durations(months)").eq("name", "TEST Plan B").single()).data!
    expect(Number(plan.annual_rate_percent)).toBe(5.5)
    expect(plan.is_featured).toBe(true)
    expect(plan.financing_durations.map((d) => d.months)).toEqual(expect.arrayContaining([12, 24, 36]))

    // Every active plan is offered for every motorcycle; the featured one is the default.
    const motoId = (await service.from("motorcycles").select("id").eq("slug", "test-alpha-150").single()).data!.id
    const q = await (await fetch(`${BASE}/api/quote`, {
      method: "POST", headers: { "content-type": "application/json", "x-real-ip": "203.0.113.77" },
      body: JSON.stringify({ motorcycleId: motoId, depositSen: 100_000, months: 24 }),
    })).json()
    expect(q.plans.map((p: { name: string }) => p.name)).toEqual(["TEST Plan B", "TEST Plan Jimat", "TEST Plan A"])
    expect(q.defaultPlanId).toBe(plan.id)
    expect(q.plans[0]).toMatchObject({ featured: true, cheapest: false })
    expect(q.plans[1]).toMatchObject({ featured: false, cheapest: true })

    // Only one plan can be featured: featuring Plan A un-features Plan B.
    const planA = (await service.from("financing_plans").select("id").eq("name", "TEST Plan A").single()).data!.id
    await page.goto(`/admin/pembiayaan/${planA}`)
    await page.getByLabel("Disyorkan (bump)").check()
    await page.getByRole("button", { name: "Simpan pelan" }).click()
    await expect.poll(async () => (await service.from("financing_plans").select("name").eq("is_featured", true)).data?.map((p) => p.name)).toEqual(["TEST Plan A"])

    // Restore: the public tests expect only Plan A + Plan Jimat, nothing featured.
    await service.from("financing_plans").update({ is_featured: false }).eq("id", planA)
    await service.from("financing_plans").delete().eq("id", plan.id)
  })

  it("updates the WhatsApp number used across the site", async () => {
    await page.goto("/admin/whatsapp")
    await page.getByLabel("Nombor WhatsApp Business").fill("0198765400")
    await page.getByRole("button", { name: "Simpan tetapan WhatsApp" }).click()
    await expect.poll(async () => (await service.from("whatsapp_settings").select("phone_number").single()).data?.phone_number).toBe("198765400")
    await expect.poll(async () => (await (await fetch(`${BASE}/`)).text()).includes("wa.me/60198765400"), { timeout: 15_000 }).toBe(true)
    await page.getByLabel("Nombor WhatsApp Business").fill("198765432")
    await page.getByRole("button", { name: "Simpan tetapan WhatsApp" }).click()
    await expect.poll(async () => (await service.from("whatsapp_settings").select("phone_number").single()).data?.phone_number).toBe("198765432")
  })

  it("downloads the Excel template", async () => {
    const r = await page.request.get("/admin/import-files/template")
    expect(r.status()).toBe(200)
    expect(r.headers()["content-type"]).toContain("spreadsheetml")
    const rows = await readSheet(Buffer.from(await r.body()), 1)
    expect(rows[0]).toEqual(expect.arrayContaining(["brand", "model", "selling_price", "minimum_deposit", "cash_price"]))
    expect(rows[0]).not.toContain("financing_plan")
  })

  it("imports Excel: preview, row errors, duplicates, fix, commit and rollback", async () => {
    const keys = IMPORT_COLUMNS.map((c) => c.key)
    const row = (v: Record<string, string>) => keys.map((k) => v[k] ?? "")
    const delta = { brand: "TestBrand", model: "Delta 300", slug: "test-delta-300", category: "Sport", selling_price: "20000", minimum_deposit: "500", maximum_deposit: "6000", deposit_step: "100", is_active: "ya" }
    const file = buildXlsx([{ name: "Motosikal", rows: [
      keys,
      row({ brand: "TestBrand", model: "Alpha 150", slug: "test-alpha-150", short_description: "Dari Excel", selling_price: "13000" }),
      row(delta),
      row({ brand: "TestBrand", slug: "test-epsilon-100", selling_price: "abc" }),
      row({ ...delta, model: "Delta 300 X" }),
    ] }])

    await page.goto("/admin/import")
    await page.locator("input[name=file]").setInputFiles({ name: "test-import.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(file) })
    await page.getByRole("button", { name: "Muat naik & semak" }).click()
    await page.waitForURL(/\/admin\/import\/[0-9a-f-]{36}/)
    const jobId = page.url().match(/import\/([0-9a-f-]{36})/)![1]
    const tiles = async () => page.locator("main").innerText()
    expect(await tiles()).toMatch(/Akan ditambah\s*1/)
    expect(await tiles()).toMatch(/Akan dikemas kini\s*1/)
    expect(await tiles()).toMatch(/Ralat\s*2/)
    expect(await tiles()).toMatch(/Pendua dalam fail/)
    expect(await tiles()).toMatch(/model/)

    // nothing written yet
    expect(await motoId("test-delta-300")).toBeUndefined()

    // error report
    const rep = await page.request.get(`/admin/import-files/errors/${jobId}`)
    expect(rep.status()).toBe(200)
    expect(JSON.stringify(await readSheet(Buffer.from(await rep.body()), 1))).toContain("Pendua")

    // fix row 4 (missing model, bad price) in the browser
    const fixRow = page.locator("tr", { hasText: "test-epsilon-100" })
    await fixRow.getByText("Betulkan baris ini").click()
    await fixRow.locator("input[name=model]").fill("Epsilon 100")
    await fixRow.locator("input[name=selling_price]").fill("9000")
    await fixRow.getByRole("button", { name: "Simpan & sahkan semula" }).click()
    await expect.poll(tiles, { timeout: 15_000 }).toMatch(/Akan ditambah\s*2/)
    expect(await tiles()).toMatch(/Ralat\s*1/)

    // the update preview lists the price change (owner only screen)
    await page.goto(`/admin/import/${jobId}?show=update`)
    expect(await tiles()).toMatch(/Dari Excel/)

    page.once("dialog", (d) => d.accept())
    await page.getByRole("button", { name: /Sahkan import \(3\)/ }).click()
    await expect.poll(tiles, { timeout: 15_000 }).toMatch(/2 ditambah, 1 dikemas kini, 0 dilangkau, 1 gagal/)
    expect((await service.from("motorcycle_prices").select("selling_price_sen, motorcycles!inner(slug)").eq("motorcycles.slug", "test-alpha-150").single()).data?.selling_price_sen).toBe(1_300_000)
    expect(await motoId("test-delta-300")).toBeTruthy()
    expect(await motoId("test-epsilon-100")).toBeTruthy()
    // existing images were not touched
    expect((await service.from("motorcycle_images").select("id, motorcycles!inner(slug)").eq("motorcycles.slug", "test-alpha-150")).data).toHaveLength(1)

    page.once("dialog", (d) => d.accept())
    await page.getByRole("button", { name: "Rollback import" }).click()
    await message(page, /Import dibatalkan|tidak boleh dibatalkan/)
    expect(await tiles()).not.toMatch(/tidak boleh dibatalkan/)
    await expect.poll(async () => (await service.from("import_jobs").select("status").eq("id", jobId).single()).data?.status, { timeout: 15_000 }).toBe("rolled_back")
    expect((await service.from("motorcycle_prices").select("selling_price_sen, motorcycles!inner(slug)").eq("motorcycles.slug", "test-alpha-150").single()).data?.selling_price_sen).toBe(1_234_567)
    expect(await motoId("test-delta-300")).toBeUndefined()
  })

  it("saves site settings shown on the public site", async () => {
    const { data: original } = await service.from("website_settings").select("business_hours").eq("id", true).single()
    try {
      await page.goto("/admin/laman")
      await page.getByLabel("Waktu perniagaan").fill("TEST Isnin–Sabtu 9 pagi–6 petang")
      await page.getByRole("button", { name: /Simpan/ }).first().click()
      await expect.poll(async () => (await service.from("website_settings").select("business_hours").eq("id", true).single()).data?.business_hours).toBe("TEST Isnin–Sabtu 9 pagi–6 petang")
      await expect.poll(async () => (await (await fetch(`${BASE}/hubungi`)).text()).includes("TEST Isnin–Sabtu"), { timeout: 15_000 }).toBe(true)
    } finally {
      await service.from("website_settings").update({ business_hours: original!.business_hours }).eq("id", true)
    }
  })

  it("creates a Staff account that can then sign in", async () => {
    await page.goto("/admin/pengguna")
    await page.getByLabel("Nama penuh").fill("TEST Staff Dua")
    await page.getByLabel("Emel").fill("staff2@test.frmotor.local")
    await page.getByLabel("Peranan").selectOption("staff")
    await page.getByLabel("Kata laluan sementara").fill(PASSWORD)
    await page.getByRole("button", { name: "Cipta akaun admin" }).click()
    await message(page, /staff2@test\.frmotor\.local dicipta/)
    const s2 = await login(browser, "staff2@test.frmotor.local")
    await s2.page.goto("/admin/pembiayaan")
    expect(s2.page.url()).toContain("error=owner_only")
    await s2.ctx.close()

    // Owner resets the password; the new one works
    await page.goto("/admin/pengguna")
    await page.waitForLoadState("networkidle")
    page.once("dialog", (d) => d.accept(`${PASSWORD}2`))
    await page.locator("li", { hasText: "staff2@test.frmotor.local" }).getByRole("button", { name: "Set semula kata laluan" }).click()
    await message(page, /Kata laluan baharu ditetapkan/)
    const c = (await import("../helpers/fixtures")).anon()
    expect((await c.auth.signInWithPassword({ email: "staff2@test.frmotor.local", password: `${PASSWORD}2` })).error).toBeNull()
  })

  it("dashboard shows real counts and the audit log records admin actions", async () => {
    await page.goto("/admin")
    const { count } = await service.from("motorcycles").select("id", { count: "exact", head: true })
    expect(await page.locator("main").innerText()).toContain(String(count))
    await page.goto("/admin/audit")
    expect(await page.locator("main").innerText()).toContain("owner@test.frmotor.local")
  })
})
