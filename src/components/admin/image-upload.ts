"use client";

import { analyseForFit } from "@/lib/image-fit";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/image-signature";
import { createClient } from "@/lib/supabase/client";

const MAX_DIMENSION = 1920;

/**
 * Resizes large photos in the browser (max 1920px, WebP) so the site loads
 * fast and uploads stay small, then uploads straight to Supabase Storage.
 * Storage RLS only lets signed-in admins write.
 *
 * `autoFit` (motorcycle photos): when the photo has a plain background, the
 * empty space is trimmed and the motorcycle is centred on a 4:3 canvas, so it
 * fills the catalogue frame. Photos with a real scene are not changed.
 */
export async function prepareAndUpload(
  file: File,
  folder: string,
  options: { autoFit?: boolean } = {},
): Promise<
  | { path: string; width: number | null; height: number | null; fitted?: boolean }
  | { error: string }
> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type))
    return { error: `${file.name}: hanya JPG, PNG, WebP atau AVIF.` };
  if (file.size > 20 * 1024 * 1024)
    return { error: `${file.name}: fail terlalu besar (maksimum 20 MB sebelum dimampatkan).` };

  let blob: Blob = file;
  let ext =
    file.type === "image/png"
      ? "png"
      : file.type === "image/avif"
        ? "avif"
        : file.type === "image/webp"
          ? "webp"
          : "jpg";
  let width: number | null = null;
  let height: number | null = null;
  let fitted = false;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    width = Math.round(bitmap.width * scale);
    height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    let out = canvas;
    if (options.autoFit) {
      const plan = analyseForFit(ctx.getImageData(0, 0, width, height).data, width, height);
      if (plan) {
        const fit = document.createElement("canvas");
        fit.width = plan.outW;
        fit.height = plan.outH;
        const fctx = fit.getContext("2d")!;
        fctx.fillStyle = plan.fill;
        fctx.fillRect(0, 0, plan.outW, plan.outH);
        fctx.imageSmoothingQuality = "high";
        fctx.drawImage(
          canvas,
          plan.src.x,
          plan.src.y,
          plan.src.w,
          plan.src.h,
          plan.dst.x,
          plan.dst.y,
          plan.dst.w,
          plan.dst.h,
        );
        out = fit;
        width = plan.outW;
        height = plan.outH;
        fitted = true;
      }
    }

    // WebP where the browser can encode it; Safari cannot, so fall back to JPEG.
    const toBlob = (type: string, q: number) =>
      new Promise<Blob | null>((r) => out.toBlob(r, type, q));
    let encoded = await toBlob("image/webp", 0.85);
    if (!encoded || encoded.type !== "image/webp") encoded = await toBlob("image/jpeg", 0.88);
    if (
      encoded &&
      (encoded.type === "image/webp" || encoded.type === "image/jpeg") &&
      (fitted || encoded.size < file.size || scale < 1)
    ) {
      blob = encoded;
      ext = encoded.type === "image/webp" ? "webp" : "jpg";
    } else if (fitted) {
      // Could not encode the fitted image: upload the original unchanged.
      fitted = false;
      width = null;
      height = null;
    }
  } catch {
    // Browser could not decode (e.g. AVIF on old Safari): upload the original.
    fitted = false;
  }
  if (blob.size > MAX_IMAGE_BYTES)
    return { error: `${file.name}: melebihi 5 MB selepas dimampatkan.` };

  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await createClient()
    .storage.from("motorcycle-images")
    .upload(path, blob, {
      contentType: blob.type || file.type,
      cacheControl: "31536000",
      upsert: false,
    });
  if (error) return { error: `${file.name}: gagal dimuat naik (${error.message}).` };
  return { path, width, height, fitted };
}
