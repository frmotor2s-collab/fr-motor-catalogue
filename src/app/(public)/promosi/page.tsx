import type { Metadata } from "next"

import { PromotionCard } from "@/components/public/promotion-card"
import { getLivePromotions } from "@/lib/data/public"

export const revalidate = 300

export const metadata: Metadata = {
  title: "Promosi",
  description: "Promosi motosikal terkini di FR MOTOR.",
  alternates: { canonical: "/promosi" },
}

export default async function PromotionsPage() {
  const promotions = await getLivePromotions()
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <h1 className="text-3xl font-black text-ink sm:text-4xl">Promosi Terkini</h1>
      {promotions.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-zinc-500">
          Tiada promosi aktif buat masa ini. Ikuti kami untuk promosi akan datang.
        </p>
      ) : (
        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {promotions.map((p) => <PromotionCard key={p.id} promo={p} />)}
        </div>
      )}
    </div>
  )
}
