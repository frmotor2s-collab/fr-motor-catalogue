import type { NextRequest } from "next/server"

import { updateAdminSession } from "@/lib/supabase/proxy"

export async function proxy(request: NextRequest) {
  return updateAdminSession(request)
}

export const config = {
  // Public pages never touch auth cookies (fast, cacheable).
  matcher: ["/admin", "/admin/:path*"],
}
