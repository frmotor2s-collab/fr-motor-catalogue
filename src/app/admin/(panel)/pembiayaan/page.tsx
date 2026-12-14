import Link from "next/link"
import { Plus } from "lucide-react"

import { Badge, buttonClass, Card, PageTitle } from "@/components/admin/ui"
import { requireOwner } from "@/lib/auth"
import { isPackage, isProvider, optionLabel, PACKAGES, PROVIDER_NOTE, PROVIDERS } from "@/lib/finance/plan-pricing"
import { createClient } from "@/lib/supabase/server"

import { PriceRulesForm } from "./price-rules-form"

export const metadata = { title: "Pelan Pembiayaan" }

type PlanRow = {
  id: string; name: string; method: "flat_rate" | "payment_factor"; annual_rate_percent: number; is_active: boolean; is_featured: boolean
  provider_group: string | null; gift_package: string | null; financing_durations: { months: number }[]
}

function PlanCard({ p }: { p: PlanRow }) {
  return (
    <Link href={`/admin/pembiayaan/${p.id}`} className="block h-full" data-testid="plan-card">
      <Card className="h-full hover:border-zinc-400">
        <div className="flex items-start justify-between gap-2">
          <p className="font-bold">{p.name}</p>
          <span className="flex flex-wrap justify-end gap-1">
            {p.is_featured && <Badge tone="amber">Disyorkan</Badge>}
            {p.is_active ? <Badge tone="green">Aktif</Badge> : <Badge>Tidak aktif</Badge>}
          </span>
        </div>
        <p className="mt-2 text-sm">{p.method === "flat_rate" ? `Kadar rata ${p.annual_rate_percent}% setahun` : "Faktor bayaran tetap"}</p>
        <p className="text-sm text-zinc-600">{[...p.financing_durations].map((d) => d.months).sort((a, b) => a - b).join(" / ")} bulan</p>
      </Card>
    </Link>
  )
}

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await requireOwner()
  const sp = await searchParams
  const db = await createClient()
  const [{ data }, { data: rules }] = await Promise.all([
    db.from("financing_plans")
      .select("id, name, method, annual_rate_percent, is_active, is_featured, provider_group, gift_package, financing_durations(months)")
      .order("name"),
    db.from("financing_price_rules").select("plan_b_extra_sen, plan_c_extra_sen, other_extra_sen").maybeSingle(),
  ])
  const plans = (data ?? []) as PlanRow[]
  const find = (pkg: string, prov: string) => plans.find((p) => p.gift_package === pkg && p.provider_group === prov)
  const others = plans.filter((p) => !isPackage(p.gift_package) || !isProvider(p.provider_group))

  return (
    <>
      <PageTitle title="Pelan Pembiayaan"
        description="Sulit — hanya Owner. Enam pilihan: Pelan A/B/C × JCL Credit/Lain-lain. Hadiah ditentukan oleh Pelan (A/B/C), bukan pembiayaan. Pelanggan nampak nama pilihan, hadiah dan ansuran bulanan sahaja."
        actions={<Link href="/admin/pembiayaan/baru" className={buttonClass()}><Plus className="size-4" /> Cipta pelan</Link>} />
      {sp.deleted && <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Pelan dipadam.</p>}

      <Card className="mb-8">
        <h2 className="mb-3 font-bold">Tambahan harga pembiayaan</h2>
        <PriceRulesForm values={{ b: rules?.plan_b_extra_sen ?? 0, c: rules?.plan_c_extra_sen ?? 0, other: rules?.other_extra_sen ?? 0 }} />
      </Card>

      <div className="space-y-6">
        {PROVIDERS.map((prov) => (
          <section key={prov} aria-labelledby={`prov-${prov}`}>
            <h2 id={`prov-${prov}`} className="mb-2 text-sm font-bold tracking-wide text-zinc-500 uppercase">
              {optionLabel("A", prov).replace("Pelan A – ", "")}{PROVIDER_NOTE[prov] && <span className="font-medium normal-case"> · {PROVIDER_NOTE[prov]}</span>}
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {PACKAGES.map((pkg) => {
                const p = find(pkg, prov)
                return p ? <PlanCard key={pkg} p={p} /> : (
                  <Card key={pkg} className="border-dashed text-sm text-zinc-500">
                    <p className="font-bold text-zinc-700">{optionLabel(pkg, prov)}</p>
                    <p className="mt-1">Belum ada pelan. <Link href="/admin/pembiayaan/baru" className="font-semibold underline">Cipta pelan</Link> dan pilih “{optionLabel(pkg, prov)}”.</p>
                  </Card>
                )
              })}
            </div>
          </section>
        ))}
        {others.length > 0 && (
          <section aria-labelledby="prov-none">
            <h2 id="prov-none" className="mb-1 text-sm font-bold tracking-wide text-zinc-500 uppercase">Pelan lain (tidak dipaparkan kepada pelanggan)</h2>
            <p className="mb-2 text-sm text-amber-700">Pelan ini belum dipadankan dengan pilihan pelanggan. Buka dan pilih “Pilihan pelanggan” jika ia patut dipaparkan.</p>
            <div className="grid gap-4 sm:grid-cols-3">{others.map((p) => <PlanCard key={p.id} p={p} />)}</div>
          </section>
        )}
      </div>
    </>
  )
}
