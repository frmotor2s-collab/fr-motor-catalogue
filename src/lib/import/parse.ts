import "server-only"

import { unzipSync } from "fflate"
import { readSheet } from "read-excel-file/node"

import { IMPORT_COLUMNS, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, type ImportColumn, type RawRow } from "@/lib/excel/columns"

import { mapHeaders } from "./validate"

const MAX_UNCOMPRESSED = 40 * 1024 * 1024 // zip-bomb guard

function cellToString(v: unknown): string {
  if (v === null || v === undefined) return ""
  if (v instanceof Date) {
    // Excel dates come back as UTC midnight.
    return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10)
  }
  if (typeof v === "boolean") return v ? "YA" : "TIDAK"
  return String(v).replace(/\r\n/g, "\n").trim()
}

export type ParsedFile = { rows: { rowNumber: number; raw: RawRow }[]; unknownHeaders: string[] }

/** Validates the FILE (type, size, structure) and returns trimmed string cells per row. */
export async function parseImportFile(file: File): Promise<ParsedFile | { error: string }> {
  if (!file || file.size === 0) return { error: "Sila pilih fail Excel (.xlsx)." }
  if (!/\.xlsx$/i.test(file.name)) return { error: "Hanya fail .xlsx diterima. Simpan fail anda sebagai 'Excel Workbook (.xlsx)'." }
  if (file.size > MAX_IMPORT_BYTES) return { error: "Fail melebihi 2 MB." }

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)) {
    return { error: "Fail ini bukan fail Excel .xlsx yang sah." }
  }
  // Inspect the zip directory WITHOUT inflating anything.
  let total = 0
  let hasWorkbook = false
  try {
    unzipSync(bytes, {
      filter: (f) => {
        total += f.originalSize
        if (f.name === "xl/workbook.xml") hasWorkbook = true
        return false
      },
    })
  } catch {
    return { error: "Fail Excel rosak atau tidak boleh dibaca." }
  }
  if (!hasWorkbook) return { error: "Fail ini bukan fail Excel .xlsx yang sah." }
  if (total > MAX_UNCOMPRESSED) return { error: "Kandungan fail terlalu besar." }

  let data: unknown[][]
  try {
    data = (await readSheet(Buffer.from(bytes), 1, { parseNumber: (s: string) => s })) as unknown[][]
  } catch {
    return { error: "Fail Excel tidak boleh dibaca. Pastikan data berada pada helaian (sheet) pertama." }
  }
  if (!data.length) return { error: "Helaian pertama kosong." }

  const { index, unknown, missing } = mapHeaders(data[0])
  if (missing.length) {
    return { error: `Lajur wajib tiada pada baris 1: ${missing.join(", ")}. Muat turun templat untuk format yang betul.` }
  }
  const rows: ParsedFile["rows"] = []
  for (let r = 1; r < data.length; r++) {
    const raw: RawRow = {}
    for (const col of IMPORT_COLUMNS) {
      const i = index[col.key as ImportColumn]
      if (i !== undefined) {
        const s = cellToString(data[r][i]).slice(0, 6000)
        if (s) raw[col.key as ImportColumn] = s
      }
    }
    if (Object.keys(raw).length === 0) continue // blank row
    rows.push({ rowNumber: r + 1, raw })
  }
  if (rows.length === 0) return { error: "Tiada baris data ditemui di bawah tajuk lajur." }
  if (rows.length > MAX_IMPORT_ROWS) return { error: `Maksimum ${MAX_IMPORT_ROWS} baris setiap import. Bahagikan fail anda.` }
  return { rows, unknownHeaders: unknown }
}
