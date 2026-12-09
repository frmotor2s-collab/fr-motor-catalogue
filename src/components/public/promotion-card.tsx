import Link from "next/link"
import { CalendarDays } from "lucide-react"

import type { PromotionWithMotorcycles } from "@/lib/data/public"
import { formatDateMY } from "@/lib/utils"

import { MotoImage } from "./moto-image"

export function promotionValidity(startsOn: string | null, endsOn: string | null): string {
  if (startsOn && endsOn) return `${formatDateMY(startsOn)} – ${formatDateMY(endsOn)}`
  if (endsOn) return `Sehingga ${formatDateMY(endsOn)}`
  if (startsOn) return `Mulai ${formatDateMY(startsOn)}`
  return "Untuk tempoh terhad"
}

export function PromotionCard({ promo }: { promo: PromotionWithMotorcycles }) {
  const first = promo.motorcycles[0]
  const models = promo.motorcycles.map((m) => `${m.brand} ${m.model}`)
  const href = promo.motorcycles.length === 1 ? `/motor/${first.slug}` : `/katalog?promo=1`

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm sm:flex-row">
      <MotoImage src={first?.image?.url} alt={first?.image?.alt ?? models[0] ?? promo.title}
        sizes="(min-width:640px) 40vw, 100vw" className="aspect-[4/3] sm:aspect-auto sm:w-2/5 sm:min-h-56" />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <span className="w-fit rounded-full bg-brand px-3 py-1 text-xs font-bold tracking-wide text-white uppercase">{promo.badge}</span>
        <div>
          <p className="text-sm font-semibold text-zinc-500">{models.slice(0, 3).join(" · ")}{models.length > 3 && ` +${models.length - 3}`}</p>
          <h3 className="mt-1 text-xl font-bold text-ink">{promo.title}</h3>
        </div>
        {promo.description && <p className="text-sm leading-relaxed whitespace-pre-line text-zinc-600">{promo.description}</p>}
        <p className="flex items-center gap-2 text-sm text-zinc-500">
          <CalendarDays className="size-4" aria-hidden /> {promotionValidity(promo.startsOn, promo.endsOn)}
        </p>
        <Link href={href}
          className="mt-auto inline-flex min-h-11 w-fit items-center rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-soft">
          Lihat Motor
        </Link>
      </div>
    </article>
  )
}
