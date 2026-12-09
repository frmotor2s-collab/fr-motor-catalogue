"use client"

import { useActionState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"

import { changeName, changePassword } from "./actions"

export function NameForm({ name }: { name: string }) {
  const [state, action] = useActionState(changeName, initialActionState)
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <TextField label="Nama" name="full_name" defaultValue={name} maxLength={120} />
      <SubmitButton>Simpan nama</SubmitButton>
    </form>
  )
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, initialActionState)
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <TextField label="Kata laluan baharu" name="password" type="password" autoComplete="new-password" minLength={10} required />
      <TextField label="Sahkan kata laluan" name="confirm" type="password" autoComplete="new-password" required />
      <SubmitButton>Tukar kata laluan</SubmitButton>
    </form>
  )
}
