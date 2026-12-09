"use client"

import { CheckCircle2, RefreshCw, Undo2, XCircle } from "lucide-react"
import { useActionState, useState, useTransition } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { Button, inputClass } from "@/components/admin/ui"
import { initialActionState, type ActionState } from "@/lib/action-state"
import { IMPORT_COLUMNS, type RawRow } from "@/lib/excel/columns"

import { cancelImport, commitImport, fixImportRow, revalidateImport, rollbackImport } from "./actions"

export function JobControls({ jobId, status, willWrite, errorRows }: { jobId: string; status: string; willWrite: number; errorRows: number }) {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<ActionState>({ ok: false, message: "" })
  const run = (fn: () => Promise<ActionState>) => start(async () => { const r = await fn(); if (r?.message) setMsg(r) })

  return (
    <div className="space-y-3">
      <FormMessage state={msg} />
      <div className="flex flex-wrap gap-2">
        {status === "staged" && (
          <>
            <Button disabled={pending || willWrite === 0}
              onClick={() => {
                const warn = errorRows ? `\n\n${errorRows} baris dengan ralat TIDAK akan diimport.` : ""
                if (confirm(`Sahkan import ${willWrite} baris?${warn}\n\nSemua perubahan disimpan dalam satu transaksi dan boleh dibatalkan kemudian (rollback).`)) run(() => commitImport(jobId))
              }}>
              <CheckCircle2 className="size-4" /> Sahkan import ({willWrite})
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => run(() => revalidateImport(jobId))}><RefreshCw className="size-4" /> Sahkan semula</Button>
            <Button variant="ghost" disabled={pending} onClick={() => { if (confirm("Batalkan import ini? Tiada perubahan akan dibuat.")) run(() => cancelImport(jobId)) }}>
              <XCircle className="size-4" /> Batal
            </Button>
          </>
        )}
        {status === "committed" && (
          <Button variant="secondary" disabled={pending}
            onClick={() => { if (confirm("Batalkan (rollback) import ini? Rekod yang dikemas kini dipulihkan dan rekod baharu dipadam. Ditolak jika rekod telah diubah selepas import.")) run(() => rollbackImport(jobId)) }}>
            <Undo2 className="size-4" /> Rollback import
          </Button>
        )}
      </div>
    </div>
  )
}

export function FixRowForm({ jobId, rowNumber, raw }: { jobId: string; rowNumber: number; raw: RawRow }) {
  const [state, action] = useActionState(fixImportRow, initialActionState)
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs font-semibold text-zinc-700 underline">Betulkan baris ini</summary>
      <form action={action} className="mt-2 space-y-2 rounded-xl bg-zinc-50 p-3">
        <input type="hidden" name="job_id" value={jobId} />
        <input type="hidden" name="row_number" value={rowNumber} />
        <FormMessage state={state} />
        <div className="grid gap-2 sm:grid-cols-3">
          {IMPORT_COLUMNS.map((c) => (
            <label key={c.key} className="text-xs">
              <span className="font-semibold">{c.key}{c.required ? " *" : ""}</span>
              <input name={c.key} defaultValue={raw[c.key] ?? ""} className={`${inputClass} mt-0.5 min-h-9 text-xs`} />
            </label>
          ))}
        </div>
        <SubmitButton pendingText="Mengesahkan…">Simpan & sahkan semula</SubmitButton>
      </form>
    </details>
  )
}
