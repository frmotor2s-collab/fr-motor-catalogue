"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { revalidatePublic } from "@/lib/server/revalidate"
import { createClient } from "@/lib/supabase/server"
import { fieldErrors } from "@/lib/validation/motorcycle"

const date = z.preprocess((v) => (v ? String(v) : null), z.iso.date("Tarikh tidak sah.").nullable())

const promotionSchema = z
  .object({
    title: z.string().trim().min(1, "Tajuk wajib diisi.").max(120),
    description: z.string().trim().max(2000),
    badge_label: z.string().trim().min(1, "Label lencana wajib diisi.").max(30),
    starts_on: date,
    ends_on: date,
    is_active: z.boolean(),
    display_order: z.coerce.number().int().min(-100000).max(100000),
  })
  .refine((v) => !v.starts_on || !v.ends_on || v.ends_on >= v.starts_on, { path: ["ends_on"], message: "Tarikh tamat mesti selepas tarikh mula." })

export async function savePromotion(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = promotionSchema.safeParse({
    title: fd.get("title") ?? "",
    description: fd.get("description") ?? "",
    badge_label: fd.get("badge_label") ?? "",
    starts_on: fd.get("starts_on"),
    ends_on: fd.get("ends_on"),
    is_active: fd.get("is_active") === "1",
    display_order: fd.get("display_order") || 0,
  })
  if (!parsed.success) return { ok: false, message: "Sila semak medan yang bertanda.", fieldErrors: fieldErrors(parsed.error) }
  const motoIds = z.array(z.uuid()).max(500).safeParse(fd.getAll("motorcycle_ids").map(String))
  if (!motoIds.success) return { ok: false, message: "Senarai motosikal tidak sah." }

  const db = await createClient()
  let id = String(fd.get("id") ?? "")
  if (id) {
    if (!z.uuid().safeParse(id).success) return { ok: false, message: "ID tidak sah." }
    const { error } = await db.from("promotions").update(parsed.data).eq("id", id)
    if (error) return { ok: false, message: dbErrorMessage(error) }
  } else {
    const { data, error } = await db.from("promotions").insert(parsed.data).select("id").single()
    if (error) return { ok: false, message: dbErrorMessage(error) }
    id = data.id
  }

  // Sync linked motorcycles.
  const { data: current } = await db.from("promotion_motorcycles").select("motorcycle_id").eq("promotion_id", id)
  const have = new Set((current ?? []).map((c) => c.motorcycle_id))
  const want = new Set(motoIds.data)
  const toRemove = [...have].filter((x) => !want.has(x))
  const toAdd = [...want].filter((x) => !have.has(x))
  if (toRemove.length) await db.from("promotion_motorcycles").delete().eq("promotion_id", id).in("motorcycle_id", toRemove)
  if (toAdd.length) {
    const { error } = await db.from("promotion_motorcycles").insert(toAdd.map((motorcycle_id) => ({ promotion_id: id, motorcycle_id })))
    if (error) return { ok: false, message: dbErrorMessage(error) }
  }
  revalidatePublic()
  revalidatePath("/admin/promosi")
  if (!fd.get("id")) redirect(`/admin/promosi/${id}?created=1`)
  return { ok: true, message: "Promosi disimpan." }
}

export async function deletePromotion(id: string): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { error } = await db.from("promotions").delete().eq("id", id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  redirect("/admin/promosi?deleted=1")
}
