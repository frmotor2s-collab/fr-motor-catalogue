import type { Metadata } from "next"

import { CatalogueBrowser } from "@/components/public/catalogue-browser"
import { GRID_BOOT_SCRIPT } from "@/lib/catalogue-filter"
import { getCatalogue, getSettings } from "@/lib/data/public"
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
  const waCard = isWhatsAppConfigured(whatsapp) ? whatsapp : null

  return (
    // data-grid (phone view 1 / 2 / 4) is set by the boot script before paint and by the switcher.
    <div data-catalogue className="mx-auto max-w-6xl px-4 pt-8 pb-10 sm:pt-12 sm:pb-14" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: GRID_BOOT_SCRIPT }} />
      <h1 className="text-3xl font-black text-ink sm:text-4xl">Katalog Motosikal</h1>
      <p className="mt-2 text-zinc-600">Pilih motosikal, kemudian kira anggaran ansuran mengikut deposit dan tempoh pilihan anda.</p>
      <div className="mt-4 sm:mt-6">
        {/* items keep the admin's "Susunan Katalog" order; filtering never re-sorts */}
        <CatalogueBrowser key={JSON.stringify(filters)} items={all} whatsapp={waCard} initial={filters} />
      </div>
    </div>
  )
}
