import Link from "next/link"
import { Plus, Search } from "lucide-react"

import { Badge, buttonClass, Card, EmptyState, inputClass, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { daysBetween, formatPhoneMY, maskIC } from "@/lib/customers"
import { createClient } from "@/lib/supabase/server"
import { formatDateMY, todayMYT } from "@/lib/utils"

export const metadata = { title: "Pelanggan" }

const PAGE = 50

function Expiry({ date, today }: { date: string | null; today: string }) {
  if (!date) return <span className="text-zinc-400">—</span>
  const d = daysBetween(today, date)
  return (
    <span className="whitespace-nowrap">
      {formatDateMY(date)}
      {d < 0 ? <> <Badge tone="red">Tamat</Badge></> : d <= 14 ? <> <Badge tone="amber">{d} hari</Badge></> : null}
    </span>
  )
}

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; p?: string; deleted?: string }> }) {
  await requireAdmin()
  const sp = await searchParams
  const q = (sp.q ?? "").trim().slice(0, 60)
  const page = Math.max(1, Number(sp.p) || 1)
  const db = await createClient()
  let query = db.from("customer_vehicles")
    .select("id, customer_name, phone, ic_no, plate_no, insurance_expiry, roadtax_expiry, whatsapp_consent", { count: "exact" })
    .order("customer_name").order("plate_no")
    .range((page - 1) * PAGE, page * PAGE - 1)
  if (q) {
    // PostgREST filter values: keep only safe characters
    const safe = q.replace(/[^\p{L}\p{N} ]/gu, "")
    const digits = q.replace(/\D/g, "").replace(/^0/, "")
    const plate = q.toUpperCase().replace(/[^A-Z0-9]/g, "")
    const ors = [`customer_name.ilike.*${safe}*`]
    if (plate) ors.push(`plate_key.ilike.*${plate}*`)
    if (plate.length >= 4) ors.push(`ic_no.like.*${plate}*`)
    if (digits.length >= 3) ors.push(`phone.like.*${digits}*`)
    query = query.or(ors.join(","))
  }
  const { data, count } = await query
  const today = todayMYT()
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE))
  const link = (p: number) => `/admin/pelanggan?${new URLSearchParams({ ...(q && { q }), p: String(p) })}`

  return (
    <>
      <PageTitle title="Pelanggan" description="Rekod pelanggan untuk rujukan dan peringatan insurans/roadtax. Data peribadi: jangan kongsi di luar kedai."
        actions={<Link href="/admin/pelanggan/baru" className={buttonClass()}><Plus className="size-4" /> Tambah pelanggan</Link>} />
      {sp.deleted && <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Rekod dipadam.</p>}
      <form className="mb-4 flex gap-2" role="search">
        <label className="relative flex-1">
          <span className="sr-only">Cari nama, no plat, telefon atau IC</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
          <input name="q" defaultValue={q} placeholder="Cari nama, no plat, telefon atau IC…" className={`${inputClass} pl-9`} maxLength={60} />
        </label>
        <button className={buttonClass("secondary")}>Cari</button>
      </form>
      <p className="mb-2 text-sm text-zinc-500">{count ?? 0} rekod{q && <> untuk “{q}” · <Link href="/admin/pelanggan" className="underline">padam carian</Link></>}</p>
      {(data ?? []).length === 0 ? (
        <EmptyState title={q ? "Tiada rekod sepadan" : "Belum ada pelanggan"}>
          {!q && <Link href="/admin/pelanggan/baru" className="font-semibold underline">Tambah pelanggan pertama</Link>}
        </EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-left text-xs font-semibold text-zinc-500 uppercase">
              <tr><th className="px-4 py-3">No plat</th><th className="px-4 py-3">Pelanggan</th><th className="px-4 py-3">Insurans tamat</th><th className="px-4 py-3">Roadtax tamat</th><th className="px-4 py-3">WhatsApp</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data!.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-50" data-testid="customer-row">
                  <td className="px-4 py-3"><Link href={`/admin/pelanggan/${c.id}`} className="font-bold whitespace-nowrap hover:underline">{c.plate_no}</Link></td>
                  <td className="px-4 py-3">{c.customer_name}<span className="block text-xs text-zinc-500">{formatPhoneMY(c.phone)}{c.ic_no && <> · IC {maskIC(c.ic_no)}</>}</span></td>
                  <td className="px-4 py-3"><Expiry date={c.insurance_expiry} today={today} /></td>
                  <td className="px-4 py-3"><Expiry date={c.roadtax_expiry} today={today} /></td>
                  <td className="px-4 py-3">{c.whatsapp_consent ? <Badge tone="green">Setuju</Badge> : <Badge>Tiada</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {pages > 1 && (
        <nav aria-label="Halaman" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={link(page - 1)} className={buttonClass("secondary", "sm")}>← Sebelum</Link> : <span />}
          <span className="text-zinc-500">Halaman {page} / {pages}</span>
          {page < pages ? <Link href={link(page + 1)} className={buttonClass("secondary", "sm")}>Seterusnya →</Link> : <span />}
        </nav>
      )}
    </>
  )
}
