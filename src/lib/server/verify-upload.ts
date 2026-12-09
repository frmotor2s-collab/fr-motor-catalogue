import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import { detectImageType, MAX_IMAGE_BYTES } from "@/lib/image-signature"
import type { Database } from "@/types/database"

/**
 * Verifies an object the admin just uploaded: it must exist, be ≤ 5 MB and
 * really be an image (magic bytes). Invalid files are deleted immediately.
 */
export async function verifyUploadedImage(db: SupabaseClient<Database>, path: string): Promise<string | null> {
  const bucket = db.storage.from("motorcycle-images")
  const { data, error } = await bucket.download(path)
  if (error || !data) return "Fail tidak dijumpai dalam storan. Sila muat naik semula."
  const head = new Uint8Array(await data.slice(0, 16).arrayBuffer())
  if (data.size > MAX_IMAGE_BYTES || !detectImageType(head)) {
    await bucket.remove([path])
    return "Fail bukan gambar yang sah (JPG, PNG, WebP atau AVIF, maksimum 5 MB)."
  }
  return null
}
