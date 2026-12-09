import { Card, PageTitle } from "@/components/admin/ui"
import { requireOwner } from "@/lib/auth"
import { storagePublicUrl } from "@/lib/env"
import { createClient } from "@/lib/supabase/server"

import { SiteForm } from "./site-form"
import { SiteImageField } from "./site-image-field"

export const metadata = { title: "Tetapan Laman" }

export default async function SiteSettingsPage() {
  await requireOwner()
  const { data } = await (await createClient()).from("website_settings").select("*").single()
  const v = data!
  return (
    <>
      <PageTitle title="Tetapan Laman" description="Kemas kini kandungan laman tanpa mengubah kod." />
      <div className="space-y-6">
        <Card className="grid gap-6 sm:grid-cols-2">
          <SiteImageField kind="logo" label="Logo" hint="PNG/WebP lutsinar disyorkan. Tanpa logo, nama perniagaan dipaparkan sebagai teks." url={storagePublicUrl(v.logo_path)} />
          <SiteImageField kind="hero" label="Gambar banner utama" hint="Landskap, sekurang-kurangnya 1600px lebar. Tanpa gambar, latar gelap digunakan." url={storagePublicUrl(v.hero_image_path)} />
        </Card>
        <Card><SiteForm v={v} /></Card>
      </div>
    </>
  )
}
