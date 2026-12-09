-- =============================================================================
-- FR MOTOR — Motorcycle catalogue & loan calculator
-- Migration 1: core schema, Row Level Security, grants, audit, rate limiting.
--
-- SECURITY MODEL (read this before changing anything)
--   * anon (public website visitors) may only read PUBLIC columns of ACTIVE rows.
--     Column-level GRANTs decide which columns exist for anon at all; RLS decides
--     which rows. Selling prices live in a separate table (motorcycle_prices)
--     that anon has NO grant on, so they can never be selected by the public.
--   * authenticated users are NOT automatically admins. Only users with an active
--     row in public.profiles are admins. Roles:
--       owner — everything (prices, financing, users, imports, settings)
--       staff — catalogue content, images, specs, promotions. Cannot read or
--               change selling prices, financing plans or deposit settings.
--   * The loan calculator runs on the Next.js server with the service-role key
--     (src/lib/server/quote.ts). The browser only ever receives the monthly
--     instalment, never the price or the rate.
--   * Money is stored as BIGINT sen (RM1.00 = 100) to avoid rounding errors.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.admin_role as enum ('owner', 'staff');
create type public.financing_method as enum ('flat_rate', 'payment_factor');
create type public.rounding_mode as enum ('nearest', 'up', 'down');
create type public.import_mode as enum ('insert_only', 'update_only', 'upsert');
create type public.import_status as enum ('staged', 'committed', 'rolled_back', 'cancelled');
create type public.import_action as enum ('insert', 'update', 'skip');

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- profiles: who is an admin, and with which role
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null check (char_length(email) <= 320),
  full_name   text not null default '' check (char_length(full_name) <= 120),
  role        public.admin_role not null default 'staff',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- SECURITY DEFINER so policies can call them without recursive RLS checks.
create function public.current_admin_role() returns public.admin_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p
  where p.id = auth.uid() and p.is_active
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.current_admin_role() is not null
$$;

create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_admin_role() = 'owner', false)
$$;

-- An owner may not lock themselves out or demote the last active owner.
create function public.protect_last_owner() returns trigger
language plpgsql set search_path = '' as $$
declare
  remaining int;
begin
  if (tg_op = 'DELETE' and old.role = 'owner' and old.is_active)
     or (tg_op = 'UPDATE' and old.role = 'owner' and old.is_active
         and (new.role <> 'owner' or not new.is_active)) then
    select count(*) into remaining from public.profiles
     where role = 'owner' and is_active and id <> old.id;
    if remaining = 0 then
      raise exception 'Mesti ada sekurang-kurangnya seorang Owner yang aktif.'
        using errcode = 'P0001';
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger profiles_protect_last_owner before update or delete on public.profiles
  for each row execute function public.protect_last_owner();

-- ---------------------------------------------------------------------------
-- Financing (OWNER ONLY — confidential)
-- ---------------------------------------------------------------------------
create table public.financing_plans (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null unique check (char_length(name) between 1 and 80),
  provider_name           text not null default '' check (char_length(provider_name) <= 120),
  method                  public.financing_method not null default 'flat_rate',
  -- Annual flat rate in percent, e.g. 6.5000 = 6.5% p.a. Used by 'flat_rate'.
  annual_rate_percent     numeric(7, 4) not null default 0
                          check (annual_rate_percent >= 0 and annual_rate_percent <= 100),
  -- Fixed fee added to the financed amount (sen). 0 = none.
  additional_fee_sen      bigint not null default 0 check (additional_fee_sen >= 0 and additional_fee_sen <= 100000000),
  rounding_mode           public.rounding_mode not null default 'up',
  -- Round the monthly instalment to a multiple of this many sen (1 = RM0.01, 100 = RM1).
  rounding_increment_sen  int not null default 1 check (rounding_increment_sen in (1, 5, 10, 50, 100, 500, 1000)),
  is_active               boolean not null default true,
  notes                   text not null default '' check (char_length(notes) <= 2000),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create trigger financing_plans_updated_at before update on public.financing_plans
  for each row execute function public.set_updated_at();

create table public.financing_durations (
  id              uuid primary key default gen_random_uuid(),
  plan_id         uuid not null references public.financing_plans (id) on delete cascade,
  months          int not null check (months between 1 and 120),
  -- Used by 'payment_factor': monthly instalment per RM1 financed (e.g. 0.02350000).
  payment_factor  numeric(12, 8) check (payment_factor is null or (payment_factor > 0 and payment_factor < 10)),
  created_at      timestamptz not null default now(),
  unique (plan_id, months)
);
create index financing_durations_plan_idx on public.financing_durations (plan_id, months);

-- ---------------------------------------------------------------------------
-- Motorcycles (public catalogue content; NO price column here on purpose)
-- ---------------------------------------------------------------------------
create table public.motorcycles (
  id                  uuid primary key default gen_random_uuid(),
  brand               text not null check (char_length(brand) between 1 and 60),
  model               text not null check (char_length(model) between 1 and 120),
  slug                text not null unique
                      check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  category            text not null default '' check (char_length(category) <= 60),
  short_description   text not null default '' check (char_length(short_description) <= 300),
  description         text not null default '' check (char_length(description) <= 5000),
  -- Optional per-motorcycle WhatsApp message (overrides the default template).
  whatsapp_message    text not null default '' check (char_length(whatsapp_message) <= 1000),
  display_order       int not null default 0,
  is_active           boolean not null default false,
  -- Financing settings (owner only, enforced by trigger below).
  financing_plan_id   uuid references public.financing_plans (id) on delete set null,
  deposit_min_sen     bigint not null default 0 check (deposit_min_sen >= 0),
  deposit_max_sen     bigint not null default 0 check (deposit_max_sen >= 0),
  deposit_step_sen    bigint not null default 10000 check (deposit_step_sen > 0),
  created_by          uuid references auth.users (id) on delete set null,
  updated_by          uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint motorcycles_deposit_range check (deposit_max_sen >= deposit_min_sen),
  constraint motorcycles_brand_model_unique unique (brand, model)
);
create index motorcycles_active_order_idx on public.motorcycles (is_active, display_order, brand, model);
create index motorcycles_brand_idx on public.motorcycles (lower(brand));
create index motorcycles_category_idx on public.motorcycles (lower(category));
create trigger motorcycles_updated_at before update on public.motorcycles
  for each row execute function public.set_updated_at();

create table public.motorcycle_prices (
  motorcycle_id      uuid primary key references public.motorcycles (id) on delete cascade,
  selling_price_sen  bigint not null check (selling_price_sen > 0 and selling_price_sen <= 1000000000),
  updated_by         uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger motorcycle_prices_updated_at before update on public.motorcycle_prices
  for each row execute function public.set_updated_at();

-- Stamp who changed a row (auth.uid() is null for service-role / SQL scripts).
create function public.stamp_actor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'motorcycles' then
    if tg_op = 'INSERT' then new.created_by := coalesce(new.created_by, auth.uid()); end if;
    new.updated_by := coalesce(auth.uid(), new.updated_by);
  else
    new.updated_by := coalesce(auth.uid(), new.updated_by);
  end if;
  return new;
end $$;
create trigger motorcycles_stamp_actor before insert or update on public.motorcycles
  for each row execute function public.stamp_actor();
create trigger motorcycle_prices_stamp_actor before insert or update on public.motorcycle_prices
  for each row execute function public.stamp_actor();

-- Staff may edit content but NOT financing/deposit settings. Enforced in the
-- database so a bug in the UI cannot bypass it. (auth.uid() null = service role.)
create function public.guard_motorcycle_financing() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null or public.is_owner() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.financing_plan_id is not null or new.deposit_min_sen <> 0
       or new.deposit_max_sen <> 0 or new.deposit_step_sen <> 10000 then
      raise exception 'Hanya Owner boleh menetapkan pembiayaan dan deposit.' using errcode = '42501';
    end if;
  elsif new.financing_plan_id is distinct from old.financing_plan_id
     or new.deposit_min_sen <> old.deposit_min_sen
     or new.deposit_max_sen <> old.deposit_max_sen
     or new.deposit_step_sen <> old.deposit_step_sen then
    raise exception 'Hanya Owner boleh menukar pembiayaan dan deposit.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger motorcycles_guard_financing before insert or update on public.motorcycles
  for each row execute function public.guard_motorcycle_financing();

-- The maximum deposit must stay BELOW the selling price. Otherwise the public
-- deposit slider would reveal (or exceed) the price. Checked at commit time so
-- a motorcycle and its price can be saved in either order within a transaction.
create function public.check_deposit_below_price() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_max bigint;
  v_price bigint;
begin
  if tg_table_name = 'motorcycles' then v_id := new.id; else v_id := new.motorcycle_id; end if;
  select m.deposit_max_sen, p.selling_price_sen into v_max, v_price
    from public.motorcycles m
    left join public.motorcycle_prices p on p.motorcycle_id = m.id
   where m.id = v_id;
  if v_price is not null and v_max >= v_price then
    raise exception 'Deposit maksimum mesti kurang daripada harga jualan.' using errcode = '23514';
  end if;
  return null;
end $$;
create constraint trigger motorcycles_deposit_below_price
  after insert or update on public.motorcycles deferrable initially deferred
  for each row execute function public.check_deposit_below_price();
create constraint trigger motorcycle_prices_deposit_below_price
  after insert or update on public.motorcycle_prices deferrable initially deferred
  for each row execute function public.check_deposit_below_price();

create table public.motorcycle_specifications (
  id             uuid primary key default gen_random_uuid(),
  motorcycle_id  uuid not null references public.motorcycles (id) on delete cascade,
  label          text not null check (char_length(label) between 1 and 80),
  value          text not null check (char_length(value) between 1 and 300),
  sort_order     int not null default 0,
  created_at     timestamptz not null default now()
);
create index motorcycle_specifications_moto_idx on public.motorcycle_specifications (motorcycle_id, sort_order);

create table public.motorcycle_images (
  id             uuid primary key default gen_random_uuid(),
  motorcycle_id  uuid not null references public.motorcycles (id) on delete cascade,
  -- Path inside the 'motorcycle-images' storage bucket.
  storage_path   text not null unique check (char_length(storage_path) <= 300 and storage_path !~ '\.\.'),
  alt_text       text not null default '' check (char_length(alt_text) <= 200),
  is_primary     boolean not null default false,
  sort_order     int not null default 0,
  width          int check (width is null or width > 0),
  height         int check (height is null or height > 0),
  created_at     timestamptz not null default now()
);
create index motorcycle_images_moto_idx on public.motorcycle_images (motorcycle_id, sort_order);
create unique index motorcycle_images_one_primary on public.motorcycle_images (motorcycle_id) where is_primary;

-- ---------------------------------------------------------------------------
-- Promotions (public; never contain prices)
-- ---------------------------------------------------------------------------
create table public.promotions (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (char_length(title) between 1 and 120),
  description    text not null default '' check (char_length(description) <= 2000),
  badge_label    text not null default 'PROMOSI' check (char_length(badge_label) between 1 and 30),
  starts_on      date,
  ends_on        date,
  is_active      boolean not null default true,
  display_order  int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint promotions_dates check (starts_on is null or ends_on is null or ends_on >= starts_on)
);
create trigger promotions_updated_at before update on public.promotions
  for each row execute function public.set_updated_at();

create table public.promotion_motorcycles (
  promotion_id   uuid not null references public.promotions (id) on delete cascade,
  motorcycle_id  uuid not null references public.motorcycles (id) on delete cascade,
  primary key (promotion_id, motorcycle_id)
);
create index promotion_motorcycles_moto_idx on public.promotion_motorcycles (motorcycle_id);

-- Today's date in Malaysia (promotions start/end by local calendar date).
create function public.today_myt() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Kuala_Lumpur')::date
$$;

-- Is this promotion currently running? SECURITY DEFINER so other tables'
-- policies can call it without needing grants on promotions.
create function public.promotion_is_live(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_active
       and (p.starts_on is null or p.starts_on <= public.today_myt())
       and (p.ends_on   is null or p.ends_on   >= public.today_myt())
      from public.promotions p where p.id = p_id), false)
$$;

create function public.motorcycle_is_active(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.is_active from public.motorcycles m where m.id = p_id), false)
$$;

create function public.financing_plan_is_active(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select f.is_active from public.financing_plans f where f.id = p_id), false)
$$;

-- ---------------------------------------------------------------------------
-- Settings (single-row tables; public contact info only — no secrets here)
-- ---------------------------------------------------------------------------
create table public.website_settings (
  id                  boolean primary key default true check (id),
  business_name       text not null default 'FR MOTOR' check (char_length(business_name) between 1 and 80),
  logo_path           text not null default '' check (char_length(logo_path) <= 300),
  hero_image_path     text not null default '' check (char_length(hero_image_path) <= 300),
  hero_headline       text not null default 'MOTOR IMPIAN ANDA, KINI LEBIH MUDAH DIMILIKI.' check (char_length(hero_headline) <= 160),
  hero_subheadline    text not null default 'Pilihan motosikal, promosi terkini dan pelan ansuran mengikut bajet anda.' check (char_length(hero_subheadline) <= 300),
  about_text          text not null default '' check (char_length(about_text) <= 2000),
  company_registration text not null default '' check (char_length(company_registration) <= 80),
  address             text not null default '' check (char_length(address) <= 400),
  business_hours      text not null default '' check (char_length(business_hours) <= 300),
  email               text not null default '' check (char_length(email) <= 320),
  maps_url            text not null default '' check (maps_url = '' or maps_url ~ '^https://'),
  facebook_url        text not null default '' check (facebook_url = '' or facebook_url ~ '^https://'),
  instagram_url       text not null default '' check (instagram_url = '' or instagram_url ~ '^https://'),
  tiktok_url          text not null default '' check (tiktok_url = '' or tiktok_url ~ '^https://'),
  youtube_url         text not null default '' check (youtube_url = '' or youtube_url ~ '^https://'),
  footer_text         text not null default '' check (char_length(footer_text) <= 500),
  terms_content       text not null default '' check (char_length(terms_content) <= 20000),
  privacy_content     text not null default '' check (char_length(privacy_content) <= 20000),
  seo_description     text not null default 'Katalog motosikal FR MOTOR: promosi terkini dan kalkulator anggaran ansuran bulanan. Hubungi kami melalui WhatsApp.' check (char_length(seo_description) <= 300),
  updated_at          timestamptz not null default now()
);
create trigger website_settings_updated_at before update on public.website_settings
  for each row execute function public.set_updated_at();
insert into public.website_settings (id) values (true);

create table public.whatsapp_settings (
  id                     boolean primary key default true check (id),
  -- Digits only, e.g. '60' for Malaysia.
  country_code           text not null default '60' check (country_code ~ '^[0-9]{1,4}$'),
  -- Digits only, without the country code or leading 0. Empty = not configured.
  phone_number           text not null default '' check (phone_number ~ '^[0-9]{0,15}$'),
  default_message        text not null default E'Hi FR MOTOR,\nSaya ingin bertanya mengenai motosikal dan pelan ansuran.' check (char_length(default_message) <= 1000),
  motorcycle_message     text not null default E'Hi FR MOTOR,\nSaya berminat dengan motosikal {motor}.\nDeposit pilihan: {deposit}\nTempoh pinjaman: {tempoh} bulan\nAnggaran ansuran: {ansuran}/bulan\nBoleh saya dapatkan maklumat lanjut mengenai promosi dan permohonan?' check (char_length(motorcycle_message) <= 1000),
  cta_label              text not null default 'WhatsApp Kami' check (char_length(cta_label) between 1 and 40),
  enquiry_cta_label      text not null default 'Tanya via WhatsApp' check (char_length(enquiry_cta_label) between 1 and 40),
  show_floating_button   boolean not null default true,
  updated_at             timestamptz not null default now()
);
create trigger whatsapp_settings_updated_at before update on public.whatsapp_settings
  for each row execute function public.set_updated_at();
insert into public.whatsapp_settings (id) values (true);

-- ---------------------------------------------------------------------------
-- Excel import (OWNER ONLY — rows contain selling prices)
-- ---------------------------------------------------------------------------
create table public.import_jobs (
  id              uuid primary key default gen_random_uuid(),
  file_name       text not null check (char_length(file_name) <= 255),
  mode            public.import_mode not null,
  status          public.import_status not null default 'staged',
  total_rows      int not null default 0,
  error_rows      int not null default 0,
  inserted_count  int not null default 0,
  updated_count   int not null default 0,
  skipped_count   int not null default 0,
  created_by      uuid references auth.users (id) on delete set null default auth.uid(),
  committed_at    timestamptz,
  rolled_back_at  timestamptz,
  created_at      timestamptz not null default now()
);
create index import_jobs_created_idx on public.import_jobs (created_at desc);

create table public.import_rows (
  id              uuid primary key default gen_random_uuid(),
  job_id          uuid not null references public.import_jobs (id) on delete cascade,
  row_number      int not null,
  data            jsonb not null,           -- normalised, validated values
  action          public.import_action,     -- decided at staging, re-checked at commit
  motorcycle_id   uuid references public.motorcycles (id) on delete set null,
  before_image    jsonb,                    -- snapshot for rollback (set at commit)
  after_updated_at timestamptz,             -- motorcycles.updated_at right after commit
  has_errors      boolean not null default false,
  unique (job_id, row_number)
);

create table public.import_errors (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.import_jobs (id) on delete cascade,
  row_number  int not null,
  field       text not null default '',
  message     text not null,
  created_at  timestamptz not null default now()
);
create index import_errors_job_idx on public.import_errors (job_id, row_number);

-- ---------------------------------------------------------------------------
-- Enquiry tracking (no personal data: no IP, no phone, no name)
-- ---------------------------------------------------------------------------
create table public.enquiry_events (
  id             uuid primary key default gen_random_uuid(),
  event_type     text not null default 'whatsapp_click' check (event_type in ('whatsapp_click')),
  motorcycle_id  uuid references public.motorcycles (id) on delete set null,
  source         text not null default 'other'
                 check (source in ('header', 'hero', 'floating', 'card', 'detail', 'calculator', 'promotion', 'contact', 'other')),
  months         int check (months is null or months between 1 and 120),
  created_at     timestamptz not null default now()
);
create index enquiry_events_created_idx on public.enquiry_events (created_at desc);
create index enquiry_events_moto_idx on public.enquiry_events (motorcycle_id);

-- ---------------------------------------------------------------------------
-- Audit log (OWNER ONLY — old/new values include prices)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  actor_email text,
  action      text not null,                 -- INSERT / UPDATE / DELETE
  table_name  text not null,
  record_id   text,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_record_idx on public.audit_logs (table_name, record_id);

create function public.write_audit_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_id  text;
begin
  if tg_op = 'UPDATE' and v_old - 'updated_at' = v_new - 'updated_at' then
    return null; -- nothing really changed
  end if;
  v_id := coalesce(v_new, v_old) ->> (case
            when tg_table_name = 'motorcycle_prices' then 'motorcycle_id'
            else 'id' end);
  insert into public.audit_logs (actor_id, actor_email, action, table_name, record_id, old_data, new_data)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()),
          tg_op, tg_table_name, v_id, v_old, v_new);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'motorcycles', 'motorcycle_prices', 'financing_plans',
                           'financing_durations', 'promotions', 'website_settings',
                           'whatsapp_settings', 'motorcycle_images']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I
                    for each row execute function public.write_audit_log()', t || '_audit', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Rate limiting (fixed window, stored in Postgres; no paid service needed)
-- ---------------------------------------------------------------------------
create table public.rate_limits (
  key           text not null check (char_length(key) <= 200),
  window_start  timestamptz not null,
  hits          int not null default 1,
  primary key (key, window_start)
);

create function public.check_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into public.rate_limits as r (key, window_start, hits) values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  -- Occasional cleanup of old windows.
  if random() < 0.02 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_limit;
end $$;

-- =============================================================================
-- ROW LEVEL SECURITY
-- =============================================================================
alter table public.profiles                  enable row level security;
alter table public.financing_plans           enable row level security;
alter table public.financing_durations       enable row level security;
alter table public.motorcycles               enable row level security;
alter table public.motorcycle_prices         enable row level security;
alter table public.motorcycle_specifications enable row level security;
alter table public.motorcycle_images         enable row level security;
alter table public.promotions                enable row level security;
alter table public.promotion_motorcycles     enable row level security;
alter table public.website_settings          enable row level security;
alter table public.whatsapp_settings         enable row level security;
alter table public.import_jobs               enable row level security;
alter table public.import_rows               enable row level security;
alter table public.import_errors             enable row level security;
alter table public.enquiry_events            enable row level security;
alter table public.audit_logs                enable row level security;
alter table public.rate_limits               enable row level security;

-- profiles: admins see their own row; owners see and manage everyone.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_owner());
create policy profiles_owner_update on public.profiles for update to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- Inserting profiles (creating admins) is done server-side with the secret key.

-- A non-owner editing their own row may change their name only.
create function public.guard_profile_self_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_owner()
     and (new.role <> old.role or new.is_active <> old.is_active or new.email <> old.email) then
    raise exception 'Tidak dibenarkan.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard_self before update on public.profiles
  for each row execute function public.guard_profile_self_update();

-- financing: owner only.
create policy financing_plans_owner on public.financing_plans for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy financing_durations_owner on public.financing_durations for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
-- The public may see WHICH durations exist (months only; payment_factor is not
-- granted to anon). Not granted to 'authenticated' so staff cannot read factors.
create policy financing_durations_public on public.financing_durations for select to anon
  using (public.financing_plan_is_active(plan_id));

-- motorcycles: public sees active ones; admins see and edit all; owners delete.
create policy motorcycles_public on public.motorcycles for select to anon, authenticated
  using (is_active);
create policy motorcycles_admin_select on public.motorcycles for select to authenticated
  using (public.is_admin());
create policy motorcycles_admin_insert on public.motorcycles for insert to authenticated
  with check (public.is_admin());
create policy motorcycles_admin_update on public.motorcycles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy motorcycles_owner_delete on public.motorcycles for delete to authenticated
  using (public.is_owner());

-- prices: OWNER ONLY. No policy for anon at all (and no grant either).
create policy motorcycle_prices_owner on public.motorcycle_prices for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- specifications & images: public sees those of active motorcycles; admins manage.
create policy specs_public on public.motorcycle_specifications for select to anon, authenticated
  using (public.motorcycle_is_active(motorcycle_id));
create policy specs_admin on public.motorcycle_specifications for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy images_public on public.motorcycle_images for select to anon, authenticated
  using (public.motorcycle_is_active(motorcycle_id));
create policy images_admin on public.motorcycle_images for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- promotions: public sees live ones; admins manage.
create policy promotions_public on public.promotions for select to anon, authenticated
  using (is_active
         and (starts_on is null or starts_on <= public.today_myt())
         and (ends_on   is null or ends_on   >= public.today_myt()));
create policy promotions_admin on public.promotions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy promotion_motorcycles_public on public.promotion_motorcycles for select to anon, authenticated
  using (public.promotion_is_live(promotion_id) and public.motorcycle_is_active(motorcycle_id));
create policy promotion_motorcycles_admin on public.promotion_motorcycles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- settings: everyone reads (public contact info); owner updates.
create policy website_settings_read on public.website_settings for select to anon, authenticated using (true);
create policy website_settings_owner on public.website_settings for update to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy whatsapp_settings_read on public.whatsapp_settings for select to anon, authenticated using (true);
create policy whatsapp_settings_owner on public.whatsapp_settings for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- imports: owner only.
create policy import_jobs_owner on public.import_jobs for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy import_rows_owner on public.import_rows for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy import_errors_owner on public.import_errors for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- enquiry events: admins read; inserts only via the server (secret key, rate limited).
create policy enquiry_events_admin_read on public.enquiry_events for select to authenticated
  using (public.is_admin());

-- audit logs: owner read only. Nobody can modify them through the API.
create policy audit_logs_owner_read on public.audit_logs for select to authenticated
  using (public.is_owner());

-- rate_limits: no policies → no API access except service role / definer function.

-- =============================================================================
-- GRANTS (newer Supabase projects do not auto-grant; be explicit)
-- =============================================================================
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- PUBLIC (anon): column-level, only what the website shows.
grant select (id, brand, model, slug, category, short_description, description,
              whatsapp_message, display_order, is_active, financing_plan_id,
              deposit_min_sen, deposit_max_sen, deposit_step_sen, created_at, updated_at)
  on public.motorcycles to anon;
grant select (id, motorcycle_id, label, value, sort_order) on public.motorcycle_specifications to anon;
grant select (id, motorcycle_id, storage_path, alt_text, is_primary, sort_order, width, height)
  on public.motorcycle_images to anon;
grant select (id, title, description, badge_label, starts_on, ends_on, is_active, display_order)
  on public.promotions to anon;
grant select on public.promotion_motorcycles to anon;
grant select (id, plan_id, months) on public.financing_durations to anon;
grant select on public.website_settings, public.whatsapp_settings to anon;

-- AUTHENTICATED: table privileges; RLS above decides what each admin can do.
grant select, insert, update, delete on
  public.motorcycles, public.motorcycle_specifications, public.motorcycle_images,
  public.promotions, public.promotion_motorcycles,
  public.financing_plans, public.motorcycle_prices,
  public.import_jobs, public.import_rows, public.import_errors
  to authenticated;
-- payment_factor is confidential: staff can't read the table anyway (RLS), and
-- owners get full access through the owner policy.
grant select, insert, update, delete on public.financing_durations to authenticated;
grant select, update on public.profiles, public.website_settings, public.whatsapp_settings to authenticated;
grant select on public.enquiry_events, public.audit_logs to authenticated;

-- Service role (server only).
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Functions.
grant execute on function public.is_admin(), public.is_owner(), public.current_admin_role()
  to anon, authenticated, service_role;
grant execute on function public.today_myt(), public.promotion_is_live(uuid),
  public.motorcycle_is_active(uuid), public.financing_plan_is_active(uuid)
  to anon, authenticated, service_role;
grant execute on function public.check_rate_limit(text, int, int) to service_role;
-- Trigger functions run as the table owner; no execute grant needed for API roles.

-- =============================================================================
-- STORAGE: public image bucket, admin-only writes, images only, 5 MB max.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('motorcycle-images', 'motorcycle-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy motorcycle_images_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'motorcycle-images' and public.is_admin());
create policy motorcycle_images_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'motorcycle-images' and public.is_admin())
  with check (bucket_id = 'motorcycle-images' and public.is_admin());
create policy motorcycle_images_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'motorcycle-images' and public.is_admin());
-- Admins list objects in the dashboard; public reads go through the public URL.
create policy motorcycle_images_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'motorcycle-images' and public.is_admin());
