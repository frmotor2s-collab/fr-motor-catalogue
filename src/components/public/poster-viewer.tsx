"use client"

import Image from "next/image"
import { X } from "lucide-react"
import { useEffect, useRef, useState } from "react"

/**
 * "Lihat poster" link + full-screen viewer. The poster is only downloaded
 * when the customer opens it, so the page stays fast on mobile data.
 */
export function PosterButton({ url, title }: { url: string; title: string }) {
  const [open, setOpen] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const opener = openerRef.current
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("keydown", onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = overflow
      opener?.focus()
    }
  }, [open])

  return (
    <>
      <button ref={openerRef} type="button" onClick={() => setOpen(true)} data-testid="poster-open"
        className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-ink underline underline-offset-2">
        Lihat {title.replace(/^Poster/, "poster")} ›
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex flex-col bg-black/90">
          <div className="flex items-center justify-between px-4 py-3 text-white">
            <p className="font-semibold">{title}</p>
            <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label="Tutup poster" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/10">
              <X className="size-6" />
            </button>
          </div>
          <button type="button" aria-label="Tutup poster" tabIndex={-1} className="relative flex-1" onClick={() => setOpen(false)}>
            <Image src={url} alt={title} fill sizes="100vw" className="object-contain p-2" />
          </button>
          <p className="px-4 pb-4 text-center text-xs text-zinc-400">Ansuran sebenar mengikut kalkulator di halaman ini.</p>
        </div>
      )}
    </>
  )
}
