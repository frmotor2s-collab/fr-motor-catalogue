import { LegalPage } from "@/components/public/legal-page"
import { getSettings } from "@/lib/data/public"

export const revalidate = 300
export const metadata = { title: "Dasar Privasi", alternates: { canonical: "/privasi" } }

export default async function PrivacyPage() {
  const { site } = await getSettings()
  return <LegalPage title="Dasar Privasi" content={site.privacy_content} updatedAt={site.updated_at} />
}
