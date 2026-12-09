"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { dbErrorMessage, type ActionState } from "@/lib/action-state"
import { checkAdmin } from "@/lib/auth"
import { IMPORT_COLUMNS, type RawRow } from "@/lib/excel/columns"
import { parseImportFile } from "@/lib/import/parse"
import { validateImportRows, type ExistingMotorcycle, type ImportMode } from "@/lib/import/validate"
import { revalidatePublic } from "@/lib/server/revalidate"
import { createClient } from "@/lib/supabase/server"
import type { Json } from "@/types/database"

type Db = Awaited<ReturnType<typeof createClient>>
const Mode = z.enum(["insert_only", "update_only", "upsert"])

async function loadContext(db: Db) {
  const [{ data: motos, error }, { data: plans }] = await Promise.all([
    db.from("motorcycles").select("id, slug, brand, model, category, short_description, description, whatsapp_message, display_order, is_active, deposit_min_sen, deposit_max_sen, deposit_step_sen, financing_plan_id, cash_price_sen, cash_discount_sen, insurance_min_sen, insurance_max_sen, motorcycle_prices(selling_price_sen)"),
    db.from("financing_plans").select("id, name"),
  ])
  if (error) throw new Error(error.message)
  const existing: ExistingMotorcycle[] = (motos ?? []).map(({ motorcycle_prices, ...m }) => ({
    ...m,
    selling_price_sen: (motorcycle_prices as { selling_price_sen: number } | null)?.selling_price_sen ?? null,
  }))
  return { existing, plans: plans ?? [] }
}

/** (Re)writes all staged rows + errors for a job from raw values, and updates the counts. */
async function stageRows(db: Db, jobId: string, mode: ImportMode, rows: { rowNumber: number; raw: RawRow }[]) {
  const validated = validateImportRows(rows, await loadContext(db), mode)
  await db.from("import_errors").delete().eq("job_id", jobId)
  await db.from("import_rows").delete().eq("job_id", jobId)
  for (let i = 0; i < validated.length; i += 500) {
    const chunk = validated.slice(i, i + 500)
    const { error } = await db.from("import_rows").insert(chunk.map((v) => ({
      job_id: jobId, row_number: v.rowNumber, raw: v.raw as NonNullable<Json>, data: v.data as NonNullable<Json>,
      action: v.action, motorcycle_id: v.motorcycleId ?? null, has_errors: v.errors.length > 0,
      // Until commit, before_image only holds the preview; commit_import() replaces it with the real snapshot.
      before_image: { preview_changes: v.changes, skip_reason: v.skipReason ?? null } as Json,
    })))
    if (error) throw new Error(error.message)
    const errs = chunk.flatMap((v) => v.errors.map((e) => ({ job_id: jobId, row_number: v.rowNumber, field: e.field, message: e.message })))
    if (errs.length) await db.from("import_errors").insert(errs)
  }
  await db.from("import_jobs").update({
    total_rows: validated.length,
    error_rows: validated.filter((v) => v.errors.length).length,
  }).eq("id", jobId)
}

export async function stageImport(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const mode = Mode.safeParse(fd.get("mode"))
  if (!mode.success) return { ok: false, message: "Pilih mod import." }
  const file = fd.get("file")
  if (!(file instanceof File)) return { ok: false, message: "Sila pilih fail Excel (.xlsx)." }

  const parsed = await parseImportFile(file)
  if ("error" in parsed) return { ok: false, message: parsed.error }

  const db = await createClient()
  const { data: job, error } = await db.from("import_jobs")
    .insert({ file_name: file.name.replace(/[^\w.\- ()]/g, "_").slice(0, 200), mode: mode.data })
    .select("id").single()
  if (error) return { ok: false, message: dbErrorMessage(error) }
  try {
    await stageRows(db, job.id, mode.data, parsed.rows)
  } catch {
    await db.from("import_jobs").update({ status: "cancelled" }).eq("id", job.id)
    return { ok: false, message: "Gagal memproses fail. Sila cuba lagi." }
  }
  redirect(`/admin/import/${job.id}${parsed.unknownHeaders.length ? `?ignored=${encodeURIComponent(parsed.unknownHeaders.slice(0, 10).join(", "))}` : ""}`)
}

/** Correct one row in the preview, then re-validate the whole job (keeps duplicate checks consistent). */
export async function fixImportRow(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const jobId = z.uuid().safeParse(fd.get("job_id"))
  const rowNumber = z.coerce.number().int().positive().safeParse(fd.get("row_number"))
  if (!jobId.success || !rowNumber.success) return { ok: false, message: "Data tidak sah." }

  const db = await createClient()
  const { data: job } = await db.from("import_jobs").select("id, mode, status").eq("id", jobId.data).single()
  if (!job || job.status !== "staged") return { ok: false, message: "Import ini tidak lagi boleh diubah." }
  const { data: rows } = await db.from("import_rows").select("row_number, raw").eq("job_id", job.id).order("row_number")

  const fixed: RawRow = {}
  for (const c of IMPORT_COLUMNS) {
    const v = String(fd.get(c.key) ?? "").trim().slice(0, 6000)
    if (v) fixed[c.key] = v
  }
  const all = (rows ?? []).map((r) => ({ rowNumber: r.row_number, raw: r.row_number === rowNumber.data ? fixed : (r.raw as RawRow) }))
  try {
    await stageRows(db, job.id, job.mode, all)
  } catch {
    return { ok: false, message: "Gagal mengesahkan semula." }
  }
  revalidatePath(`/admin/import/${job.id}`)
  return { ok: true, message: `Baris ${rowNumber.data} dikemas kini dan disahkan semula.` }
}

/** Re-validate against the CURRENT database (e.g. after creating a missing financing plan). */
export async function revalidateImport(jobId: string): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const db = await createClient()
  const { data: job } = await db.from("import_jobs").select("id, mode, status").eq("id", jobId).single()
  if (!job || job.status !== "staged") return { ok: false, message: "Import ini tidak lagi boleh diubah." }
  const { data: rows } = await db.from("import_rows").select("row_number, raw").eq("job_id", job.id).order("row_number")
  await stageRows(db, job.id, job.mode, (rows ?? []).map((r) => ({ rowNumber: r.row_number, raw: r.raw as RawRow })))
  revalidatePath(`/admin/import/${job.id}`)
  return { ok: true, message: "Disahkan semula." }
}

export async function commitImport(jobId: string): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!z.uuid().safeParse(jobId).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  // Re-validate right before committing (the catalogue may have changed since the preview).
  const r = await revalidateImport(jobId)
  if (!r.ok) return r
  const { data, error } = await db.rpc("commit_import", { p_job_id: jobId })
  if (error) return { ok: false, message: `Import dibatalkan sepenuhnya — tiada perubahan disimpan. ${dbErrorMessage(error)}` }
  revalidatePublic()
  revalidatePath(`/admin/import/${jobId}`)
  const res = data as { inserted: number; updated: number; skipped: number; failed: number }
  return { ok: true, message: `Import selesai: ${res.inserted} ditambah, ${res.updated} dikemas kini, ${res.skipped} dilangkau, ${res.failed} gagal (ralat).` }
}

export async function rollbackImport(jobId: string): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  if (!z.uuid().safeParse(jobId).success) return { ok: false, message: "ID tidak sah." }
  const db = await createClient()
  const { data, error } = await db.rpc("rollback_import", { p_job_id: jobId })
  if (error) return { ok: false, message: dbErrorMessage(error) }
  revalidatePublic()
  revalidatePath(`/admin/import/${jobId}`)
  const res = data as { restored: number; deleted: number }
  return { ok: true, message: `Import dibatalkan: ${res.restored} rekod dipulihkan, ${res.deleted} rekod baharu dipadam.` }
}

export async function cancelImport(jobId: string): Promise<ActionState> {
  const admin = await checkAdmin("owner")
  if (typeof admin === "string") return { ok: false, message: admin }
  const db = await createClient()
  const { error } = await db.from("import_jobs").update({ status: "cancelled" }).eq("id", jobId).eq("status", "staged")
  if (error) return { ok: false, message: dbErrorMessage(error) }
  redirect("/admin/import?cancelled=1")
}
