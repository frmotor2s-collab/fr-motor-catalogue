import Link from "next/link"

export default function MotorNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-black text-ink">Motosikal tidak dijumpai</h1>
      <p className="mt-2 text-zinc-600">Model ini mungkin sudah tiada dalam katalog.</p>
      <Link href="/katalog" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-semibold text-white">Lihat katalog</Link>
    </div>
  )
}
