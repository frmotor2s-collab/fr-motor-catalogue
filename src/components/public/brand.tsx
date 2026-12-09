import Image from "next/image"
import Link from "next/link"

import { storagePublicUrl } from "@/lib/env"
import { cn } from "@/lib/utils"

export function Brand({ logoPath, name, className, dark }: { logoPath: string; name: string; className?: string; dark?: boolean }) {
  const logo = storagePublicUrl(logoPath)
  return (
    <Link href="/" className={cn("flex items-center gap-2", className)} aria-label={`${name} — Laman utama`}>
      {logo ? (
        <Image src={logo} alt={name} width={160} height={48} className="h-9 w-auto sm:h-10" priority />
      ) : (
        <span className={cn("text-xl font-black tracking-tight sm:text-2xl", dark ? "text-white" : "text-ink")}>
          {name.split(" ")[0]}
          {name.includes(" ") && <span className="text-brand"> {name.split(" ").slice(1).join(" ")}</span>}
        </span>
      )}
    </Link>
  )
}
