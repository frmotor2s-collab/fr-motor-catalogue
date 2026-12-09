"use client"

import { MessageCircle } from "lucide-react"

import { cn } from "@/lib/utils"

export type EnquirySource =
  | "header" | "hero" | "floating" | "card" | "detail" | "calculator" | "promotion" | "contact" | "other"

/** Fire-and-forget click tracking (no personal data). Never blocks navigation. */
export function trackWhatsAppClick(source: EnquirySource, motorcycleId?: string, months?: number) {
  try {
    const body = JSON.stringify({ type: "whatsapp_click", source, motorcycleId: motorcycleId ?? null, months: months ?? null })
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }))
    } else {
      void fetch("/api/events", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } })
    }
  } catch {
    // tracking must never break the button
  }
}

type Props = {
  href: string
  source: EnquirySource
  motorcycleId?: string
  months?: number
  children?: React.ReactNode
  className?: string
  variant?: "solid" | "outline" | "ghost"
  size?: "sm" | "md" | "lg"
  ariaLabel?: string
}

export function WhatsAppLink({ href, source, motorcycleId, months, children, className, variant = "solid", size = "md", ariaLabel }: Props) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      onClick={() => trackWhatsAppClick(source, motorcycleId, months)}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors",
        size === "sm" && "min-h-10 px-4 text-sm",
        size === "md" && "min-h-12 px-5 text-sm sm:text-base",
        size === "lg" && "min-h-14 px-7 text-base",
        variant === "solid" && "bg-wa text-white hover:bg-wa-dark",
        variant === "outline" && "border-2 border-wa text-wa hover:bg-wa hover:text-white",
        variant === "ghost" && "text-wa hover:bg-green-50",
        className
      )}
    >
      <MessageCircle className="size-5 shrink-0" aria-hidden />
      {children}
    </a>
  )
}
