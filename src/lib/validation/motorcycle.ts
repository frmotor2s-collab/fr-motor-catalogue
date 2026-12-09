/**
 * Validation rules shared by the manual admin forms AND the Excel import, so
 * both paths accept exactly the same data. Money comes in as ringgit text
 * ("10,000" / "10000.50") and leaves as integer sen.
 */
import { z } from "zod"

import { parseRMToSen } from "@/lib/money"
import { slugify } from "@/lib/utils"

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/

const text = (max: number) =>
  z.preprocess((v) => (v === null || v === undefined ? "" : String(v).trim()), z.string().max(max, `Maksimum ${max} aksara.`))

const requiredText = (max: number, label: string) =>
  text(max).pipe(z.string().min(1, `${label} wajib diisi.`))

/** Ringgit → sen; "" stays undefined (for optional fields). */
export const rm = (label: string) =>
  z.preprocess(
    (v) => (v === null || v === undefined || String(v).trim() === "" ? undefined : v),
    z
      .unknown()
      .transform((v, ctx) => {
        const sen = parseRMToSen(typeof v === "number" ? v : String(v))
        if (sen === null) {
          ctx.addIssue({ code: "custom", message: `${label}: nombor tidak sah (contoh: 1500 atau 1500.50).` })
          return z.NEVER
        }
        return sen
      })
      .optional()
  )

export const boolish = z.preprocess((v) => {
  if (typeof v === "boolean") return v
  const s = String(v ?? "").trim().toLowerCase()
  if (["1", "true", "ya", "yes", "y", "aktif", "on"].includes(s)) return true
  if (["0", "false", "tidak", "no", "n", "tidak aktif", "off", ""].includes(s)) return false
  return v
}, z.boolean({ error: "Nilai mesti YA atau TIDAK." }))

const intish = z.preprocess(
  (v) => (v === null || v === undefined || String(v).trim() === "" ? 0 : Number(v)),
  z.number({ error: "Mesti nombor." }).int("Mesti nombor bulat.").min(-100000).max(100000)
)

/** Content fields: Staff and Owner. */
export const motorcycleContentSchema = z
  .object({
    brand: requiredText(60, "Jenama"),
    model: requiredText(120, "Model"),
    slug: text(120),
    category: text(60),
    short_description: text(300),
    description: text(5000),
    whatsapp_message: text(1000),
    display_order: intish,
    is_active: boolish,
  })
  .transform((v) => ({ ...v, slug: v.slug ? v.slug.toLowerCase() : slugify(`${v.brand} ${v.model}`) }))
  .superRefine((v, ctx) => {
    if (!SLUG_RE.test(v.slug)) {
      ctx.addIssue({ code: "custom", path: ["slug"], message: "Slug hanya huruf kecil, nombor dan sengkang (contoh: honda-rs-x)." })
    }
  })

export type MotorcycleContent = z.output<typeof motorcycleContentSchema>

export type PricingValues = {
  selling_price_sen: number
  deposit_min_sen: number
  deposit_max_sen: number
  deposit_step_sen: number
}

/** Cross-field pricing rules. Returns field → message. */
export function checkPricing(p: PricingValues): Record<string, string> {
  const errors: Record<string, string> = {}
  if (p.selling_price_sen <= 0) errors.selling_price = "Harga jualan mesti lebih daripada RM0."
  if (p.deposit_step_sen <= 0) errors.deposit_step = "Gandaan deposit mesti lebih daripada RM0."
  if (p.deposit_max_sen < p.deposit_min_sen) errors.deposit_max = "Deposit maksimum mesti ≥ deposit minimum."
  if (p.deposit_max_sen >= p.selling_price_sen)
    errors.deposit_max = "Deposit maksimum mesti kurang daripada harga jualan."
  return errors
}

/** Pricing & financing: Owner only. */
export const motorcyclePricingSchema = z
  .object({
    selling_price: rm("Harga jualan"),
    deposit_min: rm("Deposit minimum"),
    deposit_max: rm("Deposit maksimum"),
    deposit_step: rm("Gandaan deposit"),
    financing_plan_id: z.preprocess((v) => (v ? String(v) : null), z.uuid().nullable()),
  })
  .transform((v, ctx) => {
    if (v.selling_price === undefined) {
      ctx.addIssue({ code: "custom", path: ["selling_price"], message: "Harga jualan wajib diisi." })
      return z.NEVER
    }
    const out = {
      selling_price_sen: v.selling_price,
      deposit_min_sen: v.deposit_min ?? 0,
      deposit_max_sen: v.deposit_max ?? 0,
      deposit_step_sen: v.deposit_step ?? 10000,
      financing_plan_id: v.financing_plan_id,
    }
    for (const [field, message] of Object.entries(checkPricing(out))) {
      ctx.addIssue({ code: "custom", path: [field], message })
    }
    return out
  })

export type MotorcyclePricing = z.output<typeof motorcyclePricingSchema>

/** zod error → { field: firstMessage } */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form")
    out[key] ??= issue.message
  }
  return out
}
