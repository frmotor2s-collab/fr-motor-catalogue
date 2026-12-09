import { Card, EmptyState, PageTitle } from "@/components/admin/ui"
import { requireOwner } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

export const metadata = { title: "Log Audit" }

const TABLES: Record<string, string> = {
  motorcycles: "Motosikal", motorcycle_prices: "Harga", financing_plans: "Pelan pembiayaan", financing_durations: "Tempoh pembiayaan",
  promotions: "Promosi", website_settings: "Tetapan laman", whatsapp_settings: "Tetapan WhatsApp", profiles: "Pengguna", motorcycle_images: "Gambar",
}
const IGNORE = new Set(["updated_at", "created_at", "updated_by", "created_by"])

function diff(oldD: Record<string, unknown> | null, newD: Record<string, unknown> | null): string {
  if (!oldD || !newD) return ""
  return Object.keys(newD)
    .filter((k) => !IGNORE.has(k) && JSON.stringify(oldD[k]) !== JSON.stringify(newD[k]))
    .map((k) => `${k}: ${JSON.stringify(oldD[k])} → ${JSON.stringify(newD[k])}`)
    .join("; ")
    .slice(0, 400)
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireOwner()
  const page = Math.max(0, Number((await searchParams).page ?? 0) || 0)
  const { data } = await (await createClient()).from("audit_logs").select("*").order("created_at", { ascending: false }).range(page * 50, page * 50 + 49)
  return (
    <>
      <PageTitle title="Log Audit" description="Rekod perubahan sensitif (harga, pembiayaan, tetapan, pengguna, katalog). Tidak boleh diubah." />
      {(data ?? []).length === 0 ? <EmptyState title="Tiada rekod" /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-xs">
            <thead className="border-b bg-zinc-50 text-left font-semibold text-zinc-500 uppercase">
              <tr><th className="px-3 py-2">Masa</th><th className="px-3 py-2">Oleh</th><th className="px-3 py-2">Tindakan</th><th className="px-3 py-2">Perubahan</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data!.map((l) => {
                const o = l.old_data as Record<string, unknown> | null
                const n = l.new_data as Record<string, unknown> | null
                const label = (n ?? o)?.["model"] ? `${(n ?? o)!["brand"]} ${(n ?? o)!["model"]}` : (n ?? o)?.["name"] ?? (n ?? o)?.["title"] ?? ""
                return (
                  <tr key={l.id} className="align-top">
                    <td className="px-3 py-2 whitespace-nowrap">{new Date(l.created_at).toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur" })}</td>
                    <td className="px-3 py-2">{l.actor_email ?? (l.actor_id ? l.actor_id.slice(0, 8) : "Sistem")}</td>
                    <td className="px-3 py-2">{l.action} · {TABLES[l.table_name] ?? l.table_name}{label ? ` · ${String(label)}` : ""}</td>
                    <td className="px-3 py-2 break-all text-zinc-600">{diff(o, n)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      )}
      <div className="mt-4 flex gap-3 text-sm">
        {page > 0 && <a className="underline" href={`?page=${page - 1}`}>← Lebih baharu</a>}
        {(data ?? []).length === 50 && <a className="underline" href={`?page=${page + 1}`}>Lebih lama →</a>}
      </div>
    </>
  )
}
