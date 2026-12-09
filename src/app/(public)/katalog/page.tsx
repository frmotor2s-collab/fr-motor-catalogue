import type { Metadata } from "next"

import { CatalogueFilters } from "@/components/public/catalogue-filters"
import { MotorcycleCard } from "@/components/public/motorcycle-card"
import { filterCatalogue, filterOptions, getCatalogue, getSettings } from "@/lib/data/public"
import { isWhatsAppConfigured } from "@/lib/whatsapp"

export const metadata: Metadata = {
  title: "Katalog Motor",
  description: "Senarai motosikal FR MOTOR dengan anggaran ansuran bulanan. Tapis mengikut jenama, kategori dan promosi.",
  alternates: { canonical: "/katalog" },
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.slice(0, 60) || undefined

export default async function CataloguePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const filters = { brand: one(sp.brand), category: one(sp.category), promo: one(sp.promo) === "1", q: one(sp.q) }
  const [{ whatsapp }, all] = await Promise.all([getSettings(), getCatalogue()])
  const items = filterCatalogue(all, filters)
  const { brands, categories } = filterOptions(all)
  const waCard = isWhatsAppConfigured(whatsapp) ? whatsapp : null

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <h1 className="text-3xl font-black text-ink sm:text-4xl">Katalog Motosikal</h1>
      <p className="mt-2 text-zinc-600">Pilih motosikal, kemudian kira anggaran ansuran mengikut deposit dan tempoh pilihan anda.</p>
      <div className="mt-6">
        <CatalogueFilters brands={brands} categories={categories} current={filters} />
      </div>
      <p className="mt-6 text-sm text-zinc-500" aria-live="polite">{items.length} motosikal dijumpai</p>
      {items.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-zinc-500">
          Tiada motosikal sepadan dengan carian anda.
        </p>
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((m, i) => <MotorcycleCard key={m.id} item={m} whatsapp={waCard} priority={i < 2} />)}
        </div>
      )}
    </div>
  )
}
