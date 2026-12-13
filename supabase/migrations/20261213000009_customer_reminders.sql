-- =============================================================================
-- Migration 9: customer vehicle records + insurance / road tax reminders.
--
-- PERSONAL DATA (PDPA): name, phone, address and plate number of customers.
--   * Admins only (owner + staff) — anon has NO grant and NO policy.
--   * Staff can add and edit; only the owner can delete.
--   * Every change is written to the owner-only audit log.
-- Reminders are semi-automatic: the admin panel lists vehicles whose
-- insurance or road tax expires within N days (default 14); staff open
-- WhatsApp with a ready message and press Send themselves. No paid API.
-- Additive only: no existing table or column is changed or removed.
-- =============================================================================

create table public.customer_vehicles (
  id                      uuid primary key default gen_random_uuid(),
  customer_name           text not null check (char_length(btrim(customer_name)) between 1 and 120),
  -- International digits for WhatsApp, e.g. 60123456789 (entered as 012-345 6789).
  phone                   text not null check (phone ~ '^60[0-9]{8,10}$'),
  address                 text not null default '' check (char_length(address) <= 500),
  -- Upper case, single spaces, e.g. 'WXY 1234'. Uniqueness ignores spaces.
  plate_no                text not null check (plate_no ~ '^[A-Z0-9]+( [A-Z0-9]+)*$' and char_length(plate_no) between 2 and 15),
  plate_key               text generated always as (replace(plate_no, ' ', '')) stored,
  insurance_expiry        date,
  roadtax_expiry          date,
  -- The customer agreed to receive reminders by WhatsApp (asked by staff).
  whatsapp_consent        boolean not null default false,
  notes                   text not null default '' check (char_length(notes) <= 1000),
  -- Which expiry date the last reminder was for: a new (renewed) expiry date
  -- automatically makes the vehicle due again next year.
  insurance_reminded_for  date,
  roadtax_reminded_for    date,
  last_reminded_at        timestamptz,
  last_reminded_by        uuid references public.profiles (id) on delete set null,
  created_by              uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint customer_vehicles_plate_unique unique (plate_key)
);
comment on table public.customer_vehicles is 'Customer vehicles for insurance/road tax reminders. PERSONAL DATA: admins only.';

create index customer_vehicles_insurance_idx on public.customer_vehicles (insurance_expiry);
create index customer_vehicles_roadtax_idx   on public.customer_vehicles (roadtax_expiry);
create index customer_vehicles_name_idx      on public.customer_vehicles (lower(customer_name));

create trigger customer_vehicles_updated_at before update on public.customer_vehicles
  for each row execute function public.set_updated_at();
create trigger customer_vehicles_audit after insert or update or delete on public.customer_vehicles
  for each row execute function public.write_audit_log();

alter table public.customer_vehicles enable row level security;

create policy customer_vehicles_admin_read on public.customer_vehicles for select to authenticated
  using (public.is_admin());
create policy customer_vehicles_admin_insert on public.customer_vehicles for insert to authenticated
  with check (public.is_admin());
create policy customer_vehicles_admin_update on public.customer_vehicles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy customer_vehicles_owner_delete on public.customer_vehicles for delete to authenticated
  using (public.is_owner());

revoke all on public.customer_vehicles from anon;
grant select, insert, update, delete on public.customer_vehicles to authenticated;
grant all on public.customer_vehicles to service_role;

-- Reminder settings (owner edits on the WhatsApp page). Not secret.
alter table public.whatsapp_settings
  add column reminder_days int not null default 14 check (reminder_days between 1 and 90),
  add column reminder_message text not null
    default E'Salam {nama},\nIni peringatan daripada FR MOTOR: {butiran} untuk motosikal {plat}.\nHubungi kami untuk pembaharuan. Terima kasih.'
    check (char_length(reminder_message) between 1 and 1000);
