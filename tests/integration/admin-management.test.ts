/**
 * Catalogue order, stock status and the unified "SIMPAN SEMUA" save, through
 * the REAL Supabase API (PostgREST + RLS + triggers). Requires `supabase start`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { anon, cleanup, createUser, seedCatalogue, SECRET_PRICE_SEN, service, signedIn, type Db } from "../helpers/fixtures"

let ids: Awaited<ReturnType<typeof seedCatalogue>>
let staff: Db, owner: Db, outsider: Db, pub: Db
let betaId: string

const content = (over: Record<string, unknown> = {}) => ({
  brand: "TestBrand", model: "Alpha 150", slug: "test-alpha-150", category: "Kapcai", short_description: "Motosikal ujian",
  description: "", whatsapp_message: "", is_active: true, stock_status: "ready_stock", preorder_wait: "", stock_note: "", ...over,
})
const pricing = (over: Record<string, unknown> = {}) => ({
  selling_price_sen: SECRET_PRICE_SEN, deposit_min_sen: 50_000, deposit_max_sen: 500_000, deposit_step_sen: 10_000,
  cash_price_sen: 1_100_000, cash_discount_sen: 50_000, insurance_min_sen: 35_000, insurance_max_sen: 50_000, ...over,
})
const activeIdsInOrder = async () =>
  ((await service.from("motorcycles").select("id").eq("is_active", true).order("display_order").order("brand").order("model")).data ?? []).map((m) => m.id)

beforeAll(async () => {
  await cleanup()
  ids = await seedCatalogue()
  await createUser("owner@test.frmotor.local", "owner")
  await createUser("staff@test.frmotor.local", "staff")
  await createUser("outsider@test.frmotor.local", null)
  ;[owner, staff, outsider] = await Promise.all([
    signedIn("owner@test.frmotor.local"), signedIn("staff@test.frmotor.local"), signedIn("outsider@test.frmotor.local"),
  ])
  pub = anon()
  betaId = (await service.from("motorcycles").insert({ brand: "TestBrand", model: "Beta 125", slug: "test-beta-125", is_active: true }).select("id").single()).data!.id
})
afterAll(cleanup)

describe("catalogue order (display_order)", () => {
  it("appends a new motorcycle without a position at the end, with a unique number", async () => {
    const all = (await service.from("motorcycles").select("id, display_order")).data!
    const beta = all.find((m) => m.id === betaId)!
    expect(beta.display_order).toBe(Math.max(...all.map((m) => m.display_order)))
    expect(all.filter((m) => m.display_order === beta.display_order)).toHaveLength(1)
  })

  it("anon and non-admins cannot reorder", async () => {
    const order = await activeIdsInOrder()
    expect((await pub.rpc("reorder_motorcycles", { p_ids: order })).error?.code).toBe("42501")
    expect((await outsider.rpc("reorder_motorcycles", { p_ids: order })).error?.code).toBe("42501")
  })

  it("staff can reorder; active → 1..n, inactive after them, all numbers unique", async () => {
    const order = (await activeIdsInOrder()).reverse()
    const r = await staff.rpc("reorder_motorcycles", { p_ids: order })
    expect(r.error).toBeNull()
    expect(await activeIdsInOrder()).toEqual(order)
    const rows = (await service.from("motorcycles").select("id, is_active, display_order").order("display_order")).data!
    expect(rows.filter((m) => m.is_active).map((m) => m.display_order)).toEqual(order.map((_, i) => i + 1))
    expect(rows.filter((m) => !m.is_active).every((m) => m.display_order > order.length)).toBe(true)
    expect(new Set(rows.map((m) => m.display_order)).size).toBe(rows.length)
    // the public catalogue follows the saved order
    const publicOrder = (await pub.from("motorcycles").select("id").order("display_order").order("brand").order("model")).data!.map((m) => m.id)
    expect(publicOrder).toEqual(order)
  })

  it("refuses a stale or partial list (atomic: nothing changes)", async () => {
    const before = await activeIdsInOrder()
    const partial = await owner.rpc("reorder_motorcycles", { p_ids: before.slice(1) })
    expect(partial.error?.message).toMatch(/telah berubah/)
    const dup = await owner.rpc("reorder_motorcycles", { p_ids: [...before, before[0]] })
    expect(dup.error).not.toBeNull()
    const withInactive = await owner.rpc("reorder_motorcycles", { p_ids: [...before, ids.inactiveId] })
    expect(withInactive.error).not.toBeNull()
    expect(await activeIdsInOrder()).toEqual(before)
  })

  it("an inactive model does not break the order of the others", async () => {
    await service.from("motorcycles").update({ is_active: false }).eq("id", betaId)
    const order = await activeIdsInOrder()
    expect(order).not.toContain(betaId)
    expect((await owner.rpc("reorder_motorcycles", { p_ids: order })).error).toBeNull()
    await service.from("motorcycles").update({ is_active: true }).eq("id", betaId)
  })
})

describe("stock status", () => {
  it("is public, and pre-order details exist only for PRE-ORDER", async () => {
    await service.from("motorcycles").update({ stock_status: "pre_order", preorder_wait: "2–4 minggu", stock_note: "Warna merah" }).eq("id", ids.activeId)
    const r = await pub.from("motorcycles").select("stock_status, preorder_wait, stock_note").eq("id", ids.activeId).single()
    expect(r.data).toEqual({ stock_status: "pre_order", preorder_wait: "2–4 minggu", stock_note: "Warna merah" })
    const bad = await service.from("motorcycles").update({ stock_status: "ready_stock" }).eq("id", ids.activeId)
    expect(bad.error?.code).toBe("23514") // wait/note must be cleared when leaving PRE-ORDER
    expect((await service.from("motorcycles").update({ stock_status: "sold" as never }).eq("id", ids.activeId)).error).not.toBeNull()
  })
})

describe("save_motorcycle_all (SIMPAN SEMUA)", () => {
  it("owner saves content, stock, specs and pricing in one call", async () => {
    const r = await owner.rpc("save_motorcycle_all", {
      p_motorcycle_id: ids.activeId,
      p_content: content({ short_description: "Disimpan sekali", stock_status: "pre_order", preorder_wait: "3 minggu", stock_note: "" }),
      p_specs: [{ label: "Enjin", value: "150cc" }, { label: "Berat", value: "120kg" }],
      p_pricing: pricing({ deposit_min_sen: 60_000 }),
    })
    expect(r.error).toBeNull()
    const m = (await service.from("motorcycles").select("short_description, stock_status, preorder_wait, stock_note, deposit_min_sen, cash_final_sen, motorcycle_specifications(label, sort_order), motorcycle_prices(selling_price_sen)").eq("id", ids.activeId).single()).data!
    expect(m).toMatchObject({ short_description: "Disimpan sekali", stock_status: "pre_order", preorder_wait: "3 minggu", stock_note: null, deposit_min_sen: 60_000, cash_final_sen: 1_050_000 })
    expect([...m.motorcycle_specifications].sort((a, b) => a.sort_order - b.sort_order).map((s) => s.label)).toEqual(["Enjin", "Berat"])
    expect((m.motorcycle_prices as unknown as { selling_price_sen: number }).selling_price_sen).toBe(SECRET_PRICE_SEN)
  })

  it("switching away from PRE-ORDER clears the waiting time and note", async () => {
    expect((await owner.rpc("save_motorcycle_all", { p_motorcycle_id: ids.activeId, p_content: content({ stock_status: "out_of_stock", preorder_wait: "3 minggu", stock_note: "x" }), p_specs: [] })).error).toBeNull()
    expect((await service.from("motorcycles").select("stock_status, preorder_wait, stock_note").eq("id", ids.activeId).single()).data)
      .toEqual({ stock_status: "out_of_stock", preorder_wait: null, stock_note: null })
  })

  it("is all-or-nothing: an invalid price rolls back the content and specs too", async () => {
    const before = (await service.from("motorcycles").select("short_description, motorcycle_specifications(label)").eq("id", ids.activeId).single()).data!
    const r = await owner.rpc("save_motorcycle_all", {
      p_motorcycle_id: ids.activeId,
      p_content: content({ short_description: "TIDAK PATUT DISIMPAN" }),
      p_specs: [{ label: "Baharu", value: "x" }],
      p_pricing: pricing({ deposit_max_sen: SECRET_PRICE_SEN + 100 }), // max deposit ≥ price
    })
    expect(r.error?.code).toBe("23514")
    const after = (await service.from("motorcycles").select("short_description, motorcycle_specifications(label)").eq("id", ids.activeId).single()).data!
    expect(after).toEqual(before)
  })

  it("staff can save content and stock but NOT pricing (nothing saved on refusal)", async () => {
    expect((await staff.rpc("save_motorcycle_all", { p_motorcycle_id: ids.activeId, p_content: content({ short_description: "Oleh staff" }), p_specs: [] })).error).toBeNull()
    expect((await service.from("motorcycles").select("short_description").eq("id", ids.activeId).single()).data?.short_description).toBe("Oleh staff")

    const r = await staff.rpc("save_motorcycle_all", { p_motorcycle_id: ids.activeId, p_content: content({ short_description: "Cubaan staff" }), p_specs: [], p_pricing: pricing({ selling_price_sen: 1 }) })
    expect(r.error?.code).toBe("42501")
    expect((await service.from("motorcycles").select("short_description").eq("id", ids.activeId).single()).data?.short_description).toBe("Oleh staff")
    expect((await service.from("motorcycle_prices").select("selling_price_sen").eq("motorcycle_id", ids.activeId).single()).data?.selling_price_sen).toBe(SECRET_PRICE_SEN)
  })

  it("anon and non-admins cannot call it", async () => {
    expect((await pub.rpc("save_motorcycle_all", { p_motorcycle_id: ids.activeId, p_content: content(), p_specs: [] })).error?.code).toBe("42501")
    expect((await outsider.rpc("save_motorcycle_all", { p_motorcycle_id: ids.activeId, p_content: content(), p_specs: [] })).error?.code).toBe("42501")
  })

  it("does not touch the catalogue position", async () => {
    const before = (await service.from("motorcycles").select("display_order").eq("id", ids.activeId).single()).data!.display_order
    await owner.rpc("save_motorcycle_all", { p_motorcycle_id: ids.activeId, p_content: content(), p_specs: [] })
    expect((await service.from("motorcycles").select("display_order").eq("id", ids.activeId).single()).data!.display_order).toBe(before)
  })
})
