import "server-only"

import { NextResponse } from "next/server"

import { XLSX_MIME } from "@/lib/excel/xlsx-writer"

export function xlsxResponse(bytes: Uint8Array, filename: string) {
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": XLSX_MIME,
      "Content-Disposition": `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
    },
  })
}
