"use client"

import { useActionState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { initialActionState } from "@/lib/action-state"

import { stageImport } from "./actions"

const MODES = [
  { v: "upsert", t: "Tambah & kemas kini", d: "Motosikal baharu ditambah; yang sedia ada (slug sama) dikemas kini." },
  { v: "insert_only", t: "Tambah baharu sahaja", d: "Rekod sedia ada tidak disentuh (dilangkau)." },
  { v: "update_only", t: "Kemas kini sahaja", d: "Hanya rekod sedia ada dikemas kini — sesuai untuk kemas kini harga." },
]

export function UploadForm() {
  const [state, action] = useActionState(stageImport, initialActionState)
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <label className="block">
        <span className="text-sm font-semibold">Fail Excel (.xlsx, maks 2 MB, 2000 baris)</span>
        <input type="file" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required
          className="mt-1.5 block w-full rounded-xl border border-zinc-300 p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-2 file:text-white" />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">Mod import</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {MODES.map((m, i) => (
            <label key={m.v} className="flex cursor-pointer gap-3 rounded-xl border border-zinc-300 p-3 has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-50">
              <input type="radio" name="mode" value={m.v} defaultChecked={i === 0} className="mt-1 accent-zinc-900" />
              <span><span className="block text-sm font-semibold">{m.t}</span><span className="block text-xs text-zinc-500">{m.d}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-zinc-500">Langkah seterusnya: pratonton & semakan. Tiada apa-apa disimpan sehingga anda mengesahkan import.</p>
      <SubmitButton pendingText="Memproses fail…">Muat naik & semak</SubmitButton>
    </form>
  )
}
