import Link from "next/link"
import { Plus } from "lucide-react"

import { Badge, buttonClass, Card, EmptyState, PageTitle } from "@/components/admin/ui"
import { requireOwner } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

export const metadata = { title: "Pelan Pembiayaan" }

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await requireOwner()
  const sp = await searchParams
  const db = await createClient()
  const [{ data: plans }, { data: motos }] = await Promise.all([
    db.from("financing_plans").select("id, name, provider_name, method, annual_rate_percent, is_active, financing_durations(months)").order("name"),
    db.from("motorcycles").select("financing_plan_id"),
  ])
  const usage = new Map<string, number>()
  for (const m of motos ?? []) if (m.financing_plan_id) usage.set(m.financing_plan_id, (usage.get(m.financing_plan_id) ?? 0) + 1)

  return (
    <>
      <PageTitle title="Pelan Pembiayaan" description="Sulit — hanya Owner. Kadar dan faktor tidak pernah dihantar ke pelayar pelanggan."
        actions={<Link href="/admin/pembiayaan/baru" className={buttonClass()}><Plus className="size-4" /> Cipta pelan</Link>} />
      {sp.deleted && <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Pelan dipadam.</p>}
      {(plans ?? []).length === 0 ? (
        <EmptyState title="Belum ada pelan pembiayaan">Cipta pelan dengan kadar yang diluluskan oleh penyedia pembiayaan anda, kemudian tetapkan pelan kepada setiap motosikal.</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {plans!.map((p) => (
            <Link key={p.id} href={`/admin/pembiayaan/${p.id}`}>
              <Card className="h-full hover:border-zinc-400">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold">{p.name}</p>
                  {p.is_active ? <Badge tone="green">Aktif</Badge> : <Badge>Tidak aktif</Badge>}
                </div>
                {p.provider_name && <p className="text-sm text-zinc-500">{p.provider_name}</p>}
                <p className="mt-2 text-sm">{p.method === "flat_rate" ? `Kadar rata ${p.annual_rate_percent}% setahun` : "Faktor bayaran tetap"}</p>
                <p className="text-sm text-zinc-600">{[...p.financing_durations].map((d) => d.months).sort((a, b) => a - b).join(" / ")} bulan</p>
                <p className="mt-2 text-xs text-zinc-500">Digunakan oleh {usage.get(p.id) ?? 0} motosikal</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
