/**
 * Quotation poster in the admin: any admin can make one, the files are A5, the
 * plans stand side by side, and no confidential figure reaches the browser.
 */
import { readFileSync } from "node:fs"

import type { Browser, Page } from "playwright-core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { service } from "../helpers/fixtures"
import { chromium, findLeaks, login, noHorizontalOverflow, recordResponses } from "./helpers"

let browser: Browser
beforeAll(async () => { browser = await chromium.launch() })
afterAll(async () => { await browser.close() })

const imageButton = (page: Page) => page.getByRole("button", { name: "Muat turun gambar" })

async function download(page: Page, button: string) {
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()])
  return { name: d.suggestedFilename(), bytes: readFileSync((await d.path())!) }
}

/** Width and height from the JPEG frame header. */
function jpegSize(b: Buffer): [number, number] {
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
  }
  throw new Error("no frame header")
}

describe("quotation poster", () => {
  it("staff makes an A5 image and PDF; no price or rate leaks", async () => {
    const { ctx, page } = await login(browser, "staff@test.frmotor.local")
    const rec = recordResponses(page)
    await page.getByRole("link", { name: "Poster Quotation" }).click()
    await page.getByLabel("Motosikal", { exact: true }).selectOption({ label: "TestBrand Alpha 150" })
    await expect.poll(() => imageButton(page).isEnabled(), { timeout: 15_000 }).toBe(true)

    const img = await download(page, "Muat turun gambar")
    expect(img.name).toBe("poster-testbrand-alpha-150.jpg")
    expect(jpegSize(img.bytes)).toEqual([1748, 2480])
    const pdf = await download(page, "Muat turun PDF A5 (cetak)")
    expect(pdf.name).toBe("poster-testbrand-alpha-150.pdf")
    expect(pdf.bytes.toString("latin1")).toContain("/MediaBox [0 0 419.53 595.28]")

    await rec.settle()
    for (const { url, body } of rec.bodies) expect(findLeaks(body), url).toEqual([])
    await ctx.close()
  })

  it("deposit follows the motorcycle's rules, durations are limited to 3, and a plan without instalments says so", async () => {
    const { ctx, page } = await login(browser, "owner@test.frmotor.local")
    await page.goto("/admin/poster")
    await page.getByLabel("Motosikal", { exact: true }).selectOption({ label: "TestBrand Alpha 150" })
    const months = page.getByRole("group", { name: "Tempoh" }).getByRole("button")
    await expect.poll(() => months.count(), { timeout: 15_000 }).toBe(5)
    expect(await page.getByRole("group", { name: "Tempoh" }).locator('[aria-pressed="true"]').allInnerTexts()).toEqual(["5 Tahun", "4 Tahun", "3 Tahun"])
    expect(await months.last().isDisabled()).toBe(true)
    await page.getByLabel("Deposit (RM)").fill("1234")
    await page.getByLabel("Deposit (RM)").blur()
    expect(await page.getByLabel("Deposit (RM)").inputValue()).toBe("1200")

    await page.getByRole("button", { name: "Satu pelan" }).click()
    await page.getByRole("button", { name: "Pelan C", exact: true }).click()
    await page.getByText(/Pelan ini tiada ansuran/).waitFor({ timeout: 15_000 })
    expect(await imageButton(page).isDisabled()).toBe(true)
    await ctx.close()
  })

  it("up to three photos in a row, never none", async () => {
    const { data: moto } = await service.from("motorcycles").select("id, motorcycle_images(storage_path)").eq("slug", "test-alpha-150").single()
    const from = moto!.motorcycle_images[0].storage_path
    const added: string[] = []
    for (let i = 1; i <= 3; i++) {
      const path = `motorcycles/${moto!.id}/${crypto.randomUUID()}.png`
      expect((await service.storage.from("motorcycle-images").copy(from, path)).error).toBeNull()
      expect((await service.from("motorcycle_images").insert({ motorcycle_id: moto!.id, storage_path: path, alt_text: "TEST", sort_order: i })).error).toBeNull()
      added.push(path)
    }
    const { ctx, page } = await login(browser, "owner@test.frmotor.local")
    try {
      const photos = page.getByRole("group", { name: "Gambar motosikal" }).getByRole("button")
      // The catalogue data is cached for a short while; any admin save refreshes it
      await page.goto("/admin/pembiayaan")
      await page.getByRole("button", { name: "Simpan tambahan harga" }).click()
      await page.getByText(/Tambahan harga disimpan/).waitFor({ timeout: 15_000 })
      await page.goto("/admin/poster")
      await page.getByLabel("Motosikal", { exact: true }).selectOption({ label: "TestBrand Alpha 150" })
      await expect.poll(() => photos.count(), { timeout: 15_000 }).toBe(4)
      const pressed = () => photos.evaluateAll((els) => els.map((e) => e.getAttribute("aria-pressed") === "true"))
      await photos.nth(0).click()
      expect(await pressed()).toEqual([true, false, false, false])
      await photos.nth(1).click()
      await photos.nth(2).click()
      expect(await pressed()).toEqual([true, true, true, false])
      expect(await photos.nth(3).isDisabled()).toBe(true)
      await expect.poll(() => imageButton(page).isEnabled(), { timeout: 15_000 }).toBe(true)
      expect(jpegSize((await download(page, "Muat turun gambar")).bytes)).toEqual([1748, 2480])
    } finally {
      await ctx.close()
      await service.from("motorcycle_images").delete().in("storage_path", added)
      await service.storage.from("motorcycle-images").remove(added)
    }
  })

  it("fits a phone", async () => {
    const { ctx, page } = await login(browser, "owner@test.frmotor.local")
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/admin/poster")
    await expect.poll(() => imageButton(page).isEnabled(), { timeout: 15_000 }).toBe(true)
    expect(await noHorizontalOverflow(page)).toBe(true)
    await ctx.close()
  })

  it("needs an admin login", async () => {
    const page = await browser.newPage()
    await page.goto("http://127.0.0.1:3100/admin/poster")
    expect(new URL(page.url()).pathname).toBe("/admin/login")
    await page.close()
  })
})
