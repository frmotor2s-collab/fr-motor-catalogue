import "server-only"

import { redirect } from "next/navigation"
import { cache } from "react"

import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/types/database"

export type AdminRole = Database["public"]["Enums"]["admin_role"]
export type AdminProfile = Database["public"]["Tables"]["profiles"]["Row"]

/** The signed-in admin's profile, or null (loaded once per request). */
export const getCurrentAdmin = cache(async (): Promise<AdminProfile | null> => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return null
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle()
  return profile && profile.is_active ? profile : null
})

/** Use at the top of every admin page and server action. */
export async function requireAdmin(): Promise<AdminProfile> {
  const admin = await getCurrentAdmin()
  if (!admin) redirect("/admin/login?error=no_access")
  return admin
}

/** Pricing, financing, imports, settings and users: Owner only. */
export async function requireOwner(): Promise<AdminProfile> {
  const admin = await requireAdmin()
  if (admin.role !== "owner") redirect("/admin?error=owner_only")
  return admin
}

/** For server actions: returns an error message instead of redirecting. */
export async function checkAdmin(role: "any" | "owner" = "any"): Promise<AdminProfile | string> {
  const admin = await getCurrentAdmin()
  if (!admin) return "Sesi tamat. Sila log masuk semula."
  if (role === "owner" && admin.role !== "owner") return "Hanya Owner boleh melakukan tindakan ini."
  return admin
}
