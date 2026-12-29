import { cn } from "@/lib/utils"
import { WHATSAPP_PATH } from "@/lib/whatsapp-glyph"

/**
 * Official WhatsApp glyph (speech bubble with phone), as published by
 * Simple Icons v16.40.0 (CC0). Used only to link to a WhatsApp chat with
 * FR MOTOR, as WhatsApp's brand guidelines allow. Inherits the text colour.
 */
export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" data-icon="whatsapp" className={cn("size-5 shrink-0", className)}>
      <path d={WHATSAPP_PATH} />
    </svg>
  )
}
