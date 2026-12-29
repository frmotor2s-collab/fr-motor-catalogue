"use server"

import { z } from "zod"

import { checkAdmin } from "@/lib/auth"
import { QUOTE_ERROR_MESSAGES } from "@/lib/finance/engine"
import type { PosterQuote } from "@/lib/poster/content"
import { getPosterQuotes } from "@/lib/server/quote"

const Input = z.object({ motorcycleId: z.uuid(), depositSen: z.number().int().min(0).max(1_000_000_000) })

/** Any admin. Returns monthly instalments only: never the price, rate or loan amount. */
export async function loadPosterQuotes(motorcycleId: string, depositSen: number): Promise<{ ok: true; quotes: PosterQuote[] } | { ok: false; message: string }> {
  const admin = await checkAdmin()
  if (typeof admin === "string") return { ok: false, message: admin }
  const parsed = Input.safeParse({ motorcycleId, depositSen })
  if (!parsed.success) return { ok: false, message: "Permintaan tidak sah." }
  const r = await getPosterQuotes(parsed.data.motorcycleId, parsed.data.depositSen)
  if (r.ok) return r
  return { ok: false, message: r.error === "NOT_FOUND" ? "Motosikal tidak dijumpai atau tidak aktif." : QUOTE_ERROR_MESSAGES[r.error] }
}
