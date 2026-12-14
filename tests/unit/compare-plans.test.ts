import { describe, expect, it } from "vitest"

import { quoteAllPlans, unionMonths, type ActivePlan } from "@/lib/finance/compare-plans"
import type { FinancingPlanConfig } from "@/lib/finance/engine"
import { optionLabel, planExtraSen, type PriceRules } from "@/lib/finance/plan-pricing"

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
  pkg: "A",
  provider: "jcl",
  extraSen: 0,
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
    expect(Object.keys(r.value.plans[0]).sort()).toEqual(["cheapest", "featured", "monthlySen", "name", "pkg", "planId", "provider"])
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

describe("six options: package × provider pricing", () => {
  // The Owner's rules: B = A + RM280, C = B + RM180, Other = JCL + RM430.
  const rules: PriceRules = { planBExtraSen: 28_000, planCExtraSen: 18_000, otherExtraSen: 43_000 }
  it("adds the package and provider extras to the selling price", () => {
    expect(planExtraSen(rules, "A", "jcl")).toBe(0)
    expect(planExtraSen(rules, "B", "jcl")).toBe(28_000)
    expect(planExtraSen(rules, "C", "jcl")).toBe(46_000)
    expect(planExtraSen(rules, "A", "other")).toBe(43_000)
    expect(planExtraSen(rules, "B", "other")).toBe(71_000)
    expect(planExtraSen(rules, "C", "other")).toBe(89_000)
  })
  it("quotes each option on its own price", () => {
    const six = (["A", "B", "C"] as const).flatMap((pkg) => (["jcl", "other"] as const).map((provider) => ({
      ...plan(`${pkg}-${provider}`, "4"), pkg, provider, extraSen: planExtraSen(rules, pkg, provider),
    })))
    const r = run(six)
    if (!r.ok) throw new Error(r.error)
    const by = Object.fromEntries(r.value.plans.map((p) => [p.planId, p.monthlySen]))
    // (10,000 + extra − 1,000) × 1.16 / 48, rounded up to the sen
    expect(by["A-jcl"]).toBe(21_750)
    expect(by["B-jcl"]).toBe(Math.ceil((900_000 + 28_000) * 1.16 / 48))
    expect(by["C-other"]).toBe(Math.ceil((900_000 + 89_000) * 1.16 / 48))
    expect(r.value.plans.find((p) => p.planId === "B-other")).toMatchObject({ pkg: "B", provider: "other" })
  })
  it("names options the same way everywhere", () => {
    expect(optionLabel("A", "jcl")).toBe("Pelan A – JCL Credit")
    expect(optionLabel("C", "other")).toBe("Pelan C – Lain-lain")
  })
})
