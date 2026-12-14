import { NextResponse } from "next/server"
import { z } from "zod"

import { QUOTE_ERROR_MESSAGES } from "@/lib/finance/engine"
import { LIMITS, rateLimit } from "@/lib/server/rate-limit"
import { getPublicQuote } from "@/lib/server/quote"

export const dynamic = "force-dynamic"

const Body = z.object({
  motorcycleId: z.uuid(),
  // Deposit in sen (integer). The client converts RM → sen.
  depositSen: z.number().int().min(0).max(1_000_000_000),
  months: z.number().int().min(1).max(120),
})

const noStore = { "Cache-Control": "no-store" }

function fail(status: number, error: string, message: string) {
  return NextResponse.json({ ok: false, error, message }, { status, headers: noStore })
}

/**
 * POST /api/quote → { ok: true, plans: [{ planId, name, monthlySen, featured, cheapest }], defaultPlanId }.
 * One monthly instalment per active plan is the ONLY figure returned.
 * Price, rate, factor, fee, financed amount and totals never leave the server.
 */
export async function POST(request: Request) {
  const [minuteOk, hourOk] = await Promise.all([
    rateLimit("quote:m", LIMITS.quoteMinute.limit, LIMITS.quoteMinute.window),
    rateLimit("quote:h", LIMITS.quoteHour.limit, LIMITS.quoteHour.window),
  ])
  if (!minuteOk || !hourOk) {
    return fail(429, "RATE_LIMITED", "Terlalu banyak permintaan. Sila cuba sebentar lagi.")
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0)
  if (contentLength > 2000) return fail(413, "TOO_LARGE", "Permintaan tidak sah.")

  let json: unknown
  try {
    // Also enforce the size limit on the actual body (it may be sent without content-length).
    const text = await request.text()
    if (text.length > 2000) return fail(413, "TOO_LARGE", "Permintaan tidak sah.")
    json = JSON.parse(text)
  } catch {
    return fail(400, "INVALID_REQUEST", "Permintaan tidak sah.")
  }
  const parsed = Body.safeParse(json)
  if (!parsed.success) return fail(400, "INVALID_REQUEST", "Permintaan tidak sah.")

  const { motorcycleId, depositSen, months } = parsed.data
  const result = await getPublicQuote(motorcycleId, depositSen, months)
  if (!result.ok) {
    if (result.error === "NOT_FOUND") return fail(404, "NOT_FOUND", "Motosikal tidak dijumpai.")
    return fail(422, result.error, QUOTE_ERROR_MESSAGES[result.error])
  }
  return NextResponse.json(
    {
      ok: true,
      months: result.months,
      depositSen: result.depositSen,
      defaultPlanId: result.defaultPlanId,
      plans: result.plans.map((p) => ({ planId: p.planId, name: p.name, pkg: p.pkg, provider: p.provider, monthlySen: p.monthlySen, featured: p.featured, cheapest: p.cheapest })),
    },
    { headers: noStore }
  )
}
