/**
 * Gift packages are public content; price extras and plan rates are confidential.
 * Runs through the REAL Supabase REST API (PostgREST + RLS + grants).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { anon, cleanup, createUser, seedCatalogue, service, signedIn, TEST_PRICE_RULES, type Db } from "../helpers/fixtures"

let staff: Db, owner: Db, pub: Db
let ids: Awaited<ReturnType<typeof seedCatalogue>>

beforeAll(async () => {
  await cleanup()
  ids = await seedCatalogue()
  await createUser("owner@test.frmotor.local", "owner")
  await createUser("staff@test.frmotor.local", "staff")
  ;[owner, staff] = await Promise.all([signedIn("owner@test.frmotor.local"), signedIn("staff@test.frmotor.local")])
  pub = anon()
  await service.from("financing_price_rules").update(TEST_PRICE_RULES).eq("id", true)
})
afterAll(cleanup)

describe("gift packages", () => {
  it("exactly A, B and C exist; the public can read them and their gifts", async () => {
    const r = await pub.from("gift_packages").select("code, title, poster_path").order("code")
    expect(r.error).toBeNull()
    expect(r.data!.map((p) => p.code)).toEqual(["A", "B", "C"])
    await service.from("gift_items").insert({ package_code: "A", name: "TEST Helmet" })
    expect((await pub.from("gift_items").select("name").eq("name", "TEST Helmet")).data).toHaveLength(1)
    expect((await service.from("gift_packages").insert({ code: "D", title: "Pelan D" })).error?.code).toBe("23514")
  })

  it("the public cannot change gifts; staff and owner can", async () => {
    expect((await pub.from("gift_items").insert({ package_code: "B", name: "TEST Hack" })).error?.code).toBe("42501")
    expect((await pub.from("gift_packages").update({ title: "x" }).eq("code", "A")).error?.code).toBe("42501")
    const s = await staff.from("gift_items").insert({ package_code: "B", name: "TEST Staff gift" }).select("id").single()
    expect(s.error).toBeNull()
    expect((await staff.from("gift_items").update({ description: "baru" }).eq("id", s.data!.id)).error).toBeNull()
    expect((await owner.from("gift_items").delete().eq("id", s.data!.id)).error).toBeNull()
    expect((await service.from("gift_items").select("id").eq("id", s.data!.id)).data).toHaveLength(0)
  })

  it("poster and gift image paths must be uploaded gift images", async () => {
    expect((await staff.from("gift_packages").update({ poster_path: "https://evil.example/x.png" }).eq("code", "A")).error?.code).toBe("23514")
    expect((await staff.from("gift_items").insert({ package_code: "A", name: "TEST x", image_path: "motorcycles/x.png" })).error?.code).toBe("23514")
  })
})

describe("confidential pricing", () => {
  it("price extras: owner only (public and staff see nothing)", async () => {
    expect((await pub.from("financing_price_rules").select("*")).error?.code).toBe("42501")
    expect((await staff.from("financing_price_rules").select("*")).data ?? []).toEqual([])
    await staff.from("financing_price_rules").update({ other_extra_sen: 1 }).eq("id", true)
    expect((await service.from("financing_price_rules").select("other_extra_sen").single()).data?.other_extra_sen).toBe(43_000)
    const o = await owner.from("financing_price_rules").select("plan_b_extra_sen, plan_c_extra_sen, other_extra_sen").single()
    expect(o.data).toEqual(TEST_PRICE_RULES)
    expect((await owner.from("financing_price_rules").update({ other_extra_sen: -1 }).eq("id", true)).error?.code).toBe("23514")
  })

  it("each of the six options can have only one plan, and mapping is all-or-nothing", async () => {
    // seedCatalogue's plan is Pelan A – JCL
    const dup = await owner.from("financing_plans").insert({ name: "TEST Dup", provider_group: "jcl", gift_package: "A" })
    expect(dup.error?.code).toBe("23505")
    const half = await owner.from("financing_plans").insert({ name: "TEST Half", provider_group: "jcl" })
    expect(half.error?.code).toBe("23514")
    const bad = await owner.from("financing_plans").insert({ name: "TEST Bad", provider_group: "aeon", gift_package: "A" })
    expect(bad.error?.code).toBe("23514")
    // staff cannot see or change plan mapping (plans stay owner-only)
    await staff.from("financing_plans").update({ gift_package: "C" }).eq("id", ids.planId)
    expect((await service.from("financing_plans").select("gift_package").eq("id", ids.planId).single()).data?.gift_package).toBe("A")
  })
})
