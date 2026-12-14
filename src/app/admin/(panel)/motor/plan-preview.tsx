"use client"

import { useMemo } from "react"

import { calculateQuote, QUOTE_ERROR_MESSAGES, type FinancingPlanConfig } from "@/lib/finance/engine"
import { formatRM, parseRMToSen } from "@/lib/money"

export type PlanOption = {
  id: string
  name: string
  option: { label: string; extraSen: number } | null
  config: FinancingPlanConfig
}

/**
 * OWNER ONLY. Instalments of every ACTIVE plan at the minimum deposit, using
 * the exact same engine as the public calculator (formula unchanged).
 */
export function PlanPreview({ plans, sellingPrice, depositMin, depositMax, depositStep }: {
  plans: PlanOption[]; sellingPrice: string; depositMin: string; depositMax: string; depositStep: string
}) {
  const preview = useMemo(() => {
    const active = plans.filter((p) => p.option && p.config.isActive && p.config.durations.length > 0)
    const price = parseRMToSen(sellingPrice)
    const min = parseRMToSen(depositMin || "0")
    const max = parseRMToSen(depositMax || "0")
    const step = parseRMToSen(depositStep || "100")
    if (active.length === 0 || !price || min === null || max === null || !step) return null
    const months = [...new Set(active.flatMap((p) => p.config.durations.map((d) => d.months)))].sort((a, b) => a - b)
    const rows = active.map((p) => ({
      plan: p,
      cells: months.map((m) =>
        p.config.durations.some((d) => d.months === m)
          ? calculateQuote({ sellingPriceSen: price + (p.option?.extraSen ?? 0), depositSen: min, months: m, plan: p.config, deposit: { minSen: min, maxSen: max, stepSen: step } })
          : null
      ),
    }))
    const cheapest = months.map((_, i) => {
      const ok = rows.map((r) => r.cells[i]).flatMap((c) => (c?.ok ? [c.quote.monthlySen] : []))
      return ok.length ? Math.min(...ok) : null
    })
    return { months, rows, cheapest, price }
  }, [plans, sellingPrice, depositMin, depositMax, depositStep])

  const unmatched = plans.filter((p) => p.config.isActive && !p.option)
  if (plans.every((p) => !p.config.isActive || !p.option)) {
    return <p className="text-sm text-amber-700">Tiada pelan pembiayaan aktif — kalkulator tidak dipaparkan. Cipta pelan di menu Pelan Pembiayaan.</p>
  }
  if (!preview) return <p className="text-sm text-zinc-500">Isi harga jualan dan deposit untuk melihat pratonton ansuran.</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-50 p-4">
      <p className="text-sm font-semibold">Pratonton ansuran semua pelan aktif (deposit minimum) — hanya untuk Owner</p>
      {unmatched.length > 0 && <p className="mt-1 text-xs text-amber-700">Tidak dipaparkan kepada pelanggan (belum dipadankan dengan Pelan A/B/C dan JCL Credit/Lain-lain): {unmatched.map((p) => p.name).join(", ")}</p>}
      <table className="mt-2 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            <th className="py-1 pr-3">Pelan</th>
            <th className="pr-3">Harga pembiayaan</th>
            {preview.months.map((m) => <th key={m} className="pr-3">{m} bulan</th>)}
          </tr>
        </thead>
        <tbody>
          {preview.rows.map(({ plan, cells }) => (
            <tr key={plan.id} className="border-t border-zinc-200">
              <td className="py-1.5 pr-3 font-medium whitespace-nowrap">{plan.option?.label ?? plan.name}</td>
              <td className="pr-3 whitespace-nowrap">{formatRM(preview.price + (plan.option?.extraSen ?? 0))}</td>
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
      <p className="mt-2 text-xs text-zinc-500">Hijau = paling jimat untuk tempoh itu. Harga pembiayaan = harga jualan + tambahan pelan (ditetapkan di menu Pelan Pembiayaan, bersama kadar dan tempoh).</p>
    </div>
  )
}
