/**
 * Customer records (personal data): only admins may read or write them,
 * only the Owner may delete, and the public (anon) key sees nothing.
 * Runs through the REAL Supabase REST API (PostgREST + RLS + grants).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { anon, cleanup, createUser, service, signedIn, type Db } from "../helpers/fixtures"

let staff: Db, owner: Db, outsider: Db, pub: Db

const row = (over: Record<string, unknown> = {}) => ({
  customer_name: "TEST Pelanggan",
  phone: "60123456789",
  address: "TEST alamat rahsia 123",
  plate_no: "TST 1001",
  insurance_expiry: "2027-01-01",
  roadtax_expiry: "2027-01-05",
  whatsapp_consent: true,
  ...over,
})

beforeAll(async () => {
  await cleanup()
  await createUser("owner@test.frmotor.local", "owner")
  await createUser("staff@test.frmotor.local", "staff")
  await createUser("outsider@test.frmotor.local", null)
  ;[owner, staff, outsider] = await Promise.all([
    signedIn("owner@test.frmotor.local"), signedIn("staff@test.frmotor.local"), signedIn("outsider@test.frmotor.local"),
  ])
  pub = anon()
})
afterAll(cleanup)

describe("customer_vehicles access", () => {
  it("public (anon) cannot read or write customer data", async () => {
    await service.from("customer_vehicles").insert(row({ plate_no: "TST 1000" }))
    expect((await pub.from("customer_vehicles").select("*")).error?.code).toBe("42501")
    expect((await pub.from("customer_vehicles").select("phone, address, ic_no")).error?.code).toBe("42501")
    expect((await pub.from("customer_vehicles").insert(row({ plate_no: "TST 1009" }))).error?.code).toBe("42501")
  })

  it("signed-in non-admin sees nothing and cannot insert", async () => {
    const r = await outsider.from("customer_vehicles").select("id")
    expect(r.error).toBeNull()
    expect(r.data).toEqual([])
    expect((await outsider.from("customer_vehicles").insert(row({ plate_no: "TST 1008" }))).error).not.toBeNull()
  })

  it("staff can add, read and update but NOT delete; owner can delete", async () => {
    const ins = await staff.from("customer_vehicles").insert(row()).select("id, created_by").single()
    expect(ins.error).toBeNull()
    expect(ins.data!.created_by).not.toBeNull()
    const id = ins.data!.id

    const sel = await staff.from("customer_vehicles").select("plate_no, address").eq("id", id).single()
    expect(sel.data).toEqual({ plate_no: "TST 1001", address: "TEST alamat rahsia 123" })

    expect((await staff.from("customer_vehicles").update({ roadtax_expiry: "2027-02-01" }).eq("id", id)).error).toBeNull()

    await staff.from("customer_vehicles").delete().eq("id", id)
    expect((await service.from("customer_vehicles").select("id").eq("id", id)).data).toHaveLength(1) // RLS blocked the delete

    expect((await owner.from("customer_vehicles").delete().eq("id", id)).error).toBeNull()
    expect((await service.from("customer_vehicles").select("id").eq("id", id)).data).toHaveLength(0)
  })

  it("the same plate cannot be registered twice (spaces ignored)", async () => {
    expect((await staff.from("customer_vehicles").insert(row({ plate_no: "TST 2002" }))).error).toBeNull()
    expect((await staff.from("customer_vehicles").insert(row({ plate_no: "TST2002" }))).error?.code).toBe("23505")
  })

  it("database refuses bad phone numbers and plates", async () => {
    expect((await staff.from("customer_vehicles").insert(row({ plate_no: "TST 3003", phone: "0123456789" }))).error?.code).toBe("23514")
    expect((await staff.from("customer_vehicles").insert(row({ plate_no: "tst 3003" }))).error?.code).toBe("23514")
    expect((await staff.from("customer_vehicles").insert(row({ plate_no: "TST 3003", customer_name: " " }))).error?.code).toBe("23514")
    expect((await staff.from("customer_vehicles").insert(row({ plate_no: "TST 3003", ic_no: "900101-14-1234" }))).error?.code).toBe("23514")
    expect((await staff.from("customer_vehicles").insert(row({ plate_no: "TST 3003", ic_no: "900101141234" }))).error).toBeNull()
  })

  it("every change is written to the owner-only audit log", async () => {
    const ins = await staff.from("customer_vehicles").insert(row({ plate_no: "TST 4004" })).select("id").single()
    const id = ins.data!.id
    const logs = await owner.from("audit_logs").select("action").eq("table_name", "customer_vehicles").eq("record_id", id)
    expect(logs.data?.map((l) => l.action)).toContain("INSERT")
    expect((await staff.from("audit_logs").select("id").eq("record_id", id)).data ?? []).toHaveLength(0)
  })

  it("reminder settings: owner can change, staff cannot, range enforced", async () => {
    const before = (await service.from("whatsapp_settings").select("reminder_days").single()).data!.reminder_days
    await staff.from("whatsapp_settings").update({ reminder_days: 30 }).eq("id", true)
    expect((await service.from("whatsapp_settings").select("reminder_days").single()).data!.reminder_days).toBe(before)
    expect((await owner.from("whatsapp_settings").update({ reminder_days: 91 }).eq("id", true)).error?.code).toBe("23514")
    expect((await owner.from("whatsapp_settings").update({ reminder_days: 21 }).eq("id", true)).error).toBeNull()
    await service.from("whatsapp_settings").update({ reminder_days: before }).eq("id", true)
  })
})
