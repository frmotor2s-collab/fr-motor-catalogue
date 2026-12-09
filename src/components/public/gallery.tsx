"use client"

import Image from "next/image"
import { useState } from "react"

import type { PublicImage } from "@/lib/data/public"
import { cn } from "@/lib/utils"

import { MotoImage } from "./moto-image"

export function Gallery({ images, name }: { images: PublicImage[]; name: string }) {
  const [active, setActive] = useState(0)
  const current = images[active]
  return (
    <div>
      <MotoImage src={current?.url} alt={current?.alt ?? name} priority sizes="(min-width:1024px) 55vw, 100vw"
        className="aspect-[4/3] rounded-2xl border border-zinc-200" />
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Galeri gambar">
          {images.map((img, i) => (
            <li key={img.url} className="shrink-0">
              <button type="button" onClick={() => setActive(i)} aria-label={`Gambar ${i + 1}`} aria-current={i === active}
                className={cn("relative block size-20 overflow-hidden rounded-xl border-2 bg-zinc-100",
                  i === active ? "border-ink" : "border-transparent hover:border-zinc-300")}>
                <Image src={img.url} alt="" fill sizes="80px" className="object-contain p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
