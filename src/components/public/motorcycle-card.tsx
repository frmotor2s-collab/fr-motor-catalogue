import Link from "next/link"
import { ArrowRight } from "lucide-react"

import type { CatalogueItem } from "@/lib/data/public"
import { formatRM, formatRMShort } from "@/lib/money"
import { buildWhatsAppUrl, fillTemplate, type WhatsAppConfig } from "@/lib/whatsapp"

import { CashPriceLine } from "./cash-price"
import { ImageCarousel } from "./image-carousel"
import { StockBadge } from "./stock-status"
import { WhatsAppLink } from "./whatsapp-link"

const DEFAULT_SIZES = "(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"

/**
 * Catalogue card. On phones inside the catalogue ([data-catalogue]) the
 * `mc:` (compact: 2 or 4 view) and `m4:` (2 × 2 view) variants make it
 * smaller; everywhere else (home page, tablet, desktop) it is unchanged.
 */
export function MotorcycleCard({
  item,
  whatsapp,
  priority,
  sizes = DEFAULT_SIZES,
  navQuery = "",
}: {
  item: CatalogueItem
  whatsapp: (WhatsAppConfig & { motorcycle_message: string }) | null
  priority?: boolean
  sizes?: string
  /** Catalogue search/filter carried to the model page, so swiping follows the same results. */
  navQuery?: string
}) {
  const name = `${item.brand} ${item.model}`
  const href = `/motor/${item.slug}${navQuery ? `?${navQuery}` : ""}`
  const promo = item.promotions[0]
  const waUrl = whatsapp
    ? buildWhatsAppUrl(whatsapp, fillTemplate(whatsapp.motorcycle_message, { motor: name }))
    : null

  return (
    <article data-testid="moto-card"
      className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition-shadow hover:shadow-md mc:rounded-xl">
      <div className="relative">
        {/* swipe = next/previous photo of THIS model; tap = open the model */}
        <ImageCarousel images={item.images} name={name} priority={priority} sizes={sizes} href={href}
          className="aspect-[4/3]" imageClassName="mc:p-1.5" />
        {promo && (
          <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-brand px-3 py-1 text-xs font-bold tracking-wide text-white uppercase shadow mc:top-1.5 mc:left-1.5 mc:max-w-[calc(100%-0.75rem)] mc:truncate mc:px-2 mc:py-0.5 mc:text-[10px]">
            {promo.badge}
          </span>
        )}
        <StockBadge stock={item.stock}
          className="pointer-events-none absolute top-3 right-3 z-10 mc:top-auto mc:right-auto mc:bottom-1.5 mc:left-1.5 mc:px-2 mc:text-[10px] mc:leading-4" />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5 mc:gap-2 mc:p-3 m4:gap-1.5 m4:p-2.5">
        <div>
          <p className="text-xs font-semibold tracking-wider text-zinc-500 uppercase mc:truncate mc:text-[11px] mc:tracking-wide m4:hidden">
            {item.brand}{item.category && <span className="mc:hidden"> · {item.category}</span>}
          </p>
          <h3 className="mt-1 text-lg leading-tight font-bold text-ink mc:mt-0.5 mc:line-clamp-2 mc:text-[15px] m4:mt-0 m4:text-sm">
            <Link href={href} title={name} className="hover:text-brand">
              <span className="hidden m4:inline">{item.brand} </span>{item.model}
            </Link>
          </h3>
          {item.shortDescription && <p className="mt-2 line-clamp-2 text-sm text-zinc-600 mc:hidden">{item.shortDescription}</p>}
        </div>
        <div className="mt-auto space-y-2 mc:space-y-1.5">
          {item.cash && <CashPriceLine cash={item.cash} compact />}
          <div className="rounded-xl bg-zinc-50 px-4 py-3 mc:rounded-lg mc:px-2.5 mc:py-2 m4:bg-transparent m4:p-0">
            {item.startingQuote ? (
              <>
                <p className="text-xs font-medium text-zinc-500 mc:text-[11px] m4:hidden">
                  <span className="mc:hidden">Anggaran ansuran dari</span><span className="hidden mc:inline">Ansuran dari</span>
                </p>
                <p className="text-2xl font-black text-ink mc:text-lg mc:leading-tight m4:text-[15px]">
                  {formatRM(item.startingQuote.monthlySen)}
                  <span className="text-sm font-semibold text-zinc-500 mc:text-xs"><span className="mc:hidden"> /bulan</span><span className="hidden mc:inline">/bln</span></span>
                </p>
                <p className="text-xs text-zinc-500 mc:text-[11px] m4:hidden">
                  Deposit {formatRMShort(item.startingQuote.depositSen)} · {item.startingQuote.months} <span className="mc:hidden">bulan</span><span className="hidden mc:inline">bln</span>
                </p>
              </>
            ) : (
              <p className="py-1 text-sm font-medium text-zinc-600 mc:py-0 mc:text-xs">Hubungi kami untuk pelan ansuran</p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 mc:grid-cols-[1fr_auto] mc:gap-1.5">
          <Link href={href}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-full bg-ink px-3 text-sm font-semibold text-white hover:bg-ink-soft mc:px-2 mc:text-[13px]">
            <span className="mc:hidden">Lihat Butiran</span><span className="hidden mc:inline">Butiran</span>
            <ArrowRight className="size-4 mc:hidden" aria-hidden />
          </Link>
          {waUrl ? (
            <WhatsAppLink href={waUrl} source="card" motorcycleId={item.id} size="sm" className="min-h-11 mc:size-11 mc:gap-0 mc:px-0"
              ariaLabel={`WhatsApp tentang ${name}`}>
              <span className="mc:sr-only">WhatsApp</span>
            </WhatsAppLink>
          ) : <span />}
        </div>
      </div>
    </article>
  )
}
