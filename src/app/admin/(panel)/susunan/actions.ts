"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { revalidatePublic } from "@/lib/server/revalidate"
import { createClient } from "@/lib/supabase/server"

const Ids = z.array(z.uuid()).max(2000)

/** Saves the catalogue order atomically (Staff and Owner). */
export async function saveCatalogueOrder(ids: string[]): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = Ids.safeParse(ids)
  if (!parsed.success || new Set(parsed.data).size !== parsed.data.length) return { ok: false, message: "Senarai susunan tidak sah." }

  const db = await createClient()
  const { error } = await db.rpc("reorder_motorcycles", { p_ids: parsed.data })
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath("/admin/susunan")
  revalidatePath("/admin/motor")
  return { ok: true, message: "Susunan disimpan. Katalog pelanggan dikemas kini." }
}
