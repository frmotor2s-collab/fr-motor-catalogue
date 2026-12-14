/**
 * TEST-ONLY fixtures for the local Supabase stack. Everything created here is
 * marked (slug "test-…", names "TEST …", emails "@test.frmotor.local") and is
 * removed by cleanup(). Never run against production (loadEnv() refuses).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/types/database"

import { loadEnv } from "./env"

loadEnv()
export const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
export const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
const SECRET = process.env.SUPABASE_SECRET_KEY!

export type Db = SupabaseClient<Database>
const opts = { auth: { persistSession: false, autoRefreshToken: false } }

export const service: Db = createClient<Database>(URL, SECRET, opts)
export const anon = (): Db => createClient<Database>(URL, ANON_KEY, opts)

export const PASSWORD = "TestPassw0rd!x"
// Deliberately unusual values so a leak scan cannot produce false positives.
export const SECRET_PRICE_SEN = 1_234_567 // RM12,345.67
export const SECRET_RATE = "7.1234"
/** Price extras used by the tests (same as the Owner's real rule: B +280, C +180 over B, Other +430). */
export const TEST_PRICE_RULES = { plan_b_extra_sen: 28_000, plan_c_extra_sen: 18_000, other_extra_sen: 43_000 }

export async function signedIn(email: string): Promise<Db> {
  const c = createClient<Database>(URL, ANON_KEY, opts)
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw new Error(`sign-in ${email}: ${error.message}`)
  return c
}

export async function createUser(email: string, role: "owner" | "staff" | null) {
  const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
  if (error) throw error
  if (role) {
    const { error: e } = await service.from("profiles").insert({ id: data.user.id, email, full_name: `TEST ${role}`, role })
    if (e) throw e
  }
  return data.user.id
}

/**
 * The database (correctly) refuses to delete the last active Owner, so the
 * LOCAL test stack keeps one permanent guard Owner that cleanup never removes.
 */
const GUARD_EMAIL = "guard-owner@local.test"
async function ensureGuardOwner() {
  const { data } = await service.from("profiles").select("id").eq("email", GUARD_EMAIL).maybeSingle()
  if (data) return
  const { data: u, error } = await service.auth.admin.createUser({ email: GUARD_EMAIL, password: crypto.randomUUID(), email_confirm: true })
  if (error) throw error
  await service.from("profiles").insert({ id: u.user.id, email: GUARD_EMAIL, full_name: "Local test guard", role: "owner" })
}

export async function cleanup() {
  await ensureGuardOwner()
  await service.from("import_jobs").delete().like("file_name", "test-%")
  const { data: imgs } = await service.from("motorcycle_images").select("storage_path, motorcycles!inner(slug)").like("motorcycles.slug", "test-%")
  if (imgs?.length) await service.storage.from("motorcycle-images").remove(imgs.map((i) => i.storage_path))
  await service.from("motorcycles").delete().like("slug", "test-%")
  await service.from("promotions").delete().like("title", "TEST %")
  await service.from("financing_plans").delete().like("name", "TEST %")
  await service.from("customer_vehicles").delete().like("customer_name", "TEST %")
  await service.from("gift_items").delete().like("name", "TEST %")
  await service.from("enquiry_events").delete().is("motorcycle_id", null).eq("source", "other")
  await service.from("rate_limits").delete().neq("key", "")
  const { data } = await service.auth.admin.listUsers({ perPage: 1000 })
  for (const u of data?.users ?? []) {
    if (u.email?.endsWith("@test.frmotor.local")) {
      const { error } = await service.auth.admin.deleteUser(u.id)
      if (error) throw new Error(`cleanup ${u.email}: ${error.message}`)
    }
  }
  await service.from("audit_logs").delete().like("actor_email", "%@test.frmotor.local")
  const { data: objs } = await service.storage.from("motorcycle-images").list("test", { limit: 1000 })
  if (objs?.length) await service.storage.from("motorcycle-images").remove(objs.map((o) => `test/${o.name}`))
}

/** A plan + one active and one inactive motorcycle with prices. */
export async function seedCatalogue() {
  const { data: plan, error: pe } = await service.from("financing_plans").insert({
    name: "TEST Plan A", method: "flat_rate", annual_rate_percent: Number(SECRET_RATE), rounding_mode: "up", rounding_increment_sen: 1,
    provider_group: "jcl", gift_package: "A",
  }).select("id").single()
  if (pe) throw pe
  await service.from("financing_durations").insert([12, 24, 36, 48, 60].map((months) => ({ plan_id: plan.id, months, payment_factor: 0.03456789 })))
  const { data: active, error: ae } = await service.from("motorcycles").insert({
    brand: "TestBrand", model: "Alpha 150", slug: "test-alpha-150", category: "Kapcai", is_active: true,
    short_description: "Motosikal ujian", financing_plan_id: plan.id,
    deposit_min_sen: 50_000, deposit_max_sen: 500_000, deposit_step_sen: 10_000,
  }).select("id").single()
  if (ae) throw ae
  const { data: inactive } = await service.from("motorcycles").insert({
    brand: "TestBrand", model: "Hidden 125", slug: "test-hidden-125", is_active: false, financing_plan_id: plan.id,
    deposit_min_sen: 50_000, deposit_max_sen: 500_000, deposit_step_sen: 10_000,
  }).select("id").single()
  await service.from("motorcycle_prices").insert([
    { motorcycle_id: active.id, selling_price_sen: SECRET_PRICE_SEN },
    { motorcycle_id: inactive!.id, selling_price_sen: SECRET_PRICE_SEN },
  ])
  return { planId: plan.id, activeId: active.id, inactiveId: inactive!.id }
}
