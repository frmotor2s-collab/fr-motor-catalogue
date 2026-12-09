import { FloatingWhatsApp } from "@/components/public/floating-whatsapp"
import { SiteFooter } from "@/components/public/site-footer"
import { SiteHeader } from "@/components/public/site-header"

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#kandungan" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Langkau ke kandungan
      </a>
      <SiteHeader />
      <main id="kandungan">{children}</main>
      <SiteFooter />
      <FloatingWhatsApp />
    </>
  )
}
