"use client"

import { useState, useTransition } from "react"

import { Button } from "@/components/admin/ui"

import { deleteCustomer } from "./actions"

export function DeleteCustomer({ id, plate }: { id: string; plate: string }) {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState("")
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="danger" disabled={pending}
        onClick={() => {
          if (!confirm(`Padam rekod ${plate} secara kekal? Tindakan ini tidak boleh dibatalkan.`)) return
          start(async () => { const r = await deleteCustomer(id); if (r && !r.ok) setMsg(r.message) })
        }}>
        {pending ? "Memadam…" : "Padam rekod"}
      </Button>
      {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
    </div>
  )
}
