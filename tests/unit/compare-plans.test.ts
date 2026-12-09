import { describe, expect, it } from "vitest"

import { quoteAllPlans, unionMonths, type ActivePlan } from "@/lib/finance/compare-plans"
import type { FinancingPlanConfig } from "@/lib/finance/engine"

// NOTE: rates below are TEST VALUES ONLY, not FR MOTOR's real financing rates.
const cfg = (rate: string, months = [12, 24, 36, 48]): FinancingPlanConfig => ({
  method: "flat_rate",
  annualRatePercent: rate,
  additionalFeeSen: 0,
  roundingMode: "up",
  roundingIncrementSen: 1,
  isActive: true,
  durations: months.map((m) => ({ months: m, paymentFactor: null })),
})
const plan = (id: string, rate: string, featured = false, months?: number[]): ActivePlan => ({
  id,
  name: `Pelan ${id}`,
  featured,
  config: cfg(rate, months),
})
const deposit = { minSen: 50_000, maxSen: 500_000, stepSen: 10_000 }
// RM10,000 price, RM1,000 deposit → RM9,000 financed.
const run = (plans: ActivePlan[], months = 48, dep = 100_000) => quoteAllPlans(plans, 1_000_000, dep, months, deposit)

describe("comparing financing plans", () => {
  it("defaults to the cheapest monthly instalment and sorts cheapest first", () => {
    const r = run([plan("A", "6"), plan("B", "4"), plan("C", "5")])
    if (!r.ok) throw new Error(r.error)
    expect(r.value.plans.map((p) => p.planId)).toEqual(["B", "C", "A"])
    expect(r.value.defaultPlanId).toBe("B")
    expect(r.value.plans.map((p) => p.cheapest)).toEqual([true, false, false])
    // 9,000 × (1 + 4% × 4) / 48 = 217.50
    expect(r.value.plans[0].monthlySen).toBe(21_750)
  })

  it("a featured (Disyorkan) plan is selected first even when it is not the cheapest", () => {
    const r = run([plan("A", "6", true), plan("B", "4")])
    if (!r.ok) throw new Error(r.error)
    expect(r.value.defaultPlanId).toBe("A")
    expect(r.value.plans.map((p) => p.planId)).toEqual(["A", "B"])
    expect(r.value.plans.find((p) => p.planId === "B")?.cheapest).toBe(true)
    expect(r.value.plans.find((p) => p.planId === "A")?.cheapest).toBe(false)
  })

  it("falls back to the cheapest when the featured plan does not offer the duration", () => {
    const r = run([plan("A", "3", true, [12, 24]), plan("B", "6"), plan("C", "5")], 48)
    if (!r.ok) throw new Error(r.error)
    expect(r.value.plans.map((p) => p.planId)).toEqual(["C", "B"])
    expect(r.value.defaultPlanId).toBe("C")
  })

  it("marks every plan tied for the lowest instalment as cheapest", () => {
    const r = run([plan("A", "5"), plan("B", "5")])
    if (!r.ok) throw new Error(r.error)
    expect(r.value.plans.every((p) => p.cheapest)).toBe(true)
  })

  it("returns only public fields (no rate, price or totals)", () => {
    const r = run([plan("A", "5")])
    if (!r.ok) throw new Error(r.error)
    expect(Object.keys(r.value.plans[0]).sort()).toEqual(["cheapest", "featured", "monthlySen", "name", "planId"])
    expect(Object.keys(r.value).sort()).toEqual(["defaultPlanId", "depositSen", "months", "plans"])
  })

  it("reports errors when no plan can quote", () => {
    expect(run([plan("A", "5", false, [12])], 48)).toEqual({ ok: false, error: "INVALID_DURATION" })
    expect(run([plan("A", "5")], 48, 40_000)).toEqual({ ok: false, error: "DEPOSIT_BELOW_MIN" })
    expect(run([], 48)).toEqual({ ok: false, error: "INVALID_DURATION" })
  })

  it("lists the union of durations across plans", () => {
    expect(unionMonths([plan("A", "5", false, [12, 36]), plan("B", "5", false, [24, 36, 60])])).toEqual([12, 24, 36, 60])
  })
})
