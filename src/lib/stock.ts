/** Availability status of a model (not an inventory: no quantities). */
export const STOCK_STATUSES = ["ready_stock", "pre_order", "out_of_stock"] as const
export type StockStatus = (typeof STOCK_STATUSES)[number]

export const STOCK_LABELS: Record<StockStatus, string> = {
  ready_stock: "READY STOCK",
  pre_order: "PRE-ORDER",
  out_of_stock: "OUT OF STOCK",
}

/** Public stock info. Pre-order details are only ever set for PRE-ORDER. */
export type StockInfo = { status: StockStatus; preorderWait: string | null; note: string | null }

export function mapStock(m: { stock_status: StockStatus | null; preorder_wait: string | null; stock_note: string | null }): StockInfo | null {
  if (!m.stock_status) return null
  const pre = m.stock_status === "pre_order"
  return { status: m.stock_status, preorderWait: pre ? m.preorder_wait : null, note: pre ? m.stock_note : null }
}
