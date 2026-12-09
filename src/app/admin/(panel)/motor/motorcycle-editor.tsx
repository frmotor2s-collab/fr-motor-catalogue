"use client"

import { ArrowDown, ArrowUp, CheckCircle2, Loader2, Plus, Trash2, XCircle } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition } from "react"

import { Button, Card, inputClass, TextAreaField, TextField } from "@/components/admin/ui"
import { useUnsavedGuard } from "@/components/admin/use-unsaved-guard"
import type { ActionState } from "@/lib/action-state"
import { formatRM, parseRMToSen } from "@/lib/money"

import { saveMotorcycleAll, type SaveAllInput } from "./actions"
import { DangerZone } from "./danger-zone"
import { ImageManager, type AdminImage } from "./image-manager"
import { PlanPreview, type PlanOption } from "./plan-preview"
import { StockFields, type StockValue } from "./stock-fields"

const SUGGESTED_SPECS = ["Enjin", "Kapasiti (cc)", "Kuasa maksimum", "Tork maksimum", "Transmisi", "Kapasiti tangki", "Berat", "Sistem brek", "Saiz tayar"]

type Content = SaveAllInput["content"]
type Pricing = NonNullable<SaveAllInput["pricing"]>
type SpecRow = { key: number; label: string; value: string }

export type EditorValues = {
  id: string
  content: Content
  stock: StockValue
  specs: { label: string; value: string }[]
  /** null for Staff: pricing is neither shown nor sent. */
  pricing: Pricing | null
}

function Section({ letter, title, description, children, id }: { letter: string; title: string; description?: string; children: React.ReactNode; id?: string }) {
  return (
    <Card id={id} className="scroll-mt-20">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <span className="flex size-7 items-center justify-center rounded-lg bg-zinc-900 text-sm text-white">{letter}</span> {title}
      </h2>
      {description && <p className="mt-1 text-sm text-zinc-500">{description}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </Card>
  )
}

const snapshot = (c: Content, s: StockValue, specs: SpecRow[], p: Pricing | null) =>
  JSON.stringify([c, s, specs.map(({ label, value }) => [label, value]), p])

/**
 * ONE page, ONE "SIMPAN SEMUA" button: motorcycle info + stock + specs +
 * financing + cash price are validated and saved together in one database
 * transaction. Inputs are controlled, so nothing typed is lost if saving fails.
 */
export function MotorcycleEditor({ initial, brands, categories, plans, images, position, isOwner, extra }: {
  initial: EditorValues
  brands: string[]
  categories: string[]
  plans: PlanOption[]
  images: AdminImage[]
  position: number | null
  isOwner: boolean
  extra?: React.ReactNode
}) {
  const router = useRouter()
  const [content, setContent] = useState<Content>(initial.content)
  const [stock, setStock] = useState<StockValue>(initial.stock)
  const [specs, setSpecs] = useState<SpecRow[]>(() => (initial.specs.length ? initial.specs : [{ label: "", value: "" }]).map((s, i) => ({ ...s, key: i })))
  const [nextKey, setNextKey] = useState(specs.length)
  const [pricing, setPricing] = useState<Pricing | null>(initial.pricing)
  const [saved, setSaved] = useState(() => snapshot(initial.content, initial.stock, specs, initial.pricing))
  // Pricing is only sent when it changed, so content can be saved before a price exists.
  const [savedPricing, setSavedPricing] = useState(() => JSON.stringify(initial.pricing))
  const [status, setStatus] = useState<ActionState>({ ok: false, message: "" })
  const [pending, start] = useTransition()
  const busy = useRef(false)

  const dirty = snapshot(content, stock, specs, pricing) !== saved
  useUnsavedGuard(dirty)
  const e = status.ok ? {} : (status.fieldErrors ?? {})

  // After a failed save, bring the first invalid field into view.
  useEffect(() => {
    if (status.ok || !status.fieldErrors) return
    const el = document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')
    el?.scrollIntoView({ block: "center", behavior: "smooth" })
    el?.focus({ preventScroll: true })
  }, [status])

  const setC = <K extends keyof Content>(k: K) => (v: Content[K]) => setContent((c) => ({ ...c, [k]: v }))
  const setP = (k: keyof Pricing) => (ev: React.ChangeEvent<HTMLInputElement>) => setPricing((p) => (p ? { ...p, [k]: ev.target.value } : p))
  const moveSpec = (i: number, d: -1 | 1) =>
    setSpecs((r) => {
      const j = i + d
      if (j < 0 || j >= r.length) return r
      const c = [...r]
      ;[c[i], c[j]] = [c[j], c[i]]
      return c
    })

  function saveAll() {
    if (busy.current) return // no double submission
    busy.current = true
    const input: SaveAllInput = {
      id: initial.id,
      content,
      stock,
      specs: specs.map(({ label, value }) => ({ label, value })),
      ...(isOwner && pricing && JSON.stringify(pricing) !== savedPricing && { pricing }),
    }
    const sent = { content, stock, specs, pricing }
    start(async () => {
      try {
        const r = await saveMotorcycleAll(input)
        if (r.ok) {
          // The database may normalise the slug (e.g. generated from brand + model).
          const slug = r.slug ?? sent.content.slug
          setContent((c) => (c.slug === sent.content.slug ? { ...c, slug } : c))
          // What was SENT is now saved; anything typed meanwhile stays "unsaved".
          setSaved(snapshot({ ...sent.content, slug }, sent.stock, sent.specs, sent.pricing))
          setSavedPricing(JSON.stringify(sent.pricing))
          router.refresh()
        }
        setStatus(r)
      } catch {
        setStatus({ ok: false, message: "Sambungan bermasalah. Tiada apa-apa disimpan; perubahan anda masih di skrin. Sila cuba lagi." })
      } finally {
        busy.current = false
      }
    })
  }

  const cashPrice = pricing ? parseRMToSen(pricing.cash_price) : null
  const cashDiscount = pricing?.cash_discount ? parseRMToSen(pricing.cash_discount) : 0
  const cashFinal = cashPrice && cashDiscount !== null && cashDiscount < cashPrice ? cashPrice - cashDiscount : null
  const name = `${content.brand} ${content.model}`.trim()

  return (
    <div className="space-y-6 pb-28" data-testid="motorcycle-editor">
      {/* A. MAKLUMAT MOTOSIKAL */}
      <Section letter="A" title="Maklumat motosikal">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Jenama *" name="brand" value={content.brand} onChange={(ev) => setC("brand")(ev.target.value)} error={e.brand} maxLength={60} list="brand-options" />
          <TextField label="Nama model *" name="model" value={content.model} onChange={(ev) => setC("model")(ev.target.value)} error={e.model} maxLength={120} />
          <TextField label="Kategori" name="category" value={content.category} onChange={(ev) => setC("category")(ev.target.value)} error={e.category} maxLength={60} list="category-options"
            hint="Contoh: Kapcai, Skuter, Sport" />
          <TextField label="Slug URL" name="slug" value={content.slug} onChange={(ev) => setC("slug")(ev.target.value)} error={e.slug} maxLength={120}
            hint="Alamat halaman: /motor/slug. Kosongkan untuk dijana automatik." />
        </div>
        <datalist id="brand-options">{brands.map((b) => <option key={b} value={b} />)}</datalist>
        <datalist id="category-options">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        <TextAreaField label="Penerangan ringkas (kad katalog)" name="short_description" value={content.short_description}
          onChange={(ev) => setC("short_description")(ev.target.value)} error={e.short_description} rows={2} maxLength={300} />
        <TextAreaField label="Penerangan penuh" name="description" value={content.description}
          onChange={(ev) => setC("description")(ev.target.value)} error={e.description} rows={6} maxLength={5000} />
        <TextAreaField label="Mesej WhatsApp khas (pilihan)" name="whatsapp_message" value={content.whatsapp_message}
          onChange={(ev) => setC("whatsapp_message")(ev.target.value)} error={e.whatsapp_message} rows={3} maxLength={1000}
          hint="Kosongkan untuk guna mesej lalai. Ruang isian: {motor} {deposit} {tempoh} {ansuran}. JANGAN masukkan harga jualan." />

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex min-h-11 items-start gap-3 rounded-xl border border-zinc-200 px-3 py-2.5">
            <input type="checkbox" checked={content.is_active} onChange={(ev) => setC("is_active")(ev.target.checked)} className="mt-0.5 size-5 accent-zinc-900" />
            <span>
              <span className="block text-sm font-semibold text-zinc-800">Aktif (dipaparkan di laman awam)</span>
              <span className="block text-xs text-zinc-500">Tidak aktif = disembunyikan daripada pelanggan.</span>
            </span>
          </label>
          <div className="rounded-xl border border-zinc-200 px-3 py-2.5 text-sm">
            <span className="block font-semibold text-zinc-800">Kedudukan dalam katalog</span>
            <span className="block text-xs text-zinc-500">
              {position ? `#${position}. ` : ""}Ubah melalui <Link href="/admin/susunan" className="font-semibold underline">Susunan Katalog</Link>.
            </span>
          </div>
        </div>

        <StockFields value={stock} onChange={setStock} errors={e} />

        <div className="space-y-2 border-t border-zinc-200 pt-4">
          <h3 className="text-sm font-bold">Gambar</h3>
          <p className="text-xs text-zinc-500">Gambar disimpan serta-merta semasa dimuat naik, dipadam atau disusun (tidak perlu tekan Simpan Semua). Gambar utama dipaparkan pada kad katalog.</p>
          <ImageManager motorcycleId={initial.id} name={name} images={images} />
        </div>

        <div className="space-y-2 border-t border-zinc-200 pt-4" data-invalid={e.specs ? "true" : undefined} tabIndex={-1}>
          <h3 className="text-sm font-bold">Spesifikasi</h3>
          {e.specs && <p className="text-xs font-medium text-red-600" role="alert">{e.specs}</p>}
          <datalist id="spec-labels">{SUGGESTED_SPECS.map((s) => <option key={s} value={s} />)}</datalist>
          {specs.map((r, i) => (
            <div key={r.key} className="grid grid-cols-2 gap-2 border-b border-zinc-100 pb-2 sm:grid-cols-[1fr_1.4fr_auto] sm:border-0 sm:pb-0">
              <input value={r.label} onChange={(ev) => setSpecs((x) => x.map((y) => (y.key === r.key ? { ...y, label: ev.target.value } : y)))}
                placeholder="Label (cth: Enjin)" aria-label={`Label ${i + 1}`} list="spec-labels" maxLength={80} className={inputClass} />
              <input value={r.value} onChange={(ev) => setSpecs((x) => x.map((y) => (y.key === r.key ? { ...y, value: ev.target.value } : y)))}
                placeholder="Nilai (cth: 150cc, 4 lejang)" aria-label={`Nilai ${i + 1}`} maxLength={300} className={inputClass} />
              <div className="col-span-2 flex justify-end sm:col-span-1">
                <Button type="button" variant="ghost" size="sm" onClick={() => moveSpec(i, -1)} aria-label="Naik"><ArrowUp className="size-4" /></Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => moveSpec(i, 1)} aria-label="Turun"><ArrowDown className="size-4" /></Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setSpecs((x) => x.filter((y) => y.key !== r.key))} aria-label="Buang"><Trash2 className="size-4" /></Button>
              </div>
            </div>
          ))}
          <Button type="button" variant="secondary" onClick={() => { setSpecs((x) => [...x, { label: "", value: "", key: nextKey }]); setNextKey((k) => k + 1) }}>
            <Plus className="size-4" /> Tambah baris
          </Button>
        </div>
      </Section>

      {/* B. MAKLUMAT PEMBIAYAAN */}
      {isOwner && pricing ? (
        <Section letter="B" title="Maklumat pembiayaan (sulit)" id="harga"
          description="Hanya Owner. Harga jualan pembiayaan tidak pernah dipaparkan di laman awam. Tempoh pinjaman dan kadar ditetapkan dalam Pelan Pembiayaan dan terpakai kepada semua motosikal.">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Harga jualan pembiayaan (RM) *" name="selling_price" inputMode="decimal" value={pricing.selling_price} onChange={setP("selling_price")} error={e.selling_price}
              hint="SULIT — digunakan oleh kalkulator sahaja." />
            <TextField label="Deposit minimum (RM)" name="deposit_min" inputMode="decimal" value={pricing.deposit_min} onChange={setP("deposit_min")} error={e.deposit_min} />
            <TextField label="Deposit maksimum (RM)" name="deposit_max" inputMode="decimal" value={pricing.deposit_max} onChange={setP("deposit_max")} error={e.deposit_max}
              hint="Mesti kurang daripada harga jualan. Dipaparkan kepada pelanggan." />
            <TextField label="Gandaan deposit (RM)" name="deposit_step" inputMode="decimal" value={pricing.deposit_step} onChange={setP("deposit_step")} error={e.deposit_step}
              hint="Contoh: 100 → pelanggan pilih RM500, RM600, RM700…" />
          </div>
          <PlanPreview plans={plans} sellingPrice={pricing.selling_price} depositMin={pricing.deposit_min} depositMax={pricing.deposit_max} depositStep={pricing.deposit_step} />
          <Link href="/admin/pembiayaan" className="inline-block text-sm font-semibold underline">Urus pelan pembiayaan (kadar & tempoh)</Link>
        </Section>
      ) : (
        <Section letter="B" title="Maklumat pembiayaan"><p className="text-sm text-zinc-600">Ditetapkan oleh Owner.</p></Section>
      )}

      {/* C. HARGA TUNAI */}
      {isOwner && pricing ? (
        <Section letter="C" title="Harga tunai & insurans" description="Dipaparkan kepada pelanggan. Harga tunai tidak termasuk insurans.">
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="Harga tunai asal (RM)" name="cash_price" inputMode="decimal" value={pricing.cash_price} onChange={setP("cash_price")} error={e.cash_price}
              hint="Harga besar. Kosongkan jika tidak mahu paparkan harga tunai." />
            <TextField label="Diskaun tunai (RM)" name="cash_discount" inputMode="decimal" value={pricing.cash_discount} onChange={setP("cash_discount")} error={e.cash_discount}
              hint="Kosongkan atau 0 jika tiada diskaun." />
            <div>
              <p className="text-sm font-semibold">Harga tunai akhir</p>
              <p className="mt-1.5 flex min-h-11 items-center rounded-xl bg-zinc-100 px-3 font-bold" data-testid="cash-final-preview">{cashFinal !== null ? formatRM(cashFinal) : "—"}</p>
              <p className="mt-1 text-xs text-zinc-500">Dikira automatik: harga asal − diskaun.</p>
            </div>
            <TextField label="Anggaran insurans minimum (RM)" name="insurance_min" inputMode="decimal" value={pricing.insurance_min} onChange={setP("insurance_min")} error={e.insurance_min} />
            <TextField label="Anggaran insurans maksimum (RM)" name="insurance_max" inputMode="decimal" value={pricing.insurance_max} onChange={setP("insurance_max")} error={e.insurance_max}
              hint="Julat ikut umur penunggang. Kosongkan jika satu nilai sahaja." />
          </div>
        </Section>
      ) : (
        <Section letter="C" title="Harga tunai & insurans"><p className="text-sm text-zinc-600">Ditetapkan oleh Owner.</p></Section>
      )}

      {extra}

      <Card>
        <h2 className="text-lg font-bold">Tindakan lain</h2>
        {dirty && <p className="mt-1 text-sm text-amber-700">Simpan atau batalkan perubahan dahulu sebelum duplikasi atau padam.</p>}
        <div className="mt-3"><DangerZone id={initial.id} name={name} canDelete={isOwner} disabled={dirty || pending} /></div>
      </Card>

      {/* Sticky save bar: always reachable, also on mobile. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 sm:px-2">
          <div className="min-w-0 flex-1 text-sm" role="status" aria-live="polite" data-testid="save-status">
            {status.message && !dirty ? (
              <span className={`flex items-start gap-1.5 font-medium ${status.ok ? "text-green-700" : "text-red-700"}`}>
                {status.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />} {status.message}
              </span>
            ) : status.message && !status.ok ? (
              <span className="flex items-start gap-1.5 font-medium text-red-700"><XCircle className="mt-0.5 size-4 shrink-0" /> {status.message}</span>
            ) : dirty ? (
              <span className="font-medium text-amber-700">● Ada perubahan belum disimpan</span>
            ) : (
              <span className="text-zinc-500">Tiada perubahan</span>
            )}
          </div>
          <Button type="button" onClick={saveAll} disabled={pending || !dirty} className="min-w-40">
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {pending ? "Menyimpan…" : "SIMPAN SEMUA"}
          </Button>
        </div>
      </div>
    </div>
  )
}
