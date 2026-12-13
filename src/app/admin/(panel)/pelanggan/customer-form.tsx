"use client"

import { useActionState, useEffect, useRef, useState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { TextAreaField, TextField } from "@/components/admin/ui"
import { useUnsavedGuard } from "@/components/admin/use-unsaved-guard"
import { initialActionState } from "@/lib/action-state"
import { formatIC, formatPhoneMY, normalizeIC, normalizePhoneMY, normalizePlate } from "@/lib/customers"

import { saveCustomer } from "./actions"

export type CustomerValues = {
  id?: string
  customer_name: string
  phone: string
  ic_no: string
  plate_no: string
  address: string
  insurance_expiry: string
  roadtax_expiry: string
  whatsapp_consent: boolean
  notes: string
}

export const EMPTY_CUSTOMER: CustomerValues = {
  customer_name: "", phone: "", ic_no: "", plate_no: "", address: "", insurance_expiry: "", roadtax_expiry: "", whatsapp_consent: false, notes: "",
}

/** Controlled fields, so nothing typed is lost when the server rejects the form. */
export function CustomerForm({ initial }: { initial: CustomerValues }) {
  const [state, action] = useActionState(saveCustomer, initialActionState)
  const [v, setV] = useState({ ...initial, phone: initial.phone ? formatPhoneMY(initial.phone) : "", ic_no: initial.ic_no ? formatIC(initial.ic_no) : "" })
  const [saved, setSaved] = useState(v)
  const dirty = JSON.stringify(v) !== JSON.stringify(saved)
  const current = useRef(v)
  useEffect(() => { current.current = v })
  // after a successful save, what is on screen is what is stored
  useEffect(() => { if (state.ok) setSaved(current.current) }, [state])
  useUnsavedGuard(dirty)
  const e = state.fieldErrors ?? {}
  const set = <K extends keyof CustomerValues>(k: K) => (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setV((cur) => ({ ...cur, [k]: ev.target.type === "checkbox" ? (ev.target as HTMLInputElement).checked : ev.target.value }))
  const phoneOk = !v.phone || normalizePhoneMY(v.phone) !== null
  const icOk = normalizeIC(v.ic_no) !== null

  return (
    <form action={action} className="space-y-4" data-testid="customer-form">
      <FormMessage state={state} />
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nama pelanggan *" name="customer_name" value={v.customer_name} onChange={set("customer_name")} error={e.customer_name} maxLength={120} required autoComplete="off" />
        <TextField label="No plat *" name="plate_no" value={v.plate_no} onChange={set("plate_no")} error={e.plate_no} maxLength={20} required autoComplete="off"
          onBlur={() => setV((cur) => ({ ...cur, plate_no: normalizePlate(cur.plate_no) }))} hint="Contoh: WXY 1234 (huruf besar & jarak diselaraskan automatik)." className="uppercase" />
        <TextField label="No telefon (WhatsApp) *" name="phone" value={v.phone} onChange={set("phone")} error={e.phone ?? (phoneOk ? undefined : "Nombor telefon Malaysia tidak sah (contoh: 012-345 6789).")}
          inputMode="tel" required autoComplete="off" hint="Contoh: 012-345 6789" />
        <TextField label="No IC / Pasport" name="ic_no" value={v.ic_no} onChange={set("ic_no")} maxLength={24} autoComplete="off" className="uppercase"
          error={e.ic_no ?? (icOk ? undefined : "No IC tidak sah (12 digit MyKad, atau no pasport).")}
          onBlur={() => setV((cur) => { const n = normalizeIC(cur.ic_no); return n ? { ...cur, ic_no: formatIC(n) } : cur })}
          hint="Pilihan. Contoh: 900101-14-1234. Tidak dimasukkan dalam mesej WhatsApp." />
      </div>
      <TextAreaField label="Alamat" name="address" value={v.address} onChange={set("address")} error={e.address} rows={3} maxLength={500} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Tarikh tamat insurans" name="insurance_expiry" type="date" value={v.insurance_expiry} onChange={set("insurance_expiry")} error={e.insurance_expiry} />
        <TextField label="Tarikh tamat roadtax" name="roadtax_expiry" type="date" value={v.roadtax_expiry} onChange={set("roadtax_expiry")} error={e.roadtax_expiry} />
      </div>
      <label className="flex min-h-11 items-start gap-3 rounded-xl border border-zinc-200 px-3 py-2.5">
        <input type="checkbox" name="whatsapp_consent" value="1" checked={v.whatsapp_consent} onChange={set("whatsapp_consent")} className="mt-0.5 size-5 accent-zinc-900" />
        <span>
          <span className="block text-sm font-semibold text-zinc-800">Pelanggan bersetuju menerima peringatan melalui WhatsApp</span>
          <span className="block text-xs text-zinc-500">Tanya pelanggan dahulu. Tanpa persetujuan, butang WhatsApp tidak dipaparkan di halaman Peringatan.</span>
        </span>
      </label>
      <TextAreaField label="Catatan dalaman" name="notes" value={v.notes} onChange={set("notes")} error={e.notes} rows={2} maxLength={1000} />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton>{initial.id ? "Simpan perubahan" : "Simpan pelanggan"}</SubmitButton>
        {dirty && <span className="text-xs font-medium text-amber-700">Perubahan belum disimpan</span>}
      </div>
    </form>
  )
}
