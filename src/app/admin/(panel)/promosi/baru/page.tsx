import { Card, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

import { motorcycleOptions } from "../data"
import { PromotionForm } from "../promotion-form"

export const metadata = { title: "Cipta promosi" }

export default async function NewPromotionPage() {
  await requireAdmin()
  const motorcycles = await motorcycleOptions(await createClient())
  return (
    <>
      <PageTitle title="Cipta promosi" />
      <Card>
        <PromotionForm motorcycles={motorcycles}
          values={{ title: "", description: "", badge_label: "PROMOSI", starts_on: null, ends_on: null, is_active: true, display_order: 0, motorcycle_ids: [] }} />
      </Card>
    </>
  )
}
