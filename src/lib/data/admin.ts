import "server-only"

import type { FinancingPlanConfig } from "@/lib/finance/engine"
import type { createClient } from "@/lib/supabase/server"

type Db = Awaited<ReturnType<typeof createClient>>

/** Financing plans with their engine config (OWNER pages only — RLS returns nothing to Staff). */
export async function loadPlanOptions(db: Db): Promise<{ id: string; name: string; config: FinancingPlanConfig }[]> {
  const { data } = await db
    .from("financing_plans")
    .select("id, name, method, annual_rate_percent, additional_fee_sen, rounding_mode, rounding_increment_sen, is_active, financing_durations(months, payment_factor)")
    .order("name")
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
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
