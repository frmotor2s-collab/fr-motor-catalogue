import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Tag } from "lucide-react"

import { Gallery } from "@/components/public/gallery"
import { ModelSwipe, type NavItem } from "@/components/public/model-swipe"
import { PreorderInfo, SCHEMA_AVAILABILITY, StockBadge } from "@/components/public/stock-status"
import { CashPriceBlock } from "@/components/public/cash-price"
import { LoanCalculator } from "@/components/public/loan-calculator"
import { promotionValidity } from "@/components/public/promotion-card"
import { WhatsAppLink } from "@/components/public/whatsapp-link"
import { getCatalogue, getGiftPackages, getMotorcycleBySlug, getSettings } from "@/lib/data/public"
import { getSiteUrl } from "@/lib/env"
import { buildWhatsAppUrl, fillTemplate, isWhatsAppConfigured } from "@/lib/whatsapp"

export const revalidate = 300

export function generateStaticParams() {
  return [] // rendered on first visit, then cached (ISR)
}

type Params = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const m = await getMotorcycleBySlug(slug)
  if (!m) return { title: "Motosikal tidak dijumpai", robots: { index: false } }
  const name = `${m.brand} ${m.model}`
  const description =
    m.shortDescription || `${name}${m.category ? ` (${m.category})` : ""} di FR MOTOR. Kira anggaran ansuran bulanan dan hubungi kami melalui WhatsApp.`
  return {
    title: name,
    description: description.slice(0, 160),
    alternates: { canonical: `/motor/${m.slug}` },
    openGraph: { type: "website", locale: "ms_MY", title: name, description, images: m.image ? [{ url: m.image.url }] : undefined },
  }
}

export default async function MotorcyclePage({ params }: Params) {
  const { slug } = await params
  const [m, { whatsapp }, all, gifts] = await Promise.all([getMotorcycleBySlug(slug), getSettings(), getCatalogue(), getGiftPackages()])
  if (!m) notFound()
  // catalogue order for model-to-model swiping (public fields only)
  const order: NavItem[] = all.map((x) => ({ slug: x.slug, brand: x.brand, model: x.model, category: x.category, promotions: x.promotions.map(() => 1) }))

  const name = `${m.brand} ${m.model}`
  const waOk = isWhatsAppConfigured(whatsapp)
  const template = m.whatsappMessage || whatsapp.motorcycle_message
  const simpleWaUrl = waOk ? buildWhatsAppUrl(whatsapp, fillTemplate(template, { motor: name })) : null

  // Structured data: only the PUBLIC cash price is published (never the financing price).
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    brand: { "@type": "Brand", name: m.brand },
    ...(m.category && { category: m.category }),
    description: m.description || m.shortDescription || name,
    url: `${getSiteUrl()}/motor/${m.slug}`,
    ...(m.images.length > 0 && { image: m.images.map((i) => i.url) }),
    ...(m.cash && {
      offers: { "@type": "Offer", priceCurrency: "MYR", price: (m.cash.finalSen / 100).toFixed(2), availability: SCHEMA_AVAILABILITY[m.stock?.status ?? "ready_stock"] },
    }),
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <ModelSwipe key={m.slug} current={m.slug} order={order}>

      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="min-w-0">
          <Gallery images={m.images} name={name} />
        </div>

        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-wider text-zinc-500 uppercase">
            {m.brand}{m.category && <> · {m.category}</>}
          </p>
          <h1 className="mt-1 text-3xl font-black text-ink sm:text-4xl">{name}</h1>
          {m.stock && <StockBadge stock={m.stock} className="mt-2 text-xs" />}
          {m.shortDescription && <p className="mt-3 text-zinc-600">{m.shortDescription}</p>}
          <PreorderInfo stock={m.stock} />

          <CashPriceBlock cash={m.cash} insurance={m.insurance} />

          {m.promotions.map((p) => (
            <div key={p.id} className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="flex items-center gap-2 text-sm font-bold text-brand-dark">
                <Tag className="size-4" aria-hidden /> {p.badge}
              </p>
              <p className="mt-1 font-bold text-ink">{p.title}</p>
              {p.description && <p className="mt-1 text-sm whitespace-pre-line text-zinc-700">{p.description}</p>}
              <p className="mt-2 text-xs text-zinc-500">{promotionValidity(p.startsOn, p.endsOn)}</p>
            </div>
          ))}

          <div className="mt-6">
            {m.initialPlans && m.durations.length > 0 ? (
              <LoanCalculator
                motorcycleId={m.id}
                motorcycleName={name}
                deposit={m.deposit}
                durations={m.durations}
                initial={m.initialPlans}
                whatsapp={waOk ? whatsapp : null}
                messageTemplate={template}
                ctaLabel={whatsapp.enquiry_cta_label}
                gifts={gifts}
              />
            ) : (
              <div className="rounded-2xl border border-zinc-200 p-5">
                <p className="font-semibold text-ink">Pelan ansuran untuk model ini akan dikemas kini.</p>
                <p className="mt-1 text-sm text-zinc-600">Hubungi kami untuk maklumat deposit dan ansuran terkini.</p>
                {simpleWaUrl && (
                  <WhatsAppLink href={simpleWaUrl} source="detail" motorcycleId={m.id} size="lg" className="mt-4 w-full">
                    {whatsapp.enquiry_cta_label}
                  </WhatsAppLink>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        {m.description && (
          <section aria-labelledby="desc-title">
            <h2 id="desc-title" className="text-xl font-bold text-ink">Penerangan</h2>
            <p className="mt-3 leading-relaxed whitespace-pre-line text-zinc-700">{m.description}</p>
          </section>
        )}
        {m.specifications.length > 0 && (
          <section aria-labelledby="spec-title">
            <h2 id="spec-title" className="text-xl font-bold text-ink">Spesifikasi</h2>
            <dl className="mt-3 divide-y divide-zinc-200 rounded-2xl border border-zinc-200">
              {m.specifications.map((s, i) => (
                <div key={`${s.label}-${i}`} className="grid grid-cols-2 gap-4 px-4 py-3 text-sm">
                  <dt className="font-medium text-zinc-500">{s.label}</dt>
                  <dd className="font-semibold text-ink">{s.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
      </ModelSwipe>
    </div>
  )
}
