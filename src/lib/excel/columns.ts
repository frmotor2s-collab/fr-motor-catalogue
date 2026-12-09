/** Excel import/export columns. Headers are matched case-insensitively. */
export const IMPORT_COLUMNS = [
  { key: "brand", required: true, note: "Wajib. Contoh: Honda" },
  { key: "model", required: true, note: "Wajib. Contoh: RS-X" },
  { key: "slug", required: false, note: "Pilihan. Pengenal unik & URL (/motor/slug). Kosong = dijana daripada jenama + model. Digunakan untuk padanan semasa kemas kini." },
  { key: "category", required: false, note: "Contoh: Kapcai, Skuter, Sport" },
  { key: "short_description", required: false, note: "Teks ringkas untuk kad katalog (maks 300 aksara)" },
  { key: "description", required: false, note: "Penerangan penuh (maks 5000 aksara)" },
  { key: "selling_price", required: false, note: "SULIT. Harga jualan dalaman dalam RM, cth 10000 atau 10000.50. Wajib untuk motosikal baharu." },
  { key: "minimum_deposit", required: false, note: "RM. Kosong = 0 (baharu) / kekal (kemas kini)" },
  { key: "maximum_deposit", required: false, note: "RM. Mesti kurang daripada harga jualan" },
  { key: "deposit_step", required: false, note: "RM. Gandaan deposit, cth 100" },
  { key: "financing_plan", required: false, note: "Nama pelan pembiayaan yang telah dicipta dalam dashboard (tepat)" },
  { key: "cash_price", required: false, note: "AWAM. Harga tunai asal (harga besar) dalam RM, TIDAK termasuk insurans. Kosong = kekal / tiada harga tunai" },
  { key: "cash_discount", required: false, note: "AWAM. Diskaun tunai dalam RM, cth 500. Harga akhir = cash_price − cash_discount (dikira automatik)" },
  { key: "insurance_min", required: false, note: "AWAM. Anggaran insurans minimum (RM)" },
  { key: "insurance_max", required: false, note: "AWAM. Anggaran insurans maksimum (RM), cth julat ikut umur. Kosong = satu nilai sahaja" },
  { key: "promotion_title", required: false, note: "Pilihan. Jika diisi, promosi dicipta/dipautkan kepada motosikal ini" },
  { key: "promotion_description", required: false, note: "Pilihan" },
  { key: "promotion_badge", required: false, note: "Pilihan, cth PROMOSI" },
  { key: "promotion_start", required: false, note: "Tarikh, cth 2027-01-01 atau 01/01/2027" },
  { key: "promotion_end", required: false, note: "Tarikh, cth 2027-01-31 atau 31/01/2027" },
  { key: "is_active", required: false, note: "YA / TIDAK. Kosong = YA (baharu) / kekal (kemas kini)" },
  { key: "display_order", required: false, note: "Nombor bulat. Kecil dipaparkan dahulu" },
] as const

export type ImportColumn = (typeof IMPORT_COLUMNS)[number]["key"]
export type RawRow = Partial<Record<ImportColumn, string>>

export const MAX_IMPORT_ROWS = 2000
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024
