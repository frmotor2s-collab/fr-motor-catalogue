import Link from "next/link"

import { Card, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { storagePublicUrl } from "@/lib/env"
import { isPackage, optionLabel, PACKAGES, type PackageCode } from "@/lib/finance/plan-pricing"
import { createClient } from "@/lib/supabase/server"
import { cn } from "@/lib/utils"

import { GiftManager } from "./gift-manager"

export const metadata = { title: "Hadiah Percuma" }

export default async function GiftsPage({ searchParams }: { searchParams: Promise<{ pelan?: string }> }) {
  await requireAdmin()
  const sp = await searchParams
  const pkg: PackageCode = isPackage(sp.pelan) ? sp.pelan : "A"
  const db = await createClient()
  const [{ data: pack }, { data: items }, { data: counts }] = await Promise.all([
    db.from("gift_packages").select("code, title, poster_path").eq("code", pkg).single(),
    db.from("gift_items").select("id, name, description, image_path").eq("package_code", pkg).order("sort_order").order("created_at"),
    db.from("gift_items").select("package_code"),
  ])
  const n = (p: string) => (counts ?? []).filter((c) => c.package_code === p).length

  return (
    <>
      <PageTitle title="Hadiah Percuma"
        description="Hadiah ditentukan oleh Pelan (A, B, C). Satu senarai untuk setiap pelan, dikongsi oleh JCL Credit dan Lain-lain — kemas kini sekali sahaja." />
      <nav aria-label="Pelan" className="mb-4 flex gap-2">
        {PACKAGES.map((p) => (
          <Link key={p} href={`/admin/hadiah?pelan=${p}`} aria-current={p === pkg ? "page" : undefined}
            className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-bold",
              p === pkg ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 hover:bg-zinc-50")}>
            Pelan {p} <span className={cn("text-xs font-medium", p === pkg ? "text-zinc-300" : "text-zinc-500")}>{n(p)}</span>
          </Link>
        ))}
      </nav>
      <p className="mb-4 text-sm text-zinc-600">Digunakan oleh: <strong>{optionLabel(pkg, "jcl")}</strong> dan <strong>{optionLabel(pkg, "other")}</strong></p>
      <Card>
        <GiftManager key={pkg} pkg={pkg}
          others={PACKAGES.filter((p) => p !== pkg).map((p) => ({ code: p, count: n(p) }))}
          poster={storagePublicUrl(pack?.poster_path ?? null)}
          items={(items ?? []).map((i) => ({ id: i.id, name: i.name, description: i.description, image: storagePublicUrl(i.image_path) }))} />
      </Card>
    </>
  )
}
