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
  const { data: plans } = await db
    .from("financing_plans")
    .select("id, name, provider_name, method, annual_rate_percent, is_active, is_featured, financing_durations(months)")
    .order("name")

  return (
    <>
      <PageTitle title="Pelan Pembiayaan" description="Sulit — hanya Owner. Semua pelan aktif ditawarkan untuk setiap motosikal; pelanggan nampak nama pelan dan ansuran bulanan sahaja. Pelan paling jimat dipilih secara automatik, kecuali ada pelan Disyorkan."
        actions={<Link href="/admin/pembiayaan/baru" className={buttonClass()}><Plus className="size-4" /> Cipta pelan</Link>} />
      {sp.deleted && <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Pelan dipadam.</p>}
      {(plans ?? []).length === 0 ? (
        <EmptyState title="Belum ada pelan pembiayaan">Cipta pelan dengan kadar yang diluluskan oleh penyedia pembiayaan anda. Pelan aktif terus ditawarkan untuk semua motosikal yang mempunyai harga jualan.</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {plans!.map((p) => (
            <Link key={p.id} href={`/admin/pembiayaan/${p.id}`}>
              <Card className="h-full hover:border-zinc-400">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold">{p.name}</p>
                  <span className="flex flex-wrap justify-end gap-1">
                    {p.is_featured && <Badge tone="amber">Disyorkan</Badge>}
                    {p.is_active ? <Badge tone="green">Aktif</Badge> : <Badge>Tidak aktif</Badge>}
                  </span>
                </div>
                {p.provider_name && <p className="text-sm text-zinc-500">{p.provider_name}</p>}
                <p className="mt-2 text-sm">{p.method === "flat_rate" ? `Kadar rata ${p.annual_rate_percent}% setahun` : "Faktor bayaran tetap"}</p>
                <p className="text-sm text-zinc-600">{[...p.financing_durations].map((d) => d.months).sort((a, b) => a - b).join(" / ")} bulan</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
