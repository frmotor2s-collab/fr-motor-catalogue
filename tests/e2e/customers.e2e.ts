/**
 * Customer records + insurance/road-tax reminders, end to end in a real browser
 * against the local Supabase: staff registers a customer, the reminder shows on
 * the dashboard, sidebar and Peringatan page, the WhatsApp link carries the
 * right text (no address), and "sent" / "renewed" update the lists.
 */
import type { Browser, Page } from "playwright-core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { addDays, addOneYear } from "@/lib/customers"
import { formatDateMY, todayMYT } from "@/lib/utils"

import { service } from "../helpers/fixtures"
import { BASE, chromium, login, noHorizontalOverflow } from "./helpers"

let browser: Browser
const today = todayMYT()
const soon = addDays(today, 10)

beforeAll(async () => {
  browser = await chromium.launch()
  await service.from("customer_vehicles").delete().like("customer_name", "TEST %")
})
afterAll(async () => {
  await service.from("customer_vehicles").delete().like("customer_name", "TEST %")
  await browser.close()
})

const row = (page: Page, plate: string) => page.locator(`[data-testid="reminder-row"][data-plate="${plate}"]`)

async function addCustomer(page: Page, c: { name: string; plate: string; phone: string; ic?: string; address: string; expiry: string; consent: boolean }) {
  await page.goto("/admin/pelanggan/baru")
  await page.getByLabel("Nama pelanggan *").fill(c.name)
  await page.getByLabel("No plat *").fill(c.plate)
  await page.getByLabel("No telefon (WhatsApp) *").fill(c.phone)
  if (c.ic) await page.getByLabel("No IC / Pasport").fill(c.ic)
  await page.getByLabel("Alamat").fill(c.address)
  await page.getByLabel("Tarikh tamat insurans & roadtax").fill(c.expiry)
  if (c.consent) await page.getByLabel(/bersetuju menerima peringatan/).check()
  await page.getByRole("button", { name: "Simpan pelanggan" }).click()
  await page.waitForURL(/\/admin\/pelanggan\/[0-9a-f-]{36}\?created=1/)
}

describe("customers and reminders (staff)", () => {
  it("registers customers, lists the due one, opens WhatsApp text, marks sent, renews", async () => {
    const { ctx, page } = await login(browser, "staff@test.frmotor.local")

    await addCustomer(page, { name: "TEST Ali", plate: "tst9001", phone: "012-345 6789", ic: "900101 14 1234", address: "TEST Jalan Rahsia 9", expiry: soon, consent: true })
    const saved = (await service.from("customer_vehicles").select("plate_no, phone, ic_no, whatsapp_consent, insurance_expiry, roadtax_expiry").eq("customer_name", "TEST Ali").single()).data
    expect(saved).toEqual({ plate_no: "TST 9001", phone: "60123456789", ic_no: "900101141234", whatsapp_consent: true, insurance_expiry: soon, roadtax_expiry: soon })
    expect(await page.getByLabel("No IC / Pasport").inputValue()).toBe("900101-14-1234")

    await addCustomer(page, { name: "TEST Abu", plate: "TST 9002", phone: "0198887777", address: "", expiry: soon, consent: false })

    // Duplicate plate (spaces ignored) is refused with a clear message; input kept.
    await page.goto("/admin/pelanggan/baru")
    await page.getByLabel("Nama pelanggan *").fill("TEST Dup")
    await page.getByLabel("No plat *").fill("TST9001")
    await page.getByLabel("No telefon (WhatsApp) *").fill("0123456789")
    await page.getByRole("button", { name: "Simpan pelanggan" }).click()
    await expect.poll(() => page.locator("main").innerText(), { timeout: 15_000 }).toMatch(/No plat ini sudah didaftarkan/)
    expect(await page.getByLabel("Nama pelanggan *").inputValue()).toBe("TEST Dup")

    // Search
    await page.goto("/admin/pelanggan?q=9001")
    await expect.poll(() => page.locator('[data-testid="customer-row"]').count()).toBe(1)
    // search by IC; the list shows only the last 4 digits
    await page.goto("/admin/pelanggan?q=900101-14")
    const icRow = await page.locator('[data-testid="customer-row"]').innerText()
    expect(icRow).toContain("TST 9001")
    expect(icRow).toContain("••••••-••-1234")
    expect(icRow).not.toContain("900101")
    await page.goto("/admin/pelanggan?q=abu")
    expect(await page.locator('[data-testid="customer-row"]').innerText()).toContain("TST 9002")

    // Owner/staff are told first: dashboard card + sidebar badge
    await page.goto("/admin")
    expect(await page.getByTestId("dashboard-reminders").innerText()).toMatch(/2 pelanggan/)
    expect(await page.getByTestId("nav-badge").first().innerText()).toMatch(/^2/)

    // Peringatan page
    await page.goto("/admin/peringatan")
    const ali = row(page, "TST 9001")
    const href = await ali.getByTestId("reminder-wa").getAttribute("href")
    expect(href).toMatch(/^https:\/\/wa\.me\/60123456789\?text=/)
    const text = decodeURIComponent(new URL(href!).searchParams.get("text")!)
    expect(text).toContain("TEST Ali")
    expect(text).toContain("TST 9001")
    expect(text).toContain(`insurans dan roadtax akan tamat pada ${formatDateMY(soon)}`)
    // one line on screen for both
    expect(await ali.innerText()).toMatch(/Insurans & roadtax:/)
    expect(await ali.innerText()).not.toMatch(/^Roadtax:/m)
    expect(text).not.toContain("Rahsia") // address never sent
    expect(text).not.toMatch(/900101|141234/) // IC never sent
    expect(text).not.toMatch(/RM\s?\d/) // no prices

    // No consent: no WhatsApp button, phone link instead
    const abu = row(page, "TST 9002")
    expect(await abu.getByTestId("reminder-wa").count()).toBe(0)
    expect(await abu.locator('a[href="tel:+60198887777"]').count()).toBe(1)

    // Mark Ali as sent → moves to the "done" section, badge drops to 1
    await ali.getByRole("button", { name: "Sudah dimaklumkan" }).click()
    await expect.poll(() => page.locator('[data-testid="reminders-done"] [data-plate="TST 9001"]').count(), { timeout: 15_000 }).toBe(1)
    expect(await page.locator('[data-testid="reminders-pending"] [data-plate="TST 9001"]').count()).toBe(0)
    expect(await page.getByTestId("nav-badge").first().innerText()).toMatch(/^1/)
    const marked = (await service.from("customer_vehicles").select("roadtax_reminded_for, insurance_reminded_for, last_reminded_by").eq("customer_name", "TEST Ali").single()).data!
    expect(marked.roadtax_reminded_for).toBe(soon)
    expect(marked.insurance_reminded_for).toBe(soon)
    expect(marked.last_reminded_by).not.toBeNull()

    // Renew Abu (+1 year for both due dates) → disappears entirely
    await row(page, "TST 9002").getByRole("button", { name: /Sudah renew/ }).click()
    await expect.poll(() => row(page, "TST 9002").count(), { timeout: 15_000 }).toBe(0)
    const renewed = (await service.from("customer_vehicles").select("insurance_expiry, roadtax_expiry").eq("customer_name", "TEST Abu").single()).data
    expect(renewed).toEqual({ insurance_expiry: addOneYear(soon), roadtax_expiry: addOneYear(soon) })

    // Phone layout
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto("/admin/peringatan")
    expect(await noHorizontalOverflow(page)).toBe(true)
    await page.goto("/admin/pelanggan/baru")
    expect(await noHorizontalOverflow(page)).toBe(true)

    // Staff cannot delete customers (no button; owner-only)
    await page.goto("/admin/pelanggan?q=ali")
    await page.getByRole("link", { name: "TST 9001" }).click()
    await page.waitForURL(/\/admin\/pelanggan\/[0-9a-f-]{36}$/)
    expect(await page.getByRole("button", { name: /Padam/ }).count()).toBe(0)
    await ctx.close()
  })

  it("owner can change the reminder template and window, and delete a customer", async () => {
    const { ctx, page } = await login(browser, "owner@test.frmotor.local")
    const before = (await service.from("whatsapp_settings").select("reminder_days, reminder_message").single()).data!
    try {
      await page.goto("/admin/whatsapp")
      await page.getByLabel("Templat mesej peringatan").fill("Hai {nama}, {butiran} ({plat}).")
      expect(await page.getByTestId("reminder-preview").innerText()).toMatch(/^Hai Ahmad, insurans dan roadtax akan tamat pada .+ \(ABC 1234\)\.$/)
      await page.getByLabel("Peringatan bermula (hari sebelum tamat)").fill("5")
      await page.getByRole("button", { name: "Simpan tetapan WhatsApp" }).click()
      await expect.poll(async () => (await service.from("whatsapp_settings").select("reminder_days").single()).data?.reminder_days, { timeout: 15_000 }).toBe(5)

      // 10 days away is now outside the 5-day window
      await page.goto("/admin/peringatan")
      expect(await row(page, "TST 9001").count()).toBe(0)

      await page.goto("/admin/pelanggan?q=9001")
      await page.getByRole("link", { name: "TST 9001" }).click()
      await page.waitForURL(/\/admin\/pelanggan\/[0-9a-f-]{36}$/)
      page.once("dialog", (d) => void d.accept())
      await page.getByRole("button", { name: "Padam rekod" }).click()
      await page.waitForURL(/\/admin\/pelanggan\?deleted=1/)
      expect((await service.from("customer_vehicles").select("id").eq("customer_name", "TEST Ali")).data).toHaveLength(0)
    } finally {
      await service.from("whatsapp_settings").update(before).eq("id", true)
      await ctx.close()
    }
  })

  it("customer pages are not reachable without signing in and nothing leaks publicly", async () => {
    for (const p of ["/admin/pelanggan", "/admin/peringatan"]) {
      const r = await fetch(`${BASE}${p}`, { redirect: "manual" })
      expect([302, 303, 307, 308]).toContain(r.status)
    }
    const home = await (await fetch(`${BASE}/`)).text()
    expect(home).not.toContain("TEST Abu")
    expect(home).not.toContain("TST 9002")
  })
})
