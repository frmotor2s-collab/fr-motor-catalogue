import Link from "next/link"
import { ArrowRight } from "lucide-react"

import type { CatalogueItem } from "@/lib/data/public"
import { formatRM, formatRMShort } from "@/lib/money"
import { buildWhatsAppUrl, fillTemplate, type WhatsAppConfig } from "@/lib/whatsapp"

import { CashPriceLine } from "./cash-price"
import { MotoImage } from "./moto-image"
import { StockBadge } from "./stock-status"
import { WhatsAppLink } from "./whatsapp-link"

export function MotorcycleCard({
  item,
  whatsapp,
  priority,
}: {
  item: CatalogueItem
  whatsapp: (WhatsAppConfig & { motorcycle_message: string }) | null
  priority?: boolean
}) {
  const name = `${item.brand} ${item.model}`
  const href = `/motor/${item.slug}`
  const promo = item.promotions[0]
  const waUrl = whatsapp
    ? buildWhatsAppUrl(whatsapp, fillTemplate(whatsapp.motorcycle_message, { motor: name }))
    : null

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <Link href={href} className="relative block" tabIndex={-1} aria-hidden>
        <MotoImage src={item.image?.url} alt={item.image?.alt ?? name} priority={priority}
          sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className="aspect-[4/3]" />
        {promo && (
          <span className="absolute top-3 left-3 rounded-full bg-brand px-3 py-1 text-xs font-bold tracking-wide text-white uppercase shadow">
            {promo.badge}
          </span>
        )}
        <StockBadge stock={item.stock} className="absolute top-3 right-3" />
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div>
          <p className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">
            {item.brand}{item.category && <> · {item.category}</>}
          </p>
          <h3 className="mt-1 text-lg leading-tight font-bold text-ink">
            <Link href={href} className="hover:text-brand">{item.model}</Link>
          </h3>
          {item.shortDescription && <p className="mt-2 line-clamp-2 text-sm text-zinc-600">{item.shortDescription}</p>}
        </div>
        <div className="mt-auto space-y-2">
        {item.cash && <CashPriceLine cash={item.cash} />}
        <div className="rounded-xl bg-zinc-50 px-4 py-3">
          {item.startingQuote ? (
            <>
              <p className="text-xs font-medium text-zinc-500">Anggaran ansuran dari</p>
              <p className="text-2xl font-black text-ink">
                {formatRM(item.startingQuote.monthlySen)}
                <span className="text-sm font-semibold text-zinc-500"> /bulan</span>
              </p>
              <p className="text-xs text-zinc-500">
                Deposit {formatRMShort(item.startingQuote.depositSen)} · {item.startingQuote.months} bulan
              </p>
            </>
          ) : (
            <p className="py-1 text-sm font-medium text-zinc-600">Hubungi kami untuk pelan ansuran</p>
          )}
        </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Link href={href}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-full bg-ink px-3 text-sm font-semibold text-white hover:bg-ink-soft">
            Lihat Butiran <ArrowRight className="size-4" aria-hidden />
          </Link>
          {waUrl ? (
            <WhatsAppLink href={waUrl} source="card" motorcycleId={item.id} size="sm" className="min-h-11"
              ariaLabel={`WhatsApp tentang ${name}`}>
              WhatsApp
            </WhatsAppLink>
          ) : <span />}
        </div>
      </div>
    </article>
  )
}
