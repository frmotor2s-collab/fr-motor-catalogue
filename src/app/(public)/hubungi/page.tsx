import type { Metadata } from "next"
import { Clock, Mail, MapPin } from "lucide-react"

import { WhatsAppLink } from "@/components/public/whatsapp-link"
import { getSettings } from "@/lib/data/public"
import { buildWhatsAppUrl, isWhatsAppConfigured } from "@/lib/whatsapp"

export const revalidate = 300
export const metadata: Metadata = {
  title: "Hubungi Kami",
  description: "Hubungi FR MOTOR melalui WhatsApp untuk maklumat motosikal, promosi dan permohonan pembiayaan.",
  alternates: { canonical: "/hubungi" },
}

export default async function ContactPage() {
  const { site, whatsapp } = await getSettings()
  const waOk = isWhatsAppConfigured(whatsapp)
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <h1 className="text-3xl font-black text-ink sm:text-4xl">Hubungi Kami</h1>
      {site.about_text && <p className="mt-4 leading-relaxed whitespace-pre-line text-zinc-700">{site.about_text}</p>}
      {waOk && (
        <div className="mt-8 rounded-2xl bg-ink p-6 text-white">
          <p className="font-semibold">Cara paling cepat: WhatsApp</p>
          <p className="mt-1 text-sm text-zinc-300">+{whatsapp.country_code} {whatsapp.phone_number}</p>
          <WhatsAppLink href={buildWhatsAppUrl(whatsapp, whatsapp.default_message)} source="contact" size="lg" className="mt-4 w-full sm:w-auto">
            {whatsapp.cta_label}
          </WhatsAppLink>
        </div>
      )}
      <ul className="mt-8 space-y-4 text-zinc-700">
        {site.address && (
          <li className="flex gap-3"><MapPin className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
            <div><p className="whitespace-pre-line">{site.address}</p>
              {site.maps_url && <a href={site.maps_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">Buka dalam peta</a>}
            </div>
          </li>
        )}
        {site.business_hours && <li className="flex gap-3"><Clock className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden /><p className="whitespace-pre-line">{site.business_hours}</p></li>}
        {site.email && <li className="flex gap-3"><Mail className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden /><a href={`mailto:${site.email}`} className="hover:underline">{site.email}</a></li>}
      </ul>
    </div>
  )
}
