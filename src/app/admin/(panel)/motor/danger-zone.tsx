"use client"

import { Copy, Trash2 } from "lucide-react"
import { useState, useTransition } from "react"

import { FormMessage } from "@/components/admin/form-status"
import { Button } from "@/components/admin/ui"
import type { ActionState } from "@/lib/action-state"

import { deleteMotorcycle, duplicateMotorcycle, setMotorcycleActive } from "./actions"

export function DangerZone({ id, name, active, canDelete }: { id: string; name: string; active: boolean; canDelete: boolean }) {
  const [pending, start] = useTransition()
  const [status, setStatus] = useState<ActionState>({ ok: false, message: "" })
  const run = (fn: () => Promise<ActionState>) => start(async () => { const r = await fn(); if (r?.message) setStatus(r) })
  return (
    <div className="space-y-3">
      <FormMessage state={status} />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={pending} onClick={() => run(() => setMotorcycleActive(id, !active))}>
          {active ? "Nyahaktif (sembunyi dari laman awam)" : "Aktifkan"}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => run(() => duplicateMotorcycle(id))}>
          <Copy className="size-4" /> Duplikasi
        </Button>
        {canDelete && (
          <Button variant="danger" disabled={pending}
            onClick={() => { if (confirm(`Padam ${name} secara kekal? Gambar, spesifikasi dan harga juga akan dipadam. Tindakan ini tidak boleh dibatalkan.\n\nCadangan: guna "Nyahaktif" jika hanya mahu sembunyikan.`)) run(() => deleteMotorcycle(id)) }}>
            <Trash2 className="size-4" /> Padam kekal
          </Button>
        )}
      </div>
    </div>
  )
}
