"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ExternalLink, LogOut, Menu, X } from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"

import { ADMIN_NAV } from "./nav"

export function AdminSidebar({ name, role, badges = {} }: { name: string; role: "owner" | "staff"; badges?: Record<string, number> }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const items = ADMIN_NAV.filter((i) => role === "owner" || !i.ownerOnly)
  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href))

  const nav = (
    <nav aria-label="Menu admin" className="flex h-full flex-col">
      <div className="px-5 py-5">
        <p className="text-xl font-black text-white">FR <span className="text-brand">MOTOR</span></p>
        <p className="mt-1 truncate text-xs text-zinc-400">{name} · {role === "owner" ? "Owner" : "Staff"}</p>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {items.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link href={href} onClick={() => setOpen(false)}
              className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium",
                isActive(href) ? "bg-white/10 text-white" : "text-zinc-300 hover:bg-white/5 hover:text-white")}>
              <Icon className="size-4 shrink-0" aria-hidden /> {label}
              {(badges[href] ?? 0) > 0 && (
                <span className="ml-auto rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white" data-testid="nav-badge">
                  {badges[href]}<span className="sr-only"> perlu tindakan</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      <div className="space-y-1 border-t border-white/10 p-3">
        <a href="/" target="_blank" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-zinc-300 hover:bg-white/5 hover:text-white">
          <ExternalLink className="size-4" aria-hidden /> Lihat laman awam
        </a>
        <form action="/admin/signout" method="post">
          <button className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-zinc-300 hover:bg-white/5 hover:text-white">
            <LogOut className="size-4" aria-hidden /> Log keluar
          </button>
        </form>
      </div>
    </nav>
  )

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ink px-4 lg:hidden">
        <p className="font-black text-white">FR <span className="text-brand">MOTOR</span> <span className="text-xs font-medium text-zinc-400">Admin</span></p>
        <button type="button" onClick={() => setOpen(true)} aria-label="Buka menu" className="relative inline-flex size-11 items-center justify-center text-white">
          <Menu className="size-6" />
          {Object.values(badges).some((n) => n > 0) && <span className="absolute top-2 right-2 size-2.5 rounded-full bg-brand" aria-hidden />}
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 bg-ink">
            <button type="button" onClick={() => setOpen(false)} aria-label="Tutup menu" className="absolute top-3 right-3 inline-flex size-11 items-center justify-center text-white">
              <X className="size-6" />
            </button>
            {nav}
          </div>
        </div>
      )}
      <aside className="fixed inset-y-0 left-0 hidden w-64 bg-ink lg:block">{nav}</aside>
    </>
  )
}
