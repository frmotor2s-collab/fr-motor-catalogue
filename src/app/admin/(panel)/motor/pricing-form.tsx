"use client"

import { useActionState, useMemo, useState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { SelectField, TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"
import { calculateQuote, QUOTE_ERROR_MESSAGES, type FinancingPlanConfig } from "@/lib/finance/engine"
import { formatRM, parseRMToSen } from "@/lib/money"

import { saveMotorcyclePricing } from "./actions"

export type PlanOption = { id: string; name: string; config: FinancingPlanConfig }

const rmText = (sen: number | null | undefined) => (sen === null || sen === undefined ? "" : String(sen / 100))

/** OWNER ONLY. Preview uses the exact same engine as the public calculator. */
export function PricingForm({ id, values, plans }: {
  id: string
  values: { selling_price_sen: number | null; deposit_min_sen: number; deposit_max_sen: number; deposit_step_sen: number; financing_plan_id: string | null }
  plans: PlanOption[]
}) {
  const [state, action] = useActionState(saveMotorcyclePricing, initialActionState)
  const [form, setForm] = useState({
    selling_price: rmText(values.selling_price_sen),
    deposit_min: rmText(values.deposit_min_sen),
    deposit_max: rmText(values.deposit_max_sen),
    deposit_step: rmText(values.deposit_step_sen),
    financing_plan_id: values.financing_plan_id ?? "",
  })
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const e = state.fieldErrors ?? {}

  const preview = useMemo(() => {
    const plan = plans.find((p) => p.id === form.financing_plan_id)
    const price = parseRMToSen(form.selling_price)
    const min = parseRMToSen(form.deposit_min || "0")
    const max = parseRMToSen(form.deposit_max || "0")
    const step = parseRMToSen(form.deposit_step || "100")
    if (!plan || !price || min === null || max === null || !step) return null
    return plan.config.durations.map((d) => {
      const r = calculateQuote({ sellingPriceSen: price, depositSen: min, months: d.months, plan: plan.config, deposit: { minSen: min, maxSen: max, stepSen: step } })
      return { months: d.months, r }
    })
  }, [form, plans])

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Harga jualan dalaman (RM) *" name="selling_price" inputMode="decimal" value={form.selling_price} onChange={set("selling_price")} error={e.selling_price}
          hint="SULIT — tidak pernah dipaparkan di laman awam." />
        <SelectField label="Pelan pembiayaan" name="financing_plan_id" value={form.financing_plan_id} onChange={set("financing_plan_id")} error={e.financing_plan_id}
          hint={plans.length === 0 ? "Cipta pelan di menu Pelan Pembiayaan dahulu." : "Tanpa pelan, kalkulator tidak dipaparkan."}>
          <option value="">— Tiada (kalkulator tidak dipaparkan) —</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name}{p.config.isActive ? "" : " (tidak aktif)"}</option>)}
        </SelectField>
        <TextField label="Deposit minimum (RM)" name="deposit_min" inputMode="decimal" value={form.deposit_min} onChange={set("deposit_min")} error={e.deposit_min} />
        <TextField label="Deposit maksimum (RM)" name="deposit_max" inputMode="decimal" value={form.deposit_max} onChange={set("deposit_max")} error={e.deposit_max}
          hint="Mesti kurang daripada harga jualan. Nilai ini dipaparkan kepada pelanggan." />
        <TextField label="Gandaan deposit (RM)" name="deposit_step" inputMode="decimal" value={form.deposit_step} onChange={set("deposit_step")} error={e.deposit_step}
          hint="Contoh: 100 → pelanggan pilih RM500, RM600, RM700…" />
      </div>

      {preview && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <p className="text-sm font-semibold">Pratonton (deposit minimum) — hanya untuk Owner</p>
          <table className="mt-2 w-full text-sm">
            <thead><tr className="text-left text-xs text-zinc-500"><th className="py-1">Tempoh</th><th>Ansuran/bulan</th><th>Jumlah dibiayai</th><th>Jumlah bayaran</th></tr></thead>
            <tbody>
              {preview.map(({ months, r }) => (
                <tr key={months} className="border-t border-zinc-200">
                  <td className="py-1.5">{months} bulan</td>
                  {r.ok ? (
                    <><td className="font-semibold">{formatRM(r.quote.monthlySen)}</td><td>{formatRM(r.quote.financedSen)}</td><td>{formatRM(r.quote.totalPayableSen)}</td></>
                  ) : (
                    <td colSpan={3} className="text-red-600">{QUOTE_ERROR_MESSAGES[r.error]}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <SubmitButton>Simpan harga & pembiayaan</SubmitButton>
    </form>
  )
}
