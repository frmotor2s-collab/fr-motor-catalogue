import Link from "next/link"
import { Download } from "lucide-react"

import { Badge, buttonClass, Card, PageTitle } from "@/components/admin/ui"
import { requireOwner } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

import { STATUS_LABEL } from "./status"
import { UploadForm } from "./upload-form"

export const metadata = { title: "Import Excel" }

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  await requireOwner()
  const sp = await searchParams
  const { data: jobs } = await (await createClient()).from("import_jobs").select("*").order("created_at", { ascending: false }).limit(30)
  return (
    <>
      <PageTitle title="Import Excel" description="Tambah atau kemas kini banyak motosikal sekaligus (termasuk harga)." />
      {sp.cancelled && <p role="status" className="mb-4 rounded-xl bg-zinc-100 px-3 py-2 text-sm">Import dibatalkan. Tiada perubahan dibuat.</p>}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card><UploadForm /></Card>
        <Card className="space-y-3">
          <p className="text-sm font-semibold">Muat turun</p>
          <a href="/admin/import-files/template" className={`${buttonClass("secondary")} w-full`}><Download className="size-4" /> Templat kosong</a>
          <a href="/admin/import-files/export" className={`${buttonClass("secondary")} w-full`}><Download className="size-4" /> Eksport katalog semasa</a>
          <p className="text-xs text-zinc-500">Untuk kemas kini harga: eksport katalog, ubah lajur <code>selling_price</code>, kemudian import dengan mod <em>Kemas kini sahaja</em>. Fail mengandungi harga SULIT.</p>
        </Card>
      </div>
      <h2 className="mt-8 mb-3 font-bold">Sejarah import</h2>
      <Card className="overflow-x-auto p-0">
        {(jobs ?? []).length === 0 ? <p className="p-5 text-sm text-zinc-500">Belum ada import.</p> : (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b bg-zinc-50 text-left text-xs font-semibold text-zinc-500 uppercase">
              <tr><th className="px-4 py-2">Fail</th><th className="px-4 py-2">Tarikh</th><th className="px-4 py-2">Baris</th><th className="px-4 py-2">Hasil</th><th className="px-4 py-2">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {jobs!.map((j) => (
                <tr key={j.id}>
                  <td className="px-4 py-2"><Link href={`/admin/import/${j.id}`} className="font-medium underline">{j.file_name}</Link></td>
                  <td className="px-4 py-2 text-xs">{new Date(j.created_at).toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur" })}</td>
                  <td className="px-4 py-2">{j.total_rows}{j.error_rows ? <span className="text-red-600"> ({j.error_rows} ralat)</span> : ""}</td>
                  <td className="px-4 py-2 text-xs">{j.status === "staged" ? "—" : `+${j.inserted_count} / ~${j.updated_count} / ↷${j.skipped_count}`}</td>
                  <td className="px-4 py-2"><Badge tone={STATUS_LABEL[j.status].tone}>{STATUS_LABEL[j.status].t}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  )
}
