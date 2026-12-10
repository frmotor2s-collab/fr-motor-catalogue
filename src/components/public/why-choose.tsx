import { BadgePercent, Bike, Headset, Wallet } from "lucide-react"

import { WhatsAppIcon } from "./whatsapp-icon"

const ITEMS = [
  { Icon: Bike, title: "Pelbagai pilihan motosikal", text: "Pelbagai jenama dan model untuk kegunaan harian, kerja atau hobi." },
  { Icon: BadgePercent, title: "Bantuan permohonan pembiayaan", text: "Kami bantu anda menyediakan dan menghantar permohonan pembiayaan." },
  { Icon: Wallet, title: "Pilihan deposit fleksibel", text: "Pilih deposit dan tempoh yang sesuai dengan bajet bulanan anda." },
  { Icon: Headset, title: "Sokongan pelanggan", text: "Pasukan kami sedia membantu sebelum dan selepas pembelian." },
  { Icon: WhatsAppIcon, title: "Konsultasi terus melalui WhatsApp", text: "Tanya apa sahaja terus kepada kami — cepat dan mudah." },
]

export function WhyChoose({ businessName }: { businessName: string }) {
  return (
    <section className="bg-zinc-50 py-14 sm:py-20" aria-labelledby="why-title">
      <div className="mx-auto max-w-6xl px-4">
        <h2 id="why-title" className="text-2xl font-black text-ink sm:text-3xl">Kenapa pilih {businessName}?</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {ITEMS.map(({ Icon, title, text }) => (
            <li key={title} className="rounded-2xl border border-zinc-200 bg-white p-5">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-ink text-white">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 font-bold text-ink">{title}</h3>
              <p className="mt-1 text-sm text-zinc-600">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
