# Deployment (Supabase + Vercel)

Everything below uses free tiers. Steps marked **(you)** need your accounts and can't be
automated from this repository.

## 1. Environment variables

| Name | Secret? | Where to get it | Used for |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | no | Supabase → Project Settings → API | all clients |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | no (RLS protects data) | Supabase → API Keys → *publishable* | public pages, admin session |
| `SUPABASE_SECRET_KEY` | **YES** | Supabase → API Keys → *secret* | calculator (reads prices), rate limiting, click events, creating users |
| `NEXT_PUBLIC_SITE_URL` | no | your domain, no trailing slash | sitemap, canonical URLs, JSON-LD |
| `RATE_LIMIT_SALT` | **YES** | `openssl rand -base64 32` | hashing visitor IPs (raw IPs are never stored) |

Never give a secret a `NEXT_PUBLIC_` prefix: that would ship it to every browser. The app reads
the secret key only in `src/lib/supabase/service.ts`, which is marked `server-only`.

## 2. Supabase production project (you)

1. Create a new project at supabase.com. Choose the **Singapore** region (closest to Malaysia).
2. Link the project and push the migrations from this repository:
   ```bash
   supabase login
   ```
   ```bash
   supabase link --project-ref <your-project-ref>
   ```
   ```bash
   supabase db push
   ```
   This applies every file in `supabase/migrations/` in order: tables, RLS, grants, functions,
   triggers and the `motorcycle-images` storage bucket. Don't edit tables by hand in the dashboard.
   Schema changes go in a new migration file.
3. **Authentication → Sign In / Providers → Email:**
   - Turn **off** "Allow new users to sign up". Admins are created only by an Owner or by
     `create-admin`.
   - Set the minimum password length to 10 and require letters and digits.
   - Optional: turn off "Confirm email", since admins are created already confirmed.
4. **Authentication → URL Configuration:** set the Site URL to your domain.
5. Check that **Storage** has a public bucket `motorcycle-images` with a 5 MB limit
   (the migration creates it).

## 3. Vercel (you)

1. Import the GitHub repository `frmotor2s-collab/fr-motor-catalogue` in Vercel.
   The framework (Next.js) is detected automatically.
2. Add the five environment variables from section 1 for **Production** (and Preview if you use
   preview deployments with a separate Supabase project).
3. Deploy, then add your domain under Project → Domains.
4. Vercel sets `x-real-ip` itself, so rate limits count real visitor IPs.
   If you deploy somewhere other than Vercel, make sure the proxy overwrites `x-real-ip`.
   Otherwise visitors could spoof it.

## 4. First admin (you)

On your computer, with `.env.local` pointing at the **production** URL and secret key:

```bash
npm run create-admin -- owner@yourdomain.com "Nama Pemilik"
```

The script asks for the password. Afterwards, delete the production secret from `.env.local`.
Add more admins from `/admin/pengguna`. Choose **Staff** for anyone who must not see prices or rates.

## 5. Go-live checklist

- [ ] `/admin` redirects to `/admin/login`; signing in works.
- [ ] Laman → business name, address, hours, logo and hero image are set.
- [ ] WhatsApp → number is set; the preview message looks right.
- [ ] Pembiayaan → at least one plan with your **real** rate, durations and rounding.
- [ ] Motosikal → each motorcycle has a price, a plan, a deposit range and an image, and is set to **Aktif**.
- [ ] Open a motorcycle page and change the deposit and tenure. Check the instalment against your
      own calculation.
- [ ] View the page source (Ctrl+U) and search for a selling price. It must not appear.
- [ ] Terma & Privasi pages: review the wording with your business or legal adviser.
- [ ] Submit `https://<domain>/sitemap.xml` in Google Search Console.

## 6. Updating

Push to `main` and Vercel redeploys. New database migrations are applied with `supabase db push`
**before** you deploy code that depends on them. Public pages refresh within 5 minutes, or
immediately after any admin change.

## Backups

Supabase free projects have no point-in-time recovery. Use **Import Excel → Eksport katalog**
regularly to download the catalogue with prices, and/or `supabase db dump` on a schedule.
