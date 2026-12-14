"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { isPackage } from "@/lib/finance/plan-pricing"
import { revalidatePublic } from "@/lib/server/revalidate"
import { verifyUploadedImage } from "@/lib/server/verify-upload"
import { createClient } from "@/lib/supabase/server"

const GIFT_PATH = /^gifts\/[0-9a-f-]{36}\.(webp|jpg|png|avif)$/
const BUCKET = "motorcycle-images"

const Gift = z.object({
  name: z.string().trim().min(1, "Nama hadiah wajib diisi.").max(80, "Maksimum 80 aksara."),
  description: z.string().trim().max(300, "Maksimum 300 aksara."),
})

function done(message: string): ActionState {
  revalidatePublic()
  revalidatePath("/admin/hadiah")
  return { ok: true, message }
}

async function admin() {
  const a = await checkAdmin()
  return typeof a === "string" ? a : null
}

/** Any admin (Owner or Staff). Gifts are shared by the JCL and Lain-lain plan of the package. */
export async function addGift(pkg: string, name: string, description: string): Promise<ActionState> {
  const denied = await admin()
  if (denied) return { ok: false, message: denied }
  if (!isPackage(pkg)) return { ok: false, message: "Pakej tidak sah." }
  const parsed = Gift.safeParse({ name, description })
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message }
  const db = await createClient()
  const { data: last } = await db.from("gift_items").select("sort_order").eq("package_code", pkg).order("sort_order", { ascending: false }).limit(1).maybeSingle()
  const { error } = await db.from("gift_items").insert({ package_code: pkg, ...parsed.data, sort_order: (last?.sort_order ?? -1) + 1 })
  if (error) return { ok: false, message: dbErrorMessage(error) }
  return done("Hadiah ditambah.")
}

export async function updateGift(id: string, name: string, description: string): Promise<ActionState> {
  const denied = await admin()
  if (denied) return { ok: false, message: denied }
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  const parsed = Gift.safeParse({ name, description })
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message }
  const db = await createClient()
  const { error } = await db.from("gift_items").update(parsed.data).eq("id", id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  return done("Hadiah dikemas kini.")
}

export async function deleteGift(id: string): Promise<ActionState> {
  const denied = await admin()
  if (denied) return { ok: false, message: denied }
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { data: before } = await db.from("gift_items").select("image_path").eq("id", id).maybeSingle()
  const { error } = await db.from("gift_items").delete().eq("id", id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  if (before?.image_path) await db.storage.from(BUCKET).remove([before.image_path])
  return done("Hadiah dipadam.")
}

/** Move one place up (-1) or down (+1) within its package; renumbers the package. */
export async function moveGift(id: string, dir: -1 | 1): Promise<ActionState> {
  const denied = await admin()
  if (denied) return { ok: false, message: denied }
  if (!z.uuid().safeParse(id).success || (dir !== -1 && dir !== 1)) return { ok: false, message: "Permintaan tidak sah." }
  const db = await createClient()
  const { data: me } = await db.from("gift_items").select("package_code").eq("id", id).maybeSingle()
  if (!me) return { ok: false, message: "Hadiah tidak dijumpai." }
  const { data: all } = await db.from("gift_items").select("id").eq("package_code", me.package_code).order("sort_order").order("created_at")
  const ids = (all ?? []).map((g) => g.id)
  const i = ids.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return { ok: true, message: "" }
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  for (const [n, gid] of ids.entries()) {
    const { error } = await db.from("gift_items").update({ sort_order: n }).eq("id", gid)
    if (error) return { ok: false, message: dbErrorMessage(error) }
  }
  return done("Susunan disimpan.")
}

/** path = an uploaded gifts/<uuid>.<ext>, or "" to remove the picture. */
export async function setGiftImage(id: string, path: string): Promise<ActionState> {
  const denied = await admin()
  if (denied) return { ok: false, message: denied }
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  if (path && !GIFT_PATH.test(path)) return { ok: false, message: "Laluan fail tidak sah." }
  const db = await createClient()
  if (path) {
    const invalid = await verifyUploadedImage(db, path)
    if (invalid) return { ok: false, message: invalid }
  }
  const { data: before } = await db.from("gift_items").select("image_path").eq("id", id).maybeSingle()
  const { error } = await db.from("gift_items").update({ image_path: path || null }).eq("id", id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  if (before?.image_path && before.image_path !== path) await db.storage.from(BUCKET).remove([before.image_path])
  return done(path ? "Gambar hadiah dikemas kini." : "Gambar hadiah dibuang.")
}

/** Promotional poster of a package (shown on request). "" removes it. */
export async function setPoster(pkg: string, path: string): Promise<ActionState> {
  const denied = await admin()
  if (denied) return { ok: false, message: denied }
  if (!isPackage(pkg)) return { ok: false, message: "Pakej tidak sah." }
  if (path && !GIFT_PATH.test(path)) return { ok: false, message: "Laluan fail tidak sah." }
  const db = await createClient()
  if (path) {
    const invalid = await verifyUploadedImage(db, path)
    if (invalid) return { ok: false, message: invalid }
  }
  const { data: before } = await db.from("gift_packages").select("poster_path").eq("code", pkg).maybeSingle()
  const { error } = await db.from("gift_packages").update({ poster_path: path || null }).eq("code", pkg)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  if (before?.poster_path && before.poster_path !== path) await db.storage.from(BUCKET).remove([before.poster_path])
  return done(path ? "Poster dikemas kini." : "Poster dibuang.")
}
