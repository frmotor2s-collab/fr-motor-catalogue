/**
 * Excel import validation — PURE (no database access) so it is unit-testable.
 * Applies the SAME rules as the manual admin forms:
 *   motorcycleContentSchema + checkPricing on the MERGED result
 *   (existing values overlaid with the cells present in the spreadsheet).
 * A blank cell means "keep existing value" for updates.
 */
import { IMPORT_COLUMNS, type ImportColumn, type RawRow } from "@/lib/excel/columns"
import { formatRM } from "@/lib/money"
import { slugify } from "@/lib/utils"
import { boolish, checkCash, checkPricing, motorcycleContentSchema, rm, SLUG_RE } from "@/lib/validation/motorcycle"

export type ImportMode = "insert_only" | "update_only" | "upsert"

export type ExistingMotorcycle = {
  id: string
  slug: string
  brand: string
  model: string
  category: string
  short_description: string
  description: string
  whatsapp_message: string
  display_order: number
  is_active: boolean
  deposit_min_sen: number
  deposit_max_sen: number
  deposit_step_sen: number
  financing_plan_id: string | null
  selling_price_sen: number | null
  cash_price_sen?: number | null
  cash_discount_sen?: number
  insurance_min_sen?: number | null
  insurance_max_sen?: number | null
}

export type ImportContext = {
  existing: ExistingMotorcycle[]
  plans: { id: string; name: string }[]
}

export type RowError = { field: string; message: string }

export type ValidatedRow = {
  rowNumber: number
  raw: RawRow
  slug: string
  action: "insert" | "update" | "skip"
  skipReason?: string
  motorcycleId?: string
  /** Payload for public.commit_import() — only keys that should be written. */
  data: Record<string, unknown>
  errors: RowError[]
  /** Human-readable changes for update previews. */
  changes: string[]
}

const val = (raw: RawRow, k: ImportColumn) => (raw[k] ?? "").trim()

/** Excel stores 10000.5 as e.g. "10000.500000000002"; snap to 2 decimals when that is clearly the intent. */
export function normalizeExcelNumber(s: string): string {
  const t = s.trim().replace(/,/g, "")
  if (!/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(t)) return s.trim()
  const n = Number(t)
  const cents = Math.round(n * 100)
  if (Math.abs(n * 100 - cents) < 1e-6) {
    const fixed = (cents / 100).toFixed(2)
    return fixed.endsWith(".00") ? fixed.slice(0, -3) : fixed.replace(/0$/, "")
  }
  return t
}

/** Accepts 2027-01-31, 31/01/2027, 31-01-2027, 31.1.2027 → "2027-01-31", or null if invalid. */
export function parseDateCell(s: string): string | null {
  const t = s.trim()
  let y: number, m: number, d: number
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t))) [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])]
  else return null
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
}

const CONTENT_FIELD_TO_COLUMN: Record<string, ImportColumn> = {
  brand: "brand", model: "model", slug: "slug", category: "category", short_description: "short_description",
  description: "description", display_order: "display_order", is_active: "is_active",
}

export function validateImportRows(rows: { rowNumber: number; raw: RawRow }[], ctx: ImportContext, mode: ImportMode): ValidatedRow[] {
  const bySlug = new Map(ctx.existing.map((m) => [m.slug, m]))
  const byName = new Map(ctx.existing.map((m) => [`${m.brand}\u0000${m.model}`.toLowerCase(), m]))
  const planByName = new Map(ctx.plans.map((p) => [p.name.trim().toLowerCase(), p]))
  const planNameById = new Map(ctx.plans.map((p) => [p.id, p.name]))
  const seenSlug = new Map<string, number>()
  const seenName = new Map<string, number>()

  return rows.map(({ rowNumber, raw }) => {
    const errors: RowError[] = []
    const add = (field: string, message: string) => errors.push({ field, message })
    const brand = val(raw, "brand")
    const model = val(raw, "model")
    const slug = (val(raw, "slug") || slugify(`${brand} ${model}`)).toLowerCase()
    const result: ValidatedRow = { rowNumber, raw, slug, action: "insert", data: {}, errors, changes: [] }

    if (!brand) add("brand", "Jenama wajib diisi.")
    if (!model) add("model", "Model wajib diisi.")
    if (!slug || !SLUG_RE.test(slug)) add("slug", "Slug hanya huruf kecil, nombor dan sengkang (contoh: honda-rs-x).")

    // Duplicates inside the file.
    const nameKey = `${brand}\u0000${model}`.toLowerCase()
    if (slug && seenSlug.has(slug)) add("slug", `Pendua dalam fail: slug sama dengan baris ${seenSlug.get(slug)}.`)
    else if (brand && model && seenName.has(nameKey)) add("model", `Pendua dalam fail: jenama + model sama dengan baris ${seenName.get(nameKey)}.`)
    if (slug && !seenSlug.has(slug)) seenSlug.set(slug, rowNumber)
    if (brand && model && !seenName.has(nameKey)) seenName.set(nameKey, rowNumber)

    // Match against the database (by slug).
    const existing = bySlug.get(slug)
    const nameOwner = byName.get(nameKey)
    if (!existing && nameOwner) {
      add("slug", `"${brand} ${model}" sudah wujud dengan slug "${nameOwner.slug}". Isi slug itu untuk mengemas kini rekod tersebut.`)
    }
    if (existing && nameOwner && nameOwner.id !== existing.id) {
      add("model", `Jenama + model ini sudah digunakan oleh motosikal lain (slug "${nameOwner.slug}").`)
    }

    if (existing) {
      result.motorcycleId = existing.id
      if (mode === "insert_only") {
        result.action = "skip"
        result.skipReason = "Sudah wujud — mod 'Tambah baharu sahaja' tidak mengubah rekod sedia ada."
      } else result.action = "update"
    } else if (mode === "update_only") {
      result.action = "skip"
      result.skipReason = "Tidak wujud — mod 'Kemas kini sahaja' tidak menambah rekod baharu."
    }
    if (result.action === "skip") {
      // Duplicate errors still matter; field validation does not.
      result.errors = errors.filter((e) => e.message.startsWith("Pendua"))
      return result
    }

    // ---- Content (same schema as the manual form, on merged values) ----
    const base = existing ?? {
      category: "", short_description: "", description: "", whatsapp_message: "", display_order: 0, is_active: true,
    }
    const present = (k: ImportColumn) => val(raw, k) !== ""
    let isActive: boolean = base.is_active
    if (present("is_active")) {
      const b = boolish.safeParse(val(raw, "is_active"))
      if (b.success) isActive = b.data
      else add("is_active", "is_active mesti YA atau TIDAK.")
    }
    const content = motorcycleContentSchema.safeParse({
      brand, model, slug,
      category: present("category") ? val(raw, "category") : base.category,
      short_description: present("short_description") ? val(raw, "short_description") : base.short_description,
      description: present("description") ? val(raw, "description") : base.description,
      whatsapp_message: base.whatsapp_message,
      display_order: present("display_order") ? normalizeExcelNumber(val(raw, "display_order")) : base.display_order,
      is_active: isActive,
    })
    if (!content.success) {
      for (const issue of content.error.issues) {
        const f = String(issue.path[0] ?? "")
        if (!errors.some((e) => e.field === (CONTENT_FIELD_TO_COLUMN[f] ?? f))) add(CONTENT_FIELD_TO_COLUMN[f] ?? f, issue.message)
      }
    }

    // ---- Pricing (same cross-field rules as the manual form) ----
    const money = (k: ImportColumn, label: string): number | undefined => {
      if (!present(k)) return undefined
      const r = rm(label).safeParse(normalizeExcelNumber(val(raw, k)))
      if (!r.success) {
        add(k, r.error.issues[0].message)
        return undefined
      }
      return r.data
    }
    const price = money("selling_price", "Harga jualan")
    const dMin = money("minimum_deposit", "Deposit minimum")
    const dMax = money("maximum_deposit", "Deposit maksimum")
    const dStep = money("deposit_step", "Gandaan deposit")
    if (!existing && price === undefined && !errors.some((e) => e.field === "selling_price")) {
      add("selling_price", "Harga jualan wajib untuk motosikal baharu.")
    }
    const merged = {
      selling_price_sen: price ?? existing?.selling_price_sen ?? null,
      deposit_min_sen: dMin ?? existing?.deposit_min_sen ?? 0,
      deposit_max_sen: dMax ?? existing?.deposit_max_sen ?? 0,
      deposit_step_sen: dStep ?? existing?.deposit_step_sen ?? 10000,
    }
    if (merged.selling_price_sen !== null) {
      const pe = checkPricing({ ...merged, selling_price_sen: merged.selling_price_sen })
      const map: Record<string, ImportColumn> = { selling_price: "selling_price", deposit_step: "deposit_step", deposit_max: "maximum_deposit" }
      for (const [f, msg] of Object.entries(pe)) if (!errors.some((e) => e.field === map[f])) add(map[f] ?? f, msg)
    } else if (dMin !== undefined || dMax !== undefined || dStep !== undefined) {
      add("selling_price", "Isi harga jualan sebelum menetapkan deposit.")
    }

    // ---- Public cash price + insurance estimate ----
    const cPrice = money("cash_price", "Harga tunai")
    const cDisc = money("cash_discount", "Diskaun tunai")
    const iMin = money("insurance_min", "Insurans minimum")
    const iMax = money("insurance_max", "Insurans maksimum")
    const cashMerged = {
      cash_price_sen: cPrice ?? existing?.cash_price_sen ?? null,
      cash_discount_sen: cDisc ?? existing?.cash_discount_sen ?? 0,
      insurance_min_sen: iMin ?? existing?.insurance_min_sen ?? null,
      insurance_max_sen: iMax ?? existing?.insurance_max_sen ?? null,
    }
    {
      const map: Record<string, ImportColumn> = { cash_price: "cash_price", cash_discount: "cash_discount", insurance_min: "insurance_min", insurance_max: "insurance_max" }
      for (const [f, msg] of Object.entries(checkCash(cashMerged))) if (!errors.some((e) => e.field === map[f])) add(map[f] ?? f, msg)
    }

    // ---- Financing plan (by name) ----
    let planId: string | null | undefined
    if (present("financing_plan")) {
      const p = planByName.get(val(raw, "financing_plan").toLowerCase())
      if (!p) {
        const names = ctx.plans.map((x) => x.name).join(", ")
        add("financing_plan", `Pelan "${val(raw, "financing_plan")}" tidak wujud.${names ? ` Pelan sedia ada: ${names}.` : " Cipta pelan dahulu di menu Pelan Pembiayaan."}`)
      } else planId = p.id
    }

    // ---- Promotion ----
    let promotion: Record<string, string | null> | undefined
    const promoTitle = val(raw, "promotion_title")
    const promoOther = (["promotion_description", "promotion_badge", "promotion_start", "promotion_end"] as const).some(present)
    if (promoTitle) {
      if (promoTitle.length > 120) add("promotion_title", "Tajuk promosi maksimum 120 aksara.")
      if (val(raw, "promotion_description").length > 2000) add("promotion_description", "Penerangan promosi maksimum 2000 aksara.")
      if (val(raw, "promotion_badge").length > 30) add("promotion_badge", "Label lencana maksimum 30 aksara.")
      const start = present("promotion_start") ? parseDateCell(val(raw, "promotion_start")) : null
      const end = present("promotion_end") ? parseDateCell(val(raw, "promotion_end")) : null
      if (present("promotion_start") && !start) add("promotion_start", "Tarikh mula tidak sah (guna 2027-01-31 atau 31/01/2027).")
      if (present("promotion_end") && !end) add("promotion_end", "Tarikh tamat tidak sah (guna 2027-01-31 atau 31/01/2027).")
      if (start && end && end < start) add("promotion_end", "Tarikh tamat mesti selepas tarikh mula.")
      promotion = {
        title: promoTitle,
        description: val(raw, "promotion_description"),
        badge_label: val(raw, "promotion_badge") || "PROMOSI",
        starts_on: start,
        ends_on: end,
      }
    } else if (promoOther) {
      add("promotion_title", "Tajuk promosi diperlukan jika maklumat promosi lain diisi.")
    }

    // ---- Payload: only what the spreadsheet actually sets ----
    if (content.success) {
      const c = content.data
      const d: Record<string, unknown> = { slug: c.slug, brand: c.brand, model: c.model }
      if (!existing || present("category")) d.category = c.category
      if (!existing || present("short_description")) d.short_description = c.short_description
      if (!existing || present("description")) d.description = c.description
      if (!existing || present("display_order")) d.display_order = c.display_order
      if (!existing || present("is_active")) d.is_active = c.is_active
      if (price !== undefined) d.selling_price_sen = price
      if (dMin !== undefined) d.deposit_min_sen = dMin
      if (dMax !== undefined) d.deposit_max_sen = dMax
      if (dStep !== undefined) d.deposit_step_sen = dStep
      if (planId !== undefined) d.financing_plan_id = planId
      if (cPrice !== undefined) d.cash_price_sen = cPrice
      if (cDisc !== undefined) d.cash_discount_sen = cDisc
      if (iMin !== undefined) d.insurance_min_sen = iMin
      if (iMax !== undefined) d.insurance_max_sen = iMax
      if (promotion) d.promotion = promotion
      result.data = d

      if (existing) {
        const ch = (label: string, a: unknown, b: unknown, fmt: (x: unknown) => string = String) => {
          if (b !== undefined && a !== b) result.changes.push(`${label}: ${a === null || a === "" ? "—" : fmt(a)} → ${b === null || b === "" ? "—" : fmt(b)}`)
        }
        const sen = (x: unknown) => formatRM(Number(x))
        ch("Jenama", existing.brand, d.brand)
        ch("Model", existing.model, d.model)
        ch("Kategori", existing.category, d.category)
        ch("Penerangan ringkas", existing.short_description, d.short_description)
        if (d.description !== undefined && d.description !== existing.description) result.changes.push("Penerangan dikemas kini")
        ch("Harga jualan", existing.selling_price_sen, d.selling_price_sen, sen)
        ch("Deposit min", existing.deposit_min_sen, d.deposit_min_sen, sen)
        ch("Deposit maks", existing.deposit_max_sen, d.deposit_max_sen, sen)
        ch("Gandaan deposit", existing.deposit_step_sen, d.deposit_step_sen, sen)
        ch("Harga tunai", existing.cash_price_sen ?? null, d.cash_price_sen, sen)
        ch("Diskaun tunai", existing.cash_discount_sen ?? 0, d.cash_discount_sen, sen)
        ch("Insurans min", existing.insurance_min_sen ?? null, d.insurance_min_sen, sen)
        ch("Insurans maks", existing.insurance_max_sen ?? null, d.insurance_max_sen, sen)
        ch("Pelan", existing.financing_plan_id ? planNameById.get(existing.financing_plan_id) ?? "?" : null, planId === undefined ? undefined : planId ? planNameById.get(planId) : null)
        ch("Aktif", existing.is_active ? "YA" : "TIDAK", d.is_active === undefined ? undefined : d.is_active ? "YA" : "TIDAK")
        ch("Susunan", existing.display_order, d.display_order)
        if (promotion) result.changes.push(`Promosi: ${promotion.title}`)
      }
    }
    return result
  })
}

/** Header row → column index map. Unknown headers are reported; missing required ones too. */
export function mapHeaders(headerRow: unknown[]): { index: Partial<Record<ImportColumn, number>>; unknown: string[]; missing: string[] } {
  const index: Partial<Record<ImportColumn, number>> = {}
  const unknown: string[] = []
  const known = new Set<string>(IMPORT_COLUMNS.map((c) => c.key))
  headerRow.forEach((h, i) => {
    const key = String(h ?? "").trim().toLowerCase().replace(/\s+/g, "_")
    if (!key) return
    if (known.has(key)) {
      if (index[key as ImportColumn] === undefined) index[key as ImportColumn] = i
    } else unknown.push(String(h))
  })
  const missing = IMPORT_COLUMNS.filter((c) => c.required && index[c.key] === undefined).map((c) => c.key)
  return { index, unknown, missing }
}
