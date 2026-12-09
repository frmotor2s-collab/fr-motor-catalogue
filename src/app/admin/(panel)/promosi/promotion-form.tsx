"use client"

import { Trash2 } from "lucide-react"
import { useActionState, useState, useTransition } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { Button, CheckboxField, inputClass, TextAreaField, TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"

import { deletePromotion, savePromotion } from "./actions"

type Values = {
  id?: string; title: string; description: string; badge_label: string; starts_on: string | null; ends_on: string | null
  is_active: boolean; display_order: number; motorcycle_ids: string[]
}

export function PromotionForm({ values, motorcycles }: { values: Values; motorcycles: { id: string; name: string; active: boolean }[] }) {
  const [state, action] = useActionState(savePromotion, initialActionState)
  const [filter, setFilter] = useState("")
  const [pending, start] = useTransition()
  const e = state.fieldErrors ?? {}
  const shown = motorcycles.filter((m) => m.name.toLowerCase().includes(filter.toLowerCase()))

  return (
    <form action={action} className="space-y-4">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Tajuk promosi *" name="title" defaultValue={values.title} error={e.title} required maxLength={120} />
        <TextField label="Label lencana *" name="badge_label" defaultValue={values.badge_label} error={e.badge_label} maxLength={30} hint="Contoh: PROMOSI, DEPOSIT RENDAH, HADIAH PERCUMA" />
      </div>
      <TextAreaField label="Penerangan" name="description" defaultValue={values.description} error={e.description} maxLength={2000}
        hint="Jangan nyatakan harga jualan dalaman." />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Tarikh mula" name="starts_on" type="date" defaultValue={values.starts_on ?? ""} error={e.starts_on} hint="Kosong = mula serta-merta" />
        <TextField label="Tarikh tamat" name="ends_on" type="date" defaultValue={values.ends_on ?? ""} error={e.ends_on} hint="Kosong = tiada tarikh tamat" />
        <TextField label="Susunan" name="display_order" type="number" defaultValue={values.display_order} />
      </div>
      <CheckboxField label="Aktif" name="is_active" defaultChecked={values.is_active} hint="Dipaparkan apabila aktif DAN dalam tempoh tarikh (waktu Malaysia)." />

      <fieldset className="rounded-xl border border-zinc-200 p-3">
        <legend className="px-1 text-sm font-semibold">Motosikal terlibat</legend>
        <input value={filter} onChange={(ev) => setFilter(ev.target.value)} placeholder="Tapis…" aria-label="Tapis motosikal" className={`${inputClass} mb-2`} />
        {motorcycles.length === 0 ? <p className="text-sm text-zinc-500">Belum ada motosikal.</p> : (
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {motorcycles.map((m) => (
              <li key={m.id} className={shown.includes(m) ? "" : "hidden"}>
                <label className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm hover:bg-zinc-50">
                  <input type="checkbox" name="motorcycle_ids" value={m.id} defaultChecked={values.motorcycle_ids.includes(m.id)} className="size-4 accent-zinc-900" />
                  {m.name} {!m.active && <span className="text-xs text-zinc-400">(tidak aktif)</span>}
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <SubmitButton>{values.id ? "Simpan promosi" : "Cipta promosi"}</SubmitButton>
        {values.id && (
          <Button type="button" variant="danger" disabled={pending}
            onClick={() => { if (confirm("Padam promosi ini?")) start(async () => { await deletePromotion(values.id!) }) }}>
            <Trash2 className="size-4" /> Padam
          </Button>
        )}
      </div>
    </form>
  )
}
