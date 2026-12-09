"use client"

import { Calculator, Loader2 } from "lucide-react"
import { useCallback, useEffect, useId, useRef, useState } from "react"

import { formatRM, formatRMShort, parseRMToSen } from "@/lib/money"
import { buildWhatsAppUrl, fillTemplate, type WhatsAppConfig } from "@/lib/whatsapp"

import { WhatsAppLink } from "./whatsapp-link"

type Props = {
  motorcycleId: string
  motorcycleName: string
  deposit: { minSen: number; maxSen: number; stepSen: number }
  durations: number[]
  initial: { monthlySen: number; months: number; depositSen: number }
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
 * asks the server (POST /api/quote) for the monthly instalment only.
 */
export function LoanCalculator(props: Props) {
  const { motorcycleId, motorcycleName, deposit, durations, initial } = props
  const ids = { deposit: useId(), slider: useId(), help: useId() }
  const [depositSen, setDepositSen] = useState(initial.depositSen)
  const [depositText, setDepositText] = useState(String(initial.depositSen / 100))
  const [months, setMonths] = useState(initial.months)
  const [monthlySen, setMonthlySen] = useState<number | null>(initial.monthlySen)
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
      const data = (await res.json()) as { ok: boolean; monthlySen?: number; message?: string }
      if (data.ok && typeof data.monthlySen === "number") setMonthlySen(data.monthlySen)
      else {
        setMonthlySen(null)
        setError(data.message ?? "Anggaran tidak dapat dikira sekarang.")
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setMonthlySen(null)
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
            className="range mt-3"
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
