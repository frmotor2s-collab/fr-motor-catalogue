import { NextResponse } from "next/server"

import { getCurrentAdmin } from "@/lib/auth"
import { IMPORT_COLUMNS } from "@/lib/excel/columns"
import { buildXlsx } from "@/lib/excel/xlsx-writer"
import { xlsxResponse } from "@/lib/server/xlsx-response"
import { createClient } from "@/lib/supabase/server"
import { todayMYT } from "@/lib/utils"

const rm = (sen: number | null | undefined) => (sen === null || sen === undefined ? "" : sen / 100)

/** Current catalogue in the import format, so prices can be bulk-edited and re-imported. OWNER ONLY. */
export async function GET() {
  const admin = await getCurrentAdmin()
  if (!admin || admin.role !== "owner") return new NextResponse("Forbidden", { status: 403 })
  const db = await createClient()
  const [{ data: motos }, { data: plans }] = await Promise.all([
    db.from("motorcycles").select("*, motorcycle_prices(selling_price_sen)").order("brand").order("model"),
    db.from("financing_plans").select("id, name"),
  ])
  const planName = new Map((plans ?? []).map((p) => [p.id, p.name]))
  const headers = IMPORT_COLUMNS.map((c) => c.key)
  const rows = (motos ?? []).map((m) => {
    const rec: Record<string, string | number> = {
      brand: m.brand, model: m.model, slug: m.slug, category: m.category, short_description: m.short_description,
      description: m.description,
      selling_price: rm((m.motorcycle_prices as { selling_price_sen: number } | null)?.selling_price_sen),
      minimum_deposit: rm(m.deposit_min_sen), maximum_deposit: rm(m.deposit_max_sen), deposit_step: rm(m.deposit_step_sen),
      financing_plan: m.financing_plan_id ? planName.get(m.financing_plan_id) ?? "" : "",
      cash_price: rm(m.cash_price_sen), cash_discount: m.cash_discount_sen ? rm(m.cash_discount_sen) : "",
      insurance_min: rm(m.insurance_min_sen), insurance_max: rm(m.insurance_max_sen),
      is_active: m.is_active ? "YA" : "TIDAK", display_order: m.display_order,
    }
    return headers.map((h) => rec[h] ?? "")
  })
  return xlsxResponse(
    buildXlsx([{ name: "Motosikal", boldFirstRow: true, rows: [headers, ...rows], widths: headers.map((h) => Math.max(14, h.length + 4)) }]),
    `fr-motor-katalog-${todayMYT()}.xlsx`
  )
}
