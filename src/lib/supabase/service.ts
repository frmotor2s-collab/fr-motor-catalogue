import "server-only"

import { createClient } from "@supabase/supabase-js"

import { getSupabaseUrl } from "@/lib/env"
import type { Database } from "@/types/database"

/**
 * SERVICE-ROLE client. Bypasses Row Level Security.
 * Allowed uses ONLY:
 *   - src/lib/server/quote.ts      (reads prices to compute instalments)
 *   - src/lib/server/rate-limit.ts (rate limit counter)
 *   - src/app/api/events           (insert click events)
 *   - admin user management, AFTER requireOwner()
 * Never return its raw query results to the browser.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set (server only).")
  return createClient<Database>(getSupabaseUrl(), key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
