# Test Report — FR MOTOR

**Date:** 2026-12-14
**Branch:** `claude/gift-sort-copy`
**Environment:** local Supabase stack (Docker) + `next build && next start` + headless Chromium

## Summary

| Check | Result |
|---|---|
| `npm run lint` | ✅ 0 errors, 0 warnings |
| `npm run typecheck` | ✅ |
| `npm run build` | ✅ all routes compile; public pages use ISR (5 min) |
| `npm audit` | ✅ 0 vulnerabilities |
| Unit tests (`npm test`) | ✅ 85 / 85 |
| Database integration (`npm run test:db`) | ✅ 50 / 50 |
| Browser e2e (`npm run test:e2e`) | ✅ 59 / 59 |

**Failed tests: none.**

## Bugs found by the tests and fixed

1. **Rollback refused imports that had error rows.** Staging stored a preview action on error rows,
   and `rollback_import` checked them. Fixed in migration `20261209000005`, with a regression test.
2. **Quote API body limit relied only on the `Content-Length` header.** It now also checks the
   actual body.
3. **Small tap targets.** The range slider (8px tall) and two "see all" links were too small to tap
   reliably. They now have a 44px touch area.
4. **No `<main>` landmark in admin pages.** Added, for screen readers.
5. The footer showed an empty "Maklumat" heading when no contact details were set. It is now hidden.

## Coverage against the requested test list

### Public
| Requirement | Test |
|---|---|
| Homepage (hero, CTAs, promotions, cards) | e2e `home shows hero…` |
| Catalogue, search, filters (brand, promo) | e2e `catalogue search and filters` |
| Phone grid views 1 / 2 / 4 at 360, 390 and 430 px (columns, no sideways scroll, nothing cut off, 2 × 2 fits a screen, WhatsApp button ≥ 44 px) | e2e `catalogue-mobile` |
| Grid view saved per browser (localStorage), applied before paint (layout shift < 0.05, no hydration error), other visitors keep the default | e2e `catalogue-mobile` |
| Sticky search: on screen after scrolling, instant results without reload, clear button, no-results message, works in every view, filters, shareable URL, admin order kept | e2e `catalogue-mobile`, unit `catalogue-filter` (8) |
| Swipe gambar pada kad katalog (grid 1/2/4) dan galeri halaman motor: 1/N, berhenti di gambar pertama/terakhir, tidak tukar model, leretan pendek diabaikan, leretan menegak = scroll, tap masih buka model | e2e `swipe` (sentuhan sebenar Chromium melalui CDP), unit `swipe` |
| Swipe model di luar gambar: kiri = seterusnya, kanan = sebelumnya, ikut susunan admin atau hasil carian, berhenti di model pertama/terakhir, butang ‹ ›; diabaikan pada slider deposit, ketika menaip, ketika menu dibuka, dan dengan tetikus | e2e `swipe` (telefon 360/390/430, tablet 768, desktop 1280) |
| Tablet (768 px: 2 columns, menu button) and desktop (1280 px: 3 columns, inline filters), no phone switcher | e2e `catalogue-mobile` |
| Motorcycle detail (gallery, specs, promo) | e2e `detail page…` |
| Calculator updates on deposit input, slider and duration; matches engine | e2e `detail page…` |
| Auto-fit gambar (latar kosong → 4:3, objek tidak dipotong, latar pemandangan tidak diubah) | unit `image-fit` (8), e2e admin (muat naik 1:1 → 4:3; auto-fit dimatikan → kekal 1:1) |
| Calculator accuracy (flat rate, factor, fees, rounding, validation) | unit `finance-engine` (18) |
| WhatsApp link: correct number, URL-encoded message, no price | e2e `detail page…`, `updates the WhatsApp number` |
| Inactive / unknown motorcycle → 404 | e2e |

### Security
| Requirement | Test |
|---|---|
| Price absent from page source | e2e: every public page plus the Staff edit page |
| Price absent from network responses (HTML, JS, RSC, API) | e2e: all responses recorded and scanned |
| Public DB access cannot read prices, rates, factors, imports, audit | integration `public (anon) access` |
| Price cannot be embedded through relationships; anon cannot write or call RPCs or upload | integration |
| Staff cannot read prices or plans, or change financing; cannot self-promote | integration `staff` + e2e `staff role` |
| Admin routes protected (redirect / 403) | e2e `admin protection` + staff 403 on template/export |
| API validation (types, ranges, step, tenure, size 413, method 405) | e2e `quote API` |
| No price oracle (deposit ≥ price gives the same error as > max) | e2e |
| Rate limiting (40/min per client → 429) | e2e + integration |
| Login rejects wrong password; login rate-limited (10 / 15 min) | e2e (wrong password); limiter shared with tested function |
| Security headers, noindex on admin, robots disallow /admin | e2e |

### Admin
| Requirement | Test |
|---|---|
| Add / edit / activate / deactivate / duplicate / delete motorcycle | e2e `creates a motorcycle…` |
| Pricing saved; invalid pricing refused (max deposit ≥ price) | e2e + integration |
| Specifications | e2e |
| Image upload (resized to WebP, primary set); fake image rejected; storage cleaned on delete | e2e |
| Template download | e2e |
| Excel preview, row errors, duplicates in file, on-screen fix, error report, commit, rollback | e2e + integration (modes, all-or-nothing, conflict refusal) |
| Promotions | e2e |
| Financing plan | e2e |
| WhatsApp settings | e2e |
| Site settings | e2e |
| Users: create Staff, Staff restrictions, password reset | e2e |
| Dashboard real counts, audit log | e2e |

### Customer records & reminders (migrations 9 and 10)
| Requirement | Test |
|---|---|
| Anon cannot read/insert customer data; signed-in non-admin sees nothing | integration `customers.test.ts` |
| Staff add/read/update; only Owner deletes; audit log written | integration + e2e |
| Plate unique ignoring spaces; phone/plate/name checks in DB | integration + e2e (clear message, input kept) |
| Due list (14 days), dashboard card, sidebar badge | e2e `customers.e2e.ts` |
| WhatsApp link: correct number, name, plate, date; no address, no IC, no price | e2e |
| IC/passport: normalised, DB check, masked in list, searchable | unit + integration + e2e |
| One expiry date for insurance & road tax (saved to both, shown as one line) | unit + e2e |
| No consent → no WhatsApp button, phone link only | e2e |
| Mark sent / renew +1 year; reminder window and template set by Owner | e2e |
| Customer pages need sign-in; no customer data on public pages; phone width 375px | e2e |

### Financing plans & free gifts (migration 11)
| Requirement | Test |
|---|---|
| All 6 options (A/B/C × JCL/Lain-lain): correct gifts in order, instalment matches price + extra, WhatsApp names the option, no price or rate leaked | e2e `plans-gifts.e2e.ts` (6 tests) |
| Price rule: B = A + RM280, C = B + RM180, Lain-lain = JCL + RM430; changes by Owner apply to the calculator | unit `compare-plans` + e2e |
| Gifts shared per plan, not duplicated; editing Plan B gifts changes B only | e2e |
| Staff add / reorder gifts; Staff blocked from financing and price rules | e2e + integration `plans-gifts.test.ts` |
| Public can read gifts but not write; image/poster paths checked in DB; price rules Owner-only and not public | integration |
| One plan per option (unique), half mapping rejected; Staff cannot change mapping | integration |
| Gift order by drag and drop (auto-saved) and ↑ ↓; copy gifts from another plan (same order, duplicates skipped, picture copied to its own file) | e2e |
| Poster lightbox opens/closes (Escape), image loads only when opened | e2e |
| Phone 360/390/768: no horizontal scroll, tap targets ≥ 44px | e2e |
| Existing catalogue, calculator, admin, customers and swipe tests still pass | full e2e run |

### Responsive
No horizontal scroll, and no interactive element under 24px (WCAG 2.5.8), on home, catalogue,
promotions, contact, detail and admin login at **360, 390, 768 and 1280 px**.
Screenshots are written to `test-results/`.

## Known limitations

1. **Calculator inversion.** The calculator is public, so someone could call it twice for the same
   tenure and work out the financed amount and the flat rate. Mitigations: coarse rounding
   (configurable per plan) and rate limits. This is inherent to any public instalment calculator.
2. **Rate limits are per IP**, using `x-real-ip` set by Vercel. Many users behind one carrier NAT
   share a limit. The limits are generous for normal browsing (40 calculations per minute).
3. **Browser coverage:** automated tests run in Chromium only. Real iOS Safari and Android devices
   have not been tested by hand.
4. **Terma & Syarat / Dasar Privasi** pages contain sensible default wording. They need review by
   the business (and a legal adviser if required).
5. **Supabase free tier** pauses projects after about 7 days without activity and has no
   point-in-time backups. Regular use, or the paid plan, avoids the pause. Use Excel export for backups.
6. An Owner who forgets their own password needs another Owner, or the Supabase dashboard, to reset it.
   There is no email-based reset, because public sign-up and email flows are intentionally disabled.

## Deployment status

**Not deployed.** Deployment needs your Supabase production project and Vercel account, which are
not available to this development environment. Follow [DEPLOYMENT.md](DEPLOYMENT.md).

## Remaining actions (owner)

1. Create the Supabase production project (Singapore), run `supabase db push`, and disable public sign-ups.
2. Import the repository into Vercel and set the 5 environment variables.
3. Run `npm run create-admin` against production.
4. Enter the real data: site settings, WhatsApp number, financing plans with real rates
   (map each to one of the 6 options; check and activate the auto-created B/C plans), free gifts,
   motorcycles with prices and your own or licensed images.
5. Work through the go-live checklist in DEPLOYMENT.md, including a manual check on a real phone.
