import Link from "next/link"
import { notFound } from "next/navigation"
import { ExternalLink } from "lucide-react"

import { Badge, Card, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { loadPlanOptions } from "@/lib/data/admin"
import { storagePublicUrl } from "@/lib/env"
import { createClient } from "@/lib/supabase/server"

import { MotorcycleEditor } from "../motorcycle-editor"

export const metadata = { title: "Edit motosikal" }

const rmText = (sen: number | null | undefined) => (sen === null || sen === undefined ? "" : String(sen / 100))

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
    db.from("motorcycles").select("id, brand, category, is_active, display_order").order("display_order").order("brand").order("model"),
    isOwner ? db.from("motorcycle_prices").select("selling_price_sen").eq("motorcycle_id", id).maybeSingle() : Promise.resolve({ data: null }),
    isOwner ? loadPlanOptions(db) : Promise.resolve([]),
  ])
  const brands = [...new Set((all ?? []).map((d) => d.brand))].sort()
  const categories = [...new Set((all ?? []).map((d) => d.category).filter(Boolean))].sort()
  const name = `${m.brand} ${m.model}`
  const images = [...m.motorcycle_images]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
    .map((i) => ({ id: i.id, url: storagePublicUrl(i.storage_path)!, alt: i.alt_text, isPrimary: i.is_primary }))
  const activeOrder = (all ?? []).filter((x) => x.is_active).map((x) => x.id)
  const position = m.is_active ? activeOrder.indexOf(m.id) + 1 || null : null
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
          {sp.created ? "Motosikal dicipta." : "Salinan dicipta (tidak aktif, tanpa gambar)."} {isOwner ? "Lengkapkan gambar, spesifikasi, pembiayaan dan harga tunai di bawah, kemudian tekan SIMPAN SEMUA." : "Lengkapkan gambar dan spesifikasi di bawah, kemudian tekan SIMPAN SEMUA. Owner perlu menetapkan harga & pembiayaan."}
        </p>
      )}

      <MotorcycleEditor
        isOwner={isOwner}
        brands={brands}
        categories={categories}
        plans={plans}
        images={images}
        position={position}
        initial={{
          id: m.id,
          content: {
            brand: m.brand, model: m.model, slug: m.slug, category: m.category, short_description: m.short_description,
            description: m.description, whatsapp_message: m.whatsapp_message, is_active: m.is_active,
          },
          stock: { stock_status: m.stock_status ?? "", preorder_wait: m.preorder_wait ?? "", stock_note: m.stock_note ?? "" },
          specs: [...m.motorcycle_specifications].sort((a, b) => a.sort_order - b.sort_order).map(({ label, value }) => ({ label, value })),
          pricing: isOwner
            ? {
                selling_price: rmText(price.data?.selling_price_sen), deposit_min: rmText(m.deposit_min_sen),
                deposit_max: rmText(m.deposit_max_sen), deposit_step: rmText(m.deposit_step_sen),
                cash_price: rmText(m.cash_price_sen), cash_discount: m.cash_discount_sen ? rmText(m.cash_discount_sen) : "",
                insurance_min: rmText(m.insurance_min_sen), insurance_max: rmText(m.insurance_max_sen),
              }
            : null,
        }}
        extra={
          <Card>
            <h2 className="text-lg font-bold">Promosi</h2>
            <p className="mt-1 mb-3 text-sm text-zinc-500">Promosi diurus di menu Promosi; pilih motosikal yang terlibat di sana.</p>
            {promos.length === 0 ? <p className="text-sm text-zinc-500">Tiada promosi.</p> : (
              <ul className="space-y-1 text-sm">
                {promos.map((p) => <li key={p.id}><Link href={`/admin/promosi/${p.id}`} className="font-medium underline">{p.title}</Link> {p.is_active ? <Badge tone="green">Aktif</Badge> : <Badge>Tidak aktif</Badge>}</li>)}
              </ul>
            )}
            <Link href="/admin/promosi/baru" className="mt-3 inline-block text-sm font-semibold underline">Cipta promosi baharu</Link>
          </Card>
        }
      />
    </>
  )
}
