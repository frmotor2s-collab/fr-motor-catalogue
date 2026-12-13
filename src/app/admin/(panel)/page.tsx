import Link from "next/link"

import { Badge, Card, EmptyState, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { pendingReminderCount, reminderSettings } from "@/lib/server/reminders"
import { createClient } from "@/lib/supabase/server"
import { daysAgoIso, todayMYT } from "@/lib/utils"

export const metadata = { title: "Dashboard" }

function Stat({ label, value, note }: { label: string; value: number | string; note?: string }) {
  return (
    <Card>
      <p className="text-sm font-medium text-zinc-500">{label}</p>
      <p className="mt-1 text-3xl font-black text-zinc-900">{value}</p>
      {note && <p className="mt-1 text-xs text-zinc-500">{note}</p>}
    </Card>
  )
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const admin = await requireAdmin()
  const { error } = await searchParams
  const db = await createClient()
  const since30 = daysAgoIso(30)
  const today = todayMYT()

  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0)
  const [total, active, livePromos, clicks30, clicksAll, recent, topClicks, reminders, settings] = await Promise.all([
    count(db.from("motorcycles").select("id", { count: "exact", head: true })),
    count(db.from("motorcycles").select("id", { count: "exact", head: true }).eq("is_active", true)),
    count(
      db.from("promotions").select("id", { count: "exact", head: true }).eq("is_active", true)
        .or(`starts_on.is.null,starts_on.lte.${today}`).or(`ends_on.is.null,ends_on.gte.${today}`)
    ),
    count(db.from("enquiry_events").select("id", { count: "exact", head: true }).gte("created_at", since30)),
    count(db.from("enquiry_events").select("id", { count: "exact", head: true })),
    db.from("motorcycles").select("id, brand, model, is_active, updated_at").order("updated_at", { ascending: false }).limit(6),
    db.from("enquiry_events").select("motorcycle_id, motorcycles(brand, model)").gte("created_at", since30).not("motorcycle_id", "is", null).limit(5000),
    pendingReminderCount(db).catch(() => 0),
    reminderSettings(db),
  ])

  const byMoto = new Map<string, { name: string; n: number }>()
  for (const e of topClicks.data ?? []) {
    const m = e.motorcycles as { brand: string; model: string } | null
    if (!e.motorcycle_id || !m) continue
    const cur = byMoto.get(e.motorcycle_id) ?? { name: `${m.brand} ${m.model}`, n: 0 }
    cur.n++
    byMoto.set(e.motorcycle_id, cur)
  }
  const top = [...byMoto.values()].sort((a, b) => b.n - a.n).slice(0, 5)

  return (
    <>
      <PageTitle title={`Selamat datang, ${admin.full_name || "Admin"}`} description="Ringkasan katalog dan pertanyaan WhatsApp." />
      {error === "owner_only" && (
        <p role="alert" className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">Halaman itu hanya untuk Owner.</p>
      )}
      {reminders > 0 && (
        <Link href="/admin/peringatan" data-testid="dashboard-reminders"
          className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900 hover:bg-amber-100">
          <span><strong>{reminders} pelanggan</strong> perlu diingatkan — insurans/roadtax tamat dalam {settings.days} hari atau sudah tamat.</span>
          <span className="shrink-0 font-semibold underline">Lihat</span>
        </Link>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Jumlah motosikal" value={total} />
        <Stat label="Disenarai (aktif)" value={active} />
        <Stat label="Tidak aktif" value={total - active} />
        <Stat label="Promosi berjalan" value={livePromos} />
        <Stat label="Klik WhatsApp (30 hari)" value={clicks30} note={`Jumlah direkod: ${clicksAll}`} />
      </div>
      <p className="mt-3 text-xs text-zinc-500">
        Klik WhatsApp ialah <strong>klik butang yang direkodkan</strong> di laman web (bukan jumlah mesej atau jualan).
        Klik yang disekat oleh pelayar/penyekat iklan tidak dikira.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-bold">Kemas kini katalog terkini</h2>
          {(recent.data ?? []).length === 0 ? (
            <div className="mt-4"><EmptyState title="Belum ada motosikal"><Link className="font-semibold text-zinc-900 underline" href="/admin/motor/baru">Tambah motosikal pertama</Link></EmptyState></div>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-100">
              {recent.data!.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <Link href={`/admin/motor/${m.id}`} className="font-medium hover:underline">{m.brand} {m.model}</Link>
                  <span className="flex items-center gap-2 text-xs text-zinc-500">
                    {m.is_active ? <Badge tone="green">Aktif</Badge> : <Badge>Tidak aktif</Badge>}
                    {new Date(m.updated_at).toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "short", timeStyle: "short" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="font-bold">Motosikal paling banyak klik WhatsApp (30 hari)</h2>
          {top.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-500">Belum ada klik direkodkan.</p>
          ) : (
            <ol className="mt-3 space-y-2 text-sm">
              {top.map((t) => (
                <li key={t.name} className="flex justify-between"><span>{t.name}</span><span className="font-semibold">{t.n}</span></li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  )
}
