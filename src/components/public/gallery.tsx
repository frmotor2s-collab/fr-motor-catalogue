"use client"

import Image from "next/image"
import { useState } from "react"

import type { PublicImage } from "@/lib/data/public"
import { cn } from "@/lib/utils"

import { ImageCarousel } from "./image-carousel"

export function Gallery({ images, name }: { images: PublicImage[]; name: string }) {
  const [active, setActive] = useState(0)
  return (
    <div data-swipe-zone="images">
      {/* swipe (phones/tablets) or arrows change the photo; never the model */}
      <ImageCarousel images={images} name={name} priority sizes="(min-width:1024px) 55vw, 100vw" variant="detail"
        index={active} onIndexChange={setActive} className="aspect-[4/3] rounded-2xl border border-zinc-200" />
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Galeri gambar">
          {images.map((img, i) => (
            <li key={img.url} className="shrink-0">
              <button type="button" onClick={() => setActive(i)} aria-label={`Gambar ${i + 1}`} aria-current={i === active} data-testid="thumb"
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
