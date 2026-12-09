import type { MetadataRoute } from "next"

import { getSiteUrl } from "@/lib/env"
import { createPublicClient } from "@/lib/supabase/public"

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl()
  const { data } = await createPublicClient().from("motorcycles").select("slug, updated_at").eq("is_active", true)
  const pages = ["", "/katalog", "/promosi", "/info-permohonan", "/hubungi"].map((p) => ({
    url: `${base}${p}`,
    changeFrequency: "daily" as const,
    priority: p === "" ? 1 : 0.8,
  }))
  return [
    ...pages,
    ...(data ?? []).map((m) => ({ url: `${base}/motor/${m.slug}`, lastModified: m.updated_at, changeFrequency: "weekly" as const, priority: 0.7 })),
  ]
}
