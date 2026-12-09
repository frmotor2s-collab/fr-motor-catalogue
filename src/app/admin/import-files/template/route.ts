import { NextResponse } from "next/server"

import { getCurrentAdmin } from "@/lib/auth"
import { IMPORT_COLUMNS } from "@/lib/excel/columns"
import { buildXlsx } from "@/lib/excel/xlsx-writer"
import { xlsxResponse } from "@/lib/server/xlsx-response"

/** Empty template + instructions sheet. No example data rows (no fake data). */
export async function GET() {
  const admin = await getCurrentAdmin()
  if (!admin || admin.role !== "owner") return new NextResponse("Forbidden", { status: 403 })
  const headers = IMPORT_COLUMNS.map((c) => c.key)
  return xlsxResponse(
    buildXlsx([
      { name: "Motosikal", boldFirstRow: true, rows: [headers], widths: headers.map((h) => Math.max(14, h.length + 4)) },
      {
        name: "Panduan",
        boldFirstRow: true,
        widths: [24, 10, 110],
        rows: [
          ["Lajur", "Wajib?", "Keterangan"],
          ...IMPORT_COLUMNS.map((c) => [c.key, c.required ? "YA" : "", c.note]),
          [],
          ["Nota", "", "Isi data pada helaian 'Motosikal' bermula baris 2. Jangan ubah nama lajur pada baris 1."],
          ["", "", "Padanan rekod sedia ada menggunakan 'slug'. Untuk mengemas kini harga, muat turun 'Eksport katalog semasa', ubah harga, dan import semula dengan mod Kemas kini."],
          ["", "", "Sel kosong semasa kemas kini = nilai sedia ada dikekalkan. Gambar TIDAK diubah oleh import; urus gambar dalam dashboard."],
          ["", "", "Fail ini mengandungi harga jualan dalaman (SULIT). Jangan kongsi."],
        ],
      },
    ]),
    "fr-motor-templat-import.xlsx"
  )
}
