// Central place to read environment variables with a clear error message.

export function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set. Copy .env.example to .env.local.")
  return url
}

export function getSupabasePublishableKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!key) throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set. Copy .env.example to .env.local.")
  return key
}

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "")
}

/** Public URL of an object in the motorcycle-images bucket ("" → null). */
export function storagePublicUrl(path: string | null | undefined): string | null {
  if (!path) return null
  const encoded = path.split("/").map(encodeURIComponent).join("/")
  return `${getSupabaseUrl()}/storage/v1/object/public/motorcycle-images/${encoded}`
}
