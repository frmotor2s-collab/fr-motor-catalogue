"use client"

import { useActionState, useState, useTransition } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { Badge, Button, SelectField, TextField } from "@/components/admin/ui"
import { initialActionState, type ActionState } from "@/lib/action-state"

import { createAdminUser, resetAdminPassword, updateAdminUser } from "./actions"

export function NewUserForm() {
  const [state, action] = useActionState(createAdminUser, initialActionState)
  const e = state.fieldErrors ?? {}
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nama penuh" name="full_name" error={e.full_name} required maxLength={120} />
        <TextField label="Emel" name="email" type="email" error={e.email} required autoComplete="off" />
        <SelectField label="Peranan" name="role" defaultValue="staff" hint="Staff tidak boleh melihat harga, kadar pembiayaan, import atau tetapan.">
          <option value="staff">Staff</option><option value="owner">Owner</option>
        </SelectField>
        <TextField label="Kata laluan sementara" name="password" type="text" error={e.password} required minLength={10} autoComplete="new-password"
          hint="Minimum 10 aksara, huruf dan nombor." />
      </div>
      <SubmitButton>Cipta akaun admin</SubmitButton>
    </form>
  )
}

export function UserRow({ u, self }: { u: { id: string; email: string; full_name: string; role: "owner" | "staff"; is_active: boolean }; self: boolean }) {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<ActionState>({ ok: false, message: "" })
  const run = (c: Parameters<typeof updateAdminUser>[1]) => start(async () => setMsg(await updateAdminUser(u.id, c)))
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold">{u.full_name || u.email} {self && <span className="text-xs text-zinc-500">(anda)</span>}</p>
        <p className="text-xs text-zinc-500">{u.email}</p>
        {msg.message && <p className={`text-xs ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.message}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={u.role === "owner" ? "blue" : "zinc"}>{u.role === "owner" ? "Owner" : "Staff"}</Badge>
        {u.is_active ? <Badge tone="green">Aktif</Badge> : <Badge tone="red">Disekat</Badge>}
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run({ role: u.role === "owner" ? "staff" : "owner" })}>
          Tukar ke {u.role === "owner" ? "Staff" : "Owner"}
        </Button>
        <Button size="sm" variant={u.is_active ? "ghost" : "secondary"} disabled={pending}
          onClick={() => { if (!u.is_active || confirm(`Sekat akses ${u.email}?`)) run({ is_active: !u.is_active }) }}>
          {u.is_active ? "Sekat akses" : "Aktifkan semula"}
        </Button>
        {!self && (
          <Button size="sm" variant="ghost" disabled={pending}
            onClick={() => {
              const pw = prompt(`Kata laluan sementara baharu untuk ${u.email} (minimum 10 aksara, huruf dan nombor):`)
              if (pw) start(async () => setMsg(await resetAdminPassword(u.id, pw)))
            }}>
            Set semula kata laluan
          </Button>
        )}
      </div>
    </li>
  )
}
