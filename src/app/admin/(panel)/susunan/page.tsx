import { Card, EmptyState, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { storagePublicUrl } from "@/lib/env"
import { createClient } from "@/lib/supabase/server"

import { SortList } from "./sort-list"

export const metadata = { title: "Susunan Katalog" }

type ImageRow = { storage_path: string; is_primary: boolean }

export default async function CatalogueOrderPage() {
  await requireAdmin()
  const db = await createClient()
  const { data } = await db
    .from("motorcycles")
    .select("id, brand, model, category, is_active, display_order, motorcycle_images(storage_path, is_primary)")
    .order("display_order")
    .order("brand")
    .order("model")
  const rows = (data ?? []).map((m) => {
    const img = (m.motorcycle_images as ImageRow[]).find((i) => i.is_primary) ?? (m.motorcycle_images as ImageRow[])[0]
    return { id: m.id, name: `${m.brand} ${m.model}`, category: m.category, image: img ? storagePublicUrl(img.storage_path) : null, active: m.is_active }
  })
  const active = rows.filter((r) => r.active)
  const inactive = rows.filter((r) => !r.active)

  return (
    <>
      <PageTitle title="Susunan Katalog"
        description="Seret untuk menyusun model aktif mengikut keutamaan. Nombor 1 dipaparkan paling atas dalam katalog pelanggan. Tekan Simpan Susunan untuk menggunakan susunan baharu." />
      {active.length === 0 ? (
        <EmptyState title="Tiada motosikal aktif">Aktifkan motosikal di menu Motosikal untuk menyusunnya di sini.</EmptyState>
      ) : (
        <SortList items={active} />
      )}
      {inactive.length > 0 && (
        <Card className="mt-6">
          <h2 className="font-bold">Tidak aktif ({inactive.length})</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Tidak dipaparkan kepada pelanggan dan tidak menjejaskan susunan di atas. Selepas mengaktifkan semula, semak kedudukannya di sini.
          </p>
          <ul className="mt-3 flex flex-wrap gap-2 text-sm">
            {inactive.map((r) => <li key={r.id} className="rounded-lg bg-zinc-100 px-2.5 py-1 text-zinc-600">{r.name}</li>)}
          </ul>
        </Card>
      )}
    </>
  )
}
