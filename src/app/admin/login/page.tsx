import type { Metadata } from "next"

import { LoginForm } from "./login-form"

export const metadata: Metadata = { title: "Log masuk" }

const NOTICES: Record<string, string> = {
  no_access: "Sesi tamat atau akaun tiada akses admin. Sila log masuk.",
  signed_out: "Anda telah log keluar.",
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <p className="text-2xl font-black">FR <span className="text-brand">MOTOR</span></p>
        <h1 className="mt-1 mb-6 text-sm font-medium text-zinc-500">Log masuk admin</h1>
        <LoginForm notice={error ? NOTICES[error] : undefined} />
      </div>
    </div>
  )
}
