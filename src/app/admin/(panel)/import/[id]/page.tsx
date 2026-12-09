import Link from "next/link"
import { notFound } from "next/navigation"
import { Download } from "lucide-react"

import { Badge, buttonClass, Card, PageTitle } from "@/components/admin/ui"
import { requireOwner } from "@/lib/auth"
import type { RawRow } from "@/lib/excel/columns"
import { createClient } from "@/lib/supabase/server"

import { FixRowForm, JobControls } from "../job-controls"
import { STATUS_LABEL } from "../status"

export const metadata = { title: "Semakan import" }

const MODE: Record<string, string> = { upsert: "Tambah & kemas kini", insert_only: "Tambah baharu sahaja", update_only: "Kemas kini sahaja" }

export default async function ImportJobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ignored?: string; show?: string }> }) {
  await requireOwner()
  const { id } = await params
  const sp = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const db = await createClient()
  const [{ data: job }, { data: rows }, { data: errors }] = await Promise.all([
    db.from("import_jobs").select("*").eq("id", id).maybeSingle(),
    db.from("import_rows").select("row_number, raw, data, action, has_errors, before_image").eq("job_id", id).order("row_number"),
    db.from("import_errors").select("row_number, field, message").eq("job_id", id).order("row_number"),
  ])
  if (!job) notFound()

  const list = rows ?? []
  const errBy = new Map<number, { field: string; message: string }[]>()
  for (const e of errors ?? []) errBy.set(e.row_number, [...(errBy.get(e.row_number) ?? []), e])
  const n = {
    insert: list.filter((r) => !r.has_errors && r.action === "insert").length,
    update: list.filter((r) => !r.has_errors && r.action === "update").length,
    skip: list.filter((r) => !r.has_errors && r.action === "skip").length,
    error: list.filter((r) => r.has_errors).length,
  }
  const filter = sp.show ?? (n.error ? "error" : "all")
  const shown = list.filter((r) => filter === "all" || (filter === "error" ? r.has_errors : !r.has_errors && r.action === filter))

  return (
    <>
      <PageTitle title={job.file_name} description={`Mod: ${MODE[job.mode]} · ${new Date(job.created_at).toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur" })}`}
        actions={<Link href="/admin/import" className="text-sm font-semibold underline">Semua import</Link>} />
      {sp.ignored && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">Lajur tidak dikenali diabaikan: {sp.ignored}</p>}

      <Card className="mb-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_LABEL[job.status].tone}>{STATUS_LABEL[job.status].t}</Badge>
          {job.status === "committed" && <span className="text-sm">Hasil: {job.inserted_count} ditambah, {job.updated_count} dikemas kini, {job.skipped_count} dilangkau, {job.error_rows} gagal.</span>}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[["insert", "Akan ditambah", n.insert], ["update", "Akan dikemas kini", n.update], ["skip", "Dilangkau", n.skip], ["error", "Ralat", n.error]].map(([k, label, v]) => (
            <Link key={k} href={`?show=${k}`} className={`rounded-xl border p-3 ${filter === k ? "border-zinc-900" : "border-zinc-200"}`}>
              <p className="text-xs text-zinc-500">{label}</p>
              <p className={`text-2xl font-black ${k === "error" && Number(v) > 0 ? "text-red-600" : ""}`}>{v}</p>
            </Link>
          ))}
        </div>
        <JobControls jobId={job.id} status={job.status} willWrite={n.insert + n.update} errorRows={n.error} />
        {n.error > 0 && (
          <a href={`/admin/import-files/errors/${job.id}`} className={buttonClass("secondary", "sm")}><Download className="size-3.5" /> Muat turun laporan ralat</a>
        )}
      </Card>

      <div className="mb-2 flex gap-3 text-sm"><Link href="?show=all" className={filter === "all" ? "font-bold" : "underline"}>Semua ({list.length})</Link></div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b bg-zinc-50 text-left text-xs font-semibold text-zinc-500 uppercase">
            <tr><th className="px-3 py-2">Baris</th><th className="px-3 py-2">Motosikal</th><th className="px-3 py-2">Tindakan</th><th className="px-3 py-2">Butiran</th></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {shown.map((r) => {
              const raw = r.raw as RawRow
              const preview = (r.before_image ?? {}) as { preview_changes?: string[]; skip_reason?: string | null }
              const errs = errBy.get(r.row_number) ?? []
              return (
                <tr key={r.row_number} className={`align-top ${r.has_errors ? "bg-red-50/50" : ""}`}>
                  <td className="px-3 py-2 font-mono text-xs">{r.row_number}</td>
                  <td className="px-3 py-2"><span className="font-semibold">{raw.brand} {raw.model}</span><span className="block text-xs text-zinc-500">{(r.data as { slug?: string }).slug ?? raw.slug}</span></td>
                  <td className="px-3 py-2">
                    {r.has_errors ? <Badge tone="red">Ralat</Badge> : r.action === "insert" ? <Badge tone="green">Tambah</Badge> : r.action === "update" ? <Badge tone="blue">Kemas kini</Badge> : <Badge>Langkau</Badge>}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {errs.length > 0 && <ul className="space-y-0.5 text-red-700">{errs.map((e, i) => <li key={i}><strong>{e.field}</strong>: {e.message}</li>)}</ul>}
                    {job.status === "staged" && !r.has_errors && r.action === "update" && (preview.preview_changes?.length ? <ul>{preview.preview_changes.map((c, i) => <li key={i}>{c}</li>)}</ul> : <span className="text-zinc-500">Tiada perubahan</span>)}
                    {job.status === "staged" && r.action === "skip" && preview.skip_reason && <span className="text-zinc-500">{preview.skip_reason}</span>}
                    {job.status === "staged" && r.has_errors && <FixRowForm jobId={job.id} rowNumber={r.row_number} raw={raw} />}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-5 text-sm text-zinc-500">Tiada baris.</p>}
      </Card>
    </>
  )
}
