"use client"

import { Trash2 } from "lucide-react"
import { useActionState, useMemo, useState, useTransition } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { Button, CheckboxField, inputClass, SelectField, TextAreaField, TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"
import { calculateQuote, QUOTE_ERROR_MESSAGES, type FinancingMethod, type RoundingMode } from "@/lib/finance/engine"
import { optionLabel, PACKAGES, PROVIDERS } from "@/lib/finance/plan-pricing"
import { formatRM, parseRMToSen } from "@/lib/money"

import { deletePlan, savePlan } from "./actions"

const COMMON = [12, 24, 36, 48, 60, 72, 84]

export type PlanValues = {
  id?: string; name: string; provider_name: string; method: FinancingMethod; annual_rate_percent: string
  additional_fee_sen: number; rounding_mode: RoundingMode; rounding_increment_sen: number; is_active: boolean; is_featured: boolean; notes: string
  /** "A-jcl" … "C-other", or "" = not shown to customers */
  option: string
  durations: { months: number; payment_factor: string | null }[]
}

export function PlanForm({ values }: { values: PlanValues }) {
  const [state, action] = useActionState(savePlan, initialActionState)
  const [pending, start] = useTransition()
  const [method, setMethod] = useState<FinancingMethod>(values.method)
  const [rate, setRate] = useState(values.annual_rate_percent)
  const [fee, setFee] = useState(String(values.additional_fee_sen / 100))
  const [mode, setMode] = useState<RoundingMode>(values.rounding_mode)
  const [inc, setInc] = useState(values.rounding_increment_sen)
  const [months, setMonths] = useState<number[]>(values.durations.map((d) => d.months))
  const [factors, setFactors] = useState<Record<number, string>>(Object.fromEntries(values.durations.map((d) => [d.months, d.payment_factor ?? ""])))
  const [custom, setCustom] = useState("")
  const [samplePrice, setSamplePrice] = useState("")
  const [sampleDeposit, setSampleDeposit] = useState("")
  const e = state.fieldErrors ?? {}
  const allMonths = [...new Set([...COMMON, ...months])].sort((a, b) => a - b)

  const preview = useMemo(() => {
    const price = parseRMToSen(samplePrice)
    const dep = parseRMToSen(sampleDeposit || "0")
    const feeSen = parseRMToSen(fee || "0")
    if (!price || dep === null || feeSen === null || months.length === 0) return null
    try {
      return [...months].sort((a, b) => a - b).map((m) => ({
        m,
        r: calculateQuote({
          sellingPriceSen: price, depositSen: dep, months: m,
          deposit: { minSen: 0, maxSen: price - 1, stepSen: 1 },
          plan: {
            method, annualRatePercent: rate || "0", additionalFeeSen: feeSen, roundingMode: mode, roundingIncrementSen: inc, isActive: true,
            durations: months.map((x) => ({ months: x, paymentFactor: factors[x] || null })),
          },
        }),
      }))
    } catch {
      return "invalid" as const
    }
  }, [samplePrice, sampleDeposit, fee, months, method, rate, mode, inc, factors])

  return (
    <form action={action} className="space-y-5">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Pilihan pelanggan *" name="option" defaultValue={values.option} error={e.option}
          hint="Pelanggan nampak nama ini dan hadiah pakej tersebut. Tanpa pilihan, pelan TIDAK dipaparkan kepada pelanggan.">
          <option value="">— Tiada (tidak dipaparkan) —</option>
          {PACKAGES.flatMap((pkg) => PROVIDERS.map((prov) => <option key={`${pkg}-${prov}`} value={`${pkg}-${prov}`}>{optionLabel(pkg, prov)}</option>))}
        </SelectField>
        <TextField label="Nama pelan (dalaman) *" name="name" defaultValue={values.name} error={e.name} required maxLength={80} hint="Untuk rujukan anda, cth Plan A – JCL." />
        <TextField label="Penyedia pembiayaan (dalaman)" name="provider_name" defaultValue={values.provider_name} maxLength={120} hint="Tidak dipaparkan kepada pelanggan." />
        <SelectField label="Kaedah pengiraan" name="method" value={method} onChange={(ev) => setMethod(ev.target.value as FinancingMethod)}>
          <option value="flat_rate">Kadar rata (flat rate)</option>
          <option value="payment_factor">Faktor bayaran bulanan tetap</option>
        </SelectField>
        {method === "flat_rate" ? (
          <TextField label="Kadar faedah/keuntungan tahunan (%) *" name="annual_rate_percent" inputMode="decimal" value={rate} onChange={(ev) => setRate(ev.target.value)} error={e.annual_rate_percent}
            hint="Kadar sebenar yang diluluskan oleh penyedia. Contoh: 6.5" />
        ) : (
          <input type="hidden" name="annual_rate_percent" value="0" />
        )}
        <TextField label="Fi tambahan (RM)" name="additional_fee" inputMode="decimal" value={fee} onChange={(ev) => setFee(ev.target.value)} error={e.additional_fee}
          hint="Ditambah kepada jumlah dibiayai. 0 jika tiada." />
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Pembundaran" name="rounding_mode" value={mode} onChange={(ev) => setMode(ev.target.value as RoundingMode)}>
            <option value="up">Ke atas</option><option value="nearest">Terdekat</option><option value="down">Ke bawah</option>
          </SelectField>
          <SelectField label="Kepada gandaan" name="rounding_increment_sen" value={inc} onChange={(ev) => setInc(Number(ev.target.value))}>
            <option value={1}>RM0.01</option><option value={5}>RM0.05</option><option value={10}>RM0.10</option><option value={50}>RM0.50</option>
            <option value={100}>RM1</option><option value={500}>RM5</option><option value={1000}>RM10</option>
          </SelectField>
        </div>
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">Tempoh yang ditawarkan *</legend>
        {e.months && <p className="text-xs text-red-600">Pilih sekurang-kurangnya satu tempoh.</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {allMonths.map((m) => (
            <label key={m} className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-300 px-3 text-sm has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-900 has-[:checked]:text-white">
              <input type="checkbox" name="months" value={m} checked={months.includes(m)} className="sr-only"
                onChange={(ev) => setMonths((cur) => (ev.target.checked ? [...cur, m] : cur.filter((x) => x !== m)))} />
              {m} bulan
            </label>
          ))}
          <span className="flex gap-1">
            <input value={custom} onChange={(ev) => setCustom(ev.target.value.replace(/\D/g, ""))} placeholder="Lain" aria-label="Tempoh lain (bulan)" className={`${inputClass} w-20`} />
            <Button type="button" variant="secondary" onClick={() => { const n = Number(custom); if (n >= 1 && n <= 120) { setMonths((c) => [...new Set([...c, n])]); setCustom("") } }}>Tambah</Button>
          </span>
        </div>
      </fieldset>

      {method === "payment_factor" && months.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[...months].sort((a, b) => a - b).map((m) => (
            <TextField key={m} label={`Faktor ${m} bulan *`} name={`factor_${m}`} inputMode="decimal" value={factors[m] ?? ""} error={e[`factor_${m}`]}
              onChange={(ev) => setFactors((f) => ({ ...f, [m]: ev.target.value }))} hint="Ansuran sebulan bagi setiap RM1 dibiayai" />
          ))}
        </div>
      )}

      <CheckboxField label="Aktif" name="is_active" defaultChecked={values.is_active} hint="Pelan aktif (dengan pilihan pelanggan) ditawarkan untuk SEMUA motosikal yang mempunyai harga jualan." />
      <CheckboxField label="Disyorkan (bump)" name="is_featured" defaultChecked={values.is_featured}
        hint="Pakej dan pembiayaan pelan ini dipilih dahulu dalam kalkulator. Hanya satu pelan boleh disyorkan; jika tiada, Pelan A dengan ansuran paling jimat dipilih." />
      <TextAreaField label="Nota dalaman" name="notes" defaultValue={values.notes} rows={2} maxLength={2000} />

      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
        <p className="text-sm font-semibold">Pratonton pengiraan (enjin yang sama seperti kalkulator awam)</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <input value={samplePrice} onChange={(ev) => setSamplePrice(ev.target.value)} placeholder="Harga pembiayaan contoh (RM)" aria-label="Harga pembiayaan contoh" inputMode="decimal" className={inputClass} />
          <input value={sampleDeposit} onChange={(ev) => setSampleDeposit(ev.target.value)} placeholder="Deposit contoh (RM)" aria-label="Deposit contoh" inputMode="decimal" className={inputClass} />
        </div>
        {preview === "invalid" && <p className="mt-2 text-sm text-red-600">Kadar atau faktor tidak sah.</p>}
        {Array.isArray(preview) && (
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-left text-xs text-zinc-500"><th className="py-1">Tempoh</th><th>Ansuran/bulan</th><th>Dibiayai</th><th>Caj</th><th>Jumlah bayaran</th></tr></thead>
            <tbody>
              {preview.map(({ m, r }) => (
                <tr key={m} className="border-t border-zinc-200">
                  <td className="py-1.5">{m} bulan</td>
                  {r.ok ? <><td className="font-semibold">{formatRM(r.quote.monthlySen)}</td><td>{formatRM(r.quote.financedSen)}</td><td>{formatRM(r.quote.chargeSen)}</td><td>{formatRM(r.quote.totalPayableSen)}</td></>
                    : <td colSpan={4} className="text-red-600">{QUOTE_ERROR_MESSAGES[r.error]}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <SubmitButton>{values.id ? "Simpan pelan" : "Cipta pelan"}</SubmitButton>
        {values.id && (
          <Button type="button" variant="danger" disabled={pending}
            onClick={() => { if (confirm("Padam pelan ini? Pelan ini tidak lagi ditawarkan kepada pelanggan.")) start(async () => { await deletePlan(values.id!) }) }}>
            <Trash2 className="size-4" /> Padam
          </Button>
        )}
      </div>
    </form>
  )
}
