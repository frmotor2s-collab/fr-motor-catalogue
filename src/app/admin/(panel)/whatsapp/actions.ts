"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { revalidatePublic } from "@/lib/server/revalidate"
import { createClient } from "@/lib/supabase/server"
import { fieldErrors } from "@/lib/validation/motorcycle"
import { normalizeLocalNumber } from "@/lib/whatsapp"

const Schema = z.object({
  country_code: z.string().regex(/^\d{1,4}$/, "Kod negara: 1–4 digit (Malaysia = 60)."),
  phone_number: z.string().regex(/^(\d{6,15})?$/, "Nombor tidak sah (6–15 digit)."),
  default_message: z.string().trim().max(1000),
  motorcycle_message: z.string().trim().min(1, "Wajib diisi.").max(1000),
  cta_label: z.string().trim().min(1, "Wajib diisi.").max(40),
  enquiry_cta_label: z.string().trim().min(1, "Wajib diisi.").max(40),
  show_floating_button: z.boolean(),
  reminder_days: z.coerce.number().int("Nombor bulat sahaja.").min(1, "Antara 1 hingga 90 hari.").max(90, "Antara 1 hingga 90 hari."),
  reminder_message: z.string().trim().min(1, "Wajib diisi.").max(1000),
})

export async function saveWhatsApp(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = Schema.safeParse({
    country_code: String(fd.get("country_code") ?? "").replace(/\D/g, ""),
    phone_number: normalizeLocalNumber(String(fd.get("phone_number") ?? "")),
    default_message: String(fd.get("default_message") ?? "").replace(/\r\n/g, "\n"),
    motorcycle_message: String(fd.get("motorcycle_message") ?? "").replace(/\r\n/g, "\n"),
    cta_label: fd.get("cta_label") ?? "",
    enquiry_cta_label: fd.get("enquiry_cta_label") ?? "",
    show_floating_button: fd.get("show_floating_button") === "1",
    reminder_days: fd.get("reminder_days") ?? "",
    reminder_message: String(fd.get("reminder_message") ?? "").replace(/\r\n/g, "\n"),
  })
  if (!parsed.success) return { ok: false, message: "Sila semak medan yang bertanda.", fieldErrors: fieldErrors(parsed.error) }
  const db = await createClient()
  const { error } = await db.from("whatsapp_settings").update(parsed.data).eq("id", true)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath("/admin", "layout")
  return { ok: true, message: parsed.data.phone_number ? "Tetapan WhatsApp disimpan." : "Disimpan. Nombor kosong: butang WhatsApp disembunyikan di laman awam." }
}
