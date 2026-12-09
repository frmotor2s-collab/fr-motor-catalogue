import "server-only"

import { createClient as createSupabaseClient } from "@supabase/supabase-js"

import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/env"
import type { Database } from "@/types/database"

/**
 * Anonymous, cookie-less client for PUBLIC pages. It has exactly the rights of a
 * website visitor (role `anon`): column-level grants + RLS mean it physically
 * cannot read selling prices, even if a query asked for them.
 */
export function createPublicClient() {
  return createSupabaseClient<Database>(getSupabaseUrl(), getSupabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
