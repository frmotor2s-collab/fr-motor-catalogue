import { calculateQuote, type FinancingPlanConfig, type QuoteResult } from "./engine"
import type { PackageCode, ProviderGroup } from "./plan-pricing"

/**
 * Compares every active financing plan for one motorcycle. Pure (no I/O) so
 * it can be unit-tested; called only on the server, because the plan configs
 * hold confidential rates. Only `PlanQuotes` (names + monthly) reach the browser.
 */

export type ActivePlan = {
  id: string
  name: string
  featured: boolean
  config: FinancingPlanConfig
  pkg: PackageCode
  provider: ProviderGroup
  /** Added to the motorcycle's selling price for this option (confidential). */
  extraSen: number
}

/** All durations offered by at least one active plan, ascending. */
export function unionMonths(plans: ActivePlan[]): number[] {
  return [...new Set(plans.flatMap((p) => p.config.durations.map((d) => d.months)))].sort((a, b) => a - b)
}

/** One plan's figure for the customer: its public name and the monthly instalment only. */
export type PlanOption = { planId: string; name: string; pkg: PackageCode; provider: ProviderGroup; monthlySen: number; featured: boolean; cheapest: boolean }

export type PlanQuotes = { months: number; depositSen: number; plans: PlanOption[]; defaultPlanId: string }

type DepositRule = { minSen: number; maxSen: number; stepSen: number }

/**
 * Quote every plan that offers `months`. Order: featured first, then the
 * lowest monthly instalment. Default = featured plan if it offers this
 * duration, otherwise the cheapest.
 */
export function quoteAllPlans(
  plans: ActivePlan[],
  priceSen: number,
  depositSen: number,
  months: number,
  deposit: DepositRule
): { ok: true; value: PlanQuotes } | { ok: false; error: Exclude<QuoteResult, { ok: true }>["error"] } {
  const offered = plans.filter((p) => p.config.durations.some((d) => d.months === months))
  if (offered.length === 0) return { ok: false, error: "INVALID_DURATION" }

  const options: Omit<PlanOption, "cheapest">[] = []
  let firstError: Exclude<QuoteResult, { ok: true }>["error"] | null = null
  for (const p of offered) {
    const r = calculateQuote({ sellingPriceSen: priceSen + p.extraSen, depositSen, months, plan: p.config, deposit })
    if (r.ok) options.push({ planId: p.id, name: p.name, pkg: p.pkg, provider: p.provider, monthlySen: r.quote.monthlySen, featured: p.featured })
    else firstError ??= r.error
  }
  if (options.length === 0) return { ok: false, error: firstError ?? "PLAN_UNAVAILABLE" }

  const lowest = Math.min(...options.map((o) => o.monthlySen))
  const withCheapest = options.map((o) => ({ ...o, cheapest: o.monthlySen === lowest }))
  withCheapest.sort((a, b) => Number(b.featured) - Number(a.featured) || a.monthlySen - b.monthlySen || a.name.localeCompare(b.name))
  const def = withCheapest.find((o) => o.featured) ?? withCheapest.find((o) => o.cheapest)!
  return { ok: true, value: { months, depositSen, plans: withCheapest, defaultPlanId: def.planId } }
}

