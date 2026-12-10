import { Banknote, ShieldCheck } from "lucide-react"

import type { CashPrice, InsuranceEstimate } from "@/lib/data/public"
import { formatRM } from "@/lib/money"

export function insuranceText(i: InsuranceEstimate): string {
  return i.minSen === i.maxSen ? formatRM(i.minSen) : `${formatRM(i.minSen)} – ${formatRM(i.maxSen)}`
}

/** Compact cash price line for catalogue cards. */
export function CashPriceLine({ cash, compact }: { cash: CashPrice; compact?: boolean }) {
  return (
    <div className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${compact ? "mc:gap-x-1.5" : ""}`} data-testid="card-cash-price">
      {compact ? (
        <span className="text-xs font-medium text-zinc-500 mc:text-[11px]"><span className="mc:hidden">Harga tunai</span><span className="hidden mc:inline">Tunai</span></span>
      ) : (
        <span className="text-xs font-medium text-zinc-500">Harga tunai</span>
      )}
      <span className={`text-base font-bold text-ink ${compact ? "mc:text-sm" : ""}`}>{formatRM(cash.finalSen)}</span>
      {cash.discountSen > 0 && (
        <span className={`text-xs text-zinc-500 line-through ${compact ? "mc:text-[11px]" : ""}`} aria-label={`Harga asal ${formatRM(cash.priceSen)}`}>{formatRM(cash.priceSen)}</span>
      )}
    </div>
  )
}

/** Cash price + insurance estimate block for the motorcycle page. */
export function CashPriceBlock({ cash, insurance }: { cash: CashPrice | null; insurance: InsuranceEstimate | null }) {
  if (!cash && !insurance) return null
  return (
    <section aria-labelledby="cash-title" className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm" data-testid="cash-price">
      {cash && (
        <>
          <h2 id="cash-title" className="flex items-center gap-2 text-sm font-semibold tracking-wide text-zinc-500 uppercase">
            <Banknote className="size-4 text-brand" aria-hidden /> Harga Tunai
          </h2>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-3xl font-black text-ink">{formatRM(cash.finalSen)}</p>
            {cash.discountSen > 0 && (
              <>
                <p className="text-base text-zinc-500 line-through"><span className="sr-only">Harga asal </span>{formatRM(cash.priceSen)}</p>
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-brand-dark">Jimat {formatRM(cash.discountSen)}</span>
              </>
            )}
          </div>
          <p className="mt-2 text-xs text-zinc-500">Harga tunai tidak termasuk insurans.</p>
        </>
      )}
      {!cash && <h2 id="cash-title" className="sr-only">Anggaran insurans</h2>}
      {insurance && (
        <p className={`flex gap-2 text-sm text-zinc-700 ${cash ? "mt-4 border-t border-zinc-100 pt-4" : ""}`}>
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-zinc-500" aria-hidden />
          <span>
            Anggaran insurans: <strong className="text-ink">{insuranceText(insurance)}</strong>
            {insurance.minSen !== insurance.maxSen && <span className="text-zinc-500"> (bergantung pada umur penunggang)</span>}
          </span>
        </p>
      )}
    </section>
  )
}
