"use client"

import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/image-signature"
import { createClient } from "@/lib/supabase/client"

const MAX_DIMENSION = 1920

/**
 * Resizes large photos in the browser (max 1920px, WebP) so the site loads
 * fast and uploads stay small, then uploads straight to Supabase Storage.
 * Storage RLS only lets signed-in admins write.
 */
export async function prepareAndUpload(file: File, folder: string): Promise<{ path: string; width: number | null; height: number | null } | { error: string }> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return { error: `${file.name}: hanya JPG, PNG, WebP atau AVIF.` }
  if (file.size > 20 * 1024 * 1024) return { error: `${file.name}: fail terlalu besar (maksimum 20 MB sebelum dimampatkan).` }

  let blob: Blob = file
  let ext = file.type === "image/png" ? "png" : file.type === "image/avif" ? "avif" : file.type === "image/webp" ? "webp" : "jpg"
  let width: number | null = null
  let height: number | null = null
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
    width = Math.round(bitmap.width * scale)
    height = Math.round(bitmap.height * scale)
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const webp = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.85))
    if (webp && webp.type === "image/webp" && (webp.size < file.size || scale < 1)) {
      blob = webp
      ext = "webp"
    }
  } catch {
    // Browser could not decode (e.g. AVIF on old Safari): upload the original.
  }
  if (blob.size > MAX_IMAGE_BYTES) return { error: `${file.name}: melebihi 5 MB selepas dimampatkan.` }

  const path = `${folder}/${crypto.randomUUID()}.${ext}`
  const { error } = await createClient().storage.from("motorcycle-images").upload(path, blob, {
    contentType: blob.type || file.type,
    cacheControl: "31536000",
    upsert: false,
  })
  if (error) return { error: `${file.name}: gagal dimuat naik (${error.message}).` }
  return { path, width, height }
}
