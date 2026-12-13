import "server-only"

import { addDays, dueItems, type DueItem } from "@/lib/customers"
import type { createClient } from "@/lib/supabase/server"
import { todayMYT } from "@/lib/utils"

type Db = Awaited<ReturnType<typeof createClient>>

export const REMINDER_COLUMNS =
  "id, customer_name, phone, plate_no, whatsapp_consent, insurance_expiry, roadtax_expiry, insurance_reminded_for, roadtax_reminded_for, last_reminded_at"

export type DueVehicle = {
  id: string
  customer_name: string
  phone: string
  plate_no: string
  whatsapp_consent: boolean
  last_reminded_at: string | null
  items: DueItem[]
  /** Some item still needs a reminder. */
  pending: boolean
}

export async function reminderSettings(db: Db) {
  const { data } = await db.from("whatsapp_settings").select("reminder_days, reminder_message").maybeSingle()
  return { days: data?.reminder_days ?? 14, template: data?.reminder_message ?? "" }
}

/** Vehicles whose insurance or road tax expires within the reminder window (admins only, RLS). */
export async function loadDue(db: Db, days: number, today = todayMYT()): Promise<DueVehicle[]> {
  const cutoff = addDays(today, days)
  const { data, error } = await db
    .from("customer_vehicles")
    .select(REMINDER_COLUMNS)
    .or(`insurance_expiry.lte.${cutoff},roadtax_expiry.lte.${cutoff}`)
    .limit(5000)
  if (error) throw new Error(`reminders: ${error.message}`)
  return (data ?? [])
    .map((v) => {
      const items = dueItems(v, today, days)
      return { ...v, items, pending: items.some((i) => !i.reminded) }
    })
    .filter((v) => v.items.length > 0)
    .sort((a, b) => Math.min(...a.items.map((i) => i.daysLeft)) - Math.min(...b.items.map((i) => i.daysLeft)))
}

/** Number of vehicles that still need a reminder (sidebar badge, dashboard). */
export async function pendingReminderCount(db: Db): Promise<number> {
  const { days } = await reminderSettings(db)
  return (await loadDue(db, days)).filter((v) => v.pending).length
}
