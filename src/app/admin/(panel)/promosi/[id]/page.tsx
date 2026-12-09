import Link from "next/link"
import { notFound } from "next/navigation"

import { Card, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

import { motorcycleOptions } from "../data"
import { PromotionForm } from "../promotion-form"

export const metadata = { title: "Edit promosi" }

export default async function EditPromotionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  await requireAdmin()
  const { id } = await params
  const sp = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const db = await createClient()
  const [{ data: p }, motorcycles] = await Promise.all([
    db.from("promotions").select("*, promotion_motorcycles(motorcycle_id)").eq("id", id).maybeSingle(),
    motorcycleOptions(db),
  ])
  if (!p) notFound()
  return (
    <>
      <PageTitle title={p.title} actions={<Link href="/admin/promosi" className="text-sm font-semibold underline">Semua promosi</Link>} />
      {sp.created && <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Promosi dicipta.</p>}
      <Card>
        <PromotionForm motorcycles={motorcycles} values={{
          id: p.id, title: p.title, description: p.description, badge_label: p.badge_label, starts_on: p.starts_on, ends_on: p.ends_on,
          is_active: p.is_active, display_order: p.display_order, motorcycle_ids: p.promotion_motorcycles.map((x) => x.motorcycle_id),
        }} />
      </Card>
    </>
  )
}
