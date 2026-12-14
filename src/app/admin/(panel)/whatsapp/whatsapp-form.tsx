"use client"

import { useActionState, useState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { CheckboxField, TextAreaField, TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"
import { addDays, reminderMessage } from "@/lib/customers"
import { todayMYT } from "@/lib/utils"
import { buildWhatsAppUrl, fillTemplate, normalizeLocalNumber } from "@/lib/whatsapp"

import { saveWhatsApp } from "./actions"

type V = { country_code: string; phone_number: string; default_message: string; motorcycle_message: string; cta_label: string; enquiry_cta_label: string; show_floating_button: boolean; reminder_days: number; reminder_message: string }

export function WhatsAppForm({ values }: { values: V }) {
  const [state, action] = useActionState(saveWhatsApp, initialActionState)
  const [cc, setCc] = useState(values.country_code)
  const [num, setNum] = useState(values.phone_number)
  const [tpl, setTpl] = useState(values.motorcycle_message)
  const [rDays, setRDays] = useState(String(values.reminder_days))
  const [rTpl, setRTpl] = useState(values.reminder_message)
  const e = state.fieldErrors ?? {}
  const n = Math.min(90, Math.max(1, Number(rDays) || 14))
  const rSample = reminderMessage(rTpl, { customer_name: "Ahmad", plate_no: "ABC 1234" },
    (["insurance", "roadtax"] as const).map((kind) => ({ kind, expiry: addDays(todayMYT(), n), daysLeft: n, reminded: false })))
  const sample = fillTemplate(tpl, { motor: "Contoh Model 150", deposit: "RM1,000", tempoh: "48", ansuran: "RM225.00" })
  const cfg = { country_code: cc.replace(/\D/g, ""), phone_number: normalizeLocalNumber(num) }
  const testUrl = cfg.phone_number.length >= 6 ? buildWhatsAppUrl(cfg, sample) : null

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-[120px_1fr]">
        <TextField label="Kod negara" name="country_code" value={cc} onChange={(ev) => setCc(ev.target.value)} error={e.country_code} inputMode="numeric" />
        <TextField label="Nombor WhatsApp Business" name="phone_number" value={num} onChange={(ev) => setNum(ev.target.value)} error={e.phone_number} inputMode="tel"
          hint="Contoh: 012-345 6789 (sengkang, ruang dan 0 di depan dibuang automatik)." />
      </div>
      <TextAreaField label="Mesej lalai (butang umum)" name="default_message" defaultValue={values.default_message} error={e.default_message} rows={3} maxLength={1000} />
      <TextAreaField label="Templat mesej motosikal" name="motorcycle_message" value={tpl} onChange={(ev) => setTpl(ev.target.value)} error={e.motorcycle_message} rows={7} maxLength={1000}
        hint="Ruang isian: {motor} {deposit} {tempoh} {ansuran}. Baris dengan ruang isian yang tiada nilai dibuang automatik. JANGAN masukkan harga jualan." />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Label butang umum" name="cta_label" defaultValue={values.cta_label} error={e.cta_label} maxLength={40} />
        <TextField label="Label butang pertanyaan motosikal" name="enquiry_cta_label" defaultValue={values.enquiry_cta_label} error={e.enquiry_cta_label} maxLength={40} />
      </div>
      <CheckboxField label="Papar butang WhatsApp terapung" name="show_floating_button" defaultChecked={values.show_floating_button} />
      <div className="rounded-xl bg-zinc-50 p-4 text-sm">
        <p className="font-semibold">Pratonton mesej</p>
        <pre className="mt-2 font-sans whitespace-pre-wrap text-zinc-700">{sample}</pre>
        {testUrl && <a href={testUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold text-wa underline">Uji pautan WhatsApp (sebelum simpan)</a>}
      </div>
      <fieldset className="space-y-4 border-t border-zinc-200 pt-4">
        <legend className="pt-4 font-bold">Peringatan insurans & roadtax pelanggan</legend>
        <TextField label="Peringatan bermula (hari sebelum tamat)" name="reminder_days" value={rDays} onChange={(ev) => setRDays(ev.target.value)}
          error={e.reminder_days} inputMode="numeric" className="max-w-40" hint="1–90 hari. Lalai 14 hari." />
        <TextAreaField label="Templat mesej peringatan" name="reminder_message" value={rTpl} onChange={(ev) => setRTpl(ev.target.value)} error={e.reminder_message} rows={4} maxLength={1000}
          hint="Ruang isian: {nama} {plat} {butiran} {tarikh}. Alamat dan harga tidak pernah dimasukkan." />
        <div className="rounded-xl bg-zinc-50 p-4 text-sm">
          <p className="font-semibold">Pratonton (contoh)</p>
          <pre className="mt-2 font-sans whitespace-pre-wrap text-zinc-700" data-testid="reminder-preview">{rSample}</pre>
        </div>
      </fieldset>
      <SubmitButton>Simpan tetapan WhatsApp</SubmitButton>
    </form>
  )
}
