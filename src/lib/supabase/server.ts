import "server-only"

import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/env"
import type { Database } from "@/types/database"

/**
 * Client acting as the signed-in admin (cookie session). RLS always applies,
 * so Staff cannot read prices even through this client. One per request.
 */
export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient<Database>(getSupabaseUrl(), getSupabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Server Components cannot set cookies; the proxy refreshes the session.
        }
      },
    },
  })
}
