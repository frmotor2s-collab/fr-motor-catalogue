import { LegalPage } from "@/components/public/legal-page"
import { getSettings } from "@/lib/data/public"

export const revalidate = 300
export const metadata = { title: "Terma & Syarat", alternates: { canonical: "/terma" } }

export default async function TermsPage() {
  const { site } = await getSettings()
  return <LegalPage title="Terma & Syarat" content={site.terms_content} updatedAt={site.updated_at} />
}
