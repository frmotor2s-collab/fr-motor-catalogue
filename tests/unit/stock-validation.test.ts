import { describe, expect, it } from "vitest"

import { mapStock } from "@/lib/stock"
import { motorcycleStockSchema, specificationsSchema } from "@/lib/validation/motorcycle"

describe("stock status validation", () => {
  it("requires a status", () => {
    const r = motorcycleStockSchema.safeParse({ stock_status: "", preorder_wait: "", stock_note: "" })
    expect(r.success).toBe(false)
  })
  it("PRE-ORDER needs a waiting time; note is optional", () => {
    const missing = motorcycleStockSchema.safeParse({ stock_status: "pre_order", preorder_wait: "  ", stock_note: "" })
    expect(missing.success).toBe(false)
    if (!missing.success) expect(missing.error.issues[0].path).toEqual(["preorder_wait"])
    expect(motorcycleStockSchema.parse({ stock_status: "pre_order", preorder_wait: " 2–4 minggu ", stock_note: "" }))
      .toEqual({ stock_status: "pre_order", preorder_wait: "2–4 minggu", stock_note: null })
  })
  it("READY STOCK / OUT OF STOCK drop any pre-order details", () => {
    for (const s of ["ready_stock", "out_of_stock"] as const) {
      expect(motorcycleStockSchema.parse({ stock_status: s, preorder_wait: "2 minggu", stock_note: "nota" }))
        .toEqual({ stock_status: s, preorder_wait: null, stock_note: null })
    }
  })
  it("limits lengths", () => {
    expect(motorcycleStockSchema.safeParse({ stock_status: "pre_order", preorder_wait: "x".repeat(61), stock_note: "" }).success).toBe(false)
    expect(motorcycleStockSchema.safeParse({ stock_status: "pre_order", preorder_wait: "2", stock_note: "x".repeat(301) }).success).toBe(false)
  })
  it("public mapping never exposes pre-order details for other statuses", () => {
    expect(mapStock({ stock_status: null, preorder_wait: null, stock_note: null })).toBeNull()
    expect(mapStock({ stock_status: "out_of_stock", preorder_wait: "lama", stock_note: "x" })).toEqual({ status: "out_of_stock", preorderWait: null, note: null })
    expect(mapStock({ stock_status: "pre_order", preorder_wait: "2 minggu", stock_note: null })).toEqual({ status: "pre_order", preorderWait: "2 minggu", note: null })
  })
})

describe("specifications validation", () => {
  it("drops blank rows and trims", () => {
    expect(specificationsSchema.parse([{ label: " Enjin ", value: " 150cc " }, { label: "", value: "  " }])).toEqual([{ label: "Enjin", value: "150cc" }])
  })
  it("rejects half-filled rows and too many rows", () => {
    expect(specificationsSchema.safeParse([{ label: "Enjin", value: "" }]).success).toBe(false)
    expect(specificationsSchema.safeParse(Array.from({ length: 61 }, (_, i) => ({ label: `L${i}`, value: "v" }))).success).toBe(false)
  })
})
