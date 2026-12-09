import { readSheet } from "read-excel-file/node"
import { describe, expect, it } from "vitest"

import { IMPORT_COLUMNS, type RawRow } from "@/lib/excel/columns"
import { buildXlsx } from "@/lib/excel/xlsx-writer"
import { mapHeaders, normalizeExcelNumber, parseDateCell, validateImportRows, type ExistingMotorcycle, type ImportContext } from "@/lib/import/validate"

const PLAN = { id: "11111111-1111-4111-8111-111111111111", name: "Pelan A" }
const existing: ExistingMotorcycle = {
  id: "22222222-2222-4222-8222-222222222222", slug: "honda-rs-x", brand: "Honda", model: "RS-X", category: "Kapcai",
  short_description: "", description: "Asal", whatsapp_message: "", display_order: 0, is_active: true,
  deposit_min_sen: 50_000, deposit_max_sen: 300_000, deposit_step_sen: 10_000, financing_plan_id: PLAN.id, selling_price_sen: 1_000_000,
}
const ctx: ImportContext = { existing: [existing], plans: [PLAN] }
const rows = (...r: RawRow[]) => r.map((raw, i) => ({ rowNumber: i + 2, raw }))
const fields = (r: { errors: { field: string }[] }) => r.errors.map((e) => e.field)

describe("import validation", () => {
  it("accepts a valid new motorcycle and generates the slug", () => {
    const [r] = validateImportRows(rows({ brand: "Yamaha", model: "Y16ZR", selling_price: "11500", minimum_deposit: "500", maximum_deposit: "5000", deposit_step: "100", financing_plan: "pelan a" }), ctx, "upsert")
    expect(r.errors).toEqual([])
    expect(r.action).toBe("insert")
    expect(r.slug).toBe("yamaha-y16zr")
    expect(r.data).toMatchObject({ brand: "Yamaha", selling_price_sen: 1_150_000, deposit_min_sen: 50_000, deposit_max_sen: 500_000, deposit_step_sen: 10_000, financing_plan_id: PLAN.id, is_active: true })
  })

  it("imports cash price, discount and insurance range (final price is computed by the database)", () => {
    const [r] = validateImportRows(rows({ brand: "Yamaha", model: "Y16ZR", selling_price: "11500", cash_price: "10500", cash_discount: "500", insurance_min: "350", insurance_max: "500" }), ctx, "upsert")
    expect(r.errors).toEqual([])
    expect(r.data).toMatchObject({ cash_price_sen: 1_050_000, cash_discount_sen: 50_000, insurance_min_sen: 35_000, insurance_max_sen: 50_000 })
    expect(r.data).not.toHaveProperty("cash_final_sen")
  })

  it("rejects invalid cash and insurance values", () => {
    const bad = (raw: RawRow) => fields(validateImportRows(rows({ brand: "A", model: "B", selling_price: "5000", ...raw }), ctx, "upsert")[0])
    expect(bad({ cash_price: "4000", cash_discount: "4000" })).toContain("cash_discount")
    expect(bad({ cash_discount: "100" })).toContain("cash_discount")
    expect(bad({ cash_price: "abc" })).toContain("cash_price")
    expect(bad({ insurance_min: "500", insurance_max: "300" })).toContain("insurance_max")
    expect(bad({ insurance_max: "300" })).toContain("insurance_min")
  })

  it("update previews show cash price changes and keep blank cells", () => {
    const withCash = { ...existing, cash_price_sen: 900_000, cash_discount_sen: 0, insurance_min_sen: 30_000, insurance_max_sen: 45_000 }
    const [r] = validateImportRows(rows({ brand: "Honda", model: "RS-X", slug: "honda-rs-x", cash_discount: "300" }), { ...ctx, existing: [withCash] }, "update_only")
    expect(r.errors).toEqual([])
    expect(r.data).toMatchObject({ cash_discount_sen: 30_000 })
    expect(r.data).not.toHaveProperty("cash_price_sen")
    expect(r.changes).toContain("Diskaun tunai: RM0.00 → RM300.00")
    // discount ≥ existing cash price is refused against the MERGED values
    const [r2] = validateImportRows(rows({ brand: "Honda", model: "RS-X", slug: "honda-rs-x", cash_discount: "9000" }), { ...ctx, existing: [withCash] }, "update_only")
    expect(fields(r2)).toContain("cash_discount")
  })

  it("detects missing mandatory fields", () => {
    const [r] = validateImportRows(rows({ brand: "", model: "X", selling_price: "" }), ctx, "upsert")
    expect(fields(r)).toEqual(expect.arrayContaining(["brand", "selling_price"]))
  })

  it("validates prices and numeric values", () => {
    const [r] = validateImportRows(rows({ brand: "A", model: "B", selling_price: "abc", deposit_step: "-5" }), ctx, "upsert")
    expect(fields(r)).toEqual(expect.arrayContaining(["selling_price", "deposit_step"]))
    const [r2] = validateImportRows(rows({ brand: "A", model: "B", selling_price: "5000", maximum_deposit: "5000" }), ctx, "upsert")
    expect(r2.errors).toContainEqual({ field: "maximum_deposit", message: "Deposit maksimum mesti kurang daripada harga jualan." })
  })

  it("detects duplicates inside the file", () => {
    const res = validateImportRows(rows(
      { brand: "Yamaha", model: "LC135", selling_price: "9000" },
      { brand: "yamaha", model: "lc135", selling_price: "9000" },
    ), ctx, "upsert")
    expect(res[0].errors).toEqual([])
    expect(res[1].errors[0].message).toMatch(/Pendua dalam fail.*baris 2/)
  })

  it("detects an existing brand+model under a different slug", () => {
    const [r] = validateImportRows(rows({ brand: "Honda", model: "RS-X", slug: "rsx-baru", selling_price: "9000" }), ctx, "upsert")
    expect(r.errors[0].message).toMatch(/sudah wujud dengan slug "honda-rs-x"/)
  })

  it("update keeps blank cells unchanged and only sends changed keys", () => {
    const [r] = validateImportRows(rows({ brand: "Honda", model: "RS-X", selling_price: "10500" }), ctx, "upsert")
    expect(r.errors).toEqual([])
    expect(r.action).toBe("update")
    expect(r.data).toEqual({ slug: "honda-rs-x", brand: "Honda", model: "RS-X", selling_price_sen: 1_050_000 })
    expect(r.changes).toContain("Harga jualan: RM10,000.00 → RM10,500.00")
  })

  it("validates the merged result (new price below existing max deposit)", () => {
    const [r] = validateImportRows(rows({ brand: "Honda", model: "RS-X", selling_price: "2500" }), ctx, "upsert")
    expect(fields(r)).toContain("maximum_deposit")
  })

  it("respects insert-only and update-only modes without errors", () => {
    expect(validateImportRows(rows({ brand: "Honda", model: "RS-X" }), ctx, "insert_only")[0]).toMatchObject({ action: "skip", errors: [] })
    expect(validateImportRows(rows({ brand: "New", model: "One", selling_price: "1" }), ctx, "update_only")[0]).toMatchObject({ action: "skip", errors: [] })
  })

  it("rejects unknown financing plans and bad promotion dates", () => {
    const [r] = validateImportRows(rows({ brand: "A", model: "B", selling_price: "9000", financing_plan: "Tiada", promotion_title: "Raya", promotion_start: "2027-02-30", promotion_end: "01/01/2027" }), ctx, "upsert")
    expect(fields(r)).toEqual(expect.arrayContaining(["financing_plan", "promotion_start"]))
    const [r2] = validateImportRows(rows({ brand: "A", model: "B", selling_price: "9000", promotion_title: "Raya", promotion_start: "31/01/2027", promotion_end: "2027-01-01" }), ctx, "upsert")
    expect(fields(r2)).toContain("promotion_end")
    const [r3] = validateImportRows(rows({ brand: "A", model: "B", selling_price: "9000", promotion_badge: "X" }), ctx, "upsert")
    expect(fields(r3)).toContain("promotion_title")
  })

  it("normalizes Excel float noise and dates", () => {
    expect(normalizeExcelNumber("10000.500000000002")).toBe("10000.5")
    expect(normalizeExcelNumber("1.1000000000000001")).toBe("1.1")
    expect(normalizeExcelNumber("12000")).toBe("12000")
    expect(normalizeExcelNumber("10000.555")).toBe("10000.555") // genuinely 3 decimals → rejected later
    expect(parseDateCell("31/01/2027")).toBe("2027-01-31")
    expect(parseDateCell("2027-1-5")).toBe("2027-01-05")
    expect(parseDateCell("31/02/2027")).toBeNull()
  })

  it("maps headers case-insensitively and reports missing ones", () => {
    const m = mapHeaders(["Brand", "MODEL", "Selling Price", "foo"])
    expect(m.index).toMatchObject({ brand: 0, model: 1, selling_price: 2 })
    expect(m.unknown).toEqual(["foo"])
    expect(mapHeaders(["model"]).missing).toEqual(["brand"])
  })
})

describe("xlsx writer", () => {
  it("round-trips through a real xlsx reader, including tricky text", async () => {
    const headers = IMPORT_COLUMNS.map((c) => c.key)
    const bytes = buildXlsx([{ name: "Motosikal", boldFirstRow: true, rows: [headers, ["Honda", "RS-X <&> \"q\"", "", "", "", "=1+1", 10000.5]] }])
    const data = await readSheet(Buffer.from(bytes), { parseNumber: (s: string) => s })
    expect(data[0].slice(0, 3)).toEqual(["brand", "model", "slug"])
    expect(data[1][1]).toBe('RS-X <&> "q"')
    expect(data[1][5]).toBe("=1+1") // stored as text, not a formula
    expect(data[1][6]).toBe("10000.5")
  })
})
