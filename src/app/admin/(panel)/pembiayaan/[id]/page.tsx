import Link from "next/link"
import { notFound } from "next/navigation"

import { Card, PageTitle } from "@/components/admin/ui"
import { requireOwner } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

import { PlanForm, type PlanValues } from "../plan-form"

export const metadata = { title: "Pelan pembiayaan" }

const EMPTY: PlanValues = {
  name: "", provider_name: "", method: "flat_rate", annual_rate_percent: "", additional_fee_sen: 0,
  rounding_mode: "up", rounding_increment_sen: 1, is_active: true, is_featured: false, notes: "", option: "",
  durations: [12, 24, 36, 48, 60].map((months) => ({ months, payment_factor: null })),
}

/** /admin/pembiayaan/baru (new) or /admin/pembiayaan/<uuid> (edit). */
export default async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  await requireOwner()
  const { id } = await params
  const sp = await searchParams
  const db = await createClient()

  let values = EMPTY
  if (id !== "baru") {
    if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
    const { data: p } = await db.from("financing_plans").select("*, financing_durations(months, payment_factor)").eq("id", id).maybeSingle()
    if (!p) notFound()
    values = {
      id: p.id, name: p.name, provider_name: p.provider_name, method: p.method, annual_rate_percent: String(p.annual_rate_percent),
      additional_fee_sen: p.additional_fee_sen, rounding_mode: p.rounding_mode, rounding_increment_sen: p.rounding_increment_sen,
      is_active: p.is_active, is_featured: p.is_featured, notes: p.notes,
      option: p.gift_package && p.provider_group ? `${p.gift_package}-${p.provider_group}` : "",
      durations: [...p.financing_durations].sort((a, b) => a.months - b.months).map((d) => ({ months: d.months, payment_factor: d.payment_factor === null ? null : String(d.payment_factor) })),
    }
  }
  return (
    <>
      <PageTitle title={values.id ? values.name : "Cipta pelan pembiayaan"}
        description={values.id ? "Pelan aktif ditawarkan untuk semua motosikal yang mempunyai harga jualan." : "Gunakan kadar sebenar yang diluluskan oleh penyedia pembiayaan. Contoh kadar tidak disediakan secara lalai."}
        actions={<Link href="/admin/pembiayaan" className="text-sm font-semibold underline">Semua pelan</Link>} />
      {sp.created && <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Pelan dicipta. Jika aktif, pelan ini kini ditawarkan untuk semua motosikal.</p>}
      <Card><PlanForm values={values} /></Card>
    </>
  )
}
