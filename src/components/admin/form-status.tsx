"use client"

import { CheckCircle2, Loader2, XCircle } from "lucide-react"
import { useFormStatus } from "react-dom"

import type { ActionState } from "@/lib/action-state"

import { Button, type ButtonVariant } from "./ui"

export function SubmitButton({ children, variant = "primary", pendingText = "Menyimpan…", className }: {
  children: React.ReactNode; variant?: ButtonVariant; pendingText?: string; className?: string
}) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant={variant} disabled={pending} className={className}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {pending ? pendingText : children}
    </Button>
  )
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message) return null
  return (
    <p role={state.ok ? "status" : "alert"}
      className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-medium ${state.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>
      {state.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
      {state.message}
    </p>
  )
}
