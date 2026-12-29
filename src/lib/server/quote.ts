import "server-only"

import { quoteAllPlans, unionMonths, type ActivePlan, type PlanQuotes } from "@/lib/finance/compare-plans"
import type { FinancingPlanConfig, QuoteResult } from "@/lib/finance/engine"
import { isPackage, isProvider, optionLabel, planExtraSen, type PackageCode, type PriceRules, type ProviderGroup } from "@/lib/finance/plan-pricing"
import { createServiceClient } from "@/lib/supabase/service"

/**
 * The ONLY place where selling prices are read for the public website.
 * Uses the service-role client, computes on the server, and returns only
 * numbers that are safe to publish (monthly instalment). Never return the
 * price, rate, factor or breakdown from functions used by public pages.
 */

type PlanRow = {
  id: string
  name: string
  is_featured: boolean
  method: "flat_rate" | "payment_factor"
  annual_rate_percent: number
  additional_fee_sen: number
  rounding_mode: "nearest" | "up" | "down"
  rounding_increment_sen: number
  is_active: boolean
  provider_group: string | null
  gift_package: string | null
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
  "id, name, is_featured, method, annual_rate_percent, additional_fee_sen, rounding_mode, rounding_increment_sen, is_active, provider_group, gift_package, financing_durations(months, payment_factor)"

export async function loadPriceRules(db: ReturnType<typeof createServiceClient>): Promise<PriceRules> {
  const { data } = await db.from("financing_price_rules").select("plan_b_extra_sen, plan_c_extra_sen, other_extra_sen").maybeSingle()
  return {
    planBExtraSen: data?.plan_b_extra_sen ?? 0,
    planCExtraSen: data?.plan_c_extra_sen ?? 0,
    otherExtraSen: data?.other_extra_sen ?? 0,
  }
}

/**
 * Every ACTIVE plan that is matched to a gift package and provider and offers
 * at least one duration. Server-only (rates and price extras stay here).
 */
async function loadActivePlans(db: ReturnType<typeof createServiceClient>): Promise<ActivePlan[]> {
  const [{ data }, rules] = await Promise.all([
    db.from("financing_plans").select(PLAN_SELECT).eq("is_active", true).order("name"),
    loadPriceRules(db),
  ])
  const out: ActivePlan[] = []
  for (const p of (data ?? []) as unknown as PlanRow[]) {
    if (p.financing_durations.length === 0 || !isPackage(p.gift_package) || !isProvider(p.provider_group)) continue
    out.push({
      id: p.id,
      // customers always see the standard name, whatever the internal plan name is
      name: optionLabel(p.gift_package, p.provider_group),
      featured: p.is_featured,
      config: toPlanConfig(p),
      pkg: p.gift_package,
      provider: p.provider_group,
      extraSen: planExtraSen(rules, p.gift_package, p.provider_group),
    })
  }
  return out
}

export type { PlanOption, PlanQuotes } from "@/lib/finance/compare-plans"

export type PublicQuoteResult =
  | ({ ok: true } & PlanQuotes)
  | { ok: false; error: Exclude<QuoteResult, { ok: true }>["error"] | "NOT_FOUND" }

/** Server-side quotes for one ACTIVE motorcycle across all active plans. Public-safe fields only. */
export async function getPublicQuote(motorcycleId: string, depositSen: number, months: number): Promise<PublicQuoteResult> {
  const db = createServiceClient()
  const [{ data: moto }, plans] = await Promise.all([
    db
      .from("motorcycles")
      .select("id, is_active, deposit_min_sen, deposit_max_sen, deposit_step_sen, motorcycle_prices(selling_price_sen)")
      .eq("id", motorcycleId)
      .eq("is_active", true)
      .maybeSingle(),
    loadActivePlans(db),
  ])
  if (!moto) return { ok: false, error: "NOT_FOUND" }

  const price = (moto.motorcycle_prices as { selling_price_sen: number } | null)?.selling_price_sen
  if (!price || plans.length === 0) return { ok: false, error: "PLAN_UNAVAILABLE" }

  const r = quoteAllPlans(plans, price, depositSen, months, {
    minSen: moto.deposit_min_sen,
    maxSen: moto.deposit_max_sen,
    stepSen: moto.deposit_step_sen,
  })
  if (!r.ok) {
    // Never reveal that the deposit hit the (secret) price.
    return { ok: false, error: r.error === "DEPOSIT_NOT_BELOW_PRICE" ? "DEPOSIT_ABOVE_MAX" : r.error }
  }
  return { ok: true, ...r.value }
}

/**
 * Every active option at every duration for one motorcycle and deposit, for
 * the admin quotation poster. Same public-safe figures as the calculator.
 */
export async function getPosterQuotes(motorcycleId: string, depositSen: number): Promise<
  { ok: true; quotes: { pkg: PackageCode; provider: ProviderGroup; months: number; monthlySen: number }[] } | { ok: false; error: Extract<PublicQuoteResult, { ok: false }>["error"] }
> {
  const db = createServiceClient()
  const [{ data: moto }, plans] = await Promise.all([
    db
      .from("motorcycles")
      .select("deposit_min_sen, deposit_max_sen, deposit_step_sen, motorcycle_prices(selling_price_sen)")
      .eq("id", motorcycleId)
      .eq("is_active", true)
      .maybeSingle(),
    loadActivePlans(db),
  ])
  if (!moto) return { ok: false, error: "NOT_FOUND" }
  const price = (moto.motorcycle_prices as { selling_price_sen: number } | null)?.selling_price_sen
  if (!price || plans.length === 0) return { ok: false, error: "PLAN_UNAVAILABLE" }

  const deposit = { minSen: moto.deposit_min_sen, maxSen: moto.deposit_max_sen, stepSen: moto.deposit_step_sen }
  const quotes: { pkg: PackageCode; provider: ProviderGroup; months: number; monthlySen: number }[] = []
  let firstError: Exclude<QuoteResult, { ok: true }>["error"] | null = null
  for (const months of unionMonths(plans)) {
    const r = quoteAllPlans(plans, price, depositSen, months, deposit)
    if (r.ok) quotes.push(...r.value.plans.map((p) => ({ pkg: p.pkg, provider: p.provider, months, monthlySen: p.monthlySen })))
    else firstError ??= r.error
  }
  if (quotes.length === 0) {
    const error = firstError ?? "PLAN_UNAVAILABLE"
    return { ok: false, error: error === "DEPOSIT_NOT_BELOW_PRICE" ? "DEPOSIT_ABOVE_MAX" : error }
  }
  return { ok: true, quotes }
}

export type StartingQuote = { monthlySen: number; months: number; depositSen: number }

export type MotoForQuote = { id: string; deposit_min_sen: number; deposit_max_sen: number; deposit_step_sen: number }

/**
 * Starting figures for catalogue cards and the calculator: minimum deposit,
 * longest duration offered by any active plan, and the quotes of every plan
 * at that point. Computed on the server; only the resulting numbers reach HTML.
 */
export async function getStartingQuotes(
  motorcycles: MotoForQuote[]
): Promise<{ durations: number[]; quotes: Map<string, StartingQuote & { plans: PlanQuotes }> }> {
  const out = new Map<string, StartingQuote & { plans: PlanQuotes }>()
  if (motorcycles.length === 0) return { durations: [], quotes: out }

  const db = createServiceClient()
  const [{ data: prices }, plans] = await Promise.all([
    db.from("motorcycle_prices").select("motorcycle_id, selling_price_sen").in("motorcycle_id", motorcycles.map((m) => m.id)),
    loadActivePlans(db),
  ])
  const durations = unionMonths(plans)
  if (durations.length === 0) return { durations, quotes: out }
  const priceById = new Map((prices ?? []).map((p) => [p.motorcycle_id, p.selling_price_sen]))

  for (const m of motorcycles) {
    const price = priceById.get(m.id)
    if (!price) continue
    const deposit = { minSen: m.deposit_min_sen, maxSen: m.deposit_max_sen, stepSen: m.deposit_step_sen }
    // Longest duration that at least one plan can quote for this motorcycle.
    for (const months of [...durations].reverse()) {
      const r = quoteAllPlans(plans, price, m.deposit_min_sen, months, deposit)
      if (!r.ok) continue
      const cheapest = Math.min(...r.value.plans.map((p) => p.monthlySen))
      out.set(m.id, { monthlySen: cheapest, months, depositSen: m.deposit_min_sen, plans: r.value })
      break
    }
  }
  return { durations, quotes: out }
}
