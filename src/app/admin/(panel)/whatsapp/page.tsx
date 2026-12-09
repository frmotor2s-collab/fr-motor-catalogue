import { Card, PageTitle } from "@/components/admin/ui"
import { requireOwner } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

import { WhatsAppForm } from "./whatsapp-form"

export const metadata = { title: "WhatsApp" }

export default async function WhatsAppPage() {
  await requireOwner()
  const { data } = await (await createClient()).from("whatsapp_settings").select("*").single()
  return (
    <>
      <PageTitle title="Tetapan WhatsApp" description="Butang klik-untuk-chat (wa.me). Tidak memerlukan langganan WhatsApp API." />
      <Card><WhatsAppForm values={data!} /></Card>
    </>
  )
}
