"use client"

import { useActionState, useState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"
import { optionLabel, PACKAGES, planExtraSen, PROVIDERS } from "@/lib/finance/plan-pricing"
import { formatRM, parseRMToSen } from "@/lib/money"

import { savePriceRules } from "./actions"

/** OWNER. The three price extras, with the six resulting prices for a sample selling price. */
export function PriceRulesForm({ values }: { values: { b: number; c: number; other: number } }) {
  const [state, action] = useActionState(savePriceRules, initialActionState)
  const [b, setB] = useState(String(values.b / 100))
  const [c, setC] = useState(String(values.c / 100))
  const [o, setO] = useState(String(values.other / 100))
  const [sample, setSample] = useState("")
  const e = state.fieldErrors ?? {}
  const rules = { planBExtraSen: parseRMToSen(b || "0") ?? 0, planCExtraSen: parseRMToSen(c || "0") ?? 0, otherExtraSen: parseRMToSen(o || "0") ?? 0 }
  const base = parseRMToSen(sample || "0") ?? 0

  return (
    <form action={action} className="space-y-4" data-testid="price-rules">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Pelan B lebih mahal daripada Pelan A (RM)" name="plan_b_extra" inputMode="decimal" value={b} onChange={(ev) => setB(ev.target.value)} error={e.plan_b_extra} />
        <TextField label="Pelan C lebih mahal daripada Pelan B (RM)" name="plan_c_extra" inputMode="decimal" value={c} onChange={(ev) => setC(ev.target.value)} error={e.plan_c_extra} />
        <TextField label="Lain-lain lebih mahal daripada JCL Credit (RM)" name="other_extra" inputMode="decimal" value={o} onChange={(ev) => setO(ev.target.value)} error={e.other_extra}
          hint="Lain-lain = AEON, Parkson, Chailease." />
      </div>
      <div className="rounded-xl bg-zinc-50 p-4 text-sm">
        <label className="flex flex-wrap items-center gap-2 font-semibold">
          Contoh harga jualan motosikal (Pelan A – JCL Credit), RM
          <input value={sample} onChange={(ev) => setSample(ev.target.value)} inputMode="decimal" placeholder="cth 6000" className="w-32 rounded-lg border border-zinc-300 px-2 py-1 font-normal" />
        </label>
        <table className="mt-3 w-full max-w-md">
          <thead><tr className="text-left text-xs text-zinc-500"><th className="py-1">Pakej</th>{PROVIDERS.map((p) => <th key={p}>{optionLabel("A", p).replace("Pelan A – ", "")}</th>)}</tr></thead>
          <tbody>
            {PACKAGES.map((pkg) => (
              <tr key={pkg} className="border-t border-zinc-200">
                <td className="py-1.5 font-medium">Pelan {pkg}</td>
                {PROVIDERS.map((p) => <td key={p}>{base ? formatRM(base + planExtraSen(rules, pkg, p)) : `+ ${formatRM(planExtraSen(rules, pkg, p))}`}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-zinc-500">Harga jualan setiap motosikal (di editor motosikal / Excel) ialah harga Pelan A – JCL Credit. Kadar % ditetapkan pada setiap pelan di bawah.</p>
      </div>
      <SubmitButton>Simpan tambahan harga</SubmitButton>
    </form>
  )
}
