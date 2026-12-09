"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { revalidatePublic } from "@/lib/server/revalidate"
import { verifyUploadedImage } from "@/lib/server/verify-upload"
import { createClient } from "@/lib/supabase/server"

const Register = z.object({
  motorcycleId: z.uuid(),
  path: z.string().regex(/^motorcycles\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg|png|avif)$/),
  width: z.number().int().positive().max(20000).nullable(),
  height: z.number().int().positive().max(20000).nullable(),
  alt: z.string().trim().max(200),
})

export async function registerImage(input: z.input<typeof Register>): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = Register.safeParse(input)
  if (!parsed.success || !parsed.data.path.startsWith(`motorcycles/${parsed.data.motorcycleId}/`)) {
    return { ok: false, message: "Laluan fail tidak sah." }
  }
  const { motorcycleId, path, width, height, alt } = parsed.data
  const db = await createClient()

  const invalid = await verifyUploadedImage(db, path)
  if (invalid) return { ok: false, message: invalid }

  const { data: existing } = await db.from("motorcycle_images").select("sort_order, is_primary").eq("motorcycle_id", motorcycleId)
  const rows = existing ?? []
  const { error } = await db.from("motorcycle_images").insert({
    motorcycle_id: motorcycleId,
    storage_path: path,
    width,
    height,
    alt_text: alt,
    is_primary: !rows.some((r) => r.is_primary),
    sort_order: rows.length ? Math.max(...rows.map((r) => r.sort_order)) + 1 : 0,
  })
  if (error) {
    await db.storage.from("motorcycle-images").remove([path])
    return { ok: false, message: dbErrorMessage(error) }
  }
  revalidatePublic()
  revalidatePath(`/admin/motor/${motorcycleId}`)
  return { ok: true, message: "Gambar dimuat naik." }
}

export async function setPrimaryImage(imageId: string, motorcycleId: string): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!z.uuid().safeParse(imageId).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { error } = await db.rpc("set_primary_image", { p_image_id: imageId })
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath(`/admin/motor/${motorcycleId}`)
  return { ok: true, message: "Gambar utama ditetapkan." }
}

export async function updateImageAlt(imageId: string, motorcycleId: string, alt: string): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = z.object({ id: z.uuid(), alt: z.string().trim().max(200) }).safeParse({ id: imageId, alt })
  if (!parsed.success) return { ok: false, message: "Teks alternatif maksimum 200 aksara." }
  const db = await createClient()
  const { error } = await db.from("motorcycle_images").update({ alt_text: parsed.data.alt }).eq("id", parsed.data.id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath(`/admin/motor/${motorcycleId}`)
  return { ok: true, message: "Disimpan." }
}

export async function moveImage(imageId: string, motorcycleId: string, direction: -1 | 1): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const db = await createClient()
  const { data: imgs } = await db.from("motorcycle_images").select("id, sort_order").eq("motorcycle_id", motorcycleId).order("sort_order").order("created_at")
  const list = imgs ?? []
  const i = list.findIndex((x) => x.id === imageId)
  const j = i + direction
  if (i < 0 || j < 0 || j >= list.length) return { ok: true, message: "" }
  ;[list[i], list[j]] = [list[j], list[i]]
  await Promise.all(list.map((img, idx) => db.from("motorcycle_images").update({ sort_order: idx }).eq("id", img.id)))
  revalidatePublic()
  revalidatePath(`/admin/motor/${motorcycleId}`)
  return { ok: true, message: "" }
}

/** Removes the database row AND the file. If it was primary, the next image becomes primary. */
export async function deleteImage(imageId: string, motorcycleId: string): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!z.uuid().safeParse(imageId).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { data: img } = await db.from("motorcycle_images").select("storage_path, is_primary").eq("id", imageId).maybeSingle()
  if (!img) return { ok: false, message: "Gambar tidak dijumpai." }
  const { error } = await db.from("motorcycle_images").delete().eq("id", imageId)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  await db.storage.from("motorcycle-images").remove([img.storage_path])
  if (img.is_primary) {
    const { data: next } = await db.from("motorcycle_images").select("id").eq("motorcycle_id", motorcycleId).order("sort_order").limit(1).maybeSingle()
    if (next) await db.rpc("set_primary_image", { p_image_id: next.id })
  }
  revalidatePublic()
  revalidatePath(`/admin/motor/${motorcycleId}`)
  return { ok: true, message: "Gambar dipadam." }
}
