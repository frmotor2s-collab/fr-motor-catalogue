"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { addOneYear, dueItems, normalizeIC, normalizePhoneMY, normalizePlate } from "@/lib/customers"
import { reminderSettings } from "@/lib/server/reminders"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/types/database"
import { todayMYT } from "@/lib/utils"
import { fieldErrors } from "@/lib/validation/motorcycle"

const date = z.preprocess((v) => (v ? String(v) : null), z.iso.date("Tarikh tidak sah.").nullable())

const Schema = z.object({
  customer_name: z.string().trim().min(1, "Nama wajib diisi.").max(120, "Maksimum 120 aksara."),
  phone: z.string().nullable().refine((v) => v !== null, "Nombor telefon Malaysia tidak sah (contoh: 012-345 6789)."),
  plate_no: z.string().min(2, "No plat tidak sah.").max(15, "No plat terlalu panjang."),
  ic_no: z.string().nullable().refine((v) => v !== null, "No IC tidak sah (12 digit MyKad, atau no pasport)."),
  address: z.string().trim().max(500, "Maksimum 500 aksara."),
  expiry_date: date,
  whatsapp_consent: z.boolean(),
  notes: z.string().trim().max(1000, "Maksimum 1000 aksara."),
})

function revalidateCustomers() {
  revalidatePath("/admin", "layout") // sidebar badge + dashboard
}

export async function saveCustomer(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = Schema.safeParse({
    customer_name: fd.get("customer_name") ?? "",
    phone: normalizePhoneMY(String(fd.get("phone") ?? "")),
    plate_no: normalizePlate(String(fd.get("plate_no") ?? "")),
    ic_no: normalizeIC(String(fd.get("ic_no") ?? "")),
    address: String(fd.get("address") ?? "").replace(/\r\n/g, "\n"),
    expiry_date: fd.get("expiry_date"),
    whatsapp_consent: fd.get("whatsapp_consent") === "1",
    notes: String(fd.get("notes") ?? "").replace(/\r\n/g, "\n"),
  })
  if (!parsed.success) return { ok: false, message: "Sila semak medan yang bertanda.", fieldErrors: fieldErrors(parsed.error) }
  const { expiry_date, ...rest } = parsed.data
  // One date: insurance and road tax are renewed together.
  const row = { ...rest, phone: rest.phone!, ic_no: rest.ic_no || null, insurance_expiry: expiry_date, roadtax_expiry: expiry_date }

  const db = await createClient()
  const id = String(fd.get("id") ?? "")
  const fail = (error: { code?: string; message?: string }): ActionState =>
    error.code === "23505"
      ? { ok: false, message: "No plat ini sudah didaftarkan.", fieldErrors: { plate_no: "No plat ini sudah didaftarkan." } }
      : { ok: false, message: dbErrorMessage(error) }
  if (id) {
    if (!z.uuid().safeParse(id).success) return { ok: false, message: "ID tidak sah." }
    const { error } = await db.from("customer_vehicles").update(row).eq("id", id)
    if (error) return fail(error)
    revalidateCustomers()
    return { ok: true, message: "Rekod pelanggan disimpan." }
  }
  const { data, error } = await db.from("customer_vehicles").insert(row).select("id").single()
  if (error) return fail(error)
  revalidateCustomers()
  redirect(`/admin/pelanggan/${data.id}?created=1`)
}

export async function deleteCustomer(id: string): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { error } = await db.from("customer_vehicles").delete().eq("id", id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidateCustomers()
  redirect("/admin/pelanggan?deleted=1")
}

type Patch = Database["public"]["Tables"]["customer_vehicles"]["Update"]

async function loadForReminder(id: string) {
  const admin = await checkAdmin()
  if (typeof admin === "string" || !z.uuid().safeParse(id).success) return null
  const db = await createClient()
  const { data } = await db.from("customer_vehicles")
    .select("id, insurance_expiry, roadtax_expiry, insurance_reminded_for, roadtax_reminded_for").eq("id", id).maybeSingle()
  if (!data) return null
  const { days } = await reminderSettings(db)
  return { db, admin, v: data, items: dueItems(data, todayMYT(), days) }
}

/** Staff sent the WhatsApp reminder: remember for which expiry date(s). */
export async function markReminded(id: string): Promise<void> {
  const r = await loadForReminder(id)
  if (!r) return
  const patch: Patch = { last_reminded_at: new Date().toISOString(), last_reminded_by: r.admin.id }
  for (const i of r.items) patch[`${i.kind}_reminded_for`] = i.expiry
  await r.db.from("customer_vehicles").update(patch).eq("id", id)
  revalidateCustomers()
}

/** Undo "sent" (e.g. pressed by mistake). */
export async function unmarkReminded(id: string): Promise<void> {
  const r = await loadForReminder(id)
  if (!r) return
  const patch: Patch = {}
  for (const i of r.items) patch[`${i.kind}_reminded_for`] = null
  await r.db.from("customer_vehicles").update(patch).eq("id", id)
  revalidateCustomers()
}

/** Customer renewed: move the listed expiry date(s) forward by one year. */
export async function renewOneYear(id: string): Promise<void> {
  const r = await loadForReminder(id)
  if (!r) return
  const patch: Patch = {}
  for (const i of r.items) patch[`${i.kind}_expiry`] = addOneYear(i.expiry)
  if (Object.keys(patch).length) await r.db.from("customer_vehicles").update(patch).eq("id", id)
  revalidateCustomers()
}
