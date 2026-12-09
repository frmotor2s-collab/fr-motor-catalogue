"use client"

import { TextAreaField, TextField } from "@/components/admin/ui"
import { STOCK_LABELS, STOCK_STATUSES, type StockStatus } from "@/lib/stock"

export type StockValue = { stock_status: StockStatus | ""; preorder_wait: string; stock_note: string }

const TONE: Record<StockStatus, string> = {
  ready_stock: "has-[:checked]:border-green-700 has-[:checked]:bg-green-50 has-[:checked]:text-green-800",
  pre_order: "has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50 has-[:checked]:text-amber-800",
  out_of_stock: "has-[:checked]:border-zinc-700 has-[:checked]:bg-zinc-100 has-[:checked]:text-zinc-800",
}

/** Status stok + (PRE-ORDER only) waiting time and note. Field names also work in FormData forms. */
export function StockFields({ value, onChange, errors = {} }: {
  value: StockValue
  onChange: (v: StockValue) => void
  errors?: Record<string, string>
}) {
  const set = (patch: Partial<StockValue>) => onChange({ ...value, ...patch })
  return (
    <div className="space-y-3">
      <fieldset data-invalid={errors.stock_status ? "true" : undefined} tabIndex={-1}>
        <legend className="text-sm font-semibold">Status stok *</legend>
        {errors.stock_status && <p className="text-xs text-red-600" role="alert">{errors.stock_status}</p>}
        <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {STOCK_STATUSES.map((s) => (
            <label key={s} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-zinc-300 px-3 text-sm font-bold ${TONE[s]}`}>
              <input type="radio" name="stock_status" value={s} checked={value.stock_status === s}
                onChange={() => set({ stock_status: s })} className="size-4 accent-zinc-900" />
              {STOCK_LABELS[s]}
            </label>
          ))}
        </div>
      </fieldset>
      {value.stock_status === "pre_order" && (
        <div className="grid gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-3 sm:grid-cols-2">
          <TextField label="Anggaran tempoh menunggu *" name="preorder_wait" value={value.preorder_wait}
            onChange={(e) => set({ preorder_wait: e.target.value })} error={errors.preorder_wait} maxLength={60} placeholder="cth: 2–4 minggu" />
          <TextAreaField label="Catatan pre-order (pilihan)" name="stock_note" value={value.stock_note}
            onChange={(e) => set({ stock_note: e.target.value })} error={errors.stock_note} maxLength={300} rows={2}
            placeholder="cth: Warna merah sahaja. Deposit RM500 untuk tempahan." />
        </div>
      )}
    </div>
  )
}
