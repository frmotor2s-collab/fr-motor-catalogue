/**
 * Converts a decimal (number or numeric string from Postgres) into a scaled
 * BigInt: toScaled("6.5", 4) → 65000n. Throws on malformed or too-precise input.
 */
export function toScaled(value: number | string, scale: number): bigint {
  const text = typeof value === "number" ? value.toFixed(scale) : value.trim()
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text)
  if (!match) throw new Error(`Invalid decimal: ${value}`)
  const [, whole, frac = ""] = match
  const significant = frac.replace(/0+$/, "")
  if (significant.length > scale) throw new Error(`Too many decimal places: ${value}`)
  return BigInt(whole) * 10n ** BigInt(scale) + BigInt(frac.padEnd(scale, "0").slice(0, scale) || "0")
}
