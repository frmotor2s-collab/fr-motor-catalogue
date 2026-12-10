import Image from "next/image"
import { Bike } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * Motorcycle image or a neutral placeholder. We never substitute a random or
 * "similar" motorcycle photo: admins upload the correct image.
 */
export function MotoImage({
  src,
  alt,
  sizes,
  priority,
  className,
  imageClassName,
  fit = "contain",
}: {
  src: string | null | undefined
  alt: string
  sizes: string
  priority?: boolean
  className?: string
  /** Extra classes for the <img> (e.g. smaller padding on compact cards). */
  imageClassName?: string
  fit?: "contain" | "cover"
}) {
  return (
    <div className={cn("relative overflow-hidden bg-zinc-100", className)}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          quality={75}
          className={cn(fit === "contain" ? "object-contain p-3" : "object-cover", imageClassName)}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-2 text-center text-zinc-400 mc:gap-1">
          <Bike className="size-12 mc:size-9" aria-hidden />
          <span className="text-xs leading-tight font-medium mc:text-[10px]">Gambar akan dikemas kini</span>
        </div>
      )}
    </div>
  )
}
