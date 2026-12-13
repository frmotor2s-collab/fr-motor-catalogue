import Link from "next/link"

import { Card, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"

import { CustomerForm, EMPTY_CUSTOMER } from "../customer-form"

export const metadata = { title: "Tambah Pelanggan" }

export default async function NewCustomerPage() {
  await requireAdmin()
  return (
    <>
      <PageTitle title="Tambah pelanggan" description="Rekod untuk rujukan dan peringatan insurans/roadtax. Data peribadi: hanya admin boleh melihatnya." />
      <Card><CustomerForm initial={EMPTY_CUSTOMER} /></Card>
      <p className="mt-4 text-sm"><Link href="/admin/pelanggan" className="font-medium text-zinc-600 hover:underline">← Kembali ke senarai</Link></p>
    </>
  )
}
