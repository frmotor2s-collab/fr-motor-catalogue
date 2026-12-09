"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { createServiceClient } from "@/lib/supabase/service"
import { fieldErrors } from "@/lib/validation/motorcycle"

const NewAdmin = z.object({
  email: z.email("Emel tidak sah.").max(320),
  full_name: z.string().trim().min(1, "Nama wajib diisi.").max(120),
  role: z.enum(["owner", "staff"]),
  password: z.string().min(10, "Minimum 10 aksara.").max(200).regex(/[a-zA-Z]/, "Perlu huruf.").regex(/\d/, "Perlu nombor."),
})

/** Owner creates an admin account (email + temporary password). */
export async function createAdminUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = NewAdmin.safeParse({ email: fd.get("email"), full_name: fd.get("full_name"), role: fd.get("role"), password: fd.get("password") })
  if (!parsed.success) return { ok: false, message: "Sila semak medan yang bertanda.", fieldErrors: fieldErrors(parsed.error) }

  const svc = createServiceClient()
  const { data, error } = await svc.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.full_name },
  })
  if (error || !data.user) {
    return { ok: false, message: error?.message?.toLowerCase().includes("already") ? "Emel ini sudah didaftarkan." : "Gagal mencipta akaun." }
  }
  const { error: pErr } = await svc.from("profiles").insert({
    id: data.user.id, email: parsed.data.email, full_name: parsed.data.full_name, role: parsed.data.role,
  })
  if (pErr) {
    await svc.auth.admin.deleteUser(data.user.id)
    return { ok: false, message: dbErrorMessage(pErr) }
  }
  // Audit trail for user creation (service role has no auth.uid(); record the actor explicitly).
  await svc.from("audit_logs").insert({
    actor_id: admin.id, actor_email: admin.email, action: "CREATE_ADMIN", table_name: "profiles",
    record_id: data.user.id, new_data: { email: parsed.data.email, role: parsed.data.role },
  })
  revalidatePath("/admin/pengguna")
  return { ok: true, message: `Akaun ${parsed.data.email} dicipta. Berikan kata laluan sementara secara selamat dan minta mereka menukarnya.` }
}

export async function updateAdminUser(id: string, changes: { role?: "owner" | "staff"; is_active?: boolean }): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = z.object({ id: z.uuid(), role: z.enum(["owner", "staff"]).optional(), is_active: z.boolean().optional() }).safeParse({ id, ...changes })
  if (!parsed.success) return { ok: false, message: "Data tidak sah." }
  const { id: _id, ...update } = parsed.data
  const db = await createClient()
  const { error } = await db.from("profiles").update(update).eq("id", _id)
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePath("/admin/pengguna")
  return { ok: true, message: "Dikemas kini." }
}

/** Owner sets a new temporary password for ANOTHER admin (e.g. a forgotten password). */
export async function resetAdminPassword(id: string, password: string): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = z.object({ id: z.uuid(), password: NewAdmin.shape.password }).safeParse({ id, password })
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak sah." }
  if (parsed.data.id === admin.id) return { ok: false, message: "Tukar kata laluan anda sendiri di menu Akaun Saya." }

  const svc = createServiceClient()
  // Only accounts that are admin profiles may be changed here.
  const { data: target } = await svc.from("profiles").select("id, email").eq("id", parsed.data.id).maybeSingle()
  if (!target) return { ok: false, message: "Pengguna tidak dijumpai." }
  const { error } = await svc.auth.admin.updateUserById(target.id, { password: parsed.data.password })
  if (error) return { ok: false, message: "Gagal menetapkan kata laluan." }
  await svc.from("audit_logs").insert({
    actor_id: admin.id, actor_email: admin.email, action: "RESET_PASSWORD", table_name: "profiles",
    record_id: target.id, new_data: { email: target.email },
  })
  return { ok: true, message: `Kata laluan baharu ditetapkan untuk ${target.email}. Berikan secara selamat dan minta mereka menukarnya.` }
}
