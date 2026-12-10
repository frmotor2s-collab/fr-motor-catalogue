"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { filterCatalogue, type CatalogueFilters } from "@/lib/catalogue-filter"
import { MIN_PX, resist } from "@/lib/swipe"
import { cn } from "@/lib/utils"

import { useSwipe } from "./use-swipe"

/** One active model in the catalogue order (public fields only). */
export type NavItem = { slug: string; brand: string; model: string; category: string; promotions: readonly unknown[] }

const ENTER_KEY = "fr-model-swipe-in"

/** Catalogue search/filter carried in the URL (?q=&brand=&category=&promo=1). */
export function navFilters(search: string): { filters: CatalogueFilters; query: string } {
  const sp = new URLSearchParams(search)
  const get = (k: string) => sp.get(k)?.slice(0, 60).trim() || undefined
  const filters: CatalogueFilters = { q: get("q"), brand: get("brand"), category: get("category"), promo: sp.get("promo") === "1" }
  const out = new URLSearchParams()
  if (filters.q) out.set("q", filters.q)
  if (filters.brand) out.set("brand", filters.brand)
  if (filters.category) out.set("category", filters.category)
  if (filters.promo) out.set("promo", "1")
  return { filters, query: out.toString() }
}

/**
 * Model-to-model navigation on the motorcycle page: swipe left = next model,
 * swipe right = previous, in the admin's catalogue order (or the search
 * results the visitor came from). Stops at the first and last model.
 *
 * Only gestures that START outside the photos count: anything inside
 * [data-swipe-zone] (the gallery) belongs to the photos. Also ignored while
 * typing in a field, on form controls (e.g. the deposit slider), while a
 * menu/dropdown/dialog is open, while text is selected, and with a mouse.
 */
export function ModelSwipe({ current, order, children }: { current: string; order: NavItem[]; children: React.ReactNode }) {
  const router = useRouter()
  const [search, setSearch] = useState("")
  useEffect(() => { setSearch(window.location.search) }, []) // eslint-disable-line react-hooks/set-state-in-effect -- the URL query is only known in the browser (static page)

  const { list, query } = useMemo(() => {
    const { filters, query } = navFilters(search)
    if (!query) return { list: order, query: "" }
    const results = filterCatalogue(order, filters)
    // opened outside those results (e.g. an old link): fall back to the full catalogue
    return results.some((m) => m.slug === current) ? { list: results, query } : { list: order, query: "" }
  }, [search, order, current])

  const pos = list.findIndex((m) => m.slug === current)
  const prev = pos > 0 ? list[pos - 1] : null
  const next = pos >= 0 && pos < list.length - 1 ? list[pos + 1] : null
  const qs = query ? `?${query}` : ""
  const hrefOf = (m: NavItem) => `/motor/${m.slug}${qs}`

  const [drag, setDrag] = useState<number | null>(null)
  const [leaving, setLeaving] = useState<-1 | 1 | null>(null)
  const [entering, setEntering] = useState<-1 | 1 | null>(null)
  const [edge, setEdge] = useState<string | null>(null)
  const edgeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Slide the new model in from the side it came from (after a swipe/button).
  useLayoutEffect(() => {
    const dir = sessionStorage.getItem(ENTER_KEY)
    sessionStorage.removeItem(ENTER_KEY)
    if (dir !== "1" && dir !== "-1") return
    setEntering(Number(dir) as -1 | 1) // eslint-disable-line react-hooks/set-state-in-effect -- before first paint, no flash
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setEntering(null)))
    return () => cancelAnimationFrame(id)
  }, [])
  useEffect(() => () => clearTimeout(edgeTimer.current), [])

  function goTo(dir: -1 | 1) {
    const target = dir === 1 ? next : prev
    if (!target) {
      setEdge(dir === 1 ? "Ini model terakhir" : "Ini model pertama")
      clearTimeout(edgeTimer.current)
      edgeTimer.current = setTimeout(() => setEdge(null), 1400)
      return
    }
    setLeaving(dir)
    sessionStorage.setItem(ENTER_KEY, String(dir))
    router.push(hrefOf(target))
  }

  const ref = useSwipe<HTMLDivElement>({
    shouldStart: (e) => {
      if (list.length < 2 || leaving) return false
      const t = e.target as Element
      if (t.closest("[data-swipe-zone], input, textarea, select, [contenteditable=true], [data-no-swipe]")) return false
      if (document.querySelector('[aria-expanded="true"], dialog[open], [aria-modal="true"]')) return false
      if (document.activeElement?.matches("input, textarea, select, [contenteditable=true]")) return false
      if (window.getSelection()?.toString()) return false
      return true
    },
    onDrag: (dx) => setDrag((dx < 0 && !next) || (dx > 0 && !prev) ? resist(dx, 40) : dx * 0.5),
    onEnd: (dir) => { setDrag(null); if (dir) goTo(dir) },
  })

  const hint = drag === null ? null : drag < 0 ? (next ? `${next.brand} ${next.model}` : "Ini model terakhir") : (prev ? `${prev.brand} ${prev.model}` : "Ini model pertama")
  const hintStrength = drag === null ? 0 : Math.min(1, Math.abs(drag) / (MIN_PX * 0.5))
  const shift = leaving ? -leaving * 48 : entering ? entering * 32 : drag ?? 0

  const navButton = "grid size-10 shrink-0 place-items-center rounded-full border border-zinc-300 bg-white text-ink hover:bg-zinc-100"
  const disabled = "grid size-10 shrink-0 place-items-center rounded-full border border-zinc-200 text-zinc-300"

  return (
    <div ref={ref} data-testid="model-swipe" data-model={current} className="relative touch-pan-y touch-pinch-zoom">
      <nav aria-label="Navigasi model" className="mb-3 flex items-center justify-between gap-2">
        <Link href={`/katalog${qs}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-zinc-600 hover:text-ink">
          <ChevronLeft className="size-4" aria-hidden /> {query ? "Hasil carian" : "Katalog"}
        </Link>
        {pos >= 0 && list.length > 1 && (
          <div className="flex items-center gap-1.5">
            {prev ? (
              <Link href={hrefOf(prev)} onClick={() => sessionStorage.setItem(ENTER_KEY, "-1")} className={navButton}
                aria-label={`Model sebelumnya: ${prev.brand} ${prev.model}`} data-testid="model-prev"><ChevronLeft className="size-5" aria-hidden /></Link>
            ) : <span className={disabled} aria-hidden><ChevronLeft className="size-5" /></span>}
            <span className="min-w-14 text-center text-xs font-medium text-zinc-500 tabular-nums" data-testid="model-position">
              <span className="sr-only">Model </span>{pos + 1} / {list.length}
            </span>
            {next ? (
              <Link href={hrefOf(next)} onClick={() => sessionStorage.setItem(ENTER_KEY, "1")} className={navButton}
                aria-label={`Model seterusnya: ${next.brand} ${next.model}`} data-testid="model-next"><ChevronRight className="size-5" aria-hidden /></Link>
            ) : <span className={disabled} aria-hidden><ChevronRight className="size-5" /></span>}
          </div>
        )}
      </nav>
      {list.length > 1 && (
        <p className="mb-3 hidden text-xs text-zinc-500 [@media(pointer:coarse)]:block">
          Leret gambar untuk gambar lain · leret di luar gambar untuk model {query ? "lain dalam hasil carian" : "lain"}
        </p>
      )}

      <div
        className={cn(drag === null && "transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none")}
        style={{ transform: shift ? `translate3d(${shift}px, 0, 0)` : undefined, opacity: leaving || entering ? 0.35 : 1 }}>
        {children}
      </div>

      {/* swipe feedback: which model comes next (or that this is the end) */}
      {hint && (
        <div aria-hidden data-testid="swipe-hint"
          className={cn("pointer-events-none fixed top-1/2 z-40 max-w-[45vw] -translate-y-1/2 rounded-full bg-ink/90 px-3 py-2 text-xs font-semibold text-white shadow-lg",
            drag! < 0 ? "right-3" : "left-3")}
          style={{ opacity: hintStrength }}>
          {drag! < 0 ? <>{hint} ›</> : <>‹ {hint}</>}
        </div>
      )}
      <p role="status" aria-live="polite" data-testid="model-edge"
        className={cn("pointer-events-none fixed inset-x-0 bottom-24 z-40 mx-auto w-fit rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white shadow-lg transition-opacity",
          edge ? "opacity-100" : "opacity-0")}>
        {edge}
      </p>

      {pos >= 0 && list.length > 1 && (prev || next) && (
        <nav aria-label="Model lain" className="mt-10 grid grid-cols-2 gap-3 border-t border-zinc-200 pt-6">
          {prev ? (
            <Link href={hrefOf(prev)} onClick={() => sessionStorage.setItem(ENTER_KEY, "-1")}
              className="flex min-h-14 items-center gap-2 rounded-2xl border border-zinc-200 px-3 py-2 hover:bg-zinc-50">
              <ChevronLeft className="size-5 shrink-0 text-zinc-400" aria-hidden />
              <span className="min-w-0"><span className="block text-xs text-zinc-500">Sebelumnya</span><span className="block truncate text-sm font-semibold text-ink">{prev.brand} {prev.model}</span></span>
            </Link>
          ) : <span />}
          {next ? (
            <Link href={hrefOf(next)} onClick={() => sessionStorage.setItem(ENTER_KEY, "1")}
              className="flex min-h-14 items-center justify-end gap-2 rounded-2xl border border-zinc-200 px-3 py-2 text-right hover:bg-zinc-50">
              <span className="min-w-0"><span className="block text-xs text-zinc-500">Seterusnya</span><span className="block truncate text-sm font-semibold text-ink">{next.brand} {next.model}</span></span>
              <ChevronRight className="size-5 shrink-0 text-zinc-400" aria-hidden />
            </Link>
          ) : <span />}
        </nav>
      )}
    </div>
  )
}
