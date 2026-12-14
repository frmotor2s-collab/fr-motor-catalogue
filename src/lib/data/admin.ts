import "server-only"

import type { FinancingPlanConfig } from "@/lib/finance/engine"
import { isPackage, isProvider, optionLabel, planExtraSen, type PackageCode, type ProviderGroup } from "@/lib/finance/plan-pricing"
import type { createClient } from "@/lib/supabase/server"

type Db = Awaited<ReturnType<typeof createClient>>

/** Financing plans with their engine config (OWNER pages only — RLS returns nothing to Staff). */
export type AdminPlanOption = {
  id: string
  name: string
  /** null = not matched to a package/provider: never shown to customers. */
  option: { pkg: PackageCode; provider: ProviderGroup; label: string; extraSen: number } | null
  config: FinancingPlanConfig
}

export async function loadPlanOptions(db: Db): Promise<AdminPlanOption[]> {
  const [{ data }, { data: r }] = await Promise.all([
    db
      .from("financing_plans")
      .select("id, name, method, annual_rate_percent, additional_fee_sen, rounding_mode, rounding_increment_sen, is_active, provider_group, gift_package, financing_durations(months, payment_factor)")
      .order("gift_package", { nullsFirst: false }).order("provider_group").order("name"),
    db.from("financing_price_rules").select("plan_b_extra_sen, plan_c_extra_sen, other_extra_sen").maybeSingle(),
  ])
  const rules = { planBExtraSen: r?.plan_b_extra_sen ?? 0, planCExtraSen: r?.plan_c_extra_sen ?? 0, otherExtraSen: r?.other_extra_sen ?? 0 }
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    option: isPackage(p.gift_package) && isProvider(p.provider_group)
      ? { pkg: p.gift_package, provider: p.provider_group, label: optionLabel(p.gift_package, p.provider_group), extraSen: planExtraSen(rules, p.gift_package, p.provider_group) }
      : null,
    config: {
      method: p.method,
      annualRatePercent: p.annual_rate_percent,
      additionalFeeSen: p.additional_fee_sen,
      roundingMode: p.rounding_mode,
      roundingIncrementSen: p.rounding_increment_sen,
      isActive: p.is_active,
      durations: [...p.financing_durations].sort((a, b) => a.months - b.months).map((d) => ({ months: d.months, paymentFactor: d.payment_factor })),
    },
  }))
}
