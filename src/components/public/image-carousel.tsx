"use client"

import Image from "next/image"
import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useState } from "react"

import type { PublicImage } from "@/lib/data/public"
import { resist, stepIndex } from "@/lib/swipe"
import { cn } from "@/lib/utils"

import { MotoImage } from "./moto-image"
import { useSwipe } from "./use-swipe"

/**
 * Swipeable photos of ONE motorcycle. Swiping here only ever changes the
 * photo: the wrapper is marked data-swipe-zone="images", and model-to-model
 * navigation ignores gestures that start inside it. Stops at the first and
 * last photo (no wrap-around, never moves on to another model).
 */
export function ImageCarousel({
  images, name, sizes, priority, className, imageClassName, variant = "card", href, index: controlled, onIndexChange,
}: {
  images: PublicImage[]
  name: string
  sizes: string
  priority?: boolean
  className?: string
  imageClassName?: string
  variant?: "card" | "detail"
  /** Card: tapping the photo opens the motorcycle (a swipe never does). */
  href?: string
  index?: number
  onIndexChange?: (i: number) => void
}) {
  const [own, setOwn] = useState(0)
  const index = Math.min(controlled ?? own, Math.max(0, images.length - 1))
  const [drag, setDrag] = useState<number | null>(null)
  const [reach, setReach] = useState(0) // photos are only downloaded once they are next in line
  const count = images.length
  const go = (i: number) => {
    const n = stepIndex(i, 0, count)
    setReach((r) => Math.max(r, n))
    if (onIndexChange) onIndexChange(n)
    else setOwn(n)
  }
  const ref = useSwipe<HTMLDivElement>({
    shouldStart: (e) => count > 1 && !(e.target as Element).closest("button"),
    onDrag: (dx) => setDrag((index === 0 && dx > 0) || (index === count - 1 && dx < 0) ? resist(dx) : dx),
    onEnd: (dir) => { setDrag(null); if (dir) go(index + dir) },
  })

  if (count === 0) {
    return (
      <div data-swipe-zone="images" className={cn("relative", className)}>
        <MotoImage src={null} alt={name} sizes={sizes} className="absolute inset-0" />
        {href && <Link href={href} tabIndex={-1} aria-hidden className="absolute inset-0" />}
      </div>
    )
  }

  const arrow = "absolute top-1/2 z-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow ring-1 ring-black/5 hover:bg-white disabled:opacity-0"
  const arrowShow = variant === "detail" ? "grid size-10" : "hidden size-8 [@media(hover:hover)]:group-hover/photo:grid"

  return (
    <div ref={ref} data-swipe-zone="images" data-testid="image-carousel" data-index={index}
      role="group" aria-roledescription="galeri" aria-label={`Gambar ${name}`}
      className={cn("group/photo relative touch-pan-y touch-pinch-zoom overflow-hidden bg-zinc-100 select-none [-webkit-touch-callout:none]", className)}>
      <div
        className={cn("flex h-full w-full", drag === null && "transition-transform duration-300 ease-out motion-reduce:transition-none")}
        style={{ transform: `translate3d(calc(${-index * 100}% + ${drag ?? 0}px), 0, 0)` }}>
        {images.map((img, i) => (
          <div key={img.url} className="relative h-full w-full shrink-0" aria-hidden={i !== index}>
            {i <= reach + 1 && (
              <Image src={img.url} alt={img.alt || name} fill sizes={sizes} priority={priority && i === 0} quality={75} draggable={false}
                className={cn("pointer-events-none object-contain p-3", imageClassName)} />
            )}
          </div>
        ))}
      </div>
      {href && <Link href={href} tabIndex={-1} aria-hidden className="absolute inset-0" draggable={false} />}
      {count > 1 && (
        <>
          <span data-testid="image-counter" aria-live="polite"
            className="pointer-events-none absolute right-2 bottom-2 z-10 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
            <span className="sr-only">Gambar </span>{index + 1}/{count}
          </span>
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Gambar sebelumnya" data-testid="photo-prev"
            className={cn(arrow, arrowShow, "left-2")}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button type="button" onClick={() => go(index + 1)} disabled={index === count - 1} aria-label="Gambar seterusnya" data-testid="photo-next"
            className={cn(arrow, arrowShow, "right-2")}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </>
      )}
    </div>
  )
}
