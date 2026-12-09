"use client"

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"
import { useActionState, useState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { Button, inputClass } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"

import { saveSpecifications } from "./actions"

const SUGGESTED = ["Enjin", "Kapasiti (cc)", "Kuasa maksimum", "Tork maksimum", "Transmisi", "Kapasiti tangki", "Berat", "Sistem brek", "Saiz tayar"]

export function SpecsForm({ id, specs }: { id: string; specs: { label: string; value: string }[] }) {
  const [state, action] = useActionState(saveSpecifications, initialActionState)
  const [rows, setRows] = useState(() => (specs.length ? specs : [{ label: "", value: "" }]).map((s, i) => ({ ...s, key: i })))
  const [nextKey, setNextKey] = useState(rows.length)

  const move = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const j = i + d
      if (j < 0 || j >= r.length) return r
      const c = [...r]
      ;[c[i], c[j]] = [c[j], c[i]]
      return c
    })

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <FormMessage state={state} />
      <datalist id="spec-labels">{SUGGESTED.map((s) => <option key={s} value={s} />)}</datalist>
      {rows.map((r, i) => (
        <div key={r.key} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
          <input name="spec_label" defaultValue={r.label} placeholder="Label (cth: Enjin)" aria-label={`Label ${i + 1}`} list="spec-labels" maxLength={80} className={inputClass} />
          <input name="spec_value" defaultValue={r.value} placeholder="Nilai (cth: 150cc, 4 lejang)" aria-label={`Nilai ${i + 1}`} maxLength={300} className={inputClass} />
          <div className="flex">
            <Button type="button" variant="ghost" size="sm" onClick={() => move(i, -1)} aria-label="Naik"><ArrowUp className="size-4" /></Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => move(i, 1)} aria-label="Turun"><ArrowDown className="size-4" /></Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setRows((x) => x.filter((_, k) => k !== i))} aria-label="Buang"><Trash2 className="size-4" /></Button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => { setRows((x) => [...x, { label: "", value: "", key: nextKey }]); setNextKey((k) => k + 1) }}>
          <Plus className="size-4" /> Tambah baris
        </Button>
        <SubmitButton>Simpan spesifikasi</SubmitButton>
      </div>
    </form>
  )
}
