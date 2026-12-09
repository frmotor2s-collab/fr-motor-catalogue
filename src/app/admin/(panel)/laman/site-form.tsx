"use client"

import { useActionState } from "react"

import { FormMessage, SubmitButton } from "@/components/admin/form-status"
import { TextAreaField, TextField } from "@/components/admin/ui"
import { initialActionState } from "@/lib/action-state"
import type { Database } from "@/types/database"

import { saveSiteSettings } from "./actions"

type S = Database["public"]["Tables"]["website_settings"]["Row"]

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="border-b border-zinc-200 pt-2 pb-1 text-sm font-bold text-zinc-500 uppercase">{children}</h3>
}

export function SiteForm({ v }: { v: S }) {
  const [state, action] = useActionState(saveSiteSettings, initialActionState)
  const e = state.fieldErrors ?? {}
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <H>Laman utama</H>
      <TextField label="Nama perniagaan *" name="business_name" defaultValue={v.business_name} error={e.business_name} maxLength={80} />
      <TextField label="Tajuk utama (hero) *" name="hero_headline" defaultValue={v.hero_headline} error={e.hero_headline} maxLength={160} />
      <TextAreaField label="Subtajuk (hero)" name="hero_subheadline" defaultValue={v.hero_subheadline} error={e.hero_subheadline} rows={2} maxLength={300} />
      <TextAreaField label="Penerangan SEO (Google & perkongsian)" name="seo_description" defaultValue={v.seo_description} error={e.seo_description} rows={2} maxLength={300} />
      <H>Maklumat perniagaan</H>
      <TextAreaField label="Tentang kami (halaman Hubungi)" name="about_text" defaultValue={v.about_text} error={e.about_text} rows={3} maxLength={2000} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="No. pendaftaran syarikat" name="company_registration" defaultValue={v.company_registration} error={e.company_registration} maxLength={80} />
        <TextField label="Emel" name="email" type="email" defaultValue={v.email} error={e.email} />
      </div>
      <TextAreaField label="Alamat" name="address" defaultValue={v.address} error={e.address} rows={2} maxLength={400} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextAreaField label="Waktu perniagaan" name="business_hours" defaultValue={v.business_hours} error={e.business_hours} rows={2} maxLength={300} />
        <TextField label="Pautan Google Maps" name="maps_url" defaultValue={v.maps_url} error={e.maps_url} placeholder="https://maps.app.goo.gl/…" />
      </div>
      <H>Media sosial</H>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Facebook" name="facebook_url" defaultValue={v.facebook_url} error={e.facebook_url} placeholder="https://facebook.com/…" />
        <TextField label="Instagram" name="instagram_url" defaultValue={v.instagram_url} error={e.instagram_url} placeholder="https://instagram.com/…" />
        <TextField label="TikTok" name="tiktok_url" defaultValue={v.tiktok_url} error={e.tiktok_url} placeholder="https://tiktok.com/@…" />
        <TextField label="YouTube" name="youtube_url" defaultValue={v.youtube_url} error={e.youtube_url} placeholder="https://youtube.com/…" />
      </div>
      <H>Footer & halaman undang-undang</H>
      <TextAreaField label="Teks footer" name="footer_text" defaultValue={v.footer_text} error={e.footer_text} rows={2} maxLength={500} />
      <TextAreaField label="Terma & Syarat" name="terms_content" defaultValue={v.terms_content} error={e.terms_content} rows={8} maxLength={20000} />
      <TextAreaField label="Dasar Privasi" name="privacy_content" defaultValue={v.privacy_content} error={e.privacy_content} rows={8} maxLength={20000}
        hint="Sila dapatkan nasihat undang-undang untuk kandungan sebenar (PDPA 2010)." />
      <SubmitButton>Simpan tetapan laman</SubmitButton>
    </form>
  )
}
