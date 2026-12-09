"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { revalidatePublic } from "@/lib/server/revalidate"
import { createClient } from "@/lib/supabase/server"
import {
  fieldErrors,
  motorcycleContentSchema,
  motorcyclePricingSchema,
  motorcycleStockSchema,
  specificationsSchema,
} from "@/lib/validation/motorcycle"

const Id = z.uuid()

function contentFromForm(fd: FormData) {
  return motorcycleContentSchema.safeParse({
    brand: fd.get("brand"),
    model: fd.get("model"),
    slug: fd.get("slug"),
    category: fd.get("category"),
    short_description: fd.get("short_description"),
    description: fd.get("description"),
    whatsapp_message: fd.get("whatsapp_message"),
    display_order: 0, // appended to the end of the catalogue by the database
    is_active: fd.get("is_active") === "1",
  })
}

/** CREATE a motorcycle (Staff and Owner). Editing uses saveMotorcycleAll. */
export async function createMotorcycle(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }

  const parsed = contentFromForm(fd)
  const stock = motorcycleStockSchema.safeParse({
    stock_status: fd.get("stock_status"),
    preorder_wait: fd.get("preorder_wait"),
    stock_note: fd.get("stock_note"),
  })
  if (!parsed.success || !stock.success) {
    return {
      ok: false,
      message: "Sila semak medan yang bertanda.",
      fieldErrors: { ...(parsed.success ? {} : fieldErrors(parsed.error)), ...(stock.success ? {} : fieldErrors(stock.error)) },
    }
  }

  const db = await createClient()
  const { data, error } = await db.from("motorcycles").insert({ ...parsed.data, ...stock.data }).select("id").single()
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  redirect(`/admin/motor/${data.id}?created=1`)
}

/** Everything the single "SIMPAN SEMUA" button sends. Money is ringgit text, as typed. */
export type SaveAllInput = {
  id: string
  content: {
    brand: string; model: string; slug: string; category: string; short_description: string
    description: string; whatsapp_message: string; is_active: boolean
  }
  stock: { stock_status: string; preorder_wait: string; stock_note: string }
  specs: { label: string; value: string }[]
  /** Owner only. Omitted by Staff (pricing is then left untouched). */
  pricing?: {
    selling_price: string; deposit_min: string; deposit_max: string; deposit_step: string
    cash_price: string; cash_discount: string; insurance_min: string; insurance_max: string
  }
}

/**
 * Validates EVERY section, then saves content + stock + specifications
 * (+ pricing for the Owner) in ONE database transaction (save_motorcycle_all).
 * Either everything is saved or nothing is.
 */
export async function saveMotorcycleAll(input: SaveAllInput): Promise<ActionState & { slug?: string }> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const id = Id.safeParse(input?.id)
  if (!id.success) return { ok: false, message: "ID tidak sah." }
  if (input.pricing && admin.role !== "owner") return { ok: false, message: "Hanya Owner boleh menukar harga dan pembiayaan." }

  const content = motorcycleContentSchema.safeParse({ ...input.content, display_order: 0 })
  const stock = motorcycleStockSchema.safeParse(input.stock ?? {})
  const specs = specificationsSchema.safeParse(input.specs ?? [])
  const pricing = input.pricing
    ? motorcyclePricingSchema.safeParse({ ...input.pricing, financing_plan_id: null })
    : null

  const errors: Record<string, string> = {
    ...(content.success ? {} : fieldErrors(content.error)),
    ...(stock.success ? {} : fieldErrors(stock.error)),
    ...(specs.success ? {} : { specs: specs.error.issues[0]?.message ?? "Spesifikasi tidak sah." }),
    ...(pricing && !pricing.success ? fieldErrors(pricing.error) : {}),
  }
  if (!content.success || !stock.success || !specs.success || (pricing && !pricing.success)) {
    return { ok: false, message: `Tiada apa-apa disimpan. Sila betulkan ${Object.keys(errors).length} medan yang bertanda.`, fieldErrors: errors }
  }

  const { display_order: _ignored, ...c } = content.data
  void _ignored
  let p_pricing: Record<string, number | null> | undefined
  if (pricing?.success) {
    const { financing_plan_id: _plan, ...rest } = pricing.data
    void _plan
    p_pricing = rest
  }

  const db = await createClient()
  const { error } = await db.rpc("save_motorcycle_all", {
    p_motorcycle_id: id.data,
    p_content: { ...c, ...stock.data },
    p_specs: specs.data,
    ...(p_pricing && { p_pricing }),
  })
  if (error) return { ok: false, message: `Tiada apa-apa disimpan. ${dbErrorMessage(error)}` }

  revalidatePublic()
  revalidatePath(`/admin/motor/${id.data}`)
  revalidatePath("/admin/motor")
  return { ok: true, message: "Semua perubahan disimpan.", slug: c.slug }
}

export async function setMotorcycleActive(id: string, active: boolean): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!Id.safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { error } = await db.from("motorcycles").update({ is_active: active }).eq("id", id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath("/admin/motor")
  return { ok: true, message: active ? "Motosikal diaktifkan." : "Motosikal dinyahaktifkan." }
}

/** Copies content, specs and (Owner only) pricing. Images are not copied. Copy starts inactive. */
export async function duplicateMotorcycle(id: string): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!Id.safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { data: src } = await db
    .from("motorcycles")
    .select("*, motorcycle_specifications(label, value, sort_order)")
    .eq("id", id)
    .single()
  if (!src) return { ok: false, message: "Motosikal tidak dijumpai." }

  let slug = `${src.slug}-salinan`.slice(0, 110)
  let model = `${src.model} (Salinan)`.slice(0, 120)
  for (let n = 2; n < 50; n++) {
    const [bySlug, byName] = await Promise.all([
      db.from("motorcycles").select("id", { count: "exact", head: true }).eq("slug", slug),
      db.from("motorcycles").select("id", { count: "exact", head: true }).eq("brand", src.brand).eq("model", model),
    ])
    if (!bySlug.count && !byName.count) break
    slug = `${src.slug}-salinan-${n}`.slice(0, 118)
    model = `${src.model} (Salinan ${n})`.slice(0, 120)
  }

  const isOwner = admin.role === "owner"
  const { data: copy, error } = await db
    .from("motorcycles")
    .insert({
      brand: src.brand, model, slug, category: src.category, short_description: src.short_description,
      description: src.description, whatsapp_message: src.whatsapp_message,
      display_order: 0, // appended at the end of the catalogue
      is_active: false,
      stock_status: src.stock_status, preorder_wait: src.preorder_wait, stock_note: src.stock_note,
      ...(isOwner && {
        financing_plan_id: src.financing_plan_id, deposit_min_sen: src.deposit_min_sen,
        deposit_max_sen: src.deposit_max_sen, deposit_step_sen: src.deposit_step_sen,
        cash_price_sen: src.cash_price_sen, cash_discount_sen: src.cash_discount_sen,
        insurance_min_sen: src.insurance_min_sen, insurance_max_sen: src.insurance_max_sen,
      }),
    })
    .select("id")
    .single()
  if (error) return { ok: false, message: dbErrorMessage(error) }

  const specs = [...(src.motorcycle_specifications ?? [])].sort((a, b) => a.sort_order - b.sort_order)
  if (specs.length) await db.rpc("replace_specifications", { p_motorcycle_id: copy.id, p_specs: specs.map(({ label, value }) => ({ label, value })) })
  if (isOwner) {
    const { data: price } = await db.from("motorcycle_prices").select("selling_price_sen").eq("motorcycle_id", id).maybeSingle()
    if (price) await db.from("motorcycle_prices").insert({ motorcycle_id: copy.id, selling_price_sen: price.selling_price_sen })
  }
  redirect(`/admin/motor/${copy.id}?duplicated=1`)
}

/** Permanently delete (Owner only). Also removes its image files from storage. */
export async function deleteMotorcycle(id: string): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!Id.safeParse(id).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { data: images } = await db.from("motorcycle_images").select("storage_path").eq("motorcycle_id", id)
  const { error } = await db.from("motorcycles").delete().eq("id", id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  const paths = (images ?? []).map((i) => i.storage_path)
  if (paths.length) await db.storage.from("motorcycle-images").remove(paths)
  revalidatePublic()
  redirect("/admin/motor?deleted=1")
}
