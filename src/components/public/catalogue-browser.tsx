"use client"

import { Search, SlidersHorizontal, X } from "lucide-react"
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react"

import {
  DEFAULT_GRID, filterCatalogue, filterOptions, GRID_STORAGE_KEY, isGridMode,
  type CatalogueFilters, type GridMode,
} from "@/lib/catalogue-filter"
import type { CatalogueItem } from "@/lib/data/public"
import type { WhatsAppConfig } from "@/lib/whatsapp"
import { cn } from "@/lib/utils"

import { MotorcycleCard } from "./motorcycle-card"

type WaCard = (WhatsAppConfig & { motorcycle_message: string }) | null

/** Image `sizes` per phone view (tablet/desktop unchanged). */
const SIZES: Record<GridMode, string> = {
  "1": "(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw",
  "2": "(min-width:1024px) 33vw, 50vw",
  "4": "(min-width:1024px) 33vw, 50vw",
}

function GridIcon({ mode }: { mode: GridMode }) {
  // Simple, unambiguous pictograms: 1 large block, 2 columns, 2 × 2.
  const r = { "1": [[3, 3, 18, 18]], "2": [[3, 3, 8, 18], [13, 3, 8, 18]], "4": [[3, 3, 8, 8], [13, 3, 8, 8], [3, 13, 8, 8], [13, 13, 8, 8]] }[mode]
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      {r.map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="1.5" fill="currentColor" />)}
    </svg>
  )
}

const GRID_LABEL: Record<GridMode, string> = { "1": "1 model sebaris", "2": "2 model sebaris", "4": "4 model (2 × 2)" }
const NEXT_GRID: Record<GridMode, GridMode> = { "1": "2", "2": "4", "4": "1" }
/** Active look of each switcher button, driven by CSS so it is right before hydration too. */
const GRID_ACTIVE: Record<GridMode, string> = {
  "1": "m1:bg-ink m1:text-white m1:shadow",
  "2": "m2:bg-ink m2:text-white m2:shadow",
  "4": "m4:bg-ink m4:text-white m4:shadow",
}

export function CatalogueBrowser({
  items, whatsapp, initial,
}: {
  items: CatalogueItem[]
  whatsapp: WaCard
  initial: CatalogueFilters
}) {
  const [q, setQ] = useState(initial.q ?? "")
  const [brand, setBrand] = useState(initial.brand ?? "")
  const [category, setCategory] = useState(initial.category ?? "")
  const [promo, setPromo] = useState(Boolean(initial.promo))
  const [panelOpen, setPanelOpen] = useState(Boolean(initial.brand || initial.category || initial.promo))
  const [mode, setMode] = useState<GridMode>(DEFAULT_GRID)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const firstRun = useRef(true)

  const deferredQ = useDeferredValue(q)
  const { brands, categories } = useMemo(() => filterOptions(items), [items])
  const shown = useMemo(
    () => filterCatalogue(items, { q: deferredQ, brand: brand || undefined, category: category || undefined, promo }),
    [items, deferredQ, brand, category, promo]
  )
  // carried to the model page so its swipe/next/previous follow these results
  const navQuery = useMemo(() => {
    const sp = new URLSearchParams()
    if (deferredQ.trim()) sp.set("q", deferredQ.trim().slice(0, 60))
    if (brand) sp.set("brand", brand)
    if (category) sp.set("category", category)
    if (promo) sp.set("promo", "1")
    return sp.toString()
  }, [deferredQ, brand, category, promo])
  const activeFilters = (brand ? 1 : 0) + (category ? 1 : 0) + (promo ? 1 : 0)
  const anyFilter = activeFilters > 0 || q.trim() !== ""

  // Sync the saved view: the inline boot script already applied it before paint
  // on a full page load; after client-side navigation we apply it here.
  useEffect(() => {
    rootRef.current?.setAttribute("data-ready", "") // interactive (used by tests)
    const wrap = rootRef.current?.closest<HTMLElement>("[data-catalogue]")
    let saved: string | null = wrap?.getAttribute("data-grid") ?? null
    if (!isGridMode(saved)) {
      try { saved = localStorage.getItem(GRID_STORAGE_KEY) } catch { saved = null }
    }
    if (isGridMode(saved)) {
      wrap?.setAttribute("data-grid", saved)
      setMode(saved) // a browser-only preference, read after hydration
    }
  }, [])

  // Keep the address bar in step (shareable, survives reload/back) without a reload.
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return }
    const sp = new URLSearchParams()
    if (deferredQ.trim()) sp.set("q", deferredQ.trim().slice(0, 60))
    if (brand) sp.set("brand", brand)
    if (category) sp.set("category", category)
    if (promo) sp.set("promo", "1")
    const qs = sp.toString()
    window.history.replaceState(window.history.state, "", qs ? `/katalog?${qs}` : "/katalog")
  }, [deferredQ, brand, category, promo])

  function chooseGrid(next: GridMode) {
    const wrap = rootRef.current?.closest<HTMLElement>("[data-catalogue]")
    if (!wrap) return
    // Only the cards below change, so the switcher stays under the visitor's finger (no jump).
    wrap.setAttribute("data-grid", next)
    setMode(next)
    try { localStorage.setItem(GRID_STORAGE_KEY, next) } catch { /* private mode: the choice lasts for this visit */ }
  }

  function resetAll() {
    setQ(""); setBrand(""); setCategory(""); setPromo(false)
    inputRef.current?.focus()
  }

  const selectCls = "min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base sm:text-sm lg:w-44"

  return (
    <div ref={rootRef}>
      <div data-testid="catalogue-toolbar"
        className="sticky top-16 z-30 -mx-4 border-b border-zinc-200 bg-white/95 px-4 py-2 backdrop-blur supports-[backdrop-filter]:bg-white/85 sm:py-3">
        <form action="/katalog" method="get" role="search" aria-label="Cari dan tapis katalog"
          onSubmit={(e) => { e.preventDefault(); inputRef.current?.blur() }}
          className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Cari model atau jenama</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-zinc-400" aria-hidden />
            <input ref={inputRef} type="search" name="q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={60}
              placeholder="Cari model…" enterKeyHint="search" autoComplete="off" data-testid="catalogue-search"
              className="min-h-11 w-full rounded-full border border-zinc-300 bg-white pr-11 pl-10 text-base [&::-webkit-search-cancel-button]:hidden sm:text-sm" />
            {q && (
              <button type="button" onClick={() => { setQ(""); inputRef.current?.focus() }} aria-label="Padam carian" data-testid="search-clear"
                className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-ink">
                <X className="size-5" aria-hidden />
              </button>
            )}
          </label>

          <button type="button" onClick={() => setPanelOpen((v) => !v)} aria-expanded={panelOpen} aria-controls="katalog-tapis"
            aria-label={activeFilters ? `Tapis (${activeFilters} aktif)` : "Tapis jenama, kategori, promosi"} data-testid="filter-toggle"
            className={cn("relative grid size-11 shrink-0 place-items-center rounded-full border lg:hidden",
              panelOpen || activeFilters ? "border-ink bg-ink text-white" : "border-zinc-300 bg-white text-ink")}>
            <SlidersHorizontal className="size-5" aria-hidden />
            {activeFilters > 0 && (
              <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-brand text-[11px] font-bold text-white" aria-hidden>
                {activeFilters}
              </span>
            )}
          </button>

          {/* Phones: one-tap view change that stays reachable while scrolling (1 → 2 → 4 → 1). */}
          <button type="button" onClick={() => chooseGrid(NEXT_GRID[mode])} data-testid="grid-cycle"
            aria-label={`Tukar paparan (sekarang: ${GRID_LABEL[mode]})`} title="Tukar paparan"
            className="grid size-11 shrink-0 place-items-center rounded-full border border-zinc-300 bg-white text-ink sm:hidden">
            {/* icon follows the CSS state so it is right before hydration too */}
            <span className="hidden m1:block"><GridIcon mode="1" /></span>
            <span className="hidden m2:block"><GridIcon mode="2" /></span>
            <span className="hidden m4:block"><GridIcon mode="4" /></span>
          </button>

          <div id="katalog-tapis"
            className={cn("basis-full gap-2 lg:flex lg:basis-auto", panelOpen ? "grid grid-cols-2 pt-1 lg:pt-0" : "hidden")}>
            <label>
              <span className="sr-only">Jenama</span>
              <select name="brand" value={brand} onChange={(e) => setBrand(e.target.value)} className={selectCls} data-testid="filter-brand">
                <option value="">Semua jenama</option>
                {brands.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">Kategori</span>
              <select name="category" value={category} onChange={(e) => setCategory(e.target.value)} className={selectCls}>
                <option value="">Semua kategori</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="col-span-2 flex min-h-11 items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3 text-sm font-medium whitespace-nowrap">
              <input type="checkbox" name="promo" value="1" checked={promo} onChange={(e) => setPromo(e.target.checked)} className="size-5 accent-brand" />
              Promosi sahaja
            </label>
          </div>
          <noscript><button type="submit" className="min-h-11 rounded-full bg-ink px-5 text-sm font-semibold text-white">Cari</button></noscript>
        </form>
      </div>

      <div className="mt-3 flex min-h-11 items-center justify-between gap-3 text-sm sm:mt-4">
        <p className="text-zinc-500">
          <span aria-live="polite" data-testid="result-count">{shown.length} motosikal dijumpai</span>
          {anyFilter && (
            <button type="button" onClick={resetAll} className="ml-2 inline-flex min-h-11 items-center font-semibold text-brand hover:underline">Set semula</button>
          )}
        </p>
        <div role="group" aria-label="Paparan katalog" className="flex shrink-0 gap-0.5 rounded-full bg-zinc-100 p-0.5 sm:hidden" data-testid="grid-switcher">
          {(["1", "2", "4"] as const).map((g) => (
            <button key={g} type="button" onClick={() => chooseGrid(g)} aria-pressed={mode === g} aria-label={GRID_LABEL[g]} title={GRID_LABEL[g]}
              data-grid-option={g}
              className={cn("grid size-10 place-items-center rounded-full text-zinc-500 transition-colors", GRID_ACTIVE[g])}>
              <GridIcon mode={g} />
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-zinc-300 p-8 text-center text-zinc-500" data-testid="no-results">
          <p>Tiada motosikal sepadan dengan carian anda.</p>
          <p className="mt-1 text-sm">Cuba nama model atau jenama lain, atau padam tapisan.</p>
          <button type="button" onClick={resetAll}
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-soft">
            Padam carian &amp; tapisan
          </button>
        </div>
      ) : (
        <div data-testid="catalogue-grid"
          className="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 m2:grid-cols-2 m2:gap-3 m4:grid-cols-2 m4:gap-2">
          {shown.map((m, i) => <MotorcycleCard key={m.id} item={m} whatsapp={whatsapp} priority={i < 2} sizes={SIZES[mode]} navQuery={navQuery} />)}
        </div>
      )}
    </div>
  )
}
