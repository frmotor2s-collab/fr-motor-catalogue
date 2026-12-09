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
  fit = "contain",
}: {
  src: string | null | undefined
  alt: string
  sizes: string
  priority?: boolean
  className?: string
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
          className={fit === "contain" ? "object-contain p-3" : "object-cover"}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-zinc-400">
          <Bike className="size-12" aria-hidden />
          <span className="text-xs font-medium">Gambar akan dikemas kini</span>
        </div>
      )}
    </div>
  )
}
