"use client"

import Image from "next/image"
import { Loader2, Upload } from "lucide-react"
import { useState, useTransition } from "react"

import { FormMessage } from "@/components/admin/form-status"
import { prepareAndUpload } from "@/components/admin/image-upload"
import { Button } from "@/components/admin/ui"
import type { ActionState } from "@/lib/action-state"

import { setSiteImage } from "./actions"

export function SiteImageField({ kind, label, hint, url }: { kind: "logo" | "hero"; label: string; hint: string; url: string | null }) {
  const [status, setStatus] = useState<ActionState>({ ok: false, message: "" })
  const [busy, setBusy] = useState(false)
  const [pending, start] = useTransition()

  async function onFile(file: File | undefined) {
    if (!file) return
    setBusy(true)
    const up = await prepareAndUpload(file, "site")
    setStatus("error" in up ? { ok: false, message: up.error } : await setSiteImage(kind, up.path))
    setBusy(false)
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{label}</p>
      <p className="text-xs text-zinc-500">{hint}</p>
      <FormMessage state={status} />
      {url && (
        <div className={`relative overflow-hidden rounded-xl border border-zinc-200 ${kind === "logo" ? "h-16 w-48 bg-white" : "aspect-[16/7] w-full bg-zinc-900"}`}>
          <Image src={url} alt="" fill sizes="600px" className={kind === "logo" ? "object-contain p-2" : "object-cover"} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-zinc-300 px-4 text-sm font-semibold hover:bg-zinc-50">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} {url ? "Ganti" : "Muat naik"}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
        </label>
        {url && <Button type="button" variant="ghost" disabled={pending} onClick={() => start(async () => setStatus(await setSiteImage(kind, "")))}>Buang</Button>}
      </div>
    </div>
  )
}
