import Link from "next/link"

import { EmptyState, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { getCatalogue, getGiftPackages, getSettings } from "@/lib/data/public"
import { storagePublicUrl } from "@/lib/env"
import { PACKAGES } from "@/lib/finance/plan-pricing"
import { displayPhone } from "@/lib/poster/content"
import { createClient } from "@/lib/supabase/server"
import { formatDateMY, todayMYT } from "@/lib/utils"
import { isWhatsAppConfigured } from "@/lib/whatsapp"

import { PosterStudio, type PosterMotor } from "./poster-studio"

export const metadata = { title: "Poster Quotation" }

export default async function PosterPage() {
  const admin = await requireAdmin()
  const db = await createClient()
  const [catalogue, gifts, { site, whatsapp }, { data: deposits }] = await Promise.all([
    getCatalogue(),
    getGiftPackages(),
    getSettings(),
    db.from("motorcycles").select("id, deposit_min_sen, deposit_max_sen, deposit_step_sen").eq("is_active", true),
  ])
  const depositById = new Map((deposits ?? []).map((d) => [d.id, { minSen: d.deposit_min_sen, maxSen: d.deposit_max_sen, stepSen: d.deposit_step_sen }]))
  const motors: PosterMotor[] = catalogue.flatMap((m) => {
    const deposit = depositById.get(m.id)
    if (!deposit) return []
    return [{
      id: m.id, brand: m.brand, model: m.model, slug: m.slug, deposit, cash: m.cash, insurance: m.insurance, stock: m.stock?.status ?? null,
      promotion: m.promotions[0]?.title ?? null, images: m.images.map((i) => i.url),
    }]
  })

  return (
    <>
      <PageTitle title="Poster Quotation" description="Pilih motosikal dan poster A5 terus siap. Harga, ansuran, hadiah dan gambar diambil daripada katalog." />
      {motors.length === 0 ? (
        <EmptyState title="Belum ada motosikal aktif"><Link className="font-semibold text-zinc-900 underline" href="/admin/motor">Buka senarai motosikal</Link></EmptyState>
      ) : (
        <PosterStudio
          motors={motors}
          gifts={{ A: gifts.A.items.map((g) => g.name), B: gifts.B.items.map((g) => g.name), C: gifts.C.items.map((g) => g.name) } satisfies Record<(typeof PACKAGES)[number], string[]>}
          business={{ name: site.business_name || "FR MOTOR", address: site.address.replace(/\s+/g, " ").trim(), logo: storagePublicUrl(site.logo_path) }}
          defaults={{ name: admin.full_name, phone: isWhatsAppConfigured(whatsapp) ? displayPhone(whatsapp.country_code, whatsapp.phone_number) : "" }}
          storageKey={`poster-advisor-${admin.id}`}
          issuedOn={formatDateMY(todayMYT())}
        />
      )}
    </>
  )
}
