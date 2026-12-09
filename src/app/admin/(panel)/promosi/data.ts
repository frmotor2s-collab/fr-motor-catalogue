import "server-only"

import type { createClient } from "@/lib/supabase/server"

export async function motorcycleOptions(db: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await db.from("motorcycles").select("id, brand, model, is_active").order("brand").order("model")
  return (data ?? []).map((m) => ({ id: m.id, name: `${m.brand} ${m.model}`, active: m.is_active }))
}
