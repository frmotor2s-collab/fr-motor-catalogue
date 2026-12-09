import { describe, expect, it } from "vitest"

import { toScaled } from "@/lib/finance/decimal"
import { calculateQuote, roundRational, type FinancingPlanConfig, type QuoteInput } from "@/lib/finance/engine"
import { formatRM, parseRMToSen } from "@/lib/money"

// NOTE: rates below are TEST VALUES ONLY, not FR MOTOR's real financing rates.
const flatPlan = (over: Partial<FinancingPlanConfig> = {}): FinancingPlanConfig => ({
  method: "flat_rate",
  annualRatePercent: "5",
  additionalFeeSen: 0,
  roundingMode: "up",
  roundingIncrementSen: 1,
  isActive: true,
  durations: [12, 24, 36, 48, 60].map((months) => ({ months, paymentFactor: null })),
  ...over,
})

const input = (over: Partial<QuoteInput> = {}): QuoteInput => ({
  sellingPriceSen: 1_000_000, // RM10,000
  depositSen: 100_000, // RM1,000
  months: 48,
  plan: flatPlan(),
  deposit: { minSen: 50_000, maxSen: 500_000, stepSen: 10_000 },
  ...over,
})

function monthly(over: Partial<QuoteInput>) {
  const r = calculateQuote(input(over))
  if (!r.ok) throw new Error(r.error)
  return r.quote.monthlySen
}

describe("flat-rate calculation", () => {
  it("matches the documented formula (RM10,000, RM1,000 deposit, 48 months, 5%)", () => {
    // Financed 9,000; interest 9,000 × 5% × 4 = 1,800; (9,000 + 1,800) / 48 = 225.00
    const r = calculateQuote(input())
    expect(r).toEqual({
      ok: true,
      quote: {
        monthlySen: 22_500,
        months: 48,
        depositSen: 100_000,
        financedSen: 900_000,
        chargeSen: 180_000,
        totalPayableSen: 1_080_000,
      },
    })
  })

  it("supports fractional rates exactly (6.5% over 24 months)", () => {
    // 9,000 × 6.5% × 2 = 1,170 → 10,170 / 24 = 423.75
    expect(monthly({ plan: flatPlan({ annualRatePercent: "6.5" }), months: 24 })).toBe(42_375)
    expect(monthly({ plan: flatPlan({ annualRatePercent: 6.5 }), months: 24 })).toBe(42_375)
  })

  it("zero rate = financed amount divided by months", () => {
    expect(monthly({ plan: flatPlan({ annualRatePercent: 0 }), months: 12 })).toBe(75_000)
  })

  it("adds the additional fee to the financed amount", () => {
    // (9,000 + 200) × 1.2 / 48 = 230.00
    expect(monthly({ plan: flatPlan({ additionalFeeSen: 20_000 }) })).toBe(23_000)
  })

  it("deposit increase lowers the instalment; longer duration lowers it too", () => {
    const a = monthly({ depositSen: 100_000 })
    const b = monthly({ depositSen: 200_000 })
    expect(b).toBeLessThan(a)
    expect(monthly({ months: 60 })).toBeLessThan(monthly({ months: 36 }))
  })
})

describe("rounding rules", () => {
  // Price RM10,000.01 → financed 900,001 sen → exact monthly 22,500.025 sen
  const odd = { sellingPriceSen: 1_000_001 }
  it("rounds up / down / nearest to the sen", () => {
    expect(monthly({ ...odd, plan: flatPlan({ roundingMode: "up" }) })).toBe(22_501)
    expect(monthly({ ...odd, plan: flatPlan({ roundingMode: "down" }) })).toBe(22_500)
    expect(monthly({ ...odd, plan: flatPlan({ roundingMode: "nearest" }) })).toBe(22_500)
  })
  it("rounds to RM1 and RM5 increments", () => {
    expect(monthly({ ...odd, plan: flatPlan({ roundingIncrementSen: 100 }) })).toBe(22_600)
    expect(monthly({ ...odd, plan: flatPlan({ roundingIncrementSen: 500 }) })).toBe(23_000)
    expect(monthly({ ...odd, plan: flatPlan({ roundingIncrementSen: 500, roundingMode: "nearest" }) })).toBe(22_500)
  })
  it("nearest rounds half up", () => {
    expect(roundRational(5n, 2n, 1, "nearest")).toBe(3n)
    expect(roundRational(7n, 4n, 1, "nearest")).toBe(2n)
    expect(roundRational(5n, 4n, 1, "nearest")).toBe(1n)
  })
})

describe("payment-factor method", () => {
  const factorPlan = flatPlan({
    method: "payment_factor",
    durations: [
      { months: 36, paymentFactor: "0.025" },
      { months: 48, paymentFactor: "0.02345678" },
      { months: 60, paymentFactor: null },
    ],
  })
  it("monthly = financed × factor", () => {
    expect(monthly({ plan: factorPlan, months: 36 })).toBe(22_500)
    // 900,000 × 0.02345678 = 21,111.102 → up → 21,112
    expect(monthly({ plan: factorPlan, months: 48 })).toBe(21_112)
  })
  it("rejects a duration without a factor", () => {
    expect(calculateQuote(input({ plan: factorPlan, months: 60 }))).toEqual({ ok: false, error: "FACTOR_MISSING" })
  })
})

describe("validation", () => {
  const err = (over: Partial<QuoteInput>) => {
    const r = calculateQuote(input(over))
    return r.ok ? null : r.error
  }
  it("rejects negative, fractional and non-numeric deposits", () => {
    expect(err({ depositSen: -100 })).toBe("INVALID_DEPOSIT")
    expect(err({ depositSen: 100.5 })).toBe("INVALID_DEPOSIT")
    expect(err({ depositSen: Number.NaN })).toBe("INVALID_DEPOSIT")
  })
  it("enforces minimum, maximum and step", () => {
    expect(err({ depositSen: 40_000 })).toBe("DEPOSIT_BELOW_MIN")
    expect(err({ depositSen: 510_000 })).toBe("DEPOSIT_ABOVE_MAX")
    expect(err({ depositSen: 105_000 })).toBe("DEPOSIT_STEP")
    expect(err({ depositSen: 500_000 })).toBeNull() // max itself always allowed
  })
  it("rejects deposits at or above the price, but only AFTER public rules", () => {
    const deposit = { minSen: 0, maxSen: 2_000_000, stepSen: 100 }
    expect(err({ deposit, depositSen: 1_000_000 })).toBe("DEPOSIT_NOT_BELOW_PRICE")
    // Above the public max → same answer whatever the price: nothing leaks.
    expect(err({ depositSen: 900_000 })).toBe("DEPOSIT_ABOVE_MAX")
    expect(err({ depositSen: 900_000, sellingPriceSen: 800_000 })).toBe("DEPOSIT_ABOVE_MAX")
  })
  it("rejects durations not in the plan", () => {
    expect(err({ months: 18 })).toBe("INVALID_DURATION")
    expect(err({ months: 12.5 })).toBe("INVALID_DURATION")
    expect(err({ months: 0 })).toBe("INVALID_DURATION")
  })
  it("rejects inactive plans and invalid prices", () => {
    expect(err({ plan: flatPlan({ isActive: false }) })).toBe("PLAN_UNAVAILABLE")
    expect(err({ sellingPriceSen: 0 })).toBe("INVALID_PRICE")
  })
})

describe("decimal & money helpers", () => {
  it("scales decimals exactly", () => {
    expect(toScaled("6.5", 4)).toBe(65_000n)
    expect(toScaled(0.0000001, 8)).toBe(10n)
    expect(toScaled("3.1000", 4)).toBe(31_000n)
    expect(() => toScaled("1.23456", 4)).toThrow()
    expect(() => toScaled("-1", 4)).toThrow()
    expect(() => toScaled("abc", 4)).toThrow()
  })
  it("parses ringgit input safely", () => {
    expect(parseRMToSen("1,000")).toBe(100_000)
    expect(parseRMToSen("RM 1500.5")).toBe(150_050)
    expect(parseRMToSen(1500.25)).toBe(150_025)
    expect(parseRMToSen("0")).toBe(0)
    expect(parseRMToSen("-5")).toBeNull()
    expect(parseRMToSen("1.999")).toBeNull()
    expect(parseRMToSen("1e5")).toBeNull()
    expect(parseRMToSen(null)).toBeNull()
  })
  it("formats ringgit", () => {
    expect(formatRM(22_500)).toBe("RM225.00")
    expect(formatRM(123_456_789)).toBe("RM1,234,567.89")
  })
})
