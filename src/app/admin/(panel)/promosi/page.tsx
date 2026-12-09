import Link from "next/link"
import { Plus } from "lucide-react"

import { Badge, buttonClass, Card, EmptyState, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDateMY, todayMYT } from "@/lib/utils"

export const metadata = { title: "Promosi" }

export default async function PromotionsAdminPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await requireAdmin()
  const sp = await searchParams
  const db = await createClient()
  const { data } = await db.from("promotions").select("id, title, badge_label, is_active, starts_on, ends_on, promotion_motorcycles(motorcycle_id)").order("display_order").order("created_at", { ascending: false })
  const today = todayMYT()
  const status = (p: { is_active: boolean; starts_on: string | null; ends_on: string | null }) =>
    !p.is_active ? <Badge>Tidak aktif</Badge>
      : p.starts_on && p.starts_on > today ? <Badge tone="blue">Akan datang</Badge>
      : p.ends_on && p.ends_on < today ? <Badge tone="amber">Tamat</Badge>
      : <Badge tone="green">Berjalan</Badge>

  return (
    <>
      <PageTitle title="Promosi" actions={<Link href="/admin/promosi/baru" className={buttonClass()}><Plus className="size-4" /> Cipta promosi</Link>} />
      {sp.deleted && <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Promosi dipadam.</p>}
      {(data ?? []).length === 0 ? <EmptyState title="Belum ada promosi" /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-left text-xs font-semibold text-zinc-500 uppercase">
              <tr><th className="px-4 py-3">Promosi</th><th className="px-4 py-3">Tempoh</th><th className="px-4 py-3">Motosikal</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data!.map((p) => (
                <tr key={p.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-3"><Link href={`/admin/promosi/${p.id}`} className="font-semibold hover:underline">{p.title}</Link><span className="block text-xs text-zinc-500">{p.badge_label}</span></td>
                  <td className="px-4 py-3 text-xs">{p.starts_on ? formatDateMY(p.starts_on) : "—"} → {p.ends_on ? formatDateMY(p.ends_on) : "—"}</td>
                  <td className="px-4 py-3">{p.promotion_motorcycles.length}</td>
                  <td className="px-4 py-3">{status(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  )
}
