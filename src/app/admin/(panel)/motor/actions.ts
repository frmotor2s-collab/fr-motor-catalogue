"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { revalidatePublic } from "@/lib/server/revalidate"
import { createClient } from "@/lib/supabase/server"
import { fieldErrors, motorcycleContentSchema, motorcyclePricingSchema } from "@/lib/validation/motorcycle"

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
    display_order: fd.get("display_order"),
    is_active: fd.get("is_active") === "1",
  })
}

/** Create (no id) or update a motorcycle's CONTENT. Staff and Owner. */
export async function saveMotorcycleContent(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }

  const parsed = contentFromForm(fd)
  if (!parsed.success) return { ok: false, message: "Sila semak medan yang bertanda.", fieldErrors: fieldErrors(parsed.error) }

  const db = await createClient()
  const idRaw = fd.get("id")
  if (idRaw) {
    const id = Id.safeParse(idRaw)
    if (!id.success) return { ok: false, message: "ID tidak sah." }
    const { error } = await db.from("motorcycles").update(parsed.data).eq("id", id.data)
    if (error) return { ok: false, message: dbErrorMessage(error) }
    revalidatePublic()
    revalidatePath(`/admin/motor/${id.data}`)
    return { ok: true, message: "Maklumat motosikal disimpan." }
  }

  // New motorcycles start inactive until they have been reviewed, unless ticked.
  const { data, error } = await db.from("motorcycles").insert(parsed.data).select("id").single()
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  redirect(`/admin/motor/${data.id}?created=1`)
}

/** Selling price, deposit rules and financing plan. OWNER ONLY. */
export async function saveMotorcyclePricing(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const id = Id.safeParse(fd.get("id"))
  if (!id.success) return { ok: false, message: "ID tidak sah." }

  const parsed = motorcyclePricingSchema.safeParse({
    selling_price: fd.get("selling_price"),
    deposit_min: fd.get("deposit_min"),
    deposit_max: fd.get("deposit_max"),
    deposit_step: fd.get("deposit_step"),
    financing_plan_id: fd.get("financing_plan_id"),
    cash_price: fd.get("cash_price"),
    cash_discount: fd.get("cash_discount"),
    insurance_min: fd.get("insurance_min"),
    insurance_max: fd.get("insurance_max"),
  })
  if (!parsed.success) return { ok: false, message: "Sila semak medan yang bertanda.", fieldErrors: fieldErrors(parsed.error) }

  const p = parsed.data
  const db = await createClient()
  const { error } = await db.rpc("save_motorcycle_pricing", {
    p_motorcycle_id: id.data,
    p_selling_price_sen: p.selling_price_sen,
    p_deposit_min_sen: p.deposit_min_sen,
    p_deposit_max_sen: p.deposit_max_sen,
    p_deposit_step_sen: p.deposit_step_sen,
    p_financing_plan_id: p.financing_plan_id as string,
    p_cash_price_sen: p.cash_price_sen as number,
    p_cash_discount_sen: p.cash_discount_sen,
    p_insurance_min_sen: p.insurance_min_sen as number,
    p_insurance_max_sen: p.insurance_max_sen as number,
  })
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath(`/admin/motor/${id.data}`)
  return { ok: true, message: "Harga dan pembiayaan disimpan." }
}

const Specs = z
  .array(z.object({ label: z.string().trim().min(1).max(80), value: z.string().trim().min(1).max(300) }))
  .max(60)

export async function saveSpecifications(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const id = Id.safeParse(fd.get("id"))
  if (!id.success) return { ok: false, message: "ID tidak sah." }

  const labels = fd.getAll("spec_label").map(String)
  const values = fd.getAll("spec_value").map(String)
  const rows = labels
    .map((label, i) => ({ label: label.trim(), value: (values[i] ?? "").trim() }))
    .filter((r) => r.label || r.value)
  if (rows.some((r) => !r.label || !r.value)) return { ok: false, message: "Setiap baris spesifikasi perlu label dan nilai." }
  const parsed = Specs.safeParse(rows)
  if (!parsed.success) return { ok: false, message: "Label maksimum 80 aksara, nilai maksimum 300 aksara, maksimum 60 baris." }

  const db = await createClient()
  const { error } = await db.rpc("replace_specifications", { p_motorcycle_id: id.data, p_specs: parsed.data })
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath(`/admin/motor/${id.data}`)
  return { ok: true, message: "Spesifikasi disimpan." }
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
      description: src.description, whatsapp_message: src.whatsapp_message, display_order: src.display_order,
      is_active: false,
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
