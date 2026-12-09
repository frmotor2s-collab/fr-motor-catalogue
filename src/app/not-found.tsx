import Link from "next/link"

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-6xl font-black text-brand">404</p>
      <h1 className="mt-4 text-2xl font-black">Halaman tidak dijumpai</h1>
      <Link href="/" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-zinc-900 px-6 font-semibold text-white">Ke laman utama</Link>
    </div>
  )
}
