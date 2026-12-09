import type { Metadata } from "next"

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Admin FR MOTOR" },
  robots: { index: false, follow: false },
}

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-zinc-50">{children}</div>
}
