"use client"

import { useActionState, useState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { CheckboxField, TextAreaField, TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"
import type { StockStatus } from "@/lib/stock"

import { createMotorcycle } from "./actions"
import { StockFields } from "./stock-fields"

/** Step 1 of a NEW motorcycle. Everything else is then edited on one page with "SIMPAN SEMUA". */
export function NewMotorcycleForm({ categories, brands }: { categories: string[]; brands: string[] }) {
  const [state, action] = useActionState(createMotorcycle, initialActionState)
  const [stock, setStock] = useState<{ stock_status: StockStatus | ""; preorder_wait: string; stock_note: string }>({
    stock_status: "ready_stock", preorder_wait: "", stock_note: "",
  })
  const e = state.fieldErrors ?? {}
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Jenama *" name="brand" error={e.brand} required maxLength={60} list="brand-options" />
        <TextField label="Model *" name="model" error={e.model} required maxLength={120} />
        <TextField label="Slug URL" name="slug" error={e.slug} maxLength={120}
          hint="Contoh: honda-rs-x → /motor/honda-rs-x. Kosongkan untuk dijana automatik." />
        <TextField label="Kategori" name="category" error={e.category} maxLength={60} list="category-options"
          hint="Contoh: Kapcai, Skuter, Sport" />
      </div>
      <datalist id="brand-options">{brands.map((b) => <option key={b} value={b} />)}</datalist>
      <datalist id="category-options">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      <TextAreaField label="Penerangan ringkas (kad katalog)" name="short_description" error={e.short_description} rows={2} maxLength={300} />
      <TextAreaField label="Penerangan penuh" name="description" error={e.description} rows={5} maxLength={5000} />
      <input type="hidden" name="whatsapp_message" value="" />
      <StockFields value={stock} onChange={setStock} errors={e} />
      <CheckboxField label="Aktif (dipaparkan di laman awam)" name="is_active" hint="Model baharu diletakkan di hujung Susunan Katalog." />
      <SubmitButton>Cipta motosikal</SubmitButton>
    </form>
  )
}
