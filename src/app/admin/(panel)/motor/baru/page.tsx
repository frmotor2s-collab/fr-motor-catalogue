import Link from "next/link"

import { Card, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

import { ContentForm } from "../content-form"

export const metadata = { title: "Tambah motosikal" }

export default async function NewMotorcyclePage() {
  await requireAdmin()
  const db = await createClient()
  const { data } = await db.from("motorcycles").select("brand, category")
  const brands = [...new Set((data ?? []).map((d) => d.brand))].sort()
  const categories = [...new Set((data ?? []).map((d) => d.category).filter(Boolean))].sort()
  return (
    <>
      <PageTitle title="Tambah motosikal" description="Langkah 1: maklumat asas. Selepas disimpan, anda boleh menambah harga, pembiayaan, spesifikasi dan gambar."
        actions={<Link href="/admin/motor" className="text-sm font-semibold underline">Kembali</Link>} />
      <Card>
        <ContentForm brands={brands} categories={categories}
          values={{ brand: "", model: "", slug: "", category: "", short_description: "", description: "", whatsapp_message: "", display_order: 0, is_active: false }} />
      </Card>
    </>
  )
}
