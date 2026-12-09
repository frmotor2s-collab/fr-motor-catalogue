# Testing

| Suite | Command | Needs | Count |
|---|---|---|---|
| Unit | `npm test` | nothing | 30 |
| Database integration | `npm run test:db` | local Supabase (`supabase start`) | 22 |
| Browser e2e | `npm run test:e2e` | local Supabase + Chromium | 27 |
| Static checks | `npm run lint && npm run typecheck` | nothing | |

The integration and e2e suites **refuse to run unless `NEXT_PUBLIC_SUPABASE_URL` points at
127.0.0.1 or localhost**, because they create and delete data.

- Test records use the `test-` slug prefix, `TEST` names and `@test.frmotor.local` emails.
  They are removed afterwards.
- The local stack keeps one permanent `guard-owner@local.test` Owner, because the database
  refuses to delete the last Owner.

## Browser setup

`playwright-core` is pinned to the same version as the Chromium that is installed.
On a new machine, install the browser once:

```bash
npx playwright-core install chromium
```

`npm run test:e2e`:

1. seeds test data;
2. builds into `.next-e2e/` (set `E2E_SKIP_BUILD=1` to reuse the last build);
3. serves on port 3100;
4. runs `tests/e2e/*.e2e.ts`;
5. restores the WhatsApp settings and deletes the test data.

Screenshots are written to `test-results/`.

## What the security tests prove

- **Price leaks.** The test motorcycle uses unusual values: price RM12,345.67, rate 7.1234 %,
  factor 0.03456789. The e2e suite records **every** response body: HTML, JS chunks, RSC
  payloads, `/api/quote` JSON, sitemap and robots. It checks that none of these values appear
  on public pages, in the calculator, in WhatsApp links, or on Staff admin pages.
- **Database access**, through the real REST API:
  - The publishable key cannot read prices, plans, factors, imports, the audit log or profiles.
  - It cannot write anything or call privileged functions.
  - It cannot embed prices through relationships.
- **Staff** cannot read prices or plans, change deposit or financing fields, delete, change
  settings, or promote themselves.
- **API**: `/api/quote` rejects malformed input, oversized bodies and unknown or inactive
  motorcycles. It returns only `{ok, monthlySen, months, depositSen}`. A deposit at or above the
  price gives the same error as "above maximum", so it cannot be used to probe the price.
  Requests over the limit get 429.
