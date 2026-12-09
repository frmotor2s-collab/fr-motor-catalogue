import "server-only"

import { calculateQuote, type FinancingPlanConfig, type QuoteResult } from "@/lib/finance/engine"
import { createServiceClient } from "@/lib/supabase/service"

/**
 * The ONLY place where selling prices are read for the public website.
 * Uses the service-role client, computes on the server, and returns only
 * numbers that are safe to publish (monthly instalment). Never return the
 * price, rate, factor or breakdown from functions used by public pages.
 */

type PlanRow = {
  id: string
  method: "flat_rate" | "payment_factor"
  annual_rate_percent: number
  additional_fee_sen: number
  rounding_mode: "nearest" | "up" | "down"
  rounding_increment_sen: number
  is_active: boolean
  financing_durations: { months: number; payment_factor: number | null }[]
}

function toPlanConfig(plan: PlanRow): FinancingPlanConfig {
  return {
    method: plan.method,
    annualRatePercent: plan.annual_rate_percent,
    additionalFeeSen: plan.additional_fee_sen,
    roundingMode: plan.rounding_mode,
    roundingIncrementSen: plan.rounding_increment_sen,
    isActive: plan.is_active,
    durations: plan.financing_durations.map((d) => ({ months: d.months, paymentFactor: d.payment_factor })),
  }
}

const PLAN_SELECT =
  "id, method, annual_rate_percent, additional_fee_sen, rounding_mode, rounding_increment_sen, is_active, financing_durations(months, payment_factor)"

export type PublicQuoteResult =
  | { ok: true; monthlySen: number; months: number; depositSen: number }
  | { ok: false; error: Exclude<QuoteResult, { ok: true }>["error"] | "NOT_FOUND" }

/** Full server-side quote for one ACTIVE motorcycle. Returns public-safe fields only. */
export async function getPublicQuote(motorcycleId: string, depositSen: number, months: number): Promise<PublicQuoteResult> {
  const db = createServiceClient()
  const { data: moto } = await db
    .from("motorcycles")
    .select("id, is_active, financing_plan_id, deposit_min_sen, deposit_max_sen, deposit_step_sen, motorcycle_prices(selling_price_sen)")
    .eq("id", motorcycleId)
    .eq("is_active", true)
    .maybeSingle()
  if (!moto) return { ok: false, error: "NOT_FOUND" }

  const price = (moto.motorcycle_prices as { selling_price_sen: number } | null)?.selling_price_sen
  if (!moto.financing_plan_id || !price) return { ok: false, error: "PLAN_UNAVAILABLE" }

  const { data: plan } = await db.from("financing_plans").select(PLAN_SELECT).eq("id", moto.financing_plan_id).maybeSingle()
  if (!plan) return { ok: false, error: "PLAN_UNAVAILABLE" }

  const result = calculateQuote({
    sellingPriceSen: price,
    depositSen,
    months,
    plan: toPlanConfig(plan as unknown as PlanRow),
    deposit: { minSen: moto.deposit_min_sen, maxSen: moto.deposit_max_sen, stepSen: moto.deposit_step_sen },
  })
  if (!result.ok) {
    // Never reveal that the deposit hit the (secret) price.
    return { ok: false, error: result.error === "DEPOSIT_NOT_BELOW_PRICE" ? "DEPOSIT_ABOVE_MAX" : result.error }
  }
  return { ok: true, monthlySen: result.quote.monthlySen, months, depositSen }
}

export type StartingQuote = { monthlySen: number; months: number; depositSen: number }

/**
 * "From RMxx/month" figure for catalogue cards: minimum deposit, longest
 * duration. Computed on the server; only the resulting numbers reach HTML.
 */
export async function getStartingQuotes(
  motorcycles: { id: string; financing_plan_id: string | null; deposit_min_sen: number; deposit_max_sen: number; deposit_step_sen: number }[]
): Promise<Map<string, StartingQuote>> {
  const out = new Map<string, StartingQuote>()
  const withPlan = motorcycles.filter((m) => m.financing_plan_id)
  if (withPlan.length === 0) return out

  const db = createServiceClient()
  const planIds = [...new Set(withPlan.map((m) => m.financing_plan_id!))]
  const [{ data: prices }, { data: plans }] = await Promise.all([
    db.from("motorcycle_prices").select("motorcycle_id, selling_price_sen").in("motorcycle_id", withPlan.map((m) => m.id)),
    db.from("financing_plans").select(PLAN_SELECT).in("id", planIds),
  ])
  const priceById = new Map((prices ?? []).map((p) => [p.motorcycle_id, p.selling_price_sen]))
  const planById = new Map(((plans ?? []) as unknown as PlanRow[]).map((p) => [p.id, toPlanConfig(p)]))

  for (const m of withPlan) {
    const price = priceById.get(m.id)
    const plan = planById.get(m.financing_plan_id!)
    if (!price || !plan || plan.durations.length === 0) continue
    const months = Math.max(...plan.durations.map((d) => d.months))
    const r = calculateQuote({
      sellingPriceSen: price,
      depositSen: m.deposit_min_sen,
      months,
      plan,
      deposit: { minSen: m.deposit_min_sen, maxSen: m.deposit_max_sen, stepSen: m.deposit_step_sen },
    })
    if (r.ok) out.set(m.id, { monthlySen: r.quote.monthlySen, months, depositSen: m.deposit_min_sen })
  }
  return out
}
