import Link from "next/link"

import { getSettings } from "@/lib/data/public"
import { buildWhatsAppUrl, isWhatsAppConfigured } from "@/lib/whatsapp"

import { Brand } from "./brand"
import { MobileNav } from "./mobile-nav"
import { NAV_LINKS } from "./nav-links"
import { WhatsAppLink } from "./whatsapp-link"

export async function SiteHeader() {
  const { site, whatsapp } = await getSettings()
  const waUrl = isWhatsAppConfigured(whatsapp) ? buildWhatsAppUrl(whatsapp, whatsapp.default_message) : null

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur">
      <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Brand logoPath={site.logo_path} name={site.business_name} />
        <nav aria-label="Navigasi utama" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="rounded-full px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-ink">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-1">
          {waUrl && (
            <WhatsAppLink href={waUrl} source="header" size="sm" className="px-3 sm:px-4" ariaLabel={whatsapp.cta_label}>
              <span className="hidden sm:inline">{whatsapp.cta_label}</span>
              <span className="sm:hidden">WhatsApp</span>
            </WhatsAppLink>
          )}
          <MobileNav />
        </div>
      </div>
    </header>
  )
}
