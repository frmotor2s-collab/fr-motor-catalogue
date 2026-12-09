import { Card, PageTitle } from "@/components/admin/ui"
import { requireOwner } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

import { NewUserForm, UserRow } from "./users-ui"

export const metadata = { title: "Pengguna Admin" }

export default async function UsersPage() {
  const me = await requireOwner()
  const { data } = await (await createClient()).from("profiles").select("id, email, full_name, role, is_active").order("created_at")
  return (
    <>
      <PageTitle title="Pengguna Admin" description="Hanya pengguna dalam senarai ini boleh log masuk ke dashboard. Pendaftaran awam dimatikan." />
      <div className="space-y-6">
        <Card>
          <ul className="divide-y divide-zinc-100">{(data ?? []).map((u) => <UserRow key={u.id} u={u} self={u.id === me.id} />)}</ul>
        </Card>
        <Card><h2 className="mb-4 font-bold">Tambah admin</h2><NewUserForm /></Card>
      </div>
    </>
  )
}
