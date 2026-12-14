/**
 * Customer vehicle records and insurance / road tax reminders (pure, unit-tested).
 */
import { fillTemplate } from "@/lib/whatsapp"
import { formatDateMY } from "@/lib/utils"

/** "012-345 6789", "+60 12 345 6789", "60123456789" → "60123456789"; null if not a Malaysian number. */
export function normalizePhoneMY(input: string): string | null {
  let d = input.replace(/\D/g, "")
  if (d.startsWith("0")) d = `60${d.slice(1)}`
  else if (!d.startsWith("60")) d = `60${d}`
  return /^60[0-9]{8,10}$/.test(d) ? d : null
}

/** "60123456789" → "012-345 6789" (display). */
export function formatPhoneMY(intl: string): string {
  const local = `0${intl.replace(/^60/, "")}`
  if (/^01[0-9]{8,9}$/.test(local)) return `${local.slice(0, 3)}-${local.slice(3, 6)} ${local.slice(6)}`
  return local
}

/**
 * IC / passport: "900101-14-1234" → "900101141234", " a1234567 " → "A1234567".
 * Empty string for no value; null if invalid (MyKad = 12 digits; passport = 5–20 letters/digits).
 */
export function normalizeIC(input: string): string | null {
  const raw = input.toUpperCase().replace(/[\s-]/g, "")
  if (!raw) return ""
  // 11 or 13 digits is almost always a MyKad with a digit missing or extra
  return /^[A-Z0-9]{5,20}$/.test(raw) && !/^([0-9]{11}|[0-9]{13})$/.test(raw) ? raw : null
}

/** "900101141234" → "900101-14-1234" (display); passport numbers unchanged. */
export function formatIC(ic: string): string {
  return /^[0-9]{12}$/.test(ic) ? `${ic.slice(0, 6)}-${ic.slice(6, 8)}-${ic.slice(8)}` : ic
}

/** Last 4 characters only, for lists: "••••••-••-1234". */
export function maskIC(ic: string): string {
  return /^[0-9]{12}$/.test(ic) ? `••••••-••-${ic.slice(8)}` : `••••${ic.slice(-4)}`
}

/** " wxy1234 " → "WXY 1234", "w 1234a" → "W 1234 A". Empty string if nothing usable. */
export function normalizePlate(input: string): string {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "")
  return raw.replace(/([A-Z])(?=[0-9])|([0-9])(?=[A-Z])/g, "$1$2 ").trim()
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Same day next year (29 Feb → 28 Feb). */
export function addOneYear(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number)
  const next = new Date(Date.UTC(y + 1, m - 1, d))
  if (next.getUTCMonth() !== m - 1) next.setUTCDate(0)
  return next.toISOString().slice(0, 10)
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000)
}

export type ReminderKind = "insurance" | "roadtax"
export const KIND_LABEL: Record<ReminderKind, string> = { insurance: "Insurans", roadtax: "Roadtax" }

/** One date for both: insurance and road tax are renewed together. Earliest of the two stored dates. */
export function vehicleExpiry(v: { insurance_expiry: string | null; roadtax_expiry: string | null }): string | null {
  const ds = [v.insurance_expiry, v.roadtax_expiry].filter((d): d is string => !!d).sort()
  return ds[0] ?? null
}

/** Due items for display: items sharing an expiry date become one line ("Insurans & roadtax"). */
export function groupItems(items: DueItem[]): { label: string; expiry: string; daysLeft: number }[] {
  const by = new Map<string, DueItem[]>()
  for (const i of items) by.set(i.expiry, [...(by.get(i.expiry) ?? []), i])
  return [...by.values()].map((g) => ({
    label: g.length > 1 ? "Insurans & roadtax" : KIND_LABEL[g[0].kind],
    expiry: g[0].expiry,
    daysLeft: g[0].daysLeft,
  }))
}

export type VehicleDates = {
  insurance_expiry: string | null
  roadtax_expiry: string | null
  insurance_reminded_for: string | null
  roadtax_reminded_for: string | null
}

export type DueItem = { kind: ReminderKind; expiry: string; daysLeft: number; reminded: boolean }

/** Reminded items stay listed (waiting for renewal) until this many days after expiry. */
export const KEEP_AFTER_EXPIRY_DAYS = 30

/**
 * Items of one vehicle that need attention today: expiry within `days` days
 * (or already past). Once the reminder was sent for THAT expiry date it is
 * "reminded"; renewing (a new expiry date) makes it due again next time.
 */
export function dueItems(v: VehicleDates, today: string, days: number): DueItem[] {
  const out: DueItem[] = []
  for (const kind of ["insurance", "roadtax"] as const) {
    const expiry = v[`${kind}_expiry`]
    if (!expiry) continue
    const daysLeft = daysBetween(today, expiry)
    if (daysLeft > days) continue
    const reminded = v[`${kind}_reminded_for`] === expiry
    if (reminded && daysLeft < -KEEP_AFTER_EXPIRY_DAYS) continue
    out.push({ kind, expiry, daysLeft, reminded })
  }
  return out
}

const word = (k: ReminderKind) => (k === "insurance" ? "insurans" : "roadtax")
const when = (i: DueItem) => `${i.daysLeft < 0 ? "telah tamat" : "akan tamat"} pada ${formatDateMY(i.expiry)}`

/** "insurans dan roadtax akan tamat pada 20 Dis 2026" / "insurans akan tamat pada … dan roadtax telah tamat pada …". */
export function reminderDetails(items: DueItem[]): string {
  if (items.length === 0) return ""
  if (items.length === 2 && items[0].expiry === items[1].expiry) return `insurans dan roadtax ${when(items[0])}`
  return items.map((i) => `${word(i.kind)} ${when(i)}`).join(" dan ")
}

export const DEFAULT_REMINDER_MESSAGE =
  "Salam {nama},\nIni peringatan daripada FR MOTOR: {butiran} untuk motosikal {plat}.\nHubungi kami untuk pembaharuan. Terima kasih."

/** WhatsApp text for the customer. Never contains prices or the address. */
export function reminderMessage(template: string, v: { customer_name: string; plate_no: string }, items: DueItem[]): string {
  const first = [...items].sort((a, b) => a.expiry.localeCompare(b.expiry))[0]
  return fillTemplate(template.trim() || DEFAULT_REMINDER_MESSAGE, {
    nama: v.customer_name,
    plat: v.plate_no,
    butiran: reminderDetails(items),
    tarikh: first ? formatDateMY(first.expiry) : "",
  })
}

export function daysLeftText(n: number): string {
  if (n === 0) return "tamat hari ini"
  if (n < 0) return `tamat ${-n} hari lalu`
  return `${n} hari lagi`
}
