/**
 * E2E setup: seeds clearly-marked TEST data into the LOCAL Supabase, builds the
 * app into .next-e2e (skip with E2E_SKIP_BUILD=1), starts `next start` on
 * port 3100, and restores everything afterwards.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process"
import { rmSync } from "node:fs"

import { cleanup, createUser, seedCatalogue, service, TEST_PRICE_RULES } from "../helpers/fixtures"
import { chromium, PORT } from "./helpers"

let server: ChildProcess | undefined
let savedWhatsApp: Record<string, unknown> | null = null

async function makePng(): Promise<Buffer> {
  const b = await chromium.launch()
  const page = await b.newPage({ viewport: { width: 800, height: 600 } })
  await page.setContent(`<div style="width:800px;height:600px;background:linear-gradient(135deg,#dc2626,#111)"></div>`)
  const png = await page.screenshot()
  await b.close()
  return png
}

export async function setup() {
  await cleanup()
  const { data: wa } = await service.from("whatsapp_settings").select("*").eq("id", true).single()
  savedWhatsApp = wa
  await service.from("whatsapp_settings").update({ country_code: "60", phone_number: "198765432" }).eq("id", true)

  const ids = await seedCatalogue()
  // PUBLIC cash price (different from the confidential financing price) + insurance range
  // A second, cheaper plan offered only for 12/24/36 months (customers compare plans).
  const { data: cheap, error: ce } = await service.from("financing_plans").insert({
    name: "TEST Plan Jimat", method: "flat_rate", annual_rate_percent: 3, rounding_mode: "up", rounding_increment_sen: 1,
    provider_group: "other", gift_package: "A",
  }).select("id").single()
  if (ce) throw ce
  await service.from("financing_durations").insert([12, 24, 36].map((months) => ({ plan_id: cheap.id, months })))
  await service.from("financing_price_rules").update(TEST_PRICE_RULES).eq("id", true)
  await service.from("motorcycles").update({ cash_price_sen: 1_100_000, cash_discount_sen: 50_000, insurance_min_sen: 35_000, insurance_max_sen: 50_000 }).eq("id", ids.activeId)
  await service.from("motorcycle_specifications").insert([{ motorcycle_id: ids.activeId, label: "Enjin", value: "150cc, 4 lejang", sort_order: 1 }])
  const { data: promo } = await service.from("promotions").insert({ title: "TEST Promo Raya", badge_label: "PERCUMA", description: "Percuma topi keledar" }).select("id").single()
  await service.from("promotion_motorcycles").insert({ promotion_id: promo!.id, motorcycle_id: ids.activeId })
  const path = `motorcycles/${ids.activeId}/${crypto.randomUUID()}.png`
  const up = await service.storage.from("motorcycle-images").upload(path, await makePng(), { contentType: "image/png" })
  if (up.error) throw up.error
  await service.from("motorcycle_images").insert({ motorcycle_id: ids.activeId, storage_path: path, alt_text: "TestBrand Alpha 150", is_primary: true })

  await createUser("owner@test.frmotor.local", "owner")
  await createUser("staff@test.frmotor.local", "staff")

  const env = { ...process.env, NEXT_DIST_DIR: ".next-e2e", NEXT_TELEMETRY_DISABLED: "1" }
  if (!process.env.E2E_SKIP_BUILD) {
    // Next's data cache would otherwise replay data from a previous run.
    rmSync(".next-e2e/cache", { recursive: true, force: true })
    const r = spawnSync("npx", ["next", "build"], { env, stdio: "inherit" })
    if (r.status !== 0) throw new Error("next build failed")
  }
  if (await fetch(`http://127.0.0.1:${PORT}/`).then(() => true, () => false)) {
    throw new Error(`Port ${PORT} is already in use — stop the old server first.`)
  }
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: "ignore", detached: true })
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) return } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error("server did not start")
}

export async function teardown() {
  if (server?.pid) {
    try { process.kill(-server.pid, "SIGTERM") } catch { /* already gone */ }
    await new Promise((r) => setTimeout(r, 500))
    try { process.kill(-server.pid, "SIGKILL") } catch { /* already gone */ }
  }
  if (savedWhatsApp) {
    const keep = ["country_code", "phone_number", "default_message", "motorcycle_message", "cta_label", "enquiry_cta_label", "show_floating_button"]
    await service.from("whatsapp_settings").update(Object.fromEntries(keep.map((k) => [k, savedWhatsApp![k]])) as never).eq("id", true)
  }
  await cleanup()
}
