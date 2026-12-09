"use client"

import { useActionState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"

import { loginAction } from "./actions"

export function LoginForm({ notice }: { notice?: string }) {
  const [state, action] = useActionState(loginAction, initialActionState)
  return (
    <form action={action} className="space-y-4">
      {notice && !state.message && <FormMessage state={{ ok: false, message: notice }} />}
      <FormMessage state={state} />
      <TextField label="Emel" name="email" type="email" autoComplete="username" required />
      <TextField label="Kata laluan" name="password" type="password" autoComplete="current-password" required />
      <SubmitButton className="w-full" pendingText="Log masuk…">Log masuk</SubmitButton>
    </form>
  )
}
