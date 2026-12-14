import Link from "next/link"
import { Check, Phone, RotateCcw, Undo2 } from "lucide-react"

import { Badge, Button, Card, EmptyState, PageTitle } from "@/components/admin/ui"
import { WhatsAppIcon } from "@/components/public/whatsapp-icon"
import { requireAdmin } from "@/lib/auth"
import { daysLeftText, formatPhoneMY, groupItems, reminderMessage } from "@/lib/customers"
import { loadDue, reminderSettings, type DueVehicle } from "@/lib/server/reminders"
import { createClient } from "@/lib/supabase/server"
import { formatDateMY } from "@/lib/utils"
import { buildWhatsAppUrl } from "@/lib/whatsapp"

import { markReminded, renewOneYear, unmarkReminded } from "../pelanggan/actions"

export const metadata = { title: "Peringatan" }

function ItemBadge({ i }: { i: ReturnType<typeof groupItems>[number] }) {
  const tone = i.daysLeft < 0 ? "red" : i.daysLeft <= 7 ? "amber" : "blue"
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-sm">
      <span className="font-semibold">{i.label}:</span> {formatDateMY(i.expiry)} <Badge tone={tone}>{daysLeftText(i.daysLeft)}</Badge>
    </span>
  )
}

function Row({ v, template, done }: { v: DueVehicle; template: string; done?: boolean }) {
  const items = done ? v.items : v.items.filter((i) => !i.reminded)
  const waUrl = v.whatsapp_consent ? buildWhatsAppUrl({ country_code: "60", phone_number: v.phone.slice(2) }, reminderMessage(template, v, items)) : null
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="reminder-row" data-plate={v.plate_no}>
      <div className="min-w-0">
        <p className="font-bold"><Link href={`/admin/pelanggan/${v.id}`} className="hover:underline">{v.plate_no}</Link> · {v.customer_name}</p>
        <p className="text-xs text-zinc-500">{formatPhoneMY(v.phone)}{!v.whatsapp_consent && " · tiada persetujuan WhatsApp"}</p>
        <div className="mt-1.5 flex flex-col gap-1">{groupItems(items).map((i) => <ItemBadge key={i.expiry} i={i} />)}</div>
        {done && v.last_reminded_at && <p className="mt-1 text-xs text-green-700">Diingatkan {formatDateMY(v.last_reminded_at.slice(0, 10))}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {!done && (waUrl ? (
          <a href={waUrl} target="_blank" rel="noopener noreferrer" data-testid="reminder-wa"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-wa px-3 text-sm font-semibold text-white hover:bg-wa-dark">
            <WhatsAppIcon /> WhatsApp
          </a>
        ) : (
          <a href={`tel:+${v.phone}`} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-zinc-300 px-3 text-sm font-semibold hover:bg-zinc-50">
            <Phone className="size-4" aria-hidden /> Telefon
          </a>
        ))}
        {!done ? (
          <form action={markReminded.bind(null, v.id)}>
            <Button type="submit" variant="secondary" size="sm" className="min-h-10"><Check className="size-4" aria-hidden /> Sudah dimaklumkan</Button>
          </form>
        ) : (
          <form action={unmarkReminded.bind(null, v.id)}>
            <Button type="submit" variant="ghost" size="sm" className="min-h-10"><Undo2 className="size-4" aria-hidden /> Batal tanda</Button>
          </form>
        )}
        <form action={renewOneYear.bind(null, v.id)}>
          <Button type="submit" variant="ghost" size="sm" className="min-h-10" title="Tarikh tamat yang disenaraikan dianjak 1 tahun">
            <RotateCcw className="size-4" aria-hidden /> Sudah renew (+1 tahun)
          </Button>
        </form>
      </div>
    </li>
  )
}

export default async function RemindersPage() {
  await requireAdmin()
  const db = await createClient()
  const { days, template } = await reminderSettings(db)
  const due = await loadDue(db, days)
  const pending = due.filter((v) => v.pending)
  const waiting = due.filter((v) => !v.pending)

  return (
    <>
      <PageTitle title="Peringatan insurans & roadtax"
        description={`Kenderaan yang insurans atau roadtax tamat dalam ${days} hari (atau sudah tamat). Tekan WhatsApp untuk buka mesej siap ditulis, hantar, kemudian tekan “Sudah dimaklumkan”.`} />
      <h2 className="mb-2 text-sm font-bold tracking-wide text-zinc-500 uppercase">Perlu dihubungi ({pending.length})</h2>
      {pending.length === 0 ? <EmptyState title="Tiada peringatan baharu">Semua pelanggan yang hampir tamat tempoh sudah dimaklumkan.</EmptyState> : (
        <Card className="p-0"><ul className="divide-y divide-zinc-100" data-testid="reminders-pending">{pending.map((v) => <Row key={v.id} v={v} template={template} />)}</ul></Card>
      )}
      {waiting.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 text-sm font-bold tracking-wide text-zinc-500 uppercase">Sudah dimaklumkan, menunggu renew ({waiting.length})</h2>
          <Card className="p-0"><ul className="divide-y divide-zinc-100" data-testid="reminders-done">{waiting.map((v) => <Row key={v.id} v={v} template={template} done />)}</ul></Card>
        </>
      )}
      <p className="mt-6 text-xs text-zinc-500">
        Tempoh peringatan dan templat mesej boleh ditukar oleh Owner di halaman <Link href="/admin/whatsapp" className="underline">WhatsApp</Link>.
        Mesej tidak mengandungi alamat atau harga.
      </p>
    </>
  )
}
