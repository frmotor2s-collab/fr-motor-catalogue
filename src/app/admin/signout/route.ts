import { NextResponse, type NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"

// POST only (a GET link could be triggered cross-site).
export async function POST(request: NextRequest) {
  const supabase = await createClient()
  await supabase.auth.signOut()
  return NextResponse.redirect(new URL("/admin/login?error=signed_out", request.url), { status: 303 })
}
