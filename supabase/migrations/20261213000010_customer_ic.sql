-- Customer IC / passport number (optional). Personal data: same admin-only RLS,
-- grants and audit as the rest of public.customer_vehicles (migration 9).
-- Stored normalised: MyKad as 12 digits (no dashes), passport as A–Z / 0–9.
alter table public.customer_vehicles
  add column ic_no text
    constraint customer_vehicles_ic_no_check check (ic_no is null or ic_no ~ '^[A-Z0-9]{5,20}$');

create index customer_vehicles_ic_idx on public.customer_vehicles (ic_no) where ic_no is not null;
