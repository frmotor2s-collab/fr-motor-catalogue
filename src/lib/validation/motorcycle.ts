/**
 * Validation rules shared by the manual admin forms AND the Excel import, so
 * both paths accept exactly the same data. Money comes in as ringgit text
 * ("10,000" / "10000.50") and leaves as integer sen.
 */
import { z } from "zod"

import { parseRMToSen } from "@/lib/money"
import { STOCK_STATUSES } from "@/lib/stock"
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

export type CashValues = {
  cash_price_sen: number | null
  cash_discount_sen: number
  insurance_min_sen: number | null
  insurance_max_sen: number | null
}

/** Public cash price + insurance estimate rules. Returns field → message. */
export function checkCash(c: CashValues): Record<string, string> {
  const errors: Record<string, string> = {}
  if (c.cash_price_sen !== null && c.cash_price_sen <= 0) errors.cash_price = "Harga tunai mesti lebih daripada RM0."
  if (c.cash_discount_sen < 0) errors.cash_discount = "Diskaun tidak boleh negatif."
  else if (c.cash_discount_sen > 0 && c.cash_price_sen === null) errors.cash_discount = "Isi harga tunai dahulu sebelum diskaun."
  else if (c.cash_price_sen !== null && c.cash_discount_sen >= c.cash_price_sen) errors.cash_discount = "Diskaun mesti kurang daripada harga tunai."
  if (c.insurance_max_sen !== null && c.insurance_min_sen === null) errors.insurance_min = "Isi anggaran insurans minimum."
  else if (c.insurance_max_sen !== null && c.insurance_min_sen !== null && c.insurance_max_sen < c.insurance_min_sen)
    errors.insurance_max = "Insurans maksimum mesti ≥ minimum."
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
    cash_price: rm("Harga tunai"),
    cash_discount: rm("Diskaun tunai"),
    insurance_min: rm("Insurans minimum"),
    insurance_max: rm("Insurans maksimum"),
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
      cash_price_sen: v.cash_price ?? null,
      cash_discount_sen: v.cash_discount ?? 0,
      insurance_min_sen: v.insurance_min ?? null,
      insurance_max_sen: v.insurance_max ?? null,
    }
    for (const [field, message] of Object.entries({ ...checkPricing(out), ...checkCash(out) })) {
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

/** Stock (availability) status. Pre-order details are kept only for PRE-ORDER. */
export const motorcycleStockSchema = z
  .object({
    stock_status: z.enum(STOCK_STATUSES, { error: "Pilih status stok." }),
    preorder_wait: text(60),
    stock_note: text(300),
  })
  .superRefine((v, ctx) => {
    if (v.stock_status === "pre_order" && !v.preorder_wait) {
      ctx.addIssue({ code: "custom", path: ["preorder_wait"], message: "Isi anggaran tempoh menunggu (cth: 2–4 minggu)." })
    }
  })
  .transform((v) => ({
    stock_status: v.stock_status,
    preorder_wait: v.stock_status === "pre_order" ? v.preorder_wait || null : null,
    stock_note: v.stock_status === "pre_order" ? v.stock_note || null : null,
  }))

export type MotorcycleStock = z.output<typeof motorcycleStockSchema>

/** Specification rows: blank rows dropped; label and value both required. */
export const specificationsSchema = z
  .array(z.object({ label: z.string(), value: z.string() }))
  .max(200)
  .transform((rows) => rows.map((r) => ({ label: r.label.trim(), value: r.value.trim() })).filter((r) => r.label || r.value))
  .superRefine((rows, ctx) => {
    if (rows.some((r) => !r.label || !r.value)) ctx.addIssue({ code: "custom", message: "Setiap baris spesifikasi perlu label dan nilai." })
    else if (rows.length > 60) ctx.addIssue({ code: "custom", message: "Maksimum 60 baris spesifikasi." })
    else if (rows.some((r) => r.label.length > 80 || r.value.length > 300))
      ctx.addIssue({ code: "custom", message: "Label maksimum 80 aksara, nilai maksimum 300 aksara." })
  })
