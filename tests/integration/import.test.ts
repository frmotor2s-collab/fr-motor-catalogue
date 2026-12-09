/**
 * Excel import commit + rollback through the real database functions,
 * called as a signed-in Owner (SECURITY INVOKER → RLS and audit apply).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { cleanup, createUser, seedCatalogue, service, signedIn, type Db } from "../helpers/fixtures"

let ids: Awaited<ReturnType<typeof seedCatalogue>>
let owner: Db, staff: Db

beforeAll(async () => {
  await cleanup()
  ids = await seedCatalogue()
  await createUser("owner@test.frmotor.local", "owner")
  await createUser("staff@test.frmotor.local", "staff")
  owner = await signedIn("owner@test.frmotor.local")
  staff = await signedIn("staff@test.frmotor.local")
})
afterAll(cleanup)

async function stage(mode: "insert_only" | "update_only" | "upsert", rows: { data: object; has_errors?: boolean; action?: "insert" | "update" }[]) {
  const { data: job, error } = await owner.from("import_jobs").insert({ file_name: `test-${mode}.xlsx`, mode, total_rows: rows.length }).select("id").single()
  if (error) throw error
  const { error: e2 } = await owner.from("import_rows").insert(rows.map((r, i) => ({ job_id: job.id, row_number: i + 2, data: r.data as never, has_errors: r.has_errors ?? false, action: r.action ?? null })))
  if (e2) throw e2
  return job.id
}

const newRow = { slug: "test-beta-250", brand: "TestBrand", model: "Beta 250", category: "Sport", is_active: false, selling_price_sen: 2_000_000, cash_price_sen: 1_800_000, deposit_min_sen: 100_000, deposit_max_sen: 900_000, deposit_step_sen: 10_000 }
const updRow = { slug: "test-alpha-150", brand: "TestBrand", model: "Alpha 150", short_description: "Diimport", selling_price_sen: 1_300_000,
  cash_price_sen: 1_150_000, cash_discount_sen: 50_000, insurance_min_sen: 35_000, insurance_max_sen: 50_000,
  promotion: { title: "TEST Promo Import", description: "", badge_label: "JIMAT", starts_on: null, ends_on: null } }

describe("commit_import / rollback_import", () => {
  it("staff cannot stage or commit", async () => {
    expect((await staff.from("import_jobs").insert({ file_name: "test-x.xlsx", mode: "upsert" })).error).not.toBeNull()
  })

  it("insert_only skips existing rows and never touches them", async () => {
    const job = await stage("insert_only", [{ data: updRow }, { data: newRow }])
    const { data, error } = await owner.rpc("commit_import", { p_job_id: job })
    expect(error).toBeNull()
    expect(data).toMatchObject({ inserted: 1, updated: 0, skipped: 1 })
    const alpha = await service.from("motorcycles").select("short_description").eq("id", ids.activeId).single()
    expect(alpha.data?.short_description).toBe("Motosikal ujian")
    const beta = await service.from("motorcycles").select("id, motorcycle_prices(selling_price_sen)").eq("slug", "test-beta-250").single()
    expect(beta.data?.motorcycle_prices).toMatchObject({ selling_price_sen: 2_000_000 })
    expect((await service.from("motorcycles").select("cash_final_sen, cash_discount_sen").eq("slug", "test-beta-250").single()).data).toEqual({ cash_final_sen: 1_800_000, cash_discount_sen: 0 })
    // rolling back removes the inserted row
    expect((await owner.rpc("rollback_import", { p_job_id: job })).data).toMatchObject({ deleted: 1, restored: 0 })
    expect((await service.from("motorcycles").select("id").eq("slug", "test-beta-250")).data).toEqual([])
  })

  it("update_only updates existing, skips unknown, ignores error rows, and rolls back exactly", async () => {
    const before = await service.from("motorcycles").select("*").eq("id", ids.activeId).single()
    const job = await stage("update_only", [{ data: updRow }, { data: newRow }, { data: { ...updRow, slug: "test-hidden-125", model: "BAD" }, has_errors: true, action: "update" }])
    expect((await owner.rpc("commit_import", { p_job_id: job })).data).toMatchObject({ inserted: 0, updated: 1, skipped: 1 })

    const after = await service.from("motorcycles").select("short_description, motorcycle_prices(selling_price_sen), promotion_motorcycles(promotion_id)").eq("id", ids.activeId).single()
    expect(after.data?.short_description).toBe("Diimport")
    expect((await service.from("motorcycles").select("cash_final_sen, insurance_max_sen").eq("id", ids.activeId).single()).data).toEqual({ cash_final_sen: 1_100_000, insurance_max_sen: 50_000 })
    expect(after.data?.motorcycle_prices).toMatchObject({ selling_price_sen: 1_300_000 })
    expect(after.data?.promotion_motorcycles).toHaveLength(1)
    expect((await service.from("motorcycles").select("model").eq("id", ids.inactiveId).single()).data?.model).toBe("Hidden 125")

    // cannot commit twice
    expect((await owner.rpc("commit_import", { p_job_id: job })).error).not.toBeNull()

    expect((await owner.rpc("rollback_import", { p_job_id: job })).error).toBeNull()
    const restored = await service.from("motorcycles").select("*, motorcycle_prices(selling_price_sen), promotion_motorcycles(promotion_id)").eq("id", ids.activeId).single()
    expect(restored.data?.short_description).toBe(before.data?.short_description)
    expect(restored.data?.cash_price_sen).toBe(before.data?.cash_price_sen)
    expect(restored.data?.insurance_max_sen).toBe(before.data?.insurance_max_sen)
    expect(restored.data?.motorcycle_prices).toMatchObject({ selling_price_sen: 1_234_567 })
    expect(restored.data?.promotion_motorcycles).toEqual([])
    expect((await service.from("promotions").select("id").eq("title", "TEST Promo Import")).data).toEqual([])
  })

  it("refuses rollback when a row was edited after the import", async () => {
    const job = await stage("upsert", [{ data: { ...updRow, promotion: undefined } }])
    expect((await owner.rpc("commit_import", { p_job_id: job })).error).toBeNull()
    await owner.from("motorcycles").update({ short_description: "Suntingan manual" }).eq("id", ids.activeId)
    const r = await owner.rpc("rollback_import", { p_job_id: job })
    expect(r.error?.message).toMatch(/telah diubah/)
    expect((await service.from("motorcycles").select("short_description").eq("id", ids.activeId).single()).data?.short_description).toBe("Suntingan manual")
  })

  it("is all-or-nothing: a failing row aborts the whole commit", async () => {
    // max deposit >= price violates the deferred constraint → nothing is applied
    const job = await stage("upsert", [
      { data: { ...newRow, slug: "test-gamma-1", model: "Gamma 1" } },
      { data: { ...newRow, slug: "test-gamma-2", model: "Gamma 2", selling_price_sen: 500_000 } },
    ])
    const r = await owner.rpc("commit_import", { p_job_id: job })
    expect(r.error).not.toBeNull()
    expect((await service.from("motorcycles").select("id").like("slug", "test-gamma-%")).data).toEqual([])
    expect((await service.from("import_jobs").select("status").eq("id", job).single()).data?.status).toBe("staged")
  })
})
