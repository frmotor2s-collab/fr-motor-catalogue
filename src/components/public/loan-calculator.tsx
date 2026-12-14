"use client"

import { BadgeCheck, Calculator, Gift, Loader2, Star } from "lucide-react"
import { useCallback, useEffect, useId, useRef, useState } from "react"

import type { PlanOption, PlanQuotes } from "@/lib/finance/compare-plans"
import { optionLabel, PACKAGES, PROVIDER_LABEL, PROVIDER_NOTE, PROVIDERS, type PackageCode, type ProviderGroup } from "@/lib/finance/plan-pricing"
import type { GiftPackages } from "@/lib/data/public"
import { formatRM, formatRMShort, parseRMToSen } from "@/lib/money"
import { buildWhatsAppUrl, fillTemplate, type WhatsAppConfig } from "@/lib/whatsapp"

import { PosterButton } from "./poster-viewer"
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
  gifts: GiftPackages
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
 * option. The customer picks a gift package (Pelan A/B/C: decides the free
 * gifts) and a provider (JCL / Lain-lain: decides the instalment). Default:
 * the Owner's "Disyorkan" option, else the cheapest.
 */
export function LoanCalculator(props: Props) {
  const { motorcycleId, motorcycleName, deposit, durations, initial } = props
  const ids = { deposit: useId(), slider: useId(), help: useId() }
  const [depositSen, setDepositSen] = useState(initial.depositSen)
  const [depositText, setDepositText] = useState(String(initial.depositSen / 100))
  const [months, setMonths] = useState(initial.months)
  const [quotes, setQuotes] = useState<PlanQuotes | null>(initial)
  // The customer's own choices; null = automatic (featured, else cheapest).
  const [chosenPkg, setChosenPkg] = useState<PackageCode | null>(null)
  const [chosenProvider, setChosenProvider] = useState<ProviderGroup | null>(null)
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
  const auto = plans.find((p) => p.planId === quotes?.defaultPlanId) ?? null
  const offered = PACKAGES.filter((k) => plans.some((p) => p.pkg === k))
  const pkg: PackageCode | null = chosenPkg && offered.includes(chosenPkg) ? chosenPkg : auto?.pkg ?? offered[0] ?? null
  const options: PlanOption[] = PROVIDERS.flatMap((prov) => plans.filter((p) => p.pkg === pkg && p.provider === prov))
  const cheapestInPkg = options.length ? Math.min(...options.map((o) => o.monthlySen)) : null
  const selected =
    options.find((o) => o.provider === chosenProvider) ??
    options.find((o) => o.planId === auto?.planId) ??
    options.find((o) => o.monthlySen === cheapestInPkg) ??
    null
  const monthlySen = selected?.monthlySen ?? null
  const choiceUnavailable = !loading && quotes !== null &&
    ((chosenPkg !== null && !offered.includes(chosenPkg)) || (chosenProvider !== null && selected !== null && selected.provider !== chosenProvider))
  const gifts = pkg ? props.gifts[pkg] : null
  const label = selected ? optionLabel(selected.pkg, selected.provider) : undefined

  // The plan is always named in the WhatsApp message, even with an older template.
  const template = props.messageTemplate.includes("{pelan}") ? props.messageTemplate : `${props.messageTemplate}\nPelan: {pelan}`
  const message = fillTemplate(template, {
    motor: motorcycleName,
    deposit: formatRMShort(depositSen),
    tempoh: String(months),
    ansuran: monthlySen !== null && !loading ? formatRM(monthlySen) : undefined,
    pelan: !loading ? label : undefined,
  })
  const waUrl = props.whatsapp ? buildWhatsAppUrl(props.whatsapp, message) : null
  const fixedDeposit = deposit.maxSen === deposit.minSen
  const step = (n: number, text: string) => (
    <span className="flex items-center gap-2"><span className="inline-flex size-5 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-white" aria-hidden>{n}</span>{text}</span>
  )

  return (
    <section aria-labelledby="calc-title" className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6" data-testid="calculator">
      <h2 id="calc-title" className="flex items-center gap-2 text-lg font-bold text-ink">
        <Calculator className="size-5 text-brand" aria-hidden /> Pakej & Ansuran
      </h2>
      <p className="mt-1 text-sm text-zinc-500">{motorcycleName}</p>

      {offered.length > 0 && (
        <fieldset className="mt-5">
          <legend className="text-sm font-semibold text-ink">{step(1, "Pilih pakej hadiah")}</legend>
          {offered.length > 1 && (
            <div className={`mt-2 grid gap-2 ${offered.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
              {offered.map((k) => {
                const n = props.gifts[k].items.length
                return (
                  <label key={k} data-testid="package-tab"
                    className="flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-xl border border-zinc-300 px-1 text-center has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
                    <input type="radio" name="package" value={k} checked={pkg === k} onChange={() => setChosenPkg(k)} onClick={() => setChosenPkg(k)} className="sr-only" />
                    <span className="text-sm font-bold">Pelan {k}</span>
                    {n > 0 && <span className="text-[11px] font-medium opacity-75">{n} hadiah</span>}
                  </label>
                )
              })}
            </div>
          )}
          {gifts && gifts.items.length > 0 && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-4" data-testid="gift-list" aria-live="polite">
              <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-brand-dark uppercase">
                <Gift className="size-4" aria-hidden /> Hadiah percuma Pelan {pkg}
              </p>
              <ul className="mt-2 space-y-2">
                {gifts.items.map((g, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm text-ink">
                    {g.image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- small optional thumbnail, lazy
                      <img src={g.image} alt="" width={36} height={36} loading="lazy" className="size-9 shrink-0 rounded-lg border border-red-100 bg-white object-contain" />
                    ) : (
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-red-100 bg-white" aria-hidden><Gift className="size-4 text-brand" /></span>
                    )}
                    <span><span className="font-semibold">{g.name}</span>{g.description && <span className="block text-xs text-zinc-600">{g.description}</span>}</span>
                  </li>
                ))}
              </ul>
              {gifts.poster && <PosterButton url={gifts.poster} title={`Poster Pelan ${pkg}`} />}
            </div>
          )}
          {gifts && gifts.items.length === 0 && gifts.poster && (
            <div className="mt-3"><PosterButton url={gifts.poster} title={`Poster Pelan ${pkg}`} /></div>
          )}
        </fieldset>
      )}

      {options.length > 0 && (
        <fieldset className="mt-5">
          <legend className="text-sm font-semibold text-ink">{step(2, "Pilih pembiayaan")}</legend>
          {choiceUnavailable && (
            <p className="mt-1 text-xs text-amber-700">Pilihan anda tiada untuk {months} bulan. Pilihan lain dipaparkan.</p>
          )}
          <div className={`mt-2 grid gap-2 ${options.length > 1 ? "grid-cols-2" : ""} ${loading ? "opacity-60" : ""}`}>
            {options.map((o) => (
              <label key={o.planId} data-testid="provider-option" data-provider={o.provider}
                className="flex cursor-pointer flex-col rounded-xl border border-zinc-300 p-3 has-[:checked]:border-ink has-[:checked]:ring-1 has-[:checked]:ring-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
                <input type="radio" name="provider" value={o.provider} checked={selected?.planId === o.planId}
                  // onClick too: tapping the already-selected card is also a choice (kept when figures refresh)
                  onChange={() => setChosenProvider(o.provider)} onClick={() => setChosenProvider(o.provider)} className="sr-only" />
                <span className="text-sm font-bold text-ink">{PROVIDER_LABEL[o.provider]}</span>
                {PROVIDER_NOTE[o.provider] && <span className="text-[11px] leading-tight text-zinc-500">{PROVIDER_NOTE[o.provider]}</span>}
                <span className="mt-1.5 text-base font-black whitespace-nowrap text-ink">
                  {formatRM(o.monthlySen)}<span className="text-xs font-medium text-zinc-500">/bln</span>
                </span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {o.featured && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">
                      <Star className="size-3" aria-hidden /> Disyorkan
                    </span>
                  )}
                  {options.length > 1 && o.monthlySen === cheapestInPkg && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800">
                      <BadgeCheck className="size-3" aria-hidden /> Paling jimat
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-5 space-y-2">
        <label htmlFor={ids.deposit} className="text-sm font-semibold text-ink">{step(3, "Deposit (RM)")}</label>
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
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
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
        {!error && selected && (
          <p className="mt-1 text-xs text-zinc-300" data-testid="selected-plan">
            {label} · {months} bulan · Deposit {formatRMShort(depositSen)}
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
