/**
 * FR MOTOR instalment calculation engine.
 *
 * Pure functions only (no I/O) so the SAME code is used by:
 *   - the public calculator API (server-side, src/lib/server/quote.ts)
 *   - the catalogue "from RMxx/month" figures (server-side)
 *   - the admin financing preview
 *
 * All money is integer sen; rates/factors are converted to exact scaled
 * integers (BigInt) so there is no floating-point drift. Rounding happens once,
 * at the very end, according to the plan's rounding rule.
 */
import { toScaled } from "./decimal"

export type FinancingMethod = "flat_rate" | "payment_factor"
export type RoundingMode = "nearest" | "up" | "down"

export type FinancingPlanConfig = {
  method: FinancingMethod
  /** Annual flat rate in percent, e.g. "6.5" = 6.5% p.a. (max 4 decimals). */
  annualRatePercent: number | string
  /** Fixed fee added to the financed amount, in sen. */
  additionalFeeSen: number
  roundingMode: RoundingMode
  /** Round the monthly instalment to a multiple of this many sen (1 = RM0.01). */
  roundingIncrementSen: number
  isActive: boolean
  durations: { months: number; paymentFactor: number | string | null }[]
}

export type DepositRule = {
  minSen: number
  maxSen: number
  stepSen: number
}

export type QuoteInput = {
  sellingPriceSen: number
  depositSen: number
  months: number
  plan: FinancingPlanConfig
  deposit: DepositRule
}

export type QuoteErrorCode =
  | "PLAN_UNAVAILABLE"
  | "INVALID_PRICE"
  | "INVALID_DEPOSIT"
  | "DEPOSIT_BELOW_MIN"
  | "DEPOSIT_ABOVE_MAX"
  | "DEPOSIT_STEP"
  | "DEPOSIT_NOT_BELOW_PRICE"
  | "INVALID_DURATION"
  | "FACTOR_MISSING"

export type QuoteBreakdown = {
  monthlySen: number
  months: number
  depositSen: number
  /** Price − deposit + fee. INTERNAL: never send to the public. */
  financedSen: number
  /** Total interest/profit (flat rate) or implied charge (factor). INTERNAL. */
  chargeSen: number
  /** monthly × months. INTERNAL. */
  totalPayableSen: number
}

export type QuoteResult = { ok: true; quote: QuoteBreakdown } | { ok: false; error: QuoteErrorCode }

const RATE_SCALE = 4 // annual_rate_percent numeric(7,4)
const FACTOR_SCALE = 8 // payment_factor numeric(12,8)

/** Divides num/den (both > 0) and rounds to a multiple of `increment`. */
export function roundRational(num: bigint, den: bigint, increment: number, mode: RoundingMode): bigint {
  const inc = BigInt(increment)
  const d = den * inc
  let q = num / d
  const r = num % d
  if (r !== 0n) {
    if (mode === "up") q += 1n
    else if (mode === "nearest" && r * 2n >= d) q += 1n
  }
  return q * inc
}

export function validateDeposit(
  depositSen: number,
  sellingPriceSen: number,
  rule: DepositRule
): QuoteErrorCode | null {
  if (!Number.isSafeInteger(depositSen) || depositSen < 0) return "INVALID_DEPOSIT"
  // Public rules (min/max/step) are checked BEFORE the price, so error messages
  // never reveal anything about the selling price.
  if (depositSen < rule.minSen) return "DEPOSIT_BELOW_MIN"
  if (depositSen > rule.maxSen) return "DEPOSIT_ABOVE_MAX"
  if (depositSen !== rule.maxSen && (depositSen - rule.minSen) % rule.stepSen !== 0) return "DEPOSIT_STEP"
  // Defence in depth: the database already forces max deposit < price.
  if (depositSen >= sellingPriceSen) return "DEPOSIT_NOT_BELOW_PRICE"
  return null
}

export function calculateQuote(input: QuoteInput): QuoteResult {
  const { sellingPriceSen: price, depositSen, months, plan, deposit } = input

  if (!plan.isActive) return { ok: false, error: "PLAN_UNAVAILABLE" }
  if (!Number.isSafeInteger(price) || price <= 0) return { ok: false, error: "INVALID_PRICE" }

  const depositError = validateDeposit(depositSen, price, deposit)
  if (depositError) return { ok: false, error: depositError }

  if (!Number.isInteger(months)) return { ok: false, error: "INVALID_DURATION" }
  const duration = plan.durations.find((d) => d.months === months)
  if (!duration) return { ok: false, error: "INVALID_DURATION" }

  const financed = BigInt(price - depositSen + plan.additionalFeeSen)
  const n = BigInt(months)
  let monthly: bigint

  if (plan.method === "flat_rate") {
    // monthly = (F + F × r × n/12) / n,  r = R / (100 × 10^4)
    const R = toScaled(plan.annualRatePercent, RATE_SCALE)
    const base = 12n * 100n * 10n ** BigInt(RATE_SCALE) // 12 × 100% × 10^4
    const num = financed * base + financed * R * n
    const den = base * n
    monthly = roundRational(num, den, plan.roundingIncrementSen, plan.roundingMode)
  } else {
    // monthly = F × factor
    if (duration.paymentFactor === null || duration.paymentFactor === undefined) {
      return { ok: false, error: "FACTOR_MISSING" }
    }
    const K = toScaled(duration.paymentFactor, FACTOR_SCALE)
    monthly = roundRational(financed * K, 10n ** BigInt(FACTOR_SCALE), plan.roundingIncrementSen, plan.roundingMode)
  }

  const monthlySen = Number(monthly)
  const totalPayableSen = monthlySen * months
  return {
    ok: true,
    quote: {
      monthlySen,
      months,
      depositSen,
      financedSen: Number(financed),
      chargeSen: totalPayableSen - Number(financed),
      totalPayableSen,
    },
  }
}

/** Bahasa Melayu messages for each error (safe to show the public: no internals). */
export const QUOTE_ERROR_MESSAGES: Record<QuoteErrorCode, string> = {
  PLAN_UNAVAILABLE: "Pelan ansuran untuk model ini belum tersedia. Sila hubungi kami melalui WhatsApp.",
  INVALID_PRICE: "Pelan ansuran untuk model ini belum tersedia. Sila hubungi kami melalui WhatsApp.",
  INVALID_DEPOSIT: "Jumlah deposit tidak sah.",
  DEPOSIT_BELOW_MIN: "Deposit lebih rendah daripada minimum yang dibenarkan.",
  DEPOSIT_ABOVE_MAX: "Deposit melebihi maksimum yang dibenarkan.",
  DEPOSIT_STEP: "Sila pilih jumlah deposit mengikut gandaan yang ditetapkan.",
  DEPOSIT_NOT_BELOW_PRICE: "Deposit melebihi maksimum yang dibenarkan.",
  INVALID_DURATION: "Tempoh pinjaman tidak tersedia untuk model ini.",
  FACTOR_MISSING: "Pelan ansuran untuk model ini belum tersedia. Sila hubungi kami melalui WhatsApp.",
}
