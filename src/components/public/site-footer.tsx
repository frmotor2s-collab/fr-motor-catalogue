import Link from "next/link"
import { Clock, Mail, MapPin } from "lucide-react"

import { getSettings } from "@/lib/data/public"
import { buildWhatsAppUrl, isWhatsAppConfigured } from "@/lib/whatsapp"

import { FacebookIcon, InstagramIcon, TikTokIcon, YoutubeIcon } from "./social-icons"
import { WhatsAppLink } from "./whatsapp-link"

export async function SiteFooter() {
  const { site, whatsapp } = await getSettings()
  const waOk = isWhatsAppConfigured(whatsapp)
  const socials = [
    { url: site.facebook_url, label: "Facebook", Icon: FacebookIcon },
    { url: site.instagram_url, label: "Instagram", Icon: InstagramIcon },
    { url: site.tiktok_url, label: "TikTok", Icon: TikTokIcon },
    { url: site.youtube_url, label: "YouTube", Icon: YoutubeIcon },
  ].filter((s) => s.url)
  const year = new Date().getFullYear()

  return (
    <footer className="bg-ink text-zinc-300">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <p className="text-2xl font-black text-white">{site.business_name}</p>
          {site.company_registration && <p className="mt-1 text-xs text-zinc-400">{site.company_registration}</p>}
          {site.footer_text && <p className="mt-4 max-w-md text-sm leading-relaxed whitespace-pre-line">{site.footer_text}</p>}
          {waOk && (
            <WhatsAppLink href={buildWhatsAppUrl(whatsapp, whatsapp.default_message)} source="other" className="mt-6">
              +{whatsapp.country_code} {whatsapp.phone_number}
            </WhatsAppLink>
          )}
        </div>
        {(site.address || site.business_hours || site.email) && (
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">Maklumat</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {site.address && (
              <li className="flex gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                {site.maps_url ? (
                  <a href={site.maps_url} target="_blank" rel="noopener noreferrer" className="whitespace-pre-line hover:text-white">
                    {site.address}
                  </a>
                ) : (
                  <span className="whitespace-pre-line">{site.address}</span>
                )}
              </li>
            )}
            {site.business_hours && (
              <li className="flex gap-2">
                <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="whitespace-pre-line">{site.business_hours}</span>
              </li>
            )}
            {site.email && (
              <li className="flex gap-2">
                <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
                <a href={`mailto:${site.email}`} className="hover:text-white">{site.email}</a>
              </li>
            )}
          </ul>
        </div>
        )}
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">Pautan</h2>
          <ul className="mt-4 space-y-2 text-sm">
            <li><Link href="/katalog" className="hover:text-white">Katalog Motor</Link></li>
            <li><Link href="/promosi" className="hover:text-white">Promosi</Link></li>
            <li><Link href="/info-permohonan" className="hover:text-white">Info Permohonan</Link></li>
            <li><Link href="/hubungi" className="hover:text-white">Hubungi Kami</Link></li>
            <li><Link href="/terma" className="hover:text-white">Terma & Syarat</Link></li>
            <li><Link href="/privasi" className="hover:text-white">Dasar Privasi</Link></li>
          </ul>
          {socials.length > 0 && (
            <ul className="mt-6 flex gap-2" aria-label="Media sosial">
              {socials.map(({ url, label, Icon }) => (
                <li key={label}>
                  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label}
                    className="inline-flex size-11 items-center justify-center rounded-full bg-ink-soft text-white hover:bg-brand">
                    <Icon className="size-5" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-zinc-500">
          © {year} {site.business_name}. Hak cipta terpelihara. Semua anggaran ansuran adalah anggaran sahaja.
        </p>
      </div>
    </footer>
  )
}
