"use client"

import { useActionState, useMemo, useState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"
import { calculateQuote, QUOTE_ERROR_MESSAGES, type FinancingPlanConfig } from "@/lib/finance/engine"
import { formatRM, parseRMToSen } from "@/lib/money"

import { saveMotorcyclePricing } from "./actions"

export type PlanOption = { id: string; name: string; config: FinancingPlanConfig }

const rmText = (sen: number | null | undefined) => (sen === null || sen === undefined ? "" : String(sen / 100))

/** OWNER ONLY. Preview uses the exact same engine as the public calculator. */
export function PricingForm({ id, values, plans }: {
  id: string
  values: {
    selling_price_sen: number | null; deposit_min_sen: number; deposit_max_sen: number; deposit_step_sen: number; financing_plan_id: string | null
    cash_price_sen: number | null; cash_discount_sen: number; insurance_min_sen: number | null; insurance_max_sen: number | null
  }
  plans: PlanOption[]
}) {
  const [state, action] = useActionState(saveMotorcyclePricing, initialActionState)
  const [form, setForm] = useState({
    selling_price: rmText(values.selling_price_sen),
    deposit_min: rmText(values.deposit_min_sen),
    deposit_max: rmText(values.deposit_max_sen),
    deposit_step: rmText(values.deposit_step_sen),
    financing_plan_id: values.financing_plan_id ?? "",
    cash_price: rmText(values.cash_price_sen),
    cash_discount: values.cash_discount_sen ? rmText(values.cash_discount_sen) : "",
    insurance_min: rmText(values.insurance_min_sen),
    insurance_max: rmText(values.insurance_max_sen),
  })
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const e = state.fieldErrors ?? {}

  // Every ACTIVE plan is offered to customers: compare them at the minimum deposit.
  const preview = useMemo(() => {
    const active = plans.filter((p) => p.config.isActive && p.config.durations.length > 0)
    const price = parseRMToSen(form.selling_price)
    const min = parseRMToSen(form.deposit_min || "0")
    const max = parseRMToSen(form.deposit_max || "0")
    const step = parseRMToSen(form.deposit_step || "100")
    if (active.length === 0 || !price || min === null || max === null || !step) return null
    const months = [...new Set(active.flatMap((p) => p.config.durations.map((d) => d.months)))].sort((a, b) => a - b)
    const rows = active.map((p) => ({
      plan: p,
      cells: months.map((m) =>
        p.config.durations.some((d) => d.months === m)
          ? calculateQuote({ sellingPriceSen: price, depositSen: min, months: m, plan: p.config, deposit: { minSen: min, maxSen: max, stepSen: step } })
          : null
      ),
    }))
    const cheapest = months.map((_, i) => {
      const ok = rows.map((r) => r.cells[i]).filter((c) => c?.ok).map((c) => (c as Extract<typeof c, { ok: true }>).quote.monthlySen)
      return ok.length ? Math.min(...ok) : null
    })
    return { months, rows, cheapest }
  }, [form, plans])

  const cashPrice = parseRMToSen(form.cash_price)
  const cashDiscount = form.cash_discount ? parseRMToSen(form.cash_discount) : 0
  const cashFinal = cashPrice && cashDiscount !== null && cashDiscount < cashPrice ? cashPrice - cashDiscount : null

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <FormMessage state={state} />
      <h3 className="text-sm font-bold text-ink">Pembiayaan mudah (sulit)</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Harga jualan dalaman (RM) *" name="selling_price" inputMode="decimal" value={form.selling_price} onChange={set("selling_price")} error={e.selling_price}
          hint="SULIT — tidak pernah dipaparkan di laman awam. Semua pelan aktif digunakan untuk kalkulator." />
        {/* Deprecated per-motorcycle plan: kept unchanged (all active plans are offered). */}
        <input type="hidden" name="financing_plan_id" value={form.financing_plan_id} />
        <TextField label="Deposit minimum (RM)" name="deposit_min" inputMode="decimal" value={form.deposit_min} onChange={set("deposit_min")} error={e.deposit_min} />
        <TextField label="Deposit maksimum (RM)" name="deposit_max" inputMode="decimal" value={form.deposit_max} onChange={set("deposit_max")} error={e.deposit_max}
          hint="Mesti kurang daripada harga jualan. Nilai ini dipaparkan kepada pelanggan." />
        <TextField label="Gandaan deposit (RM)" name="deposit_step" inputMode="decimal" value={form.deposit_step} onChange={set("deposit_step")} error={e.deposit_step}
          hint="Contoh: 100 → pelanggan pilih RM500, RM600, RM700…" />
      </div>

      <div className="space-y-4 border-t border-zinc-200 pt-4">
        <h3 className="text-sm font-bold text-ink">Harga tunai & insurans (dipaparkan kepada pelanggan)</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Harga tunai asal (RM)" name="cash_price" inputMode="decimal" value={form.cash_price} onChange={set("cash_price")} error={e.cash_price}
            hint="Harga besar, tidak termasuk insurans. Kosongkan jika tidak mahu paparkan harga tunai." />
          <TextField label="Diskaun tunai (RM)" name="cash_discount" inputMode="decimal" value={form.cash_discount} onChange={set("cash_discount")} error={e.cash_discount}
            hint="Kosongkan atau 0 jika tiada diskaun." />
          <div>
            <p className="text-sm font-semibold">Harga tunai akhir</p>
            <p className="mt-1.5 flex min-h-11 items-center rounded-xl bg-zinc-100 px-3 font-bold" data-testid="cash-final-preview">
              {cashFinal !== null ? formatRM(cashFinal) : "—"}
            </p>
            <p className="mt-1 text-xs text-zinc-500">Dikira automatik: harga asal − diskaun.</p>
          </div>
          <TextField label="Anggaran insurans minimum (RM)" name="insurance_min" inputMode="decimal" value={form.insurance_min} onChange={set("insurance_min")} error={e.insurance_min} />
          <TextField label="Anggaran insurans maksimum (RM)" name="insurance_max" inputMode="decimal" value={form.insurance_max} onChange={set("insurance_max")} error={e.insurance_max}
            hint="Julat ikut umur penunggang, cth minimum 350 → maksimum 500. Kosongkan jika satu nilai sahaja." />
        </div>
      </div>

      {preview ? (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <p className="text-sm font-semibold">Pratonton ansuran semua pelan aktif (deposit minimum) — hanya untuk Owner</p>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-zinc-500">
                <th className="py-1 pr-3">Pelan</th>
                {preview.months.map((m) => <th key={m} className="pr-3">{m} bulan</th>)}
              </tr>
            </thead>
            <tbody>
              {preview.rows.map(({ plan, cells }) => (
                <tr key={plan.id} className="border-t border-zinc-200">
                  <td className="py-1.5 pr-3 font-medium">{plan.name}</td>
                  {cells.map((r, i) => (
                    <td key={i} className="pr-3 whitespace-nowrap">
                      {r === null ? <span className="text-zinc-400">—</span>
                        : r.ok ? <span className={r.quote.monthlySen === preview.cheapest[i] ? "font-bold text-green-700" : ""}>{formatRM(r.quote.monthlySen)}</span>
                        : <span className="text-xs text-red-600">{QUOTE_ERROR_MESSAGES[r.error]}</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-zinc-500">Hijau = paling jimat untuk tempoh itu.</p>
        </div>
      ) : plans.every((p) => !p.config.isActive) ? (
        <p className="text-sm text-amber-700">Tiada pelan pembiayaan aktif — kalkulator tidak dipaparkan. Cipta pelan di menu Pelan Pembiayaan.</p>
      ) : null}
      <SubmitButton>Simpan harga & pembiayaan</SubmitButton>
    </form>
  )
}
