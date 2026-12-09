import type { Metadata } from "next"
import Link from "next/link"
import { BadgeCheck, Building2, Info, ShieldCheck, Wallet } from "lucide-react"

import { WhatsAppLink } from "@/components/public/whatsapp-link"
import { getSettings } from "@/lib/data/public"
import { buildWhatsAppUrl, isWhatsAppConfigured } from "@/lib/whatsapp"

export const revalidate = 300
export const metadata: Metadata = {
  title: "Info Permohonan",
  description: "Syarat asas permohonan pembiayaan motosikal di FR MOTOR.",
  alternates: { canonical: "/info-permohonan" },
}

const REQUIREMENTS = [
  { Icon: Building2, text: "Wajib bekerja dengan syarikat yang berdaftar." },
  { Icon: ShieldCheck, text: "Nama tidak disenarai hitam (Blacklist)." },
  { Icon: Wallet, text: "Untuk pembiayaan penuh, pemohon perlu mempunyai bukti pendapatan melalui transaksi bank atau caruman KWSP." },
]

export default async function ApplicationInfoPage() {
  const { whatsapp } = await getSettings()
  const waOk = isWhatsAppConfigured(whatsapp)
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <h1 className="text-3xl font-black text-ink sm:text-4xl">Info Permohonan</h1>
      <p className="mt-3 text-zinc-600">Semak syarat asas sebelum membuat permohonan pembiayaan.</p>

      <section aria-labelledby="syarat" className="mt-8 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 id="syarat" className="flex items-center gap-2 text-lg font-bold text-ink">
          <BadgeCheck className="size-5 text-brand" aria-hidden /> Syarat Asas Permohonan
        </h2>
        <ol className="mt-5 space-y-4">
          {REQUIREMENTS.map(({ Icon, text }, i) => (
            <li key={i} className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-ink">
                <Icon className="size-5" aria-hidden />
              </span>
              <p className="pt-2 leading-relaxed text-zinc-800">
                <span className="sr-only">{i + 1}. </span>{text}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <div role="note" className="mt-6 flex gap-3 rounded-2xl bg-zinc-100 p-4 text-sm leading-relaxed text-zinc-700">
        <Info className="mt-0.5 size-5 shrink-0 text-zinc-500" aria-hidden />
        <p><span className="font-semibold text-ink">Nota:</span> Kelulusan tertakluk kepada penilaian dan syarat pihak pembiayaan.</p>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/katalog" className="inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-6 font-semibold text-white hover:bg-zinc-800">
          Lihat Katalog
        </Link>
        {waOk && (
          <WhatsAppLink href={buildWhatsAppUrl(whatsapp, whatsapp.default_message)} source="contact" size="lg">
            {whatsapp.cta_label}
          </WhatsAppLink>
        )}
      </div>
    </div>
  )
}
