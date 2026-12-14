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

/**
 * Save the whole order of one package at once (drag and drop / arrows).
 * ids must be exactly the package's current gifts, so a stale screen is refused.
 */
export async function saveGiftOrder(pkg: string, ids: string[]): Promise<ActionState> {
  const denied = await admin()
  if (denied) return { ok: false, message: denied }
  if (!isPackage(pkg) || !Array.isArray(ids) || ids.length > 200 || !ids.every((id) => z.uuid().safeParse(id).success) || new Set(ids).size !== ids.length)
    return { ok: false, message: "Permintaan tidak sah." }
  const db = await createClient()
  const { data: all, error: e1 } = await db.from("gift_items").select("id, sort_order").eq("package_code", pkg)
  if (e1) return { ok: false, message: dbErrorMessage(e1) }
  const current = new Map((all ?? []).map((g) => [g.id, g.sort_order]))
  if (current.size !== ids.length || !ids.every((id) => current.has(id)))
    return { ok: false, message: "Senarai hadiah telah berubah. Muat semula halaman dan cuba lagi." }
  for (const [n, id] of ids.entries()) {
    if (current.get(id) === n) continue
    const { error } = await db.from("gift_items").update({ sort_order: n }).eq("id", id)
    if (error) return { ok: false, message: dbErrorMessage(error) }
  }
  return done("Susunan disimpan.")
}

/**
 * Copy the gifts of one package to another, appended in the same order.
 * Gifts whose name already exists in the target (ignoring case/spaces) are skipped.
 * Pictures are copied to a new file, so deleting one never breaks the other.
 */
export async function copyGifts(from: string, to: string): Promise<ActionState> {
  const denied = await admin()
  if (denied) return { ok: false, message: denied }
  if (!isPackage(from) || !isPackage(to) || from === to) return { ok: false, message: "Pelan tidak sah." }
  const db = await createClient()
  const [{ data: src, error: e1 }, { data: dst, error: e2 }] = await Promise.all([
    db.from("gift_items").select("name, description, image_path").eq("package_code", from).order("sort_order").order("created_at"),
    db.from("gift_items").select("name, sort_order").eq("package_code", to),
  ])
  if (e1 || e2) return { ok: false, message: dbErrorMessage((e1 ?? e2)!) }
  if (!src?.length) return { ok: false, message: `Pelan ${from} belum ada hadiah untuk disalin.` }
  const key = (n: string) => n.trim().toLowerCase().replace(/\s+/g, " ")
  const have = new Set((dst ?? []).map((g) => key(g.name)))
  let next = Math.max(-1, ...(dst ?? []).map((g) => g.sort_order)) + 1
  const rows: { package_code: string; name: string; description: string; image_path: string | null; sort_order: number }[] = []
  let noImage = 0
  for (const g of src) {
    if (have.has(key(g.name))) continue
    have.add(key(g.name))
    let image: string | null = null
    if (g.image_path) {
      const target = `gifts/${crypto.randomUUID()}.${g.image_path.split(".").pop()}`
      const { error } = await db.storage.from(BUCKET).copy(g.image_path, target)
      if (error) noImage++
      else image = target
    }
    rows.push({ package_code: to, name: g.name, description: g.description, image_path: image, sort_order: next++ })
  }
  const skipped = src.length - rows.length
  if (rows.length === 0) return { ok: true, message: `Tiada hadiah baharu: semua ${skipped} hadiah Pelan ${from} sudah ada dalam Pelan ${to}.` }
  const { error } = await db.from("gift_items").insert(rows)
  if (error) {
    const copied = rows.map((r) => r.image_path).filter((x): x is string => !!x)
    if (copied.length) await db.storage.from(BUCKET).remove(copied)
    return { ok: false, message: dbErrorMessage(error) }
  }
  const parts = [`${rows.length} hadiah disalin daripada Pelan ${from}.`]
  if (skipped) parts.push(`${skipped} dilangkau kerana sudah ada.`)
  if (noImage) parts.push(`${noImage} gambar gagal disalin; muat naik semula jika perlu.`)
  return done(parts.join(" "))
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
