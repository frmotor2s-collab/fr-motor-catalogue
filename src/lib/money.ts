// Money helpers. All amounts are integer SEN (RM1.00 = 100) to avoid float errors.

const rmFormatter = new Intl.NumberFormat("ms-MY", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const rmWholeFormatter = new Intl.NumberFormat("ms-MY", { maximumFractionDigits: 0 })

/** 123456 → "RM1,234.56" */
export function formatRM(sen: number): string {
  return `RM${rmFormatter.format(sen / 100)}`
}

/** 100000 → "RM1,000" (no decimals when whole ringgit, else 2 decimals). */
export function formatRMShort(sen: number): string {
  return sen % 100 === 0 ? `RM${rmWholeFormatter.format(sen / 100)}` : formatRM(sen)
}

/**
 * Parses a ringgit amount ("1,000", "1000.5", 1000.5) into sen.
 * Returns null for anything that is not a non-negative amount with at most 2 decimals.
 */
export function parseRMToSen(value: unknown): number | null {
  let text: string
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null
    text = String(value)
  } else if (typeof value === "string") {
    text = value.trim().replace(/^RM\s*/i, "").replace(/,/g, "")
  } else {
    return null
  }
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return null
  const [whole, frac = ""] = text.split(".")
  const sen = Number(whole) * 100 + Number(frac.padEnd(2, "0"))
  return Number.isSafeInteger(sen) ? sen : null
}

/** sen → ringgit number for form inputs (e.g. 150050 → 1500.5). */
export function senToRM(sen: number): number {
  return sen / 100
}
