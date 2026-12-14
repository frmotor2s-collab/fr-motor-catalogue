/**
 * Six financing options = gift package (Pelan A/B/C) × provider (JCL / Lain-lain).
 * Free gifts belong to the PACKAGE; the provider only changes the price/rate.
 * Pure and unit-tested. The extras are confidential: use only on the server
 * (quotes) or in Owner-only admin pages.
 */

export const PACKAGES = ["A", "B", "C"] as const
export type PackageCode = (typeof PACKAGES)[number]

export const PROVIDERS = ["jcl", "other"] as const
export type ProviderGroup = (typeof PROVIDERS)[number]

export const PROVIDER_LABEL: Record<ProviderGroup, string> = { jcl: "JCL Credit", other: "Lain-lain" }
export const PROVIDER_NOTE: Record<ProviderGroup, string> = { jcl: "", other: "AEON · Parkson · Chailease" }

/** "Pelan A – JCL Credit", "Pelan B – Lain-lain" (customer-facing name of an option). */
export function optionLabel(pkg: PackageCode, provider: ProviderGroup): string {
  return `Pelan ${pkg} – ${PROVIDER_LABEL[provider]}`
}

export type PriceRules = { planBExtraSen: number; planCExtraSen: number; otherExtraSen: number }

/**
 * Amount added to the motorcycle's selling price (= Plan A – JCL price):
 * Pelan B = A + B extra; Pelan C = B + C extra; Lain-lain = JCL + other extra.
 */
export function planExtraSen(rules: PriceRules, pkg: PackageCode, provider: ProviderGroup): number {
  const pkgExtra = pkg === "A" ? 0 : pkg === "B" ? rules.planBExtraSen : rules.planBExtraSen + rules.planCExtraSen
  return pkgExtra + (provider === "other" ? rules.otherExtraSen : 0)
}

export function isPackage(v: unknown): v is PackageCode {
  return typeof v === "string" && (PACKAGES as readonly string[]).includes(v)
}
export function isProvider(v: unknown): v is ProviderGroup {
  return typeof v === "string" && (PROVIDERS as readonly string[]).includes(v)
}
