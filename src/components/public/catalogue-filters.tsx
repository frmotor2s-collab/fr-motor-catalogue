"use client"

import { Search } from "lucide-react"
import { useRef } from "react"

/** Plain GET form (works without JavaScript); selects auto-submit when JS is on. */
export function CatalogueFilters({
  brands, categories, current,
}: {
  brands: string[]
  categories: string[]
  current: { brand?: string; category?: string; promo?: boolean; q?: string }
}) {
  const formRef = useRef<HTMLFormElement>(null)
  const submit = () => formRef.current?.requestSubmit()
  const selectCls = "min-h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base sm:text-sm"

  return (
    <form ref={formRef} action="/katalog" method="get" role="search" aria-label="Tapis katalog"
      className="grid gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto_auto]">
      <label className="relative">
        <span className="sr-only">Cari model</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-zinc-400" aria-hidden />
        <input type="search" name="q" defaultValue={current.q} placeholder="Cari model…" maxLength={60}
          className="min-h-12 w-full rounded-xl border border-zinc-300 pr-3 pl-10 text-base sm:text-sm" />
      </label>
      <label>
        <span className="sr-only">Jenama</span>
        <select name="brand" defaultValue={current.brand ?? ""} onChange={submit} className={selectCls}>
          <option value="">Semua jenama</option>
          {brands.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </label>
      <label>
        <span className="sr-only">Kategori</span>
        <select name="category" defaultValue={current.category ?? ""} onChange={submit} className={selectCls}>
          <option value="">Semua kategori</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <label className="flex min-h-12 items-center gap-2 rounded-xl border border-zinc-300 px-3 text-sm font-medium">
        <input type="checkbox" name="promo" value="1" defaultChecked={current.promo} onChange={submit} className="size-5 accent-brand" />
        Promosi sahaja
      </label>
      <button type="submit" className="min-h-12 rounded-xl bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-soft">Cari</button>
    </form>
  )
}
