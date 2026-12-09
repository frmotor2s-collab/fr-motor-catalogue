"use client"

import { useActionState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { CheckboxField, TextAreaField, TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"

import { saveMotorcycleContent } from "./actions"

export type ContentValues = {
  id?: string
  brand: string
  model: string
  slug: string
  category: string
  short_description: string
  description: string
  whatsapp_message: string
  display_order: number
  is_active: boolean
}

export function ContentForm({ values, categories, brands }: { values: ContentValues; categories: string[]; brands: string[] }) {
  const [state, action] = useActionState(saveMotorcycleContent, initialActionState)
  const e = state.fieldErrors ?? {}
  return (
    <form action={action} className="space-y-4">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Jenama *" name="brand" defaultValue={values.brand} error={e.brand} required maxLength={60} list="brand-options" />
        <TextField label="Model *" name="model" defaultValue={values.model} error={e.model} required maxLength={120} />
        <TextField label="Slug URL" name="slug" defaultValue={values.slug} error={e.slug} maxLength={120}
          hint="Contoh: honda-rs-x → /motor/honda-rs-x. Kosongkan untuk dijana automatik." />
        <TextField label="Kategori" name="category" defaultValue={values.category} error={e.category} maxLength={60} list="category-options"
          hint="Contoh: Kapcai, Skuter, Sport" />
      </div>
      <datalist id="brand-options">{brands.map((b) => <option key={b} value={b} />)}</datalist>
      <datalist id="category-options">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      <TextAreaField label="Penerangan ringkas (kad katalog)" name="short_description" defaultValue={values.short_description} error={e.short_description} rows={2} maxLength={300} />
      <TextAreaField label="Penerangan penuh" name="description" defaultValue={values.description} error={e.description} rows={6} maxLength={5000} />
      <TextAreaField label="Mesej WhatsApp khas (pilihan)" name="whatsapp_message" defaultValue={values.whatsapp_message} error={e.whatsapp_message} rows={4} maxLength={1000}
        hint="Kosongkan untuk guna mesej lalai. Ruang isian: {motor} {deposit} {tempoh} {ansuran}. JANGAN masukkan harga jualan." />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Susunan paparan" name="display_order" type="number" defaultValue={values.display_order} error={e.display_order} hint="Nombor kecil dipaparkan dahulu." />
        <div className="pt-6"><CheckboxField label="Aktif (dipaparkan di laman awam)" name="is_active" defaultChecked={values.is_active} /></div>
      </div>
      <SubmitButton>{values.id ? "Simpan maklumat" : "Cipta motosikal"}</SubmitButton>
    </form>
  )
}
