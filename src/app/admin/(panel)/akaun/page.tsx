import { Card, PageTitle } from "@/components/admin/ui"
import { requireAdmin } from "@/lib/auth"

import { NameForm, PasswordForm } from "./account-forms"

export const metadata = { title: "Akaun Saya" }

export default async function AccountPage() {
  const me = await requireAdmin()
  return (
    <>
      <PageTitle title="Akaun Saya" description={`${me.email} · ${me.role === "owner" ? "Owner" : "Staff"}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><NameForm name={me.full_name} /></Card>
        <Card><PasswordForm /></Card>
      </div>
    </>
  )
}
