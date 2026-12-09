import Image from "next/image"
import Link from "next/link"
import { Bike, Plus } from "lucide-react"

import { Badge, buttonClass, Card, EmptyState, inputClass, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { storagePublicUrl } from "@/lib/env"
import { formatRM } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

import { ActiveToggle } from "./row-actions"

export const metadata = { title: "Motosikal" }

type SP = Promise<{ q?: string; brand?: string; status?: string; deleted?: string }>

export default async function MotorcycleListPage({ searchParams }: { searchParams: SP }) {
  const admin = await requireAdmin()
  const sp = await searchParams
  const q = (sp.q ?? "").trim().slice(0, 60).toLowerCase()
  const db = await createClient()

  const [{ data: motos }, prices, plans] = await Promise.all([
    db.from("motorcycles")
      .select("id, brand, model, slug, category, is_active, display_order, financing_plan_id, updated_at, motorcycle_images(storage_path, is_primary)")
      .order("display_order").order("brand").order("model"),
    admin.role === "owner" ? db.from("motorcycle_prices").select("motorcycle_id, selling_price_sen") : Promise.resolve({ data: [] }),
    admin.role === "owner" ? db.from("financing_plans").select("id, name") : Promise.resolve({ data: [] }),
  ])
  const all = motos ?? []
  const priceBy = new Map((prices.data ?? []).map((p) => [p.motorcycle_id, p.selling_price_sen]))
  const planBy = new Map((plans.data ?? []).map((p) => [p.id, p.name]))
  const brands = [...new Set(all.map((m) => m.brand))].sort()
  const list = all.filter(
    (m) =>
      (!q || `${m.brand} ${m.model} ${m.slug} ${m.category}`.toLowerCase().includes(q)) &&
      (!sp.brand || m.brand === sp.brand) &&
      (!sp.status || (sp.status === "active" ? m.is_active : !m.is_active))
  )

  return (
    <>
      <PageTitle title="Motosikal" description={`${all.length} motosikal dalam katalog`}
        actions={<Link href="/admin/motor/baru" className={buttonClass()}><Plus className="size-4" /> Tambah motosikal</Link>} />
      {sp.deleted && <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Motosikal dipadam.</p>}

      <form className="mb-4 grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]" role="search">
        <input name="q" defaultValue={sp.q} placeholder="Cari jenama, model, slug…" aria-label="Cari" className={inputClass} />
        <select name="brand" defaultValue={sp.brand ?? ""} aria-label="Jenama" className={inputClass}>
          <option value="">Semua jenama</option>
          {brands.map((b) => <option key={b}>{b}</option>)}
        </select>
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className={inputClass}>
          <option value="">Semua status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Tidak aktif</option>
        </select>
        <button className={buttonClass("secondary")}>Tapis</button>
      </form>

      {list.length === 0 ? (
        <EmptyState title={all.length ? "Tiada padanan" : "Belum ada motosikal"}>
          {!all.length && <>Tambah secara manual atau gunakan <Link href="/admin/import" className="underline">Import Excel</Link>.</>}
        </EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-left text-xs font-semibold text-zinc-500 uppercase">
              <tr>
                <th className="px-4 py-3">Motosikal</th>
                <th className="px-4 py-3">Kategori</th>
                {admin.role === "owner" && <th className="px-4 py-3">Harga jualan (dalaman)</th>}
                {admin.role === "owner" && <th className="px-4 py-3">Pelan</th>}
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {list.map((m) => {
                const img = m.motorcycle_images.find((i) => i.is_primary) ?? m.motorcycle_images[0]
                const price = priceBy.get(m.id)
                return (
                  <tr key={m.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/motor/${m.id}`} className="flex items-center gap-3">
                        <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-100">
                          {img ? <Image src={storagePublicUrl(img.storage_path)!} alt="" fill sizes="48px" className="object-contain" /> : <Bike className="size-5 text-zinc-400" />}
                        </span>
                        <span>
                          <span className="block font-semibold hover:underline">{m.brand} {m.model}</span>
                          <span className="block text-xs text-zinc-500">/motor/{m.slug}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">{m.category || "—"}</td>
                    {admin.role === "owner" && <td className="px-4 py-3">{price ? formatRM(price) : <Badge tone="amber">Tiada harga</Badge>}</td>}
                    {admin.role === "owner" && <td className="px-4 py-3">{m.financing_plan_id ? planBy.get(m.financing_plan_id) : <Badge tone="amber">Tiada pelan</Badge>}</td>}
                    <td className="px-4 py-3"><ActiveToggle id={m.id} active={m.is_active} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  )
}
