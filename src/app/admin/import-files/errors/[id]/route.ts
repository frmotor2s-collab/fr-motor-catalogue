import { NextResponse } from "next/server"

import { getCurrentAdmin } from "@/lib/auth"
import { IMPORT_COLUMNS, type RawRow } from "@/lib/excel/columns"
import { buildXlsx } from "@/lib/excel/xlsx-writer"
import { xlsxResponse } from "@/lib/server/xlsx-response"
import { createClient } from "@/lib/supabase/server"

/** Error report: one sheet listing errors, one sheet with the failing rows (fix and re-upload). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin()
  if (!admin || admin.role !== "owner") return new NextResponse("Forbidden", { status: 403 })
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 })
  const db = await createClient()
  const [{ data: errors }, { data: rows }] = await Promise.all([
    db.from("import_errors").select("row_number, field, message").eq("job_id", id).order("row_number"),
    db.from("import_rows").select("row_number, raw").eq("job_id", id).eq("has_errors", true).order("row_number"),
  ])
  const headers = IMPORT_COLUMNS.map((c) => c.key)
  return xlsxResponse(
    buildXlsx([
      { name: "Ralat", boldFirstRow: true, widths: [10, 22, 100], rows: [["Baris", "Lajur", "Ralat"], ...(errors ?? []).map((e) => [e.row_number, e.field, e.message])] },
      { name: "Motosikal", boldFirstRow: true, rows: [headers, ...(rows ?? []).map((r) => headers.map((h) => (r.raw as RawRow)[h as keyof RawRow] ?? ""))] },
    ]),
    `ralat-import-${id.slice(0, 8)}.xlsx`
  )
}
