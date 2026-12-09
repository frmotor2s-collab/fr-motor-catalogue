import Link from "next/link"
import { notFound } from "next/navigation"
import { ExternalLink } from "lucide-react"

import { Badge, Card, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { loadPlanOptions } from "@/lib/data/admin"
import { storagePublicUrl } from "@/lib/env"
import { createClient } from "@/lib/supabase/server"

import { ContentForm } from "../content-form"
import { DangerZone } from "../danger-zone"
import { ImageManager } from "../image-manager"
import { PricingForm } from "../pricing-form"
import { SpecsForm } from "../specs-form"

export const metadata = { title: "Edit motosikal" }

function Section({ title, description, children, id }: { title: string; description?: string; children: React.ReactNode; id?: string }) {
  return (
    <Card id={id} className="scroll-mt-20">
      <h2 className="text-lg font-bold">{title}</h2>
      {description && <p className="mt-1 mb-4 text-sm text-zinc-500">{description}</p>}
      {!description && <div className="mb-4" />}
      {children}
    </Card>
  )
}

export default async function EditMotorcyclePage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string; duplicated?: string }>
}) {
  const admin = await requireAdmin()
  const { id } = await params
  const sp = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const db = await createClient()
  const isOwner = admin.role === "owner"

  const { data: m } = await db
    .from("motorcycles")
    .select("*, motorcycle_specifications(label, value, sort_order), motorcycle_images(id, storage_path, alt_text, is_primary, sort_order, created_at), promotion_motorcycles(promotions(id, title, is_active, starts_on, ends_on))")
    .eq("id", id)
    .maybeSingle()
  if (!m) notFound()

  const [{ data: all }, price, plans] = await Promise.all([
    db.from("motorcycles").select("brand, category"),
    isOwner ? db.from("motorcycle_prices").select("selling_price_sen").eq("motorcycle_id", id).maybeSingle() : Promise.resolve({ data: null }),
    isOwner ? loadPlanOptions(db) : Promise.resolve([]),
  ])
  const brands = [...new Set((all ?? []).map((d) => d.brand))].sort()
  const categories = [...new Set((all ?? []).map((d) => d.category).filter(Boolean))].sort()
  const name = `${m.brand} ${m.model}`
  const images = [...m.motorcycle_images]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
    .map((i) => ({ id: i.id, url: storagePublicUrl(i.storage_path)!, alt: i.alt_text, isPrimary: i.is_primary }))
  const promos = m.promotion_motorcycles.map((p) => p.promotions).filter(Boolean) as { id: string; title: string; is_active: boolean }[]

  return (
    <>
      <PageTitle title={name}
        description={m.is_active ? "Aktif — dipaparkan di laman awam" : "Tidak aktif — tidak dipaparkan"}
        actions={
          <>
            {m.is_active && <a href={`/motor/${m.slug}`} target="_blank" className="inline-flex items-center gap-1 text-sm font-semibold underline">Lihat di laman <ExternalLink className="size-3.5" /></a>}
            <Link href="/admin/motor" className="text-sm font-semibold underline">Semua motosikal</Link>
          </>
        } />
      {(sp.created || sp.duplicated) && (
        <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">
          {sp.created ? "Motosikal dicipta." : "Salinan dicipta (tidak aktif, tanpa gambar)."} {isOwner ? "Seterusnya: tetapkan harga & pembiayaan, spesifikasi dan gambar." : "Seterusnya: spesifikasi dan gambar. Owner perlu menetapkan harga & pembiayaan."}
        </p>
      )}

      <div className="space-y-6">
        <Section title="Maklumat asas">
          <ContentForm brands={brands} categories={categories} values={{
            id: m.id, brand: m.brand, model: m.model, slug: m.slug, category: m.category,
            short_description: m.short_description, description: m.description, whatsapp_message: m.whatsapp_message,
            display_order: m.display_order, is_active: m.is_active,
          }} />
        </Section>

        {isOwner ? (
          <Section id="harga" title="Harga & pembiayaan (sulit)" description="Hanya Owner boleh menukar bahagian ini. Harga jualan pembiayaan kekal sulit; harga tunai dan anggaran insurans dipaparkan kepada pelanggan.">
            <PricingForm id={m.id} plans={plans} values={{
              selling_price_sen: price.data?.selling_price_sen ?? null, deposit_min_sen: m.deposit_min_sen,
              deposit_max_sen: m.deposit_max_sen, deposit_step_sen: m.deposit_step_sen, financing_plan_id: m.financing_plan_id,
              cash_price_sen: m.cash_price_sen, cash_discount_sen: m.cash_discount_sen,
              insurance_min_sen: m.insurance_min_sen, insurance_max_sen: m.insurance_max_sen,
            }} />
          </Section>
        ) : (
          <Section title="Harga & pembiayaan">
            <p className="text-sm text-zinc-600">Ditetapkan oleh Owner. {m.financing_plan_id ? <Badge tone="green">Pelan ditetapkan</Badge> : <Badge tone="amber">Belum ditetapkan</Badge>}</p>
          </Section>
        )}

        <Section title="Gambar" description="Gambar utama dipaparkan pada kad katalog. Gambar lain dipaparkan dalam galeri.">
          <ImageManager motorcycleId={m.id} name={name} images={images} />
        </Section>

        <Section title="Spesifikasi">
          <SpecsForm id={m.id} specs={[...m.motorcycle_specifications].sort((a, b) => a.sort_order - b.sort_order).map(({ label, value }) => ({ label, value }))} />
        </Section>

        <Section title="Promosi" description="Promosi diurus di menu Promosi; pilih motosikal yang terlibat di sana.">
          {promos.length === 0 ? <p className="text-sm text-zinc-500">Tiada promosi.</p> : (
            <ul className="space-y-1 text-sm">
              {promos.map((p) => <li key={p.id}><Link href={`/admin/promosi/${p.id}`} className="font-medium underline">{p.title}</Link> {p.is_active ? <Badge tone="green">Aktif</Badge> : <Badge>Tidak aktif</Badge>}</li>)}
            </ul>
          )}
          <Link href="/admin/promosi/baru" className="mt-3 inline-block text-sm font-semibold underline">Cipta promosi baharu</Link>
        </Section>

        <Section title="Tindakan">
          <DangerZone id={m.id} name={name} active={m.is_active} canDelete={isOwner} />
        </Section>
      </div>
    </>
  )
}
