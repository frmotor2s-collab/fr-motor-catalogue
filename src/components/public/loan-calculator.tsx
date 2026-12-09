"use client"

import { BadgeCheck, Calculator, Loader2, Star } from "lucide-react"
import { useCallback, useEffect, useId, useRef, useState } from "react"

import type { PlanQuotes } from "@/lib/finance/compare-plans"
import { formatRM, formatRMShort, parseRMToSen } from "@/lib/money"
import { buildWhatsAppUrl, fillTemplate, type WhatsAppConfig } from "@/lib/whatsapp"

import { WhatsAppLink } from "./whatsapp-link"

type Props = {
  motorcycleId: string
  motorcycleName: string
  deposit: { minSen: number; maxSen: number; stepSen: number }
  durations: number[]
  initial: PlanQuotes
  whatsapp: WhatsAppConfig | null
  messageTemplate: string
  ctaLabel: string
}

export const DISCLAIMER =
  "Anggaran ansuran sahaja. Jumlah sebenar tertakluk kepada kelulusan pembiayaan, terma dan syarat penyedia pembiayaan."

/** Snap to the allowed deposit grid: min, min+step, …, max. */
function snap(sen: number, d: Props["deposit"]): number {
  if (sen >= d.maxSen) return d.maxSen
  if (sen <= d.minSen) return d.minSen
  return d.minSen + Math.round((sen - d.minSen) / d.stepSen) * d.stepSen
}

/**
 * Customer calculator. The browser never knows the price or rate: each change
 * asks the server (POST /api/quote) for the monthly instalment of every active
 * plan. The cheapest plan (or the Owner's "Disyorkan" plan) is selected by
 * default; the customer may pick another.
 */
export function LoanCalculator(props: Props) {
  const { motorcycleId, motorcycleName, deposit, durations, initial } = props
  const ids = { deposit: useId(), slider: useId(), help: useId() }
  const [depositSen, setDepositSen] = useState(initial.depositSen)
  const [depositText, setDepositText] = useState(String(initial.depositSen / 100))
  const [months, setMonths] = useState(initial.months)
  const [quotes, setQuotes] = useState<PlanQuotes | null>(initial)
  // The customer's own choice; null = automatic (featured, else cheapest).
  const [chosenPlanId, setChosenPlanId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const firstRun = useRef(true)

  const fetchQuote = useCallback(async (dep: number, m: number) => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motorcycleId, depositSen: dep, months: m }),
        signal: ctrl.signal,
      })
      const data = (await res.json()) as Partial<PlanQuotes> & { ok: boolean; message?: string }
      if (data.ok && Array.isArray(data.plans) && data.plans.length > 0 && data.defaultPlanId) {
        setQuotes({ months: m, depositSen: dep, plans: data.plans, defaultPlanId: data.defaultPlanId })
      } else {
        setQuotes(null)
        setError(data.message ?? "Anggaran tidak dapat dikira sekarang.")
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setQuotes(null)
        setError("Sambungan bermasalah. Sila cuba lagi.")
      }
    } finally {
      if (abortRef.current === ctrl) setLoading(false)
    }
  }, [motorcycleId])

  // Debounced recalculation whenever deposit or duration changes.
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    const t = setTimeout(() => void fetchQuote(depositSen, months), 350)
    return () => clearTimeout(t)
  }, [depositSen, months, fetchQuote])

  function commitText() {
    const parsed = parseRMToSen(depositText)
    const next = snap(parsed ?? deposit.minSen, deposit)
    setDepositSen(next)
    setDepositText(String(next / 100))
  }

  const plans = quotes?.plans ?? []
  const selected = plans.find((p) => p.planId === chosenPlanId) ?? plans.find((p) => p.planId === quotes?.defaultPlanId) ?? null
  const monthlySen = selected?.monthlySen ?? null
  const choiceUnavailable = chosenPlanId !== null && !loading && quotes !== null && !plans.some((p) => p.planId === chosenPlanId)

  const message = fillTemplate(props.messageTemplate, {
    motor: motorcycleName,
    deposit: formatRMShort(depositSen),
    tempoh: String(months),
    ansuran: monthlySen !== null && !loading ? formatRM(monthlySen) : undefined,
  })
  const waUrl = props.whatsapp ? buildWhatsAppUrl(props.whatsapp, message) : null
  const fixedDeposit = deposit.maxSen === deposit.minSen

  return (
    <section aria-labelledby="calc-title" className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 id="calc-title" className="flex items-center gap-2 text-lg font-bold text-ink">
        <Calculator className="size-5 text-brand" aria-hidden /> Kalkulator Ansuran
      </h2>
      <p className="mt-1 text-sm text-zinc-500">{motorcycleName}</p>

      <div className="mt-5 space-y-2">
        <label htmlFor={ids.deposit} className="text-sm font-semibold text-ink">Deposit (RM)</label>
        <div className="flex items-center rounded-xl border border-zinc-300 bg-white focus-within:border-ink">
          <span className="pl-4 text-zinc-500" aria-hidden>RM</span>
          <input
            id={ids.deposit}
            inputMode="decimal"
            autoComplete="off"
            aria-describedby={ids.help}
            readOnly={fixedDeposit}
            value={depositText}
            onChange={(e) => setDepositText(e.target.value.replace(/[^0-9.,]/g, ""))}
            onBlur={commitText}
            onKeyDown={(e) => e.key === "Enter" && commitText()}
            className="min-h-12 w-full rounded-xl bg-transparent px-2 text-lg font-semibold outline-none"
          />
        </div>
        {!fixedDeposit && (
          <input
            id={ids.slider}
            type="range"
            className="range mt-1"
            aria-label="Pelaras deposit"
            min={deposit.minSen / 100}
            max={deposit.maxSen / 100}
            step={deposit.stepSen / 100}
            value={depositSen / 100}
            onChange={(e) => {
              const next = snap(Math.round(Number(e.target.value) * 100), deposit)
              setDepositSen(next)
              setDepositText(String(next / 100))
            }}
          />
        )}
        <p id={ids.help} className="flex justify-between text-xs text-zinc-500">
          <span>Min {formatRMShort(deposit.minSen)}</span>
          <span>Maks {formatRMShort(deposit.maxSen)}</span>
        </p>
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-ink">Tempoh pinjaman</legend>
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {durations.map((m) => (
            <label key={m}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-zinc-300 text-sm font-semibold has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
              <input type="radio" name="months" value={m} checked={months === m} onChange={() => setMonths(m)} className="sr-only" />
              {m} bulan
            </label>
          ))}
        </div>
      </fieldset>

      {plans.length > 1 && (
        <fieldset className="mt-5">
          <legend className="text-sm font-semibold text-ink">Pilih pelan pembiayaan</legend>
          {choiceUnavailable && (
            <p className="mt-1 text-xs text-amber-700">Pelan pilihan anda tiada untuk {months} bulan. Pelan lain dipaparkan.</p>
          )}
          <div className={`mt-2 space-y-2 ${loading ? "opacity-60" : ""}`}>
            {plans.map((p) => (
              <label key={p.planId} data-testid="plan-option"
                className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-zinc-300 px-4 py-2 has-[:checked]:border-ink has-[:checked]:ring-1 has-[:checked]:ring-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
                <input type="radio" name="plan" value={p.planId} checked={selected?.planId === p.planId}
                  onChange={() => setChosenPlanId(p.planId)} className="size-4 shrink-0 accent-ink" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{p.name}</span>
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    {p.featured && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">
                        <Star className="size-3" aria-hidden /> Disyorkan
                      </span>
                    )}
                    {p.cheapest && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800">
                        <BadgeCheck className="size-3" aria-hidden /> Paling jimat
                      </span>
                    )}
                  </span>
                </span>
                <span className="shrink-0 text-right text-sm font-bold whitespace-nowrap text-ink">
                  {formatRM(p.monthlySen)}<span className="text-xs font-medium text-zinc-500">/bln</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-6 rounded-xl bg-ink p-5 text-white" aria-live="polite">
        <p className="text-xs font-semibold tracking-widest text-zinc-400 uppercase">Anggaran Ansuran Bulanan</p>
        {error ? (
          <p className="mt-2 text-sm text-red-200" role="alert">{error}</p>
        ) : (
          <p className="mt-1 flex items-baseline gap-2" data-testid="monthly-instalment">
            <span className={`text-3xl font-black sm:text-4xl ${loading ? "opacity-50" : ""}`}>
              {monthlySen !== null ? formatRM(monthlySen) : "—"}
            </span>
            <span className="text-sm font-semibold text-zinc-300">/ BULAN</span>
            {loading && <Loader2 className="size-4 animate-spin" aria-label="Mengira" />}
          </p>
        )}
        {!error && selected && <p className="mt-1 text-xs text-zinc-300" data-testid="selected-plan">Pelan: {selected.name}</p>}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-zinc-500">{DISCLAIMER}</p>

      {waUrl && (
        <WhatsAppLink href={waUrl} source="calculator" motorcycleId={motorcycleId} months={months} size="lg" className="mt-5 w-full">
          {props.ctaLabel}
        </WhatsAppLink>
      )}
    </section>
  )
}
