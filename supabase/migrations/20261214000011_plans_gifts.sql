-- =============================================================================
-- FR MOTOR — Migration 11: six financing options (Plan A/B/C × JCL/Other) and
-- shared free-gift packages.
--
-- * Free gifts belong to the PACKAGE (Pelan A, B, C), not to the provider:
--   gift_packages + gift_items are stored ONCE per package and shared by the
--   JCL and Other plan of that package. Public (no prices in them).
-- * financing_plans gains provider_group (jcl / other) and gift_package
--   (A / B / C). At most one plan per combination.
-- * Financing price = motorcycle selling price (= Plan A – JCL price)
--                   + package extra (B: +plan_b_extra, C: +plan_b_extra + plan_c_extra)
--                   + provider extra (Other: +other_extra).
--   The extras are CONFIDENTIAL (owner-only table), like the selling price.
-- * Existing plans named "Plan A – JCL" / "Plan A – Other" are matched
--   automatically. Missing B/C plans are created INACTIVE with the rate of
--   the matching Plan A, for the Owner to check and activate.
-- Nothing is deleted.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Gift packages (exactly A, B, C) and their gifts
-- ---------------------------------------------------------------------------
create table public.gift_packages (
  code         text primary key check (code in ('A', 'B', 'C')),
  title        text not null check (char_length(title) between 1 and 40),
  poster_path  text check (poster_path is null or poster_path ~ '^gifts/[0-9a-f-]{36}\.(webp|jpg|png|avif)$'),
  updated_at   timestamptz not null default now()
);
insert into public.gift_packages (code, title) values ('A', 'Pelan A'), ('B', 'Pelan B'), ('C', 'Pelan C');
create trigger gift_packages_updated_at before update on public.gift_packages
  for each row execute function public.set_updated_at();

create table public.gift_items (
  id            uuid primary key default gen_random_uuid(),
  package_code  text not null references public.gift_packages (code) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 80),
  description   text not null default '' check (char_length(description) <= 300),
  image_path    text check (image_path is null or image_path ~ '^gifts/[0-9a-f-]{36}\.(webp|jpg|png|avif)$'),
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index gift_items_package_idx on public.gift_items (package_code, sort_order);
create trigger gift_items_updated_at before update on public.gift_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Price extras (single row, OWNER ONLY — confidential like selling prices)
-- ---------------------------------------------------------------------------
create table public.financing_price_rules (
  id              boolean primary key default true check (id),
  plan_b_extra_sen bigint not null default 0 check (plan_b_extra_sen between 0 and 100000000),
  plan_c_extra_sen bigint not null default 0 check (plan_c_extra_sen between 0 and 100000000),
  other_extra_sen  bigint not null default 0 check (other_extra_sen between 0 and 100000000),
  updated_at      timestamptz not null default now()
);
comment on column public.financing_price_rules.plan_b_extra_sen is 'Pelan B = Pelan A + this (sen).';
comment on column public.financing_price_rules.plan_c_extra_sen is 'Pelan C = Pelan B + this (sen).';
comment on column public.financing_price_rules.other_extra_sen is 'Lain-lain (AEON, Parkson, Chailease) = JCL + this (sen).';
-- Values given by the Owner (2026-12-14): B = A + RM280, C = B + RM180, Other = JCL + RM430.
insert into public.financing_price_rules (plan_b_extra_sen, plan_c_extra_sen, other_extra_sen) values (28000, 18000, 43000);
create trigger financing_price_rules_updated_at before update on public.financing_price_rules
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- financing_plans: which provider and which gift package
-- ---------------------------------------------------------------------------
alter table public.financing_plans
  add column provider_group text check (provider_group in ('jcl', 'other')),
  add column gift_package text references public.gift_packages (code),
  add constraint financing_plans_mapping_complete check ((provider_group is null) = (gift_package is null));
create unique index financing_plans_one_per_combo on public.financing_plans (provider_group, gift_package)
  where provider_group is not null;
comment on column public.financing_plans.provider_group is
  'jcl | other (AEON, Parkson, Chailease). Plans without provider/package are not shown to customers.';

-- Match existing plans by name: "Plan A – JCL", "plan b - other", "Pelan C — Lain-lain" …
with parsed as (
  select id, regexp_match(name, '^\s*(?:plan|pelan)\s*([abc])\s*[-–—:]\s*(jcl|other|lain-lain|lain)\s*$', 'i') as m
  from public.financing_plans
), mapped as (
  select distinct on (upper(m[1]), case when lower(m[2]) = 'jcl' then 'jcl' else 'other' end)
         id, upper(m[1]) as pkg, case when lower(m[2]) = 'jcl' then 'jcl' else 'other' end as prov
  from parsed where m is not null
  order by upper(m[1]), case when lower(m[2]) = 'jcl' then 'jcl' else 'other' end, id
)
update public.financing_plans f set gift_package = mapped.pkg, provider_group = mapped.prov
  from mapped where f.id = mapped.id;

-- Create missing Plan B / C for each provider that has a Plan A (INACTIVE,
-- same rate and durations as its Plan A; the Owner checks and activates).
do $$
declare
  a record;
  pkg text;
  new_id uuid;
  label text;
begin
  for a in select * from public.financing_plans where gift_package = 'A' loop
    foreach pkg in array array['B', 'C'] loop
      continue when exists (select 1 from public.financing_plans
                            where provider_group = a.provider_group and gift_package = pkg);
      label := 'Plan ' || pkg || ' – ' || case a.provider_group when 'jcl' then 'JCL' else 'Other' end;
      continue when exists (select 1 from public.financing_plans where name = label);
      insert into public.financing_plans (name, provider_name, method, annual_rate_percent, additional_fee_sen,
             rounding_mode, rounding_increment_sen, is_active, is_featured, notes, provider_group, gift_package)
      values (label, a.provider_name, a.method, a.annual_rate_percent, a.additional_fee_sen,
              a.rounding_mode, a.rounding_increment_sen, false, false,
              'Dicipta automatik daripada ' || a.name || '. Semak kadar sebelum diaktifkan.', a.provider_group, pkg)
      returning id into new_id;
      insert into public.financing_durations (plan_id, months, payment_factor)
        select new_id, months, payment_factor from public.financing_durations where plan_id = a.id;
    end loop;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- RLS and grants
-- ---------------------------------------------------------------------------
alter table public.gift_packages enable row level security;
alter table public.gift_items enable row level security;
alter table public.financing_price_rules enable row level security;

-- Gifts: everyone reads; any admin (Owner or Staff) manages content.
create policy gift_packages_read on public.gift_packages for select to anon, authenticated using (true);
create policy gift_packages_admin on public.gift_packages for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy gift_items_read on public.gift_items for select to anon, authenticated using (true);
create policy gift_items_admin_insert on public.gift_items for insert to authenticated with check (public.is_admin());
create policy gift_items_admin_update on public.gift_items for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy gift_items_admin_delete on public.gift_items for delete to authenticated using (public.is_admin());

-- Price extras: Owner only (Staff never sees prices).
create policy financing_price_rules_owner on public.financing_price_rules for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

revoke all on public.gift_packages, public.gift_items, public.financing_price_rules from anon;
grant select on public.gift_packages, public.gift_items to anon;
grant select, update on public.gift_packages to authenticated;
grant select, insert, update, delete on public.gift_items to authenticated;
grant select, update on public.financing_price_rules to authenticated;
grant all on public.gift_packages, public.gift_items, public.financing_price_rules to service_role;

create trigger gift_packages_audit after insert or update or delete on public.gift_packages
  for each row execute function public.write_audit_log();
create trigger gift_items_audit after insert or update or delete on public.gift_items
  for each row execute function public.write_audit_log();
create trigger financing_price_rules_audit after insert or update or delete on public.financing_price_rules
  for each row execute function public.write_audit_log();
