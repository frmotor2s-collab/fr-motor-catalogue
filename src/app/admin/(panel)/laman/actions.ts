"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { revalidatePublic } from "@/lib/server/revalidate"
import { verifyUploadedImage } from "@/lib/server/verify-upload"
import { createClient } from "@/lib/supabase/server"
import { fieldErrors } from "@/lib/validation/motorcycle"

const url = z.string().trim().max(500).refine((v) => v === "" || /^https:\/\/[^\s<>"]+$/.test(v), "Mesti bermula dengan https://")
const txt = (max: number) => z.string().trim().max(max, `Maksimum ${max} aksara.`)

const Schema = z.object({
  business_name: txt(80).min(1, "Wajib diisi."),
  hero_headline: txt(160).min(1, "Wajib diisi."),
  hero_subheadline: txt(300),
  about_text: txt(2000),
  company_registration: txt(80),
  address: txt(400),
  business_hours: txt(300),
  email: z.string().trim().max(320).refine((v) => v === "" || z.email().safeParse(v).success, "Emel tidak sah."),
  maps_url: url, facebook_url: url, instagram_url: url, tiktok_url: url, youtube_url: url,
  footer_text: txt(500),
  terms_content: txt(20000),
  privacy_content: txt(20000),
  seo_description: txt(300),
})

export async function saveSiteSettings(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const raw = Object.fromEntries(Object.keys(Schema.shape).map((k) => [k, String(fd.get(k) ?? "").replace(/\r\n/g, "\n")]))
  const parsed = Schema.safeParse(raw)
  if (!parsed.success) return { ok: false, message: "Sila semak medan yang bertanda.", fieldErrors: fieldErrors(parsed.error) }
  const db = await createClient()
  const { error } = await db.from("website_settings").update(parsed.data).eq("id", true)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath("/admin/laman")
  return { ok: true, message: "Tetapan laman disimpan." }
}

/** kind = logo | hero. path must be inside site/. Pass "" to remove. */
export async function setSiteImage(kind: "logo" | "hero", path: string): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!["logo", "hero"].includes(kind)) return { ok: false, message: "Jenis tidak sah." }
  if (path && !/^site\/[0-9a-f-]{36}\.(webp|jpg|png|avif)$/.test(path)) return { ok: false, message: "Laluan fail tidak sah." }
  const db = await createClient()
  if (path) {
    const invalid = await verifyUploadedImage(db, path)
    if (invalid) return { ok: false, message: invalid }
  }
  const column = kind === "logo" ? "logo_path" : "hero_image_path"
  const { data: before } = await db.from("website_settings").select("logo_path, hero_image_path").single()
  const update = kind === "logo" ? { logo_path: path } : { hero_image_path: path }
  const { error } = await db.from("website_settings").update(update).eq("id", true)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  const old = before?.[column]
  if (old && old !== path) await db.storage.from("motorcycle-images").remove([old])
  revalidatePublic()
  revalidatePath("/admin/laman")
  return { ok: true, message: path ? "Gambar dikemas kini." : "Gambar dibuang." }
}
