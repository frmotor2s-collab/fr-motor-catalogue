import { getSettings } from "@/lib/data/public"
import { buildWhatsAppUrl, isWhatsAppConfigured } from "@/lib/whatsapp"

import { WhatsAppLink } from "./whatsapp-link"

/**
 * Always-visible WhatsApp button (bottom-right). No popups. Hidden on the
 * catalogue on phones, where it covered the cards' own WhatsApp buttons
 * (the sticky header keeps a WhatsApp button there).
 */
export async function FloatingWhatsApp() {
  const { whatsapp } = await getSettings()
  if (!whatsapp.show_floating_button || !isWhatsAppConfigured(whatsapp)) return null
  return (
    <WhatsAppLink
      href={buildWhatsAppUrl(whatsapp, whatsapp.default_message)}
      source="floating"
      ariaLabel={whatsapp.cta_label}
      className="floating-wa fixed right-4 bottom-4 z-50 size-14 rounded-full bg-wa-bright p-0 text-white shadow-lg shadow-black/20 hover:bg-wa sm:right-6 sm:bottom-6 [&>svg]:size-7"
    />
  )
}
