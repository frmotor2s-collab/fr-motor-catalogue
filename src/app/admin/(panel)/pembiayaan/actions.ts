"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { toScaled } from "@/lib/finance/decimal"
import { isPackage, isProvider } from "@/lib/finance/plan-pricing"
import { revalidatePublic } from "@/lib/server/revalidate"
import { createClient } from "@/lib/supabase/server"
import { fieldErrors, rm } from "@/lib/validation/motorcycle"

const decimal = (scale: number, label: string, max: number) =>
  z.preprocess(
    (v) => String(v ?? "").trim().replace(",", "."),
    z.string().refine((s) => {
      try {
        return s !== "" && Number(toScaled(s, scale)) <= max * 10 ** scale
      } catch {
        return false
      }
    }, `${label}: nombor tidak sah (maksimum ${scale} tempat perpuluhan).`)
  )

const ROUNDING_INCREMENTS = [1, 5, 10, 50, 100, 500, 1000]

const PlanSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi.").max(80),
  provider_name: z.string().trim().max(120),
  method: z.enum(["flat_rate", "payment_factor"]),
  annual_rate_percent: decimal(4, "Kadar", 100),
  additional_fee: rm("Fi tambahan"),
  rounding_mode: z.enum(["nearest", "up", "down"]),
  rounding_increment_sen: z.coerce.number().refine((n) => ROUNDING_INCREMENTS.includes(n), "Pilihan pembundaran tidak sah."),
  is_active: z.boolean(),
  is_featured: z.boolean(),
  notes: z.string().trim().max(2000),
})

export async function savePlan(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }

  const method = String(fd.get("method") ?? "flat_rate")
  const parsed = PlanSchema.safeParse({
    name: fd.get("name") ?? "",
    provider_name: fd.get("provider_name") ?? "",
    method,
    annual_rate_percent: method === "flat_rate" ? fd.get("annual_rate_percent") : fd.get("annual_rate_percent") || "0",
    additional_fee: fd.get("additional_fee"),
    rounding_mode: fd.get("rounding_mode"),
    rounding_increment_sen: fd.get("rounding_increment_sen"),
    is_active: fd.get("is_active") === "1",
    is_featured: fd.get("is_featured") === "1",
    notes: fd.get("notes") ?? "",
  })
  if (!parsed.success) return { ok: false, message: "Sila semak medan yang bertanda.", fieldErrors: fieldErrors(parsed.error) }

  // Which of the six customer options this plan is ("A-jcl" … "C-other"), or none.
  const [pkg, provider] = String(fd.get("option") ?? "").split("-")
  const mapping: { gift_package: string | null; provider_group: string | null } =
    isPackage(pkg) && isProvider(provider) ? { gift_package: pkg, provider_group: provider } : { gift_package: null, provider_group: null }

  // Durations: checked months (+ factor for payment_factor plans).
  const months = [...new Set(fd.getAll("months").map((m) => Number(m)))].filter((m) => Number.isInteger(m) && m >= 1 && m <= 120).sort((a, b) => a - b)
  if (months.length === 0) return { ok: false, message: "Pilih sekurang-kurangnya satu tempoh.", fieldErrors: { months: "Wajib." } }
  const durations: { months: number; payment_factor: string | null }[] = []
  for (const m of months) {
    let factor: string | null = null
    if (method === "payment_factor") {
      factor = String(fd.get(`factor_${m}`) ?? "").trim()
      try {
        if (!factor || toScaled(factor, 8) <= 0n || toScaled(factor, 8) >= 10n * 10n ** 8n) throw new Error()
      } catch {
        return { ok: false, message: `Faktor bayaran untuk ${m} bulan tidak sah (contoh: 0.02350000).`, fieldErrors: { [`factor_${m}`]: "Tidak sah." } }
      }
    }
    durations.push({ months: m, payment_factor: factor })
  }

  const { additional_fee, ...rest } = parsed.data
  const row = { ...rest, ...mapping, annual_rate_percent: Number(rest.annual_rate_percent), additional_fee_sen: additional_fee ?? 0 }
  const db = await createClient()
  let id = String(fd.get("id") ?? "")
  if (id && !z.uuid().safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  // Only one plan can be "Disyorkan": un-feature the others first.
  if (row.is_featured) {
    const q = db.from("financing_plans").update({ is_featured: false }).eq("is_featured", true)
    const { error } = await (id ? q.neq("id", id) : q)
    if (error) return { ok: false, message: dbErrorMessage(error) }
  }
  if (id) {
    const { error } = await db.from("financing_plans").update(row).eq("id", id)
    if (error) return planError(error)
  } else {
    const { data, error } = await db.from("financing_plans").insert(row).select("id").single()
    if (error) return planError(error)
    id = data.id
  }

  // Replace durations: upsert wanted, delete the rest.
  const { error: upErr } = await db.from("financing_durations").upsert(
    durations.map((d) => ({ plan_id: id, months: d.months, payment_factor: d.payment_factor === null ? null : Number(d.payment_factor) })),
    { onConflict: "plan_id,months" }
  )
  if (upErr) return { ok: false, message: dbErrorMessage(upErr) }
  await db.from("financing_durations").delete().eq("plan_id", id).not("months", "in", `(${months.join(",")})`)

  revalidatePublic()
  revalidatePath("/admin/pembiayaan")
  if (!fd.get("id")) redirect(`/admin/pembiayaan/${id}?created=1`)
  return { ok: true, message: "Pelan disimpan. Kalkulator semua motosikal dikemas kini dalam masa beberapa minit." }
}

function planError(error: { code?: string; message?: string }): ActionState {
  if (error.code === "23505" && error.message?.includes("one_per_combo"))
    return { ok: false, message: "Pilihan ini sudah digunakan oleh pelan lain. Setiap pilihan (cth Pelan A – JCL Credit) hanya boleh ada satu pelan.", fieldErrors: { option: "Sudah digunakan." } }
  if (error.code === "23505") return { ok: false, message: "Nama pelan sudah digunakan.", fieldErrors: { name: "Sudah digunakan." } }
  return { ok: false, message: dbErrorMessage(error) }
}

const PriceRulesSchema = z.object({
  plan_b_extra: rm("Tambahan Pelan B"),
  plan_c_extra: rm("Tambahan Pelan C"),
  other_extra: rm("Tambahan Lain-lain"),
})

/** OWNER. B = A + x, C = B + y, Lain-lain = JCL + z (all RM, confidential). */
export async function savePriceRules(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = PriceRulesSchema.safeParse({
    plan_b_extra: fd.get("plan_b_extra") || "0",
    plan_c_extra: fd.get("plan_c_extra") || "0",
    other_extra: fd.get("other_extra") || "0",
  })
  if (!parsed.success) return { ok: false, message: "Sila semak medan yang bertanda.", fieldErrors: fieldErrors(parsed.error) }
  const db = await createClient()
  const { error } = await db.from("financing_price_rules").update({
    plan_b_extra_sen: parsed.data.plan_b_extra ?? 0,
    plan_c_extra_sen: parsed.data.plan_c_extra ?? 0,
    other_extra_sen: parsed.data.other_extra ?? 0,
  }).eq("id", true)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath("/admin/pembiayaan")
  return { ok: true, message: "Tambahan harga disimpan. Ansuran semua motosikal dikemas kini dalam masa beberapa minit." }
}

export async function deletePlan(id: string): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { error } = await db.from("financing_plans").delete().eq("id", id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  redirect("/admin/pembiayaan?deleted=1")
}
