"use client"

import Image from "next/image"
import { ArrowDown, ArrowUp, Gift, ImagePlus, Loader2, Pencil, Trash2, Upload, X } from "lucide-react"
import { useState, useTransition } from "react"

import { FormMessage } from "@/components/admin/form-status"
import { prepareAndUpload } from "@/components/admin/image-upload"
import { Button, inputClass } from "@/components/admin/ui"
import type { ActionState } from "@/lib/action-state"

import { addGift, deleteGift, moveGift, setGiftImage, setPoster, updateGift } from "./actions"

type Item = { id: string; name: string; description: string; image: string | null }

const NONE: ActionState = { ok: false, message: "" }
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif"

export function GiftManager({ pkg, items, poster }: { pkg: string; items: Item[]; poster: string | null }) {
  const [status, setStatus] = useState<ActionState>(NONE)
  const [pending, start] = useTransition()
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState({ name: "", description: "" })
  const [add, setAdd] = useState({ name: "", description: "" })

  const run = (fn: () => Promise<ActionState>, after?: (r: ActionState) => void) =>
    start(async () => { const r = await fn(); if (r.message) setStatus(r); after?.(r) })

  async function upload(file: File | undefined, key: string, save: (path: string) => Promise<ActionState>) {
    if (!file) return
    setBusy(key)
    const up = await prepareAndUpload(file, "gifts")
    setStatus("error" in up ? { ok: false, message: up.error } : await save(up.path))
    setBusy(null)
  }

  return (
    <div className="space-y-6" data-testid="gift-manager">
      <FormMessage state={status} />

      <section aria-labelledby="gift-list">
        <h2 id="gift-list" className="mb-2 font-bold">Senarai hadiah Pelan {pkg}</h2>
        {items.length === 0 && <p className="mb-3 text-sm text-zinc-500">Belum ada hadiah. Tambah di bawah.</p>}
        <ul className="space-y-2">
          {items.map((g, i) => (
            <li key={g.id} className="rounded-xl border border-zinc-200 bg-white p-3" data-testid="gift-row">
              {editing === g.id ? (
                <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => updateGift(g.id, draft.name, draft.description), (r) => r.ok && setEditing(null)) }}>
                  <input aria-label="Nama hadiah" className={inputClass} value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                  <input aria-label="Keterangan" className={inputClass} value={draft.description} maxLength={300} placeholder="Keterangan (pilihan)" onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={pending}>Simpan</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>Batal</Button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
                    {g.image ? <Image src={g.image} alt="" fill sizes="48px" className="object-contain" /> : <Gift className="size-5 text-zinc-400" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{g.name}</span>
                    {g.description && <span className="block text-sm text-zinc-500">{g.description}</span>}
                  </span>
                  <span className="flex flex-wrap gap-1">
                    <Button type="button" size="sm" variant="ghost" aria-label={`Naikkan ${g.name}`} disabled={pending || i === 0} onClick={() => run(() => moveGift(g.id, -1))}><ArrowUp className="size-4" /></Button>
                    <Button type="button" size="sm" variant="ghost" aria-label={`Turunkan ${g.name}`} disabled={pending || i === items.length - 1} onClick={() => run(() => moveGift(g.id, 1))}><ArrowDown className="size-4" /></Button>
                    <Button type="button" size="sm" variant="ghost" aria-label={`Sunting ${g.name}`} onClick={() => { setEditing(g.id); setDraft({ name: g.name, description: g.description }) }}><Pencil className="size-4" /></Button>
                    <label className="inline-flex min-h-9 cursor-pointer items-center rounded-xl px-2 hover:bg-zinc-100" title="Gambar hadiah (pilihan)">
                      {busy === g.id ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                      <span className="sr-only">Gambar untuk {g.name}</span>
                      <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => void upload(e.target.files?.[0], g.id, (p) => setGiftImage(g.id, p))} />
                    </label>
                    {g.image && <Button type="button" size="sm" variant="ghost" aria-label={`Buang gambar ${g.name}`} disabled={pending} onClick={() => run(() => setGiftImage(g.id, ""))}><X className="size-4" /></Button>}
                    <Button type="button" size="sm" variant="ghost" aria-label={`Padam ${g.name}`} disabled={pending}
                      onClick={() => { if (confirm(`Padam hadiah "${g.name}" daripada Pelan ${pkg}?`)) run(() => deleteGift(g.id)) }}><Trash2 className="size-4 text-red-600" /></Button>
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>

        <form className="mt-4 grid gap-2 rounded-xl border border-dashed border-zinc-300 p-3 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => { e.preventDefault(); run(() => addGift(pkg, add.name, add.description), (r) => r.ok && setAdd({ name: "", description: "" })) }}>
          <input aria-label="Nama hadiah baharu" className={inputClass} placeholder="Nama hadiah, cth Helmet" value={add.name} maxLength={80} onChange={(e) => setAdd({ ...add, name: e.target.value })} />
          <input aria-label="Keterangan hadiah baharu" className={inputClass} placeholder="Keterangan (pilihan)" value={add.description} maxLength={300} onChange={(e) => setAdd({ ...add, description: e.target.value })} />
          <Button type="submit" disabled={pending || !add.name.trim()}>Tambah hadiah</Button>
        </form>
      </section>

      <section aria-labelledby="poster-title" className="border-t border-zinc-200 pt-5">
        <h2 id="poster-title" className="font-bold">Poster Pelan {pkg} (pilihan)</h2>
        <p className="mb-3 text-sm text-zinc-500">Poster asal dibuka bila pelanggan tekan “Lihat poster”. Senarai hadiah di atas tetap dipaparkan sebagai teks. Jangan letak harga dalam poster yang mungkin berbeza daripada kalkulator.</p>
        <div className="flex flex-wrap items-end gap-3">
          {poster && (
            <a href={poster} target="_blank" rel="noopener noreferrer" className="relative block h-40 w-28 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
              <Image src={poster} alt={`Poster Pelan ${pkg}`} fill sizes="112px" className="object-contain" />
            </a>
          )}
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-zinc-300 px-4 text-sm font-semibold hover:bg-zinc-50">
            {busy === "poster" ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} {poster ? "Tukar poster" : "Muat naik poster"}
            <input type="file" accept={ACCEPT} className="sr-only" data-testid="poster-input" onChange={(e) => void upload(e.target.files?.[0], "poster", (p) => setPoster(pkg, p))} />
          </label>
          {poster && <Button type="button" variant="ghost" disabled={pending} onClick={() => run(() => setPoster(pkg, ""))}>Buang poster</Button>}
        </div>
      </section>
    </div>
  )
}
