// WhatsApp click-to-chat helpers (https://wa.me). No API subscription needed.

export type WhatsAppConfig = { country_code: string; phone_number: string }

/** "012-345 6789" → "123456789" (drops spaces, dashes and a leading 0). */
export function normalizeLocalNumber(input: string): string {
  return input.replace(/\D/g, "").replace(/^0+/, "")
}

export function isWhatsAppConfigured(cfg: WhatsAppConfig | null | undefined): cfg is WhatsAppConfig {
  return Boolean(cfg && /^\d{1,4}$/.test(cfg.country_code) && /^\d{6,15}$/.test(cfg.phone_number))
}

/** Works on Android, iPhone and WhatsApp Web/Desktop. */
export function buildWhatsAppUrl(cfg: WhatsAppConfig, message: string): string {
  const text = message.trim()
  const base = `https://wa.me/${cfg.country_code}${cfg.phone_number}`
  return text ? `${base}?text=${encodeURIComponent(text)}` : base
}

/**
 * Fills {placeholders}. Lines whose placeholders have no value are removed, so
 * the same template works with or without a calculator result.
 */
export function fillTemplate(template: string, values: Record<string, string | undefined | null>): string {
  return template
    .split("\n")
    .filter((line) => {
      const keys = [...line.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
      return keys.every((k) => values[k] !== undefined && values[k] !== null && values[k] !== "")
    })
    .map((line) => line.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k])))
    .join("\n")
    .trim()
}
