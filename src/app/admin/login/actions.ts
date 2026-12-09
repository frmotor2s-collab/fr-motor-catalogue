"use server"

import { redirect } from "next/navigation"
import { z } from "zod"

import type { ActionState } from "@/lib/action-state"
import { LIMITS, rateLimit } from "@/lib/server/rate-limit"
import { createClient } from "@/lib/supabase/server"

const Login = z.object({
  email: z.email("Emel tidak sah.").max(320),
  password: z.string().min(1, "Kata laluan wajib diisi.").max(200),
})

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await rateLimit("login", LIMITS.login.limit, LIMITS.login.window))) {
    return { ok: false, message: "Terlalu banyak percubaan. Sila cuba semula selepas 15 minit." }
  }
  const parsed = Login.safeParse({ email: formData.get("email"), password: formData.get("password") })
  if (!parsed.success) return { ok: false, message: "Sila isi emel dan kata laluan yang sah." }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error || !data.user) return { ok: false, message: "Emel atau kata laluan salah." }

  const { data: profile } = await supabase.from("profiles").select("is_active").eq("id", data.user.id).maybeSingle()
  if (!profile?.is_active) {
    await supabase.auth.signOut()
    return { ok: false, message: "Akaun ini tidak mempunyai akses admin. Hubungi Owner." }
  }
  redirect("/admin")
}
