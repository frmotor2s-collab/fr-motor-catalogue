import Link from "next/link"
import { notFound } from "next/navigation"
import { z } from "zod"

import { Card, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { vehicleExpiry } from "@/lib/customers"
import { createClient } from "@/lib/supabase/server"
import { formatDateMY } from "@/lib/utils"

import { CustomerForm } from "../customer-form"
import { DeleteCustomer } from "../delete-customer"

export const metadata = { title: "Rekod Pelanggan" }

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const admin = await requireAdmin()
  const { id } = await params
  const sp = await searchParams
  if (!z.uuid().safeParse(id).success) notFound()
  const db = await createClient()
  const { data: c } = await db.from("customer_vehicles").select("*").eq("id", id).maybeSingle()
  if (!c) notFound()

  return (
    <>
      <PageTitle title={`${c.plate_no} · ${c.customer_name}`}
        description={c.last_reminded_at ? `Peringatan terakhir dihantar: ${formatDateMY(c.last_reminded_at.slice(0, 10))}` : "Belum pernah dihantar peringatan."} />
      {sp.created && <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Pelanggan ditambah.</p>}
      <Card>
        <CustomerForm initial={{
          id: c.id, customer_name: c.customer_name, phone: c.phone, ic_no: c.ic_no ?? "", plate_no: c.plate_no, address: c.address,
          expiry_date: vehicleExpiry(c) ?? "",
          expiry_note: c.insurance_expiry && c.roadtax_expiry && c.insurance_expiry !== c.roadtax_expiry
            ? `Rekod lama: insurans ${formatDateMY(c.insurance_expiry)}, roadtax ${formatDateMY(c.roadtax_expiry)}. Tarikh paling awal dipaparkan; simpan akan menyatukan kedua-duanya.`
            : undefined, whatsapp_consent: c.whatsapp_consent, notes: c.notes,
        }} />
      </Card>
      {admin.role === "owner" && (
        <Card className="mt-6 border-red-200">
          <h2 className="font-bold text-red-700">Zon bahaya</h2>
          <p className="mt-1 mb-3 text-sm text-zinc-600">Padam rekod ini secara kekal (contohnya atas permintaan pelanggan). Hanya Owner boleh memadam.</p>
          <DeleteCustomer id={c.id} plate={c.plate_no} />
        </Card>
      )}
      <p className="mt-4 text-sm"><Link href="/admin/pelanggan" className="font-medium text-zinc-600 hover:underline">← Kembali ke senarai</Link></p>
    </>
  )
}
