import "server-only"

import { cache } from "react"

import { storagePublicUrl } from "@/lib/env"
import { isPackage, PACKAGES, type PackageCode } from "@/lib/finance/plan-pricing"
import { mapStock, type StockInfo } from "@/lib/stock"
import { getStartingQuotes, type PlanQuotes, type StartingQuote } from "@/lib/server/quote"
import { createPublicClient } from "@/lib/supabase/public"
import type { Database } from "@/types/database"

/**
 * Public data access. Uses the ANON client only, so these functions cannot
 * return confidential data even by mistake (no grants on prices/rates).
 */

export type WebsiteSettings = Database["public"]["Tables"]["website_settings"]["Row"]
export type WhatsAppSettings = Database["public"]["Tables"]["whatsapp_settings"]["Row"]

export type PublicImage = { url: string; alt: string; isPrimary: boolean }
export type PublicPromotion = {
  id: string
  title: string
  description: string
  badge: string
  startsOn: string | null
  endsOn: string | null
}

/** Public cash price (excludes insurance) and insurance estimate range, in sen. */
export type CashPrice = { priceSen: number; discountSen: number; finalSen: number }
export type InsuranceEstimate = { minSen: number; maxSen: number }

export type CatalogueItem = {
  id: string
  brand: string
  model: string
  slug: string
  category: string
  shortDescription: string
  image: PublicImage | null
  /** All photos, primary first (swipeable on the card). */
  images: PublicImage[]
  promotions: PublicPromotion[]
  startingQuote: StartingQuote | null
  cash: CashPrice | null
  insurance: InsuranceEstimate | null
  stock: StockInfo | null
  displayOrder: number
}

export type MotorcycleDetail = CatalogueItem & {
  description: string
  whatsappMessage: string
  images: PublicImage[]
  specifications: { label: string; value: string }[]
  deposit: { minSen: number; maxSen: number; stepSen: number }
  durations: number[]
  /** Quotes of every active plan at the starting point (min deposit, longest duration). */
  initialPlans: PlanQuotes | null
  updatedAt: string
}

const MOTO_COLUMNS =
  "id, brand, model, slug, category, short_description, display_order, deposit_min_sen, deposit_max_sen, deposit_step_sen, updated_at, cash_price_sen, cash_discount_sen, cash_final_sen, insurance_min_sen, insurance_max_sen, stock_status, preorder_wait, stock_note"
const IMAGE_EMBED = "motorcycle_images(storage_path, alt_text, is_primary, sort_order)"
const PROMO_EMBED = "promotion_motorcycles(promotions(id, title, description, badge_label, starts_on, ends_on, display_order))"

type ImageRow = { storage_path: string; alt_text: string; is_primary: boolean; sort_order: number }
type PromoRow = {
  promotions: {
    id: string
    title: string
    description: string
    badge_label: string
    starts_on: string | null
    ends_on: string | null
    display_order: number
  } | null
}

type CashRow = {
  cash_price_sen: number | null
  cash_discount_sen: number
  cash_final_sen: number | null
  insurance_min_sen: number | null
  insurance_max_sen: number | null
}

function mapCash(m: CashRow): { cash: CashPrice | null; insurance: InsuranceEstimate | null } {
  return {
    cash: m.cash_price_sen !== null && m.cash_final_sen !== null
      ? { priceSen: m.cash_price_sen, discountSen: m.cash_discount_sen, finalSen: m.cash_final_sen }
      : null,
    insurance: m.insurance_min_sen !== null
      ? { minSen: m.insurance_min_sen, maxSen: m.insurance_max_sen ?? m.insurance_min_sen }
      : null,
  }
}

function mapImages(rows: ImageRow[] | null | undefined, fallbackAlt: string): PublicImage[] {
  return [...(rows ?? [])]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
    .map((r) => ({ url: storagePublicUrl(r.storage_path)!, alt: r.alt_text || fallbackAlt, isPrimary: r.is_primary }))
}

function mapPromotions(rows: PromoRow[] | null | undefined): PublicPromotion[] {
  return (rows ?? [])
    .map((r) => r.promotions)
    .filter((p): p is NonNullable<PromoRow["promotions"]> => p !== null)
    .sort((a, b) => a.display_order - b.display_order)
    .map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      badge: p.badge_label,
      startsOn: p.starts_on,
      endsOn: p.ends_on,
    }))
}

export const getSettings = cache(async () => {
  const db = createPublicClient()
  const [site, wa] = await Promise.all([
    db.from("website_settings").select("*").maybeSingle(),
    db.from("whatsapp_settings").select("*").maybeSingle(),
  ])
  if (site.error) throw new Error(`settings: ${site.error.message}`)
  if (wa.error) throw new Error(`whatsapp settings: ${wa.error.message}`)
  return { site: site.data!, whatsapp: wa.data! }
})

/** All ACTIVE motorcycles for the catalogue (filtering happens in memory: small data set). */
export const getCatalogue = cache(async (): Promise<CatalogueItem[]> => {
  const db = createPublicClient()
  const { data, error } = await db
    .from("motorcycles")
    .select(`${MOTO_COLUMNS}, ${IMAGE_EMBED}, ${PROMO_EMBED}`)
    .eq("is_active", true)
    .order("display_order")
    .order("brand")
    .order("model")
  if (error) throw new Error(`catalogue: ${error.message}`)

  const { quotes } = await getStartingQuotes(data)
  return data.map((m) => {
    const q = quotes.get(m.id)
    const name = `${m.brand} ${m.model}`
    return {
      id: m.id,
      brand: m.brand,
      model: m.model,
      slug: m.slug,
      category: m.category,
      shortDescription: m.short_description,
      ...(() => { const images = mapImages(m.motorcycle_images as ImageRow[], name); return { image: images[0] ?? null, images } })(),
      promotions: mapPromotions(m.promotion_motorcycles as unknown as PromoRow[]),
      startingQuote: q ? { monthlySen: q.monthlySen, months: q.months, depositSen: q.depositSen } : null,
      ...mapCash(m),
      stock: mapStock(m),
      displayOrder: m.display_order,
    }
  })
})

export { filterCatalogue, filterOptions, type CatalogueFilters } from "@/lib/catalogue-filter"

export const getMotorcycleBySlug = cache(async (slug: string): Promise<MotorcycleDetail | null> => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120) return null
  const db = createPublicClient()
  const { data: m, error } = await db
    .from("motorcycles")
    .select(
      `${MOTO_COLUMNS}, description, whatsapp_message, ${IMAGE_EMBED}, ${PROMO_EMBED}, motorcycle_specifications(label, value, sort_order)`
    )
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle()
  if (error) throw new Error(`motorcycle: ${error.message}`)
  if (!m) return null

  const { durations, quotes } = await getStartingQuotes([m])
  const name = `${m.brand} ${m.model}`
  const images = mapImages(m.motorcycle_images as ImageRow[], name)
  const q = quotes.get(m.id)
  const startingQuote = q ? { monthlySen: q.monthlySen, months: q.months, depositSen: q.depositSen } : null
  return {
    id: m.id,
    brand: m.brand,
    model: m.model,
    slug: m.slug,
    category: m.category,
    shortDescription: m.short_description,
    description: m.description,
    whatsappMessage: m.whatsapp_message,
    image: images[0] ?? null,
    images,
    promotions: mapPromotions(m.promotion_motorcycles as unknown as PromoRow[]),
    specifications: [...(m.motorcycle_specifications ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((s) => ({ label: s.label, value: s.value })),
    deposit: { minSen: m.deposit_min_sen, maxSen: m.deposit_max_sen, stepSen: m.deposit_step_sen },
    // Only offer durations if the motorcycle can actually be quoted.
    durations: startingQuote ? durations : [],
    initialPlans: q?.plans ?? null,
    startingQuote,
    ...mapCash(m),
    stock: mapStock(m),
    displayOrder: m.display_order,
    updatedAt: m.updated_at,
  }
})

export type PromotionWithMotorcycles = PublicPromotion & { motorcycles: CatalogueItem[] }

/** Live promotions with their (active) motorcycles. */
export const getLivePromotions = cache(async (): Promise<PromotionWithMotorcycles[]> => {
  const items = await getCatalogue()
  const byId = new Map<string, PromotionWithMotorcycles>()
  for (const m of items) {
    for (const p of m.promotions) {
      const entry = byId.get(p.id) ?? { ...p, motorcycles: [] }
      entry.motorcycles.push(m)
      byId.set(p.id, entry)
    }
  }
  return [...byId.values()]
})

export type GiftPackage = {
  title: string
  poster: string | null
  items: { name: string; description: string; image: string | null }[]
}
export type GiftPackages = Record<PackageCode, GiftPackage>

/** Free gifts of Pelan A/B/C (public; shared by the JCL and Lain-lain option of each package). */
export const getGiftPackages = cache(async (): Promise<GiftPackages> => {
  const db = createPublicClient()
  const [{ data: packs, error }, { data: items, error: e2 }] = await Promise.all([
    db.from("gift_packages").select("code, title, poster_path"),
    db.from("gift_items").select("package_code, name, description, image_path, sort_order, created_at").order("sort_order").order("created_at"),
  ])
  if (error || e2) throw new Error(`gifts: ${(error ?? e2)!.message}`)
  const out = Object.fromEntries(PACKAGES.map((p) => [p, { title: `Pelan ${p}`, poster: null, items: [] }])) as unknown as GiftPackages
  for (const p of packs ?? []) {
    if (isPackage(p.code)) out[p.code] = { ...out[p.code], title: p.title, poster: storagePublicUrl(p.poster_path) }
  }
  for (const i of items ?? []) {
    if (isPackage(i.package_code)) out[i.package_code].items.push({ name: i.name, description: i.description, image: storagePublicUrl(i.image_path) })
  }
  return out
})
