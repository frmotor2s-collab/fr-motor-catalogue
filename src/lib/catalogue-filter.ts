/**
 * Catalogue search/filter (pure, shared by the server render and the
 * browser's instant search) and the mobile grid-view preference.
 */
import type { CatalogueItem } from "@/lib/data/public"

export type CatalogueFilters = { brand?: string; category?: string; promo?: boolean; q?: string }

/** Lower-case, accent-free, single-spaced text for matching. */
export function normalise(s: string): string {
  return s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim()
}

/** Every word typed must appear in "brand model category" (order and case do not matter). */
export function matchesQuery(m: Pick<CatalogueItem, "brand" | "model" | "category">, q: string | undefined): boolean {
  const words = normalise(q ?? "").split(" ").filter(Boolean)
  if (words.length === 0) return true
  const hay = normalise(`${m.brand} ${m.model} ${m.category} ${m.brand}${m.model}`)
  const compact = hay.replace(/[\s-]/g, "")
  return words.every((w) => hay.includes(w) || compact.includes(w.replace(/-/g, "")))
}

/** Keeps the given (admin-defined) order: never re-sorts. */
export function filterCatalogue<T extends Pick<CatalogueItem, "brand" | "model" | "category"> & { promotions: readonly unknown[] }>(items: T[], f: CatalogueFilters): T[] {
  return items.filter(
    (m) =>
      (!f.brand || m.brand.toLowerCase() === f.brand.toLowerCase()) &&
      (!f.category || m.category.toLowerCase() === f.category.toLowerCase()) &&
      (!f.promo || m.promotions.length > 0) &&
      matchesQuery(m, f.q)
  )
}

export function filterOptions(items: Pick<CatalogueItem, "brand" | "category">[]) {
  const uniq = (v: string[]) => [...new Set(v.filter(Boolean))].sort((a, b) => a.localeCompare(b))
  return { brands: uniq(items.map((m) => m.brand)), categories: uniq(items.map((m) => m.category)) }
}

/** Mobile grid views: 1 large card, 2 per row (default), or 4 per screen (2 × 2, compact). */
export const GRID_MODES = ["1", "2", "4"] as const
export type GridMode = (typeof GRID_MODES)[number]
export const DEFAULT_GRID: GridMode = "2"
export const GRID_STORAGE_KEY = "fr-katalog-grid"
export const isGridMode = (v: unknown): v is GridMode => typeof v === "string" && (GRID_MODES as readonly string[]).includes(v)

/**
 * Runs before the catalogue is painted (inline <script> as the first child of
 * the [data-catalogue] wrapper), so a saved view never causes a layout jump.
 */
export const GRID_BOOT_SCRIPT = `(function(s){try{var g=localStorage.getItem(${JSON.stringify(GRID_STORAGE_KEY)});if(g==="1"||g==="2"||g==="4")s.parentElement.setAttribute("data-grid",g)}catch(e){}})(document.currentScript)`
