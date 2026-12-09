"use client"

import { useTransition } from "react"

import { setMotorcycleActive } from "./actions"

export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [pending, start] = useTransition()
  return (
    <button type="button" disabled={pending} role="switch" aria-checked={active}
      onClick={() => start(async () => { await setMotorcycleActive(id, !active) })}
      className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold ${active ? "bg-green-100 text-green-800" : "bg-zinc-100 text-zinc-600"} disabled:opacity-50`}>
      <span className={`size-2 rounded-full ${active ? "bg-green-600" : "bg-zinc-400"}`} />
      {active ? "Aktif" : "Tidak aktif"}
    </button>
  )
}
