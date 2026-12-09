import { Clock } from "lucide-react"

import { STOCK_LABELS, type StockInfo } from "@/lib/stock"
import { cn } from "@/lib/utils"

const TONES = {
  ready_stock: "bg-green-600 text-white",
  pre_order: "bg-amber-400 text-ink",
  out_of_stock: "bg-zinc-700 text-white",
} as const

/** Small, readable availability label (READY STOCK / PRE-ORDER / OUT OF STOCK). */
export function StockBadge({ stock, className }: { stock: StockInfo | null; className?: string }) {
  if (!stock) return null
  return (
    <span data-testid="stock-badge"
      className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] leading-5 font-bold tracking-wide whitespace-nowrap shadow-sm", TONES[stock.status], className)}>
      {STOCK_LABELS[stock.status]}
    </span>
  )
}

/** Detail page: pre-order waiting time and note (only ever shown for PRE-ORDER). */
export function PreorderInfo({ stock }: { stock: StockInfo | null }) {
  if (stock?.status !== "pre_order" || (!stock.preorderWait && !stock.note)) return null
  return (
    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm" data-testid="preorder-info">
      {stock.preorderWait && (
        <p className="flex items-center gap-2 font-semibold text-amber-900">
          <Clock className="size-4 shrink-0" aria-hidden /> Anggaran tempoh menunggu: {stock.preorderWait}
        </p>
      )}
      {stock.note && <p className="mt-1 whitespace-pre-line text-amber-900/80">{stock.note}</p>}
    </div>
  )
}

export const SCHEMA_AVAILABILITY = {
  ready_stock: "https://schema.org/InStock",
  pre_order: "https://schema.org/PreOrder",
  out_of_stock: "https://schema.org/OutOfStock",
} as const
