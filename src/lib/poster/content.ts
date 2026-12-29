import type { PackageCode, ProviderGroup } from "@/lib/finance/plan-pricing"
import { PACKAGES, PROVIDER_LABEL, PROVIDER_NOTE, PROVIDERS } from "@/lib/finance/plan-pricing"
import { formatRMShort } from "@/lib/money"

/**
 * Text of the A5 quotation poster (pure, unit-tested). Everything here is
 * already PUBLIC on the website: cash price, insurance estimate, gifts and
 * monthly instalments. The financing price, loan amount and rate are
 * confidential and must never be added to the poster.
 */

/** Monthly instalment of one plan for one duration. */
export type PosterQuote = { pkg: PackageCode; provider: ProviderGroup; months: number; monthlySen: number }

/** Which plans stand side by side. */
export type PosterLayout =
  | { mode: "packages"; provider: ProviderGroup }
  | { mode: "providers"; pkg: PackageCode }
  | { mode: "single"; pkg: PackageCode; provider: ProviderGroup }

/** The poster has room for this many durations. */
export const MAX_TENURES = 3
/** Motorcycle photos (usually colours) that fit side by side. */
export const MAX_PHOTOS = 3
/** Gift lines that fit on a plan card. */
export const MAX_GIFTS = 5

export type PosterPlan = {
  title: string
  subtitle: string
  /** amount null = this plan does not offer the duration. */
  tenures: { label: string; amount: string | null }[]
  gifts: string[]
  cheapest: boolean
}
export type PosterFact = { label: string; value: string; strike?: boolean; highlight?: boolean }

/** 60 → "5 Tahun", 18 → "18 Bulan". */
export function tenureLabel(months: number): string {
  return months % 12 === 0 ? `${months / 12} Tahun` : `${months} Bulan`
}

/** Amount without the "RM" prefix, which the poster draws smaller. */
export function amountOnly(sen: number): string {
  return formatRMShort(sen).slice(2)
}

/** The longest durations first, which are also the lowest instalments. */
export function defaultTenures(months: number[]): number[] {
  return [...new Set(months)].sort((a, b) => b - a).slice(0, MAX_TENURES)
}

/** Adds or removes a photo. At least one stays, at most MAX_PHOTOS; the order chosen is the order on the poster. */
export function togglePhoto(chosen: string[], url: string): string[] {
  if (chosen.includes(url)) return chosen.length > 1 ? chosen.filter((u) => u !== url) : chosen
  return chosen.length < MAX_PHOTOS ? [...chosen, url] : chosen
}

/** Price tiles under the photo. */
export function posterFacts(input: {
  cash: { priceSen: number; discountSen: number; finalSen: number } | null
  insurance: { minSen: number; maxSen: number } | null
  depositSen: number
}): PosterFact[] {
  const facts: PosterFact[] = []
  if (input.cash && input.cash.discountSen > 0) {
    facts.push({ label: "Harga asal", value: formatRMShort(input.cash.priceSen), strike: true })
    facts.push({ label: "Rebate", value: formatRMShort(input.cash.discountSen) })
  }
  if (input.cash) facts.push({ label: "Harga tunai", value: formatRMShort(input.cash.finalSen), highlight: true })
  if (input.insurance) {
    const { minSen, maxSen } = input.insurance
    facts.push({ label: "Insurans (anggaran)", value: minSen === maxSen ? formatRMShort(minSen) : `${formatRMShort(minSen)} – ${amountOnly(maxSen)}` })
  }
  facts.push({ label: "Deposit loan", value: formatRMShort(input.depositSen) })
  return facts
}

/** Shortens a gift list to `max` lines; the last line says how many more there are. */
export function giftLines(names: string[], max: number): string[] {
  return names.length <= max ? names : [...names.slice(0, max - 1), `+ ${names.length - max + 1} hadiah lagi`]
}

/** The plan cards, left to right. Plans without any chosen duration are left out. */
export function posterPlans(quotes: PosterQuote[], layout: PosterLayout, months: number[], gifts: Record<PackageCode, string[]>): {
  plans: PosterPlan[]
  /** Gifts that belong to every card (shown once, below them). */
  sharedGifts: string[]
  lowestSen: number | null
} {
  const wanted: { pkg: PackageCode; provider: ProviderGroup }[] =
    layout.mode === "packages" ? PACKAGES.map((pkg) => ({ pkg, provider: layout.provider }))
      : layout.mode === "providers" ? PROVIDERS.map((provider) => ({ pkg: layout.pkg, provider }))
        : [{ pkg: layout.pkg, provider: layout.provider }]
  const rows = [...months].sort((a, b) => b - a).slice(0, MAX_TENURES)
  const cards = wanted.flatMap(({ pkg, provider }) => {
    const cells = rows.map((m) => quotes.find((q) => q.pkg === pkg && q.provider === provider && q.months === m)?.monthlySen ?? null)
    return cells.some((c) => c !== null) ? [{ pkg, provider, cells }] : []
  })
  const all = cards.flatMap((c) => c.cells).filter((c): c is number => c !== null)
  const lowestSen = all.length ? Math.min(...all) : null
  const shared = layout.mode !== "packages"
  return {
    lowestSen,
    sharedGifts: shared && cards.length > 0 ? gifts[layout.pkg] : [],
    plans: cards.map(({ pkg, provider, cells }) => ({
      title: layout.mode === "providers" ? PROVIDER_LABEL[provider] : `Pelan ${pkg}`,
      subtitle: layout.mode === "providers" ? PROVIDER_NOTE[provider] || `Pelan ${pkg}` : PROVIDER_LABEL[provider],
      tenures: cells.map((c, i) => ({ label: tenureLabel(rows[i]), amount: c === null ? null : amountOnly(c) })),
      gifts: shared ? [] : giftLines(gifts[pkg], MAX_GIFTS),
      cheapest: cards.length > 1 && cells.includes(lowestSen),
    })),
  }
}

export type PosterDocuments = { title: string; items: string[]; note?: string }

/** Loan documents per type of job (the shop's own list), worded for the providers on the poster. */
export function posterDocuments(layout: PosterLayout): PosterDocuments[] {
  const both = layout.mode === "providers"
  const jcl = !both && layout.provider === "jcl"
  // Company statement: 6 months for JCL, 3 for the others. Personal: 3 months for all.
  const company = both ? "3 bulan (JCL: 6 bulan)" : jcl ? "6 bulan" : "3 bulan"
  return [
    {
      title: "Swasta",
      items: ["IC", "Slip gaji 1 bulan", "Penyata bank 1 bulan"],
      note: both ? "Akaun gaji. Pilihan bagi Lain-lain" : jcl ? "Akaun gaji" : "Akaun gaji. Pilihan (optional)",
    },
    { title: "Kerajaan", items: ["IC", "Slip gaji 1 bulan"] },
    { title: "Berniaga / Kerja sendiri", items: ["IC", "SSM 3 muka surat", `Penyata bank syarikat ${company}`, "Penyata bank personal 3 bulan"] },
  ]
}

/** "60" + "169219498" → "016 921 9498" (Malaysian numbers only; others are shown as +CC…). */
export function displayPhone(countryCode: string, local: string): string {
  if (countryCode !== "60") return `+${countryCode} ${local}`
  const n = `0${local}`
  return n.length < 9 ? n : `${n.slice(0, 3)} ${n.slice(3, -4)} ${n.slice(-4)}`
}

/** "YAMAHA Y15ZR SE" → "poster-yamaha-y15zr-se" */
export function posterFileName(name: string): string {
  return `poster-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "motor"}`
}
