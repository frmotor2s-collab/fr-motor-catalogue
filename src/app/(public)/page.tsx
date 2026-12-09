import Image from "next/image"
import Link from "next/link"

import { MotorcycleCard } from "@/components/public/motorcycle-card"
import { PromotionCard } from "@/components/public/promotion-card"
import { WhatsAppLink } from "@/components/public/whatsapp-link"
import { WhyChoose } from "@/components/public/why-choose"
import { getCatalogue, getLivePromotions, getSettings } from "@/lib/data/public"
import { getSiteUrl, storagePublicUrl } from "@/lib/env"
import { buildWhatsAppUrl, isWhatsAppConfigured } from "@/lib/whatsapp"

export const revalidate = 300

export async function generateMetadata() {
  const { site } = await getSettings()
  const hero = storagePublicUrl(site.hero_image_path)
  return {
    title: { absolute: `${site.business_name} — Katalog Motosikal & Kalkulator Ansuran` },
    description: site.seo_description,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      locale: "ms_MY",
      siteName: site.business_name,
      title: site.hero_headline,
      description: site.seo_description,
      images: hero ? [{ url: hero }] : undefined,
    },
  }
}

export default async function HomePage() {
  const [{ site, whatsapp }, catalogue, promotions] = await Promise.all([getSettings(), getCatalogue(), getLivePromotions()])
  const waOk = isWhatsAppConfigured(whatsapp)
  const waCard = waOk ? whatsapp : null
  const hero = storagePublicUrl(site.hero_image_path)

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "MotorcycleDealer",
    name: site.business_name,
    url: getSiteUrl(),
    ...(site.address && { address: site.address }),
    ...(site.email && { email: site.email }),
    ...(waOk && { telephone: `+${whatsapp.country_code}${whatsapp.phone_number}` }),
    ...(storagePublicUrl(site.logo_path) && { logo: storagePublicUrl(site.logo_path) }),
    sameAs: [site.facebook_url, site.instagram_url, site.tiktok_url, site.youtube_url].filter(Boolean),
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-ink text-white">
        {hero ? (
          <Image src={hero} alt="" fill priority sizes="100vw" quality={85} className="-z-10 object-cover opacity-60" />
        ) : (
          <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,#3f0b0d_0%,#0b0d10_60%)]" />
        )}
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/60 to-transparent" />
        <div className="mx-auto flex min-h-[70svh] max-w-6xl flex-col justify-end px-4 pt-24 pb-12 sm:min-h-[560px] sm:justify-center sm:pb-20">
          <p className="mb-3 h-1 w-16 bg-brand" aria-hidden />
          <h1 className="max-w-3xl text-4xl leading-[1.05] font-black tracking-tight sm:text-6xl">{site.hero_headline}</h1>
          <p className="mt-5 max-w-xl text-base text-zinc-200 sm:text-lg">{site.hero_subheadline}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/katalog" className="inline-flex min-h-14 items-center justify-center rounded-full bg-white px-7 font-semibold text-ink hover:bg-zinc-200">
              Lihat Katalog
            </Link>
            {waOk && (
              <WhatsAppLink href={buildWhatsAppUrl(whatsapp, whatsapp.default_message)} source="hero" size="lg">
                {whatsapp.cta_label}
              </WhatsAppLink>
            )}
          </div>
        </div>
      </section>

      {/* PROMOSI */}
      {promotions.length > 0 && (
        <section className="py-14 sm:py-20" aria-labelledby="promo-title">
          <div className="mx-auto max-w-6xl px-4">
            <div className="flex items-end justify-between gap-4">
              <h2 id="promo-title" className="text-2xl font-black text-ink sm:text-3xl">Promosi Terkini</h2>
              <Link href="/promosi" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">Semua promosi</Link>
            </div>
            <div className="mt-8 grid gap-5 lg:grid-cols-2">
              {promotions.slice(0, 4).map((p) => <PromotionCard key={p.id} promo={p} />)}
            </div>
          </div>
        </section>
      )}

      {/* KATALOG */}
      <section className="py-14 sm:py-20" aria-labelledby="cat-title" id="katalog">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex items-end justify-between gap-4">
            <h2 id="cat-title" className="text-2xl font-black text-ink sm:text-3xl">Katalog Motosikal</h2>
            {catalogue.length > 0 && <Link href="/katalog" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">Lihat semua</Link>}
          </div>
          {catalogue.length === 0 ? (
            <p className="mt-8 rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-zinc-500">
              Katalog sedang dikemas kini. Sila hubungi kami melalui WhatsApp untuk maklumat terkini.
            </p>
          ) : (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {catalogue.slice(0, 6).map((m, i) => <MotorcycleCard key={m.id} item={m} whatsapp={waCard} priority={i < 2} />)}
            </div>
          )}
        </div>
      </section>

      <WhyChoose businessName={site.business_name} />
    </>
  )
}
