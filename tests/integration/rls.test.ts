/**
 * Security tests through the REAL Supabase REST API (PostgREST + RLS + grants).
 * Requires the local stack: `supabase start` (see docs/TESTING.md).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { anon, cleanup, createUser, seedCatalogue, service, signedIn, type Db } from "../helpers/fixtures"

let ids: Awaited<ReturnType<typeof seedCatalogue>>
let staff: Db, owner: Db, outsider: Db, pub: Db
let ownerId: string

beforeAll(async () => {
  await cleanup()
  ids = await seedCatalogue()
  ownerId = (await createUser("owner@test.frmotor.local", "owner"))
  await createUser("staff@test.frmotor.local", "staff")
  await createUser("outsider@test.frmotor.local", null) // authenticated but NOT an admin
  ;[owner, staff, outsider] = await Promise.all([
    signedIn("owner@test.frmotor.local"), signedIn("staff@test.frmotor.local"), signedIn("outsider@test.frmotor.local"),
  ])
  pub = anon()
})
afterAll(cleanup)

const denied = (r: { error: { code?: string } | null }) => expect(r.error?.code).toBe("42501")

describe("public (anon) access", () => {
  it("cannot read selling prices at all", async () => {
    denied(await pub.from("motorcycle_prices").select("*"))
    denied(await pub.from("motorcycle_prices").select("selling_price_sen"))
  })
  it("cannot select all motorcycle columns, only granted public columns", async () => {
    const all = await pub.from("motorcycles").select("*")
    expect(all.error?.code).toBe("42501") // created_by/updated_by are not granted
    const ok = await pub.from("motorcycles").select("id, slug, brand, model").like("slug", "test-%")
    expect(ok.error).toBeNull()
    expect(ok.data!.map((m) => m.slug)).toEqual(["test-alpha-150"]) // inactive hidden
  })
  it("can read the PUBLIC cash price and insurance estimate (never the financing price)", async () => {
    await service.from("motorcycles").update({ cash_price_sen: 1_100_000, cash_discount_sen: 50_000, insurance_min_sen: 35_000, insurance_max_sen: 50_000 }).eq("id", ids.activeId)
    const r = await pub.from("motorcycles").select("cash_price_sen, cash_discount_sen, cash_final_sen, insurance_min_sen, insurance_max_sen").eq("id", ids.activeId).single()
    expect(r.error).toBeNull()
    expect(r.data).toEqual({ cash_price_sen: 1_100_000, cash_discount_sen: 50_000, cash_final_sen: 1_050_000, insurance_min_sen: 35_000, insurance_max_sen: 50_000 })
  })
  it("database refuses invalid cash/insurance values", async () => {
    expect((await service.from("motorcycles").update({ cash_discount_sen: 1_100_000 }).eq("id", ids.activeId)).error?.code).toBe("23514")
    expect((await service.from("motorcycles").update({ insurance_min_sen: 60_000 }).eq("id", ids.activeId)).error?.code).toBe("23514")
    expect((await service.from("motorcycles").update({ cash_final_sen: 1 } as never).eq("id", ids.activeId)).error).not.toBeNull()
  })

  it("cannot embed prices through a relationship", async () => {
    const r = await pub.from("motorcycles").select("id, motorcycle_prices(selling_price_sen)").eq("id", ids.activeId)
    expect(r.error).not.toBeNull()
  })
  it("cannot read financing plans, payment factors or internal tables", async () => {
    denied(await pub.from("financing_plans").select("id"))
    denied(await pub.from("financing_durations").select("payment_factor"))
    expect((await pub.from("financing_durations").select("months").eq("plan_id", ids.planId)).data).toHaveLength(5)
    for (const t of ["import_jobs", "import_rows", "import_errors", "audit_logs", "profiles", "enquiry_events", "rate_limits"] as const) {
      denied(await pub.from(t).select("*").limit(1))
    }
  })
  it("cannot write anything", async () => {
    denied(await pub.from("motorcycles").insert({ brand: "x", model: "y", slug: "test-x-y" }))
    denied(await pub.from("enquiry_events").insert({ source: "other" }))
    denied(await pub.from("whatsapp_settings").update({ phone_number: "1" }).eq("id", true))
  })
  it("cannot call privileged functions", async () => {
    for (const [fn, args] of [
      ["check_rate_limit", { p_key: "x", p_limit: 1, p_window_seconds: 60 }],
      ["commit_import", { p_job_id: ids.planId }],
      ["save_motorcycle_pricing", { p_motorcycle_id: ids.activeId, p_selling_price_sen: 1, p_deposit_min_sen: 0, p_deposit_max_sen: 0, p_deposit_step_sen: 1, p_financing_plan_id: ids.planId }],
    ] as const) {
      const r = await pub.rpc(fn as never, args as never)
      expect(r.error, fn).not.toBeNull()
    }
  })
  it("cannot upload to storage", async () => {
    const r = await pub.storage.from("motorcycle-images").upload("test/anon.png", new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" }))
    expect(r.error).not.toBeNull()
  })
})

describe("signed-in non-admin (no profile)", () => {
  it("gets nothing beyond the public view", async () => {
    expect((await outsider.from("motorcycle_prices").select("*")).data ?? []).toEqual([])
    expect((await outsider.from("financing_plans").select("*")).data ?? []).toEqual([])
    expect((await outsider.from("motorcycles").select("slug").eq("id", ids.inactiveId)).data).toEqual([])
    const ins = await outsider.from("motorcycles").insert({ brand: "x", model: "y", slug: "test-outsider" })
    expect(ins.error).not.toBeNull()
  })
})

describe("staff", () => {
  it("sees all motorcycles but NOT prices, plans, factors, audit or imports", async () => {
    expect((await staff.from("motorcycles").select("id").eq("id", ids.inactiveId)).data).toHaveLength(1)
    expect((await staff.from("motorcycle_prices").select("*")).data).toEqual([])
    expect((await staff.from("financing_plans").select("*")).data).toEqual([])
    expect((await staff.from("financing_durations").select("*")).data).toEqual([])
    expect((await staff.from("audit_logs").select("*")).data).toEqual([])
    expect((await staff.from("import_jobs").select("*")).data).toEqual([])
  })
  it("can edit content but not financing/deposit settings", async () => {
    expect((await staff.from("motorcycles").update({ short_description: "Dikemas kini oleh staff" }).eq("id", ids.activeId)).error).toBeNull()
    denied(await staff.from("motorcycles").update({ deposit_max_sen: 1 }).eq("id", ids.activeId))
    denied(await staff.from("motorcycles").update({ financing_plan_id: null }).eq("id", ids.activeId))
    denied(await staff.from("motorcycles").update({ cash_price_sen: 1 }).eq("id", ids.activeId))
    denied(await staff.from("motorcycles").update({ cash_discount_sen: 1 }).eq("id", ids.activeId))
    denied(await staff.from("motorcycles").update({ insurance_min_sen: 1 }).eq("id", ids.activeId))
    denied(await staff.from("motorcycles").insert({ brand: "TestBrand", model: "Staff Cash", slug: "test-staff-cash", cash_price_sen: 100 }))
    const rpc = await staff.rpc("save_motorcycle_pricing", { p_motorcycle_id: ids.activeId, p_selling_price_sen: 1, p_deposit_min_sen: 0, p_deposit_max_sen: 0, p_deposit_step_sen: 100, p_financing_plan_id: ids.planId })
    denied(rpc)
  })
  it("cannot delete motorcycles, change settings or escalate own role", async () => {
    await staff.from("motorcycles").delete().eq("id", ids.inactiveId)
    expect((await service.from("motorcycles").select("id").eq("id", ids.inactiveId)).data).toHaveLength(1)
    const ws = await staff.from("whatsapp_settings").update({ phone_number: "123456789" }).eq("id", true).select()
    expect(ws.data ?? []).toEqual([])
    const me = (await staff.auth.getUser()).data.user!.id
    denied(await staff.from("profiles").update({ role: "owner" }).eq("id", me))
  })
  it("can upload images to storage", async () => {
    const r = await staff.storage.from("motorcycle-images").upload("test/staff.png", new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: "image/png" }))
    expect(r.error).toBeNull()
  })
})

describe("owner", () => {
  it("allows only one featured (Disyorkan) plan", async () => {
    const { data: other, error } = await owner.from("financing_plans").insert({ name: "TEST Plan Featured", is_featured: true }).select("id").single()
    expect(error).toBeNull()
    const second = await owner.from("financing_plans").update({ is_featured: true }).eq("id", ids.planId)
    expect(second.error?.code).toBe("23505")
    await owner.from("financing_plans").delete().eq("id", other!.id)
  })

  it("reads prices and plans", async () => {
    expect((await owner.from("motorcycle_prices").select("selling_price_sen").eq("motorcycle_id", ids.activeId).single()).data?.selling_price_sen).toBe(1_234_567)
    expect((await owner.from("financing_plans").select("id").eq("id", ids.planId)).data).toHaveLength(1)
  })
  it("saves cash price and insurance with the pricing function", async () => {
    const r = await owner.rpc("save_motorcycle_pricing", { p_motorcycle_id: ids.activeId, p_selling_price_sen: 1_234_567, p_deposit_min_sen: 50_000, p_deposit_max_sen: 500_000, p_deposit_step_sen: 10_000, p_financing_plan_id: ids.planId,
      p_cash_price_sen: 1_000_000, p_cash_discount_sen: 20_000, p_insurance_min_sen: 30_000, p_insurance_max_sen: 45_000 })
    expect(r.error).toBeNull()
    expect((await service.from("motorcycles").select("cash_final_sen").eq("id", ids.activeId).single()).data?.cash_final_sen).toBe(980_000)
  })
  it("cannot set max deposit at or above the selling price", async () => {
    const r = await owner.rpc("save_motorcycle_pricing", { p_motorcycle_id: ids.activeId, p_selling_price_sen: 400_000, p_deposit_min_sen: 0, p_deposit_max_sen: 500_000, p_deposit_step_sen: 100, p_financing_plan_id: ids.planId })
    expect(r.error?.code).toBe("23514")
  })
  it("price changes are audit-logged with the actor", async () => {
    expect((await owner.rpc("save_motorcycle_pricing", { p_motorcycle_id: ids.activeId, p_selling_price_sen: 1_234_567, p_deposit_min_sen: 50_000, p_deposit_max_sen: 600_000, p_deposit_step_sen: 10_000, p_financing_plan_id: ids.planId })).error).toBeNull()
    const { data } = await owner.from("audit_logs").select("actor_id, actor_email, table_name").eq("record_id", ids.activeId).eq("table_name", "motorcycles").order("created_at", { ascending: false }).limit(1)
    expect(data?.[0]).toMatchObject({ actor_id: ownerId, actor_email: "owner@test.frmotor.local" })
  })
  it("the last active owner cannot be demoted or blocked", async () => {
    // Temporarily make the test owner the ONLY active owner.
    const { data: others } = await service.from("profiles").select("id").eq("role", "owner").eq("is_active", true).neq("id", ownerId)
    const otherIds = (others ?? []).map((o) => o.id)
    if (otherIds.length) await service.from("profiles").update({ is_active: false }).in("id", otherIds)
    try {
      expect((await owner.from("profiles").update({ is_active: false }).eq("id", ownerId)).error?.message).toMatch(/Owner/)
      expect((await owner.from("profiles").update({ role: "staff" }).eq("id", ownerId)).error?.message).toMatch(/Owner/)
    } finally {
      if (otherIds.length) await service.from("profiles").update({ is_active: true }).in("id", otherIds)
    }
  })
})

describe("rate limit function", () => {
  it("allows up to the limit then refuses", async () => {
    const key = `test:${Date.now()}`
    const results: boolean[] = []
    for (let i = 0; i < 4; i++) results.push((await service.rpc("check_rate_limit", { p_key: key, p_limit: 3, p_window_seconds: 60 })).data as boolean)
    expect(results).toEqual([true, true, true, false])
  })
})
