// Creates the FIRST Owner account (run once after deploying the database).
// Usage:  npm run create-admin -- owner@example.com "Full Name"
// Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from .env.local.
// The password is asked interactively (never pass it on the command line).
import { createInterface } from "node:readline/promises"
import { stdin, stdout } from "node:process"

import { createClient } from "@supabase/supabase-js"

const [email, fullName = ""] = process.argv.slice(2)
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
if (!email || !url || !key) {
  console.error('Usage: npm run create-admin -- owner@example.com "Full Name"  (needs .env.local)')
  process.exit(1)
}

const rl = createInterface({ input: stdin, output: stdout })
const password = process.env.ADMIN_PASSWORD ?? (await rl.question("Password (min 10 chars, letters + digits): "))
rl.close()
if (password.length < 10 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
  console.error("Password too weak.")
  process.exit(1)
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } })
if (error) {
  console.error("Could not create user:", error.message)
  process.exit(1)
}
const { error: pErr } = await db.from("profiles").insert({ id: data.user.id, email, full_name: fullName, role: "owner" })
if (pErr) {
  await db.auth.admin.deleteUser(data.user.id)
  console.error("Could not create profile:", pErr.message)
  process.exit(1)
}
console.log(`Owner account created for ${email}. Sign in at /admin/login`)
