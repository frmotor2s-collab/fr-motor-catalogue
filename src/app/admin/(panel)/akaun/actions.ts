"use server"

import { z } from "zod"

import type { ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

export async function changePassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = z
    .object({ password: z.string().min(10).max(200).regex(/[a-zA-Z]/).regex(/\d/), confirm: z.string() })
    .refine((v) => v.password === v.confirm)
    .safeParse({ password: fd.get("password"), confirm: fd.get("confirm") })
  if (!parsed.success) return { ok: false, message: "Kata laluan minimum 10 aksara dengan huruf dan nombor, dan kedua-dua medan mesti sama." }
  const { error } = await (await createClient()).auth.updateUser({ password: parsed.data.password })
  if (error) return { ok: false, message: "Gagal menukar kata laluan. Sila log masuk semula dan cuba lagi." }
  return { ok: true, message: "Kata laluan ditukar." }
}

export async function changeName(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const name = z.string().trim().min(1).max(120).safeParse(fd.get("full_name"))
  if (!name.success) return { ok: false, message: "Nama tidak sah." }
  const { error } = await (await createClient()).from("profiles").update({ full_name: name.data }).eq("id", admin.id)
  return error ? { ok: false, message: "Gagal menyimpan." } : { ok: true, message: "Nama disimpan." }
}
