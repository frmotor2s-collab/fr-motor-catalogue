import { NextResponse } from "next/server"
import { z } from "zod"

import { LIMITS, rateLimit } from "@/lib/server/rate-limit"
import { createServiceClient } from "@/lib/supabase/service"

export const dynamic = "force-dynamic"

const Body = z.object({
  type: z.literal("whatsapp_click"),
  source: z.enum(["header", "hero", "floating", "card", "detail", "calculator", "promotion", "contact", "other"]),
  motorcycleId: z.uuid().nullish(),
  months: z.number().int().min(1).max(120).nullish(),
})

/** Records a WhatsApp click (no personal data). Always answers 204 to the browser. */
export async function POST(request: Request) {
  const done = new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } })
  if (Number(request.headers.get("content-length") ?? 0) > 1000) return done
  if (!(await rateLimit("events", LIMITS.events.limit, LIMITS.events.window))) return done

  let json: unknown
  try {
    json = JSON.parse(await request.text())
  } catch {
    return done
  }
  const parsed = Body.safeParse(json)
  if (!parsed.success) return done

  const db = createServiceClient()
  let motorcycleId = parsed.data.motorcycleId ?? null
  if (motorcycleId) {
    const { data } = await db.from("motorcycles").select("id").eq("id", motorcycleId).eq("is_active", true).maybeSingle()
    if (!data) motorcycleId = null
  }
  await db.from("enquiry_events").insert({
    event_type: "whatsapp_click",
    source: parsed.data.source,
    motorcycle_id: motorcycleId,
    months: parsed.data.months ?? null,
  })
  return done
}
