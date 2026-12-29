"use client"

import { Download, FileText, Loader2, Share2 } from "lucide-react"
import { getImageProps } from "next/image"
import qrcode from "qrcode-generator"
import { useEffect, useMemo, useRef, useState } from "react"

import { Button, Card, Field, inputClass, SelectField, TextField } from "@/components/admin/ui"
import { PACKAGES, PROVIDER_LABEL, PROVIDERS, type PackageCode, type ProviderGroup } from "@/lib/finance/plan-pricing"
import { formatRMShort, parseRMToSen } from "@/lib/money"
import {
  amountOnly, defaultTenures, giftLines, MAX_TENURES, posterFacts, posterFileName, posterPlans, tenureLabel,
  type PosterLayout, type PosterQuote,
} from "@/lib/poster/content"
import { drawPoster, loadPosterImage, POSTER_H, POSTER_W, type PosterData } from "@/lib/poster/draw"
import { jpegToA5Pdf } from "@/lib/poster/pdf"
import { STOCK_LABELS, type StockStatus } from "@/lib/stock"
import { cn } from "@/lib/utils"

import { loadPosterQuotes } from "./actions"
import { useAdvisor, type Advisor } from "./use-advisor"

export type PosterMotor = {
  id: string
  brand: string
  model: string
  slug: string
  deposit: { minSen: number; maxSen: number; stepSen: number }
  cash: { priceSen: number; discountSen: number; finalSen: number } | null
  insurance: { minSen: number; maxSen: number } | null
  stock: StockStatus | null
  promotion: string | null
  images: string[]
}

type Shared = {
  gifts: Record<PackageCode, string[]>
  business: { name: string; address: string; logo: string | null }
  issuedOn: string
}
type Props = Shared & { motors: PosterMotor[]; defaults: { name: string; phone: string }; storageKey: string }

const MODES: { value: PosterLayout["mode"]; label: string }[] = [
  { value: "packages", label: "Pelan A | B | C" },
  { value: "providers", label: "JCL | Lain-lain" },
  { value: "single", label: "Satu pelan" },
]
const STOCK_TONE = { ready_stock: "green", pre_order: "amber", out_of_stock: "red" } as const

/** Photo through the site's own image optimiser, so the canvas can always be exported. */
function posterSrc(url: string | null): string | null {
  return url && getImageProps({ src: url, alt: "", width: 1600, height: 1200, quality: 85 }).props.src
}

function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, "M")
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)))
}

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const chip = (on: boolean) =>
  cn("min-h-11 rounded-xl border px-4 text-sm font-semibold", on ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white hover:bg-zinc-50")

function Chips<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <p className="text-sm font-semibold text-zinc-800">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className={chip(o.value === value)}>{o.label}</button>
        ))}
      </div>
    </div>
  )
}

export function PosterStudio({ motors, defaults, storageKey, ...shared }: Props) {
  const [motorId, setMotorId] = useState(motors[0].id)
  const [mode, setMode] = useState<PosterLayout["mode"]>("packages")
  const [pkg, setPkg] = useState<PackageCode>("A")
  const [provider, setProvider] = useState<ProviderGroup>("jcl")
  const [advisor, setAdvisor, saved] = useAdvisor(storageKey, { name: defaults.name, role: "Sales Advisor", trust: "", phone: defaults.phone, photo: null })
  const motor = motors.find((m) => m.id === motorId) ?? motors[0]
  const layout: PosterLayout = useMemo(
    () => (mode === "packages" ? { mode, provider } : mode === "providers" ? { mode, pkg } : { mode, pkg, provider }),
    [mode, pkg, provider]
  )

  return (
    <PosterEditor key={motor.id} motor={motor} layout={layout} advisor={advisor} {...shared}
      picker={
        <SelectField label="Motosikal" name="motor" value={motor.id} onChange={(e) => setMotorId(e.target.value)}>
          {motors.map((m) => <option key={m.id} value={m.id}>{m.brand} {m.model}</option>)}
        </SelectField>
      }
      planControls={
        <>
          <Chips label="Susunan pelan (sebelah-menyebelah)" options={MODES} value={mode} onChange={setMode} />
          {mode !== "packages" && <Chips label="Pakej hadiah" options={PACKAGES.map((p) => ({ value: p, label: `Pelan ${p}` }))} value={pkg} onChange={setPkg} />}
          {mode !== "providers" && <Chips label="Pembiayaan" options={PROVIDERS.map((p) => ({ value: p, label: PROVIDER_LABEL[p] }))} value={provider} onChange={setProvider} />}
        </>
      }
      advisorControls={<AdvisorForm advisor={advisor} onChange={setAdvisor} saved={saved} />}
    />
  )
}

function AdvisorForm({ advisor, onChange, saved }: { advisor: Advisor; onChange: (a: Advisor) => void; saved: boolean }) {
  const [error, setError] = useState<string | null>(null)
  const set = (k: "name" | "role" | "trust" | "phone") => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...advisor, [k]: e.target.value })

  async function pickPhoto(file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      const bitmap = await createImageBitmap(file)
      const side = Math.min(bitmap.width, bitmap.height)
      const canvas = document.createElement("canvas")
      canvas.width = canvas.height = 480
      const ctx = canvas.getContext("2d")!
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, 480, 480)
      // Portraits: keep the upper part, where the face is
      ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) * 0.2, side, side, 0, 0, 480, 480)
      bitmap.close()
      onChange({ ...advisor, photo: canvas.toDataURL("image/jpeg", 0.88) })
    } catch {
      setError("Gambar tidak dapat dibuka. Guna JPG atau PNG.")
    }
  }

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-bold">Maklumat anda</h2>
        <p className="mt-1 text-xs text-zinc-500">
          {saved ? "Diingat dalam pelayar ini sahaja. Isi sekali." : "Pelayar ini tidak membenarkan simpanan, jadi maklumat ini perlu diisi semula nanti."}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nama" name="advisor-name" value={advisor.name} onChange={set("name")} maxLength={40} />
        <TextField label="Jawatan" name="advisor-role" value={advisor.role} onChange={set("role")} maxLength={40} />
        <TextField label="No. WhatsApp" name="advisor-phone" value={advisor.phone} onChange={set("phone")} maxLength={20} inputMode="tel" />
        <TextField label="Ayat keyakinan (pilihan)" name="advisor-trust" value={advisor.trust} onChange={set("trust")} maxLength={60} hint="Tulis perkara yang benar sahaja." />
      </div>
      <Field label="Gambar anda (pilihan)" name="advisor-photo" error={error ?? undefined}>
        <div className="flex items-center gap-3">
          <input id="advisor-photo" type="file" accept="image/*" className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-zinc-100 file:px-4 file:font-semibold"
            onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = "" }} />
          {advisor.photo && <Button variant="secondary" size="sm" onClick={() => onChange({ ...advisor, photo: null })}>Buang</Button>}
        </div>
      </Field>
    </Card>
  )
}

type QuoteState = { depositSen: number; quotes: PosterQuote[]; error: string | null }

function PosterEditor({ motor, layout, advisor, gifts, business, issuedOn, picker, planControls, advisorControls }: Shared & {
  motor: PosterMotor; layout: PosterLayout; advisor: Advisor
  picker: React.ReactNode; planControls: React.ReactNode; advisorControls: React.ReactNode
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [depositSen, setDepositSen] = useState(motor.deposit.minSen)
  const [depositText, setDepositText] = useState(String(motor.deposit.minSen / 100))
  const [photo, setPhoto] = useState<string | null>(motor.images[0] ?? null)
  const [chosenMonths, setChosenMonths] = useState<number[] | null>(null)
  const [state, setState] = useState<QuoteState | null>(null)
  const [output, setOutput] = useState<{ data: PosterData; jpeg: Blob } | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    loadPosterQuotes(motor.id, depositSen).then(
      (r) => live && setState({ depositSen, quotes: r.ok ? r.quotes : [], error: r.ok ? null : r.message }),
      () => live && setState({ depositSen, quotes: [], error: "Sambungan bermasalah. Muat semula halaman dan cuba lagi." })
    )
    return () => { live = false }
  }, [motor.id, depositSen])

  const current = state?.depositSen === depositSen ? state : null
  const quotes = useMemo(() => current?.quotes ?? [], [current])
  // Durations offered by the plans on the poster
  const available = useMemo(() => [...new Set(
    quotes.filter((q) => (layout.mode === "packages" || q.pkg === layout.pkg) && (layout.mode === "providers" || q.provider === layout.provider)).map((q) => q.months)
  )].sort((a, b) => b - a), [quotes, layout])
  const months = useMemo(() => {
    const kept = chosenMonths?.filter((m) => available.includes(m)) ?? []
    return kept.length ? kept : defaultTenures(available)
  }, [chosenMonths, available])

  const data = useMemo((): PosterData | null => {
    if (!current || current.error) return null
    const { plans, sharedGifts, lowestSen } = posterPlans(quotes, layout, months, gifts)
    if (plans.length === 0) return null
    return {
      title: motor.model,
      brand: motor.brand,
      tags: [
        ...(motor.stock ? [{ text: STOCK_LABELS[motor.stock], tone: STOCK_TONE[motor.stock] }] : []),
        ...(motor.promotion ? [{ text: motor.promotion, tone: "red" as const }] : []),
      ],
      heroAmount: lowestSen === null ? null : amountOnly(lowestSen),
      heroNote: `Deposit ${formatRMShort(depositSen)} · sehingga ${tenureLabel(Math.max(...months))}`,
      facts: posterFacts({ cash: motor.cash, insurance: motor.insurance, depositSen }),
      plans,
      sharedGifts: giftLines(sharedGifts, 6),
      sharedGiftsTitle: layout.mode === "packages" ? "" : `Hadiah percuma Pelan ${layout.pkg}`,
      advisor: { name: advisor.name.trim(), role: advisor.role.trim(), trust: advisor.trust.trim() },
      phone: advisor.phone.trim(),
      businessName: business.name,
      address: business.address,
      qr: qrMatrix(`${window.location.origin}/motor/${motor.slug}`),
      issuedOn,
    }
  }, [current, quotes, layout, months, gifts, motor, depositSen, advisor.name, advisor.role, advisor.trust, advisor.phone, business, issuedOn])

  useEffect(() => {
    if (!data) return
    let live = true
    void (async () => {
      const family = getComputedStyle(document.body).fontFamily
      // Only the real web font: the browser rejects the load when a local fallback is not installed
      const webFont = family.split(",")[0]
      const [motorImg, logo, face] = await Promise.all([
        loadPosterImage(posterSrc(photo)), loadPosterImage(posterSrc(business.logo)), loadPosterImage(advisor.photo),
        ...[500, 600, 700, 800, 900].map((w) => document.fonts.load(`${w} 40px ${webFont}`).catch(() => [])),
      ] as const)
      const canvas = canvasRef.current
      if (!live || !canvas) return
      drawPoster(canvas.getContext("2d")!, data, { motor: motorImg, logo, advisor: face }, family)
      setMessage(photo && !motorImg ? "Gambar motosikal gagal dimuatkan. Pilih gambar lain atau muat semula halaman." : null)
      canvas.toBlob((jpeg) => { if (live && jpeg) setOutput({ data, jpeg }) }, "image/jpeg", 0.95)
    })()
    return () => { live = false }
  }, [data, photo, business.logo, advisor.photo])

  // Only offer files that match what is on screen
  const jpeg = output && output.data === data ? output.jpeg : null
  const fileName = posterFileName(`${motor.brand} ${motor.model}`)
  const shareFile = useMemo(() => (jpeg ? new File([jpeg], `${fileName}.jpg`, { type: "image/jpeg" }) : null), [jpeg, fileName])
  const canShare = shareFile !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [shareFile] })

  async function share() {
    if (!shareFile) return
    try {
      await navigator.share({ files: [shareFile] })
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMessage("Tidak dapat dikongsi. Guna butang muat turun.")
    }
  }
  async function savePdf() {
    if (!jpeg) return
    const pdf = jpegToA5Pdf(new Uint8Array(await jpeg.arrayBuffer()), POSTER_W, POSTER_H)
    saveFile(new Blob([pdf], { type: "application/pdf" }), `${fileName}.pdf`)
  }

  function commitDeposit() {
    const { minSen, maxSen, stepSen } = motor.deposit
    const wanted = Math.min(maxSen, Math.max(minSen, parseRMToSen(depositText) ?? minSen))
    const next = wanted === maxSen ? maxSen : Math.min(maxSen, minSen + Math.round((wanted - minSen) / stepSen) * stepSen)
    setDepositSen(next)
    setDepositText(String(next / 100))
  }
  function toggleMonth(m: number) {
    const next = months.includes(m) ? months.filter((x) => x !== m) : [...months, m]
    if (next.length > 0 && next.length <= MAX_TENURES) setChosenMonths(next)
  }

  const problem = current && !data ? current.error ?? "Pelan ini tiada ansuran untuk motosikal ini. Pilih susunan pelan yang lain." : null

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="space-y-6">
        <Card className="space-y-5">
          {picker}
          {planControls}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Deposit (RM)" name="deposit" hint={`${formatRMShort(motor.deposit.minSen)} hingga ${formatRMShort(motor.deposit.maxSen)}`}>
              <input id="deposit" inputMode="decimal" autoComplete="off" className={inputClass} value={depositText}
                onChange={(e) => setDepositText(e.target.value.replace(/[^0-9.,]/g, ""))} onBlur={commitDeposit} onKeyDown={(e) => e.key === "Enter" && commitDeposit()} />
            </Field>
            {available.length > 0 && (
              <div role="group" aria-label="Tempoh" className="space-y-1.5">
                <p className="text-sm font-semibold text-zinc-800">Tempoh (maksimum {MAX_TENURES})</p>
                <div className="flex flex-wrap gap-2">
                  {available.map((m) => {
                    const on = months.includes(m)
                    return (
                      <button key={m} type="button" aria-pressed={on} disabled={!on && months.length >= MAX_TENURES} onClick={() => toggleMonth(m)}
                        className={cn(chip(on), "disabled:opacity-40")}>{tenureLabel(m)}</button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
          {motor.images.length > 1 && (
            <div role="group" aria-label="Gambar motosikal" className="space-y-1.5">
              <p className="text-sm font-semibold text-zinc-800">Gambar / warna</p>
              <div className="flex flex-wrap gap-2">
                {motor.images.map((url, i) => (
                  <button key={url} type="button" aria-label={`Gambar ${i + 1}`} aria-pressed={url === photo} onClick={() => setPhoto(url)}
                    className={cn("overflow-hidden rounded-xl border-2 bg-white", url === photo ? "border-brand" : "border-zinc-200")}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- small thumbnail of an already optimised photo */}
                    <img src={getImageProps({ src: url, alt: "", width: 96, height: 72 }).props.src} alt="" width={96} height={72} loading="lazy" className="h-[72px] w-24 object-contain" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>
        {advisorControls}
      </div>

      <div className="order-first space-y-4 lg:order-none">
        <div className="space-y-4 lg:sticky lg:top-6">
          <div className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-lg" aria-busy={!jpeg && !problem}>
            <canvas ref={canvasRef} width={POSTER_W} height={POSTER_H} role="img" aria-label={`Poster quotation ${motor.brand} ${motor.model}`} data-testid="poster-canvas" className="block h-auto w-full" />
            {!jpeg && !problem && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/60"><Loader2 className="size-8 animate-spin text-zinc-500" aria-label="Menyediakan poster" /></div>
            )}
            {problem && <p role="alert" className="absolute inset-0 flex items-center justify-center bg-white p-8 text-center text-sm font-medium text-red-700">{problem}</p>}
          </div>
          <div className="grid gap-2">
            {canShare && <Button onClick={() => void share()}><Share2 className="size-4" aria-hidden /> Kongsi poster</Button>}
            <Button variant={canShare ? "secondary" : "primary"} disabled={!jpeg} onClick={() => jpeg && saveFile(jpeg, `${fileName}.jpg`)}><Download className="size-4" aria-hidden /> Muat turun gambar</Button>
            <Button variant="secondary" disabled={!jpeg} onClick={() => void savePdf()}><FileText className="size-4" aria-hidden /> Muat turun PDF A5 (cetak)</Button>
          </div>
          {message && <p role="alert" className="text-sm font-medium text-amber-700">{message}</p>}
        </div>
      </div>
    </div>
  )
}
