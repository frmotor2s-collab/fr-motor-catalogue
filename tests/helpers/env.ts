import { readFileSync } from "node:fs"
import path from "node:path"

/** Loads .env.local (local Supabase test stack) into process.env for tests. */
export function loadEnv() {
  try {
    const text = readFileSync(path.resolve(import.meta.dirname, "../../.env.local"), "utf8")
    for (const line of text.split("\n")) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2]
    }
  } catch {
    // CI may provide env vars directly
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
  if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) {
    throw new Error("Refusing to run: tests create and delete data, so they only run against a LOCAL Supabase.")
  }
}
