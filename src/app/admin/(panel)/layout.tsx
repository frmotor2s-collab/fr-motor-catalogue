import { AdminSidebar } from "@/components/admin/sidebar"
import { requireAdmin } from "@/lib/auth"

export const dynamic = "force-dynamic"

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin()
  return (
    <>
      <AdminSidebar name={admin.full_name || admin.email} role={admin.role} />
      <div className="lg:pl-64">
        <main id="kandungan" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </>
  )
}
