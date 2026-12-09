import "server-only"

import { createHash } from "node:crypto"
import { headers } from "next/headers"

import { createServiceClient } from "@/lib/supabase/service"

/** Best-effort client IP (Vercel sets x-real-ip / x-forwarded-for). */
export async function getClientIp(): Promise<string> {
  const h = await headers()
  return (
    h.get("x-real-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  )
}

/** Salted hash so raw IP addresses are never stored. */
export function hashKey(value: string): string {
  const salt = process.env.RATE_LIMIT_SALT || process.env.SUPABASE_SECRET_KEY || "fr-motor"
  return createHash("sha256").update(`${salt}:${value}`).digest("base64url").slice(0, 32)
}

/**
 * Fixed-window rate limit stored in Postgres. Returns true when the request is
 * allowed. FAILS CLOSED: if the limiter cannot be reached the request is refused.
 */
export async function rateLimit(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const ip = await getClientIp()
  try {
    const { data, error } = await createServiceClient().rpc("check_rate_limit", {
      p_key: `${bucket}:${hashKey(ip)}`,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    })
    if (error) {
      console.error("rate limit error", error.message)
      return false
    }
    return data === true
  } catch (e) {
    console.error("rate limit failure", e)
    return false
  }
}

export const LIMITS = {
  // Calculator: interactive use is ~1 request per slider stop (debounced).
  quoteMinute: { limit: 40, window: 60 },
  quoteHour: { limit: 300, window: 3600 },
  events: { limit: 30, window: 60 },
  login: { limit: 10, window: 900 },
} as const
