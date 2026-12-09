-- =============================================================================
-- FR MOTOR — Migration 6: public cash price and insurance estimate.
--
-- The financing selling price (motorcycle_prices) stays CONFIDENTIAL and is
-- used only by the calculator. The cash price is a separate, PUBLIC figure:
--   cash_price_sen     list ("harga besar") cash price, excluding insurance
--   cash_discount_sen  discount in RM (sen); 0 = none
--   cash_final_sen     computed: cash_price_sen - cash_discount_sen
--   insurance_min/max  estimated insurance range (depends on the rider's age)
-- Only the Owner may set or change these values.
-- =============================================================================

alter table public.motorcycles
  add column cash_price_sen bigint
    check (cash_price_sen is null or (cash_price_sen > 0 and cash_price_sen <= 100000000000)),
  add column cash_discount_sen bigint not null default 0 check (cash_discount_sen >= 0),
  add column cash_final_sen bigint generated always as (
    case when cash_price_sen is null then null else cash_price_sen - cash_discount_sen end) stored,
  add column insurance_min_sen bigint check (insurance_min_sen is null or (insurance_min_sen >= 0 and insurance_min_sen <= 10000000000)),
  add column insurance_max_sen bigint check (insurance_max_sen is null or (insurance_max_sen >= 0 and insurance_max_sen <= 10000000000)),
  add constraint motorcycles_cash_discount_valid
    check ((cash_price_sen is null and cash_discount_sen = 0) or cash_discount_sen < cash_price_sen),
  add constraint motorcycles_insurance_range_valid
    check (insurance_max_sen is null or (insurance_min_sen is not null and insurance_max_sen >= insurance_min_sen));

grant select (cash_price_sen, cash_discount_sen, cash_final_sen, insurance_min_sen, insurance_max_sen)
  on public.motorcycles to anon;

-- Staff may not set or change prices of any kind.
create or replace function public.guard_motorcycle_financing() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null or public.is_owner() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.financing_plan_id is not null or new.deposit_min_sen <> 0
       or new.deposit_max_sen <> 0 or new.deposit_step_sen <> 10000
       or new.cash_price_sen is not null or new.cash_discount_sen <> 0
       or new.insurance_min_sen is not null or new.insurance_max_sen is not null then
      raise exception 'Hanya Owner boleh menetapkan harga, pembiayaan dan deposit.' using errcode = '42501';
    end if;
  elsif new.financing_plan_id is distinct from old.financing_plan_id
     or new.deposit_min_sen <> old.deposit_min_sen
     or new.deposit_max_sen <> old.deposit_max_sen
     or new.deposit_step_sen <> old.deposit_step_sen
     or new.cash_price_sen is distinct from old.cash_price_sen
     or new.cash_discount_sen <> old.cash_discount_sen
     or new.insurance_min_sen is distinct from old.insurance_min_sen
     or new.insurance_max_sen is distinct from old.insurance_max_sen then
    raise exception 'Hanya Owner boleh menukar harga, pembiayaan dan deposit.' using errcode = '42501';
  end if;
  return new;
end $$;

-- Pricing form saves financing + cash + insurance in one transaction.
drop function public.save_motorcycle_pricing(uuid, bigint, bigint, bigint, bigint, uuid);
create function public.save_motorcycle_pricing(
  p_motorcycle_id uuid,
  p_selling_price_sen bigint,
  p_deposit_min_sen bigint,
  p_deposit_max_sen bigint,
  p_deposit_step_sen bigint,
  p_financing_plan_id uuid,
  p_cash_price_sen bigint default null,
  p_cash_discount_sen bigint default 0,
  p_insurance_min_sen bigint default null,
  p_insurance_max_sen bigint default null
) returns void
language plpgsql set search_path = '' as $$
begin
  if not public.is_owner() then
    raise exception 'Hanya Owner boleh menukar harga dan pembiayaan.' using errcode = '42501';
  end if;
  update public.motorcycles set
    deposit_min_sen = p_deposit_min_sen,
    deposit_max_sen = p_deposit_max_sen,
    deposit_step_sen = p_deposit_step_sen,
    financing_plan_id = p_financing_plan_id,
    cash_price_sen = p_cash_price_sen,
    cash_discount_sen = coalesce(p_cash_discount_sen, 0),
    insurance_min_sen = p_insurance_min_sen,
    insurance_max_sen = p_insurance_max_sen
  where id = p_motorcycle_id;
  if not found then raise exception 'Motosikal tidak dijumpai.' using errcode = 'P0002'; end if;
  insert into public.motorcycle_prices (motorcycle_id, selling_price_sen)
  values (p_motorcycle_id, p_selling_price_sen)
  on conflict (motorcycle_id) do update set selling_price_sen = excluded.selling_price_sen;
end $$;
revoke all on function public.save_motorcycle_pricing(uuid, bigint, bigint, bigint, bigint, uuid, bigint, bigint, bigint, bigint) from public, anon;
grant execute on function public.save_motorcycle_pricing(uuid, bigint, bigint, bigint, bigint, uuid, bigint, bigint, bigint, bigint) to authenticated, service_role;

-- Excel import: new optional data keys cash_price_sen, cash_discount_sen,
-- insurance_min_sen, insurance_max_sen (absent = keep existing value).
create or replace function public.commit_import(p_job_id uuid)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_job       public.import_jobs;
  v_row       public.import_rows;
  v_d         jsonb;
  v_moto      public.motorcycles;
  v_price     public.motorcycle_prices;
  v_id        uuid;
  v_promo_id  uuid;
  v_created_promo boolean;
  v_linked    boolean;
  v_before    jsonb;
  v_inserted  int := 0;
  v_updated   int := 0;
  v_skipped   int := 0;
begin
  if not public.is_owner() then
    raise exception 'Hanya Owner boleh mengimport.' using errcode = '42501';
  end if;

  select * into v_job from public.import_jobs where id = p_job_id for update;
  if not found then raise exception 'Kerja import tidak dijumpai.' using errcode = 'P0002'; end if;
  if v_job.status <> 'staged' then
    raise exception 'Import ini sudah diproses (%).', v_job.status using errcode = 'P0001';
  end if;

  for v_row in
    select * from public.import_rows where job_id = p_job_id and not has_errors order by row_number
  loop
    v_d := v_row.data;
    select * into v_moto from public.motorcycles where slug = v_d->>'slug' for update;

    if found then
      if v_job.mode = 'insert_only' then
        update public.import_rows set action = 'skip', motorcycle_id = v_moto.id where id = v_row.id;
        v_skipped := v_skipped + 1;
        continue;
      end if;

      select * into v_price from public.motorcycle_prices where motorcycle_id = v_moto.id;
      v_before := jsonb_build_object(
        'motorcycle', to_jsonb(v_moto),
        'price', case when v_price.motorcycle_id is null then null else to_jsonb(v_price) end);

      update public.motorcycles set
        brand             = coalesce(v_d->>'brand', brand),
        model             = coalesce(v_d->>'model', model),
        category          = coalesce(v_d->>'category', category),
        short_description = coalesce(v_d->>'short_description', short_description),
        description       = coalesce(v_d->>'description', description),
        is_active         = coalesce((v_d->>'is_active')::boolean, is_active),
        display_order     = coalesce((v_d->>'display_order')::int, display_order),
        deposit_min_sen   = coalesce((v_d->>'deposit_min_sen')::bigint, deposit_min_sen),
        deposit_max_sen   = coalesce((v_d->>'deposit_max_sen')::bigint, deposit_max_sen),
        deposit_step_sen  = coalesce((v_d->>'deposit_step_sen')::bigint, deposit_step_sen),
        financing_plan_id = case when v_d ? 'financing_plan_id'
                                 then (v_d->>'financing_plan_id')::uuid else financing_plan_id end,
        cash_price_sen    = coalesce((v_d->>'cash_price_sen')::bigint, cash_price_sen),
        cash_discount_sen = coalesce((v_d->>'cash_discount_sen')::bigint, cash_discount_sen),
        insurance_min_sen = coalesce((v_d->>'insurance_min_sen')::bigint, insurance_min_sen),
        insurance_max_sen = coalesce((v_d->>'insurance_max_sen')::bigint, insurance_max_sen)
      where id = v_moto.id;
      v_id := v_moto.id;
      v_updated := v_updated + 1;
      update public.import_rows set action = 'update' where id = v_row.id;
    else
      if v_job.mode = 'update_only' then
        update public.import_rows set action = 'skip' where id = v_row.id;
        v_skipped := v_skipped + 1;
        continue;
      end if;

      insert into public.motorcycles (brand, model, slug, category, short_description, description,
                                      is_active, display_order, deposit_min_sen, deposit_max_sen,
                                      deposit_step_sen, financing_plan_id, cash_price_sen,
                                      cash_discount_sen, insurance_min_sen, insurance_max_sen)
      values (v_d->>'brand', v_d->>'model', v_d->>'slug',
              coalesce(v_d->>'category', ''), coalesce(v_d->>'short_description', ''),
              coalesce(v_d->>'description', ''),
              coalesce((v_d->>'is_active')::boolean, true),
              coalesce((v_d->>'display_order')::int, 0),
              coalesce((v_d->>'deposit_min_sen')::bigint, 0),
              coalesce((v_d->>'deposit_max_sen')::bigint, 0),
              coalesce((v_d->>'deposit_step_sen')::bigint, 10000),
              (v_d->>'financing_plan_id')::uuid,
              (v_d->>'cash_price_sen')::bigint,
              coalesce((v_d->>'cash_discount_sen')::bigint, 0),
              (v_d->>'insurance_min_sen')::bigint,
              (v_d->>'insurance_max_sen')::bigint)
      returning id into v_id;
      v_before := null;
      v_inserted := v_inserted + 1;
      update public.import_rows set action = 'insert' where id = v_row.id;
    end if;

    if v_d ? 'selling_price_sen' then
      insert into public.motorcycle_prices (motorcycle_id, selling_price_sen)
      values (v_id, (v_d->>'selling_price_sen')::bigint)
      on conflict (motorcycle_id) do update set selling_price_sen = excluded.selling_price_sen;
    end if;

    -- Promotion: reuse an identical one (same title + dates) or create it, then link.
    v_promo_id := null; v_created_promo := false; v_linked := false;
    if jsonb_typeof(v_d->'promotion') = 'object' then
      select id into v_promo_id from public.promotions
       where lower(title) = lower(v_d->'promotion'->>'title')
         and starts_on is not distinct from (v_d->'promotion'->>'starts_on')::date
         and ends_on   is not distinct from (v_d->'promotion'->>'ends_on')::date
       order by created_at limit 1;
      if v_promo_id is null then
        insert into public.promotions (title, description, badge_label, starts_on, ends_on)
        values (v_d->'promotion'->>'title',
                coalesce(v_d->'promotion'->>'description', ''),
                coalesce(nullif(v_d->'promotion'->>'badge_label', ''), 'PROMOSI'),
                (v_d->'promotion'->>'starts_on')::date,
                (v_d->'promotion'->>'ends_on')::date)
        returning id into v_promo_id;
        v_created_promo := true;
      end if;
      insert into public.promotion_motorcycles (promotion_id, motorcycle_id)
      values (v_promo_id, v_id) on conflict do nothing;
      v_linked := found;
    end if;

    update public.import_rows set
      motorcycle_id = v_id,
      before_image = coalesce(v_before, '{}'::jsonb) || jsonb_build_object(
        'promotion_id', v_promo_id,
        'created_promotion', v_created_promo,
        'added_link', v_linked,
        'price_after', (select to_jsonb(p) from public.motorcycle_prices p where p.motorcycle_id = v_id)),
      after_updated_at = (select updated_at from public.motorcycles where id = v_id)
    where id = v_row.id;
  end loop;

  update public.import_jobs set
    status = 'committed', committed_at = now(),
    inserted_count = v_inserted, updated_count = v_updated, skipped_count = v_skipped
  where id = p_job_id;

  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated,
                            'skipped', v_skipped, 'failed', v_job.error_rows);
end $$;

create or replace function public.rollback_import(p_job_id uuid)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_job      public.import_jobs;
  v_row      public.import_rows;
  v_b        jsonb;
  v_m        jsonb;
  v_conflicts text[] := '{}';
  v_now_price jsonb;
  v_restored int := 0;
  v_deleted  int := 0;
begin
  if not public.is_owner() then
    raise exception 'Hanya Owner boleh membatalkan import.' using errcode = '42501';
  end if;
  select * into v_job from public.import_jobs where id = p_job_id for update;
  if not found then raise exception 'Kerja import tidak dijumpai.' using errcode = 'P0002'; end if;
  if v_job.status <> 'committed' then
    raise exception 'Hanya import yang telah disahkan boleh dibatalkan.' using errcode = 'P0001';
  end if;

  -- 1) Check every affected row first.
  for v_row in
    select * from public.import_rows
     where job_id = p_job_id and not has_errors and action in ('insert', 'update') order by row_number
  loop
    if v_row.motorcycle_id is null
       or not exists (select 1 from public.motorcycles m
                       where m.id = v_row.motorcycle_id and m.updated_at = v_row.after_updated_at) then
      v_conflicts := v_conflicts || format('Baris %s: motosikal telah diubah atau dipadam selepas import.', v_row.row_number);
      continue;
    end if;
    select to_jsonb(p) into v_now_price from public.motorcycle_prices p where p.motorcycle_id = v_row.motorcycle_id;
    if v_now_price is distinct from (v_row.before_image->'price_after')
       and not (v_now_price is null and jsonb_typeof(v_row.before_image->'price_after') = 'null') then
      v_conflicts := v_conflicts || format('Baris %s: harga telah diubah selepas import.', v_row.row_number);
    end if;
    if v_row.action = 'insert' and exists (select 1 from public.motorcycle_images i where i.motorcycle_id = v_row.motorcycle_id) then
      v_conflicts := v_conflicts || format('Baris %s: motosikal baharu ini sudah mempunyai gambar.', v_row.row_number);
    end if;
  end loop;

  if array_length(v_conflicts, 1) > 0 then
    raise exception 'Import tidak boleh dibatalkan: %', array_to_string(v_conflicts, ' ')
      using errcode = 'P0001';
  end if;

  -- 2) Restore.
  for v_row in
    select * from public.import_rows
     where job_id = p_job_id and not has_errors and action in ('insert', 'update') order by row_number desc
  loop
    v_b := v_row.before_image;

    -- Promotion link / promotion created by this import.
    if coalesce((v_b->>'added_link')::boolean, false) then
      delete from public.promotion_motorcycles
       where promotion_id = (v_b->>'promotion_id')::uuid and motorcycle_id = v_row.motorcycle_id;
    end if;
    if coalesce((v_b->>'created_promotion')::boolean, false)
       and not exists (select 1 from public.promotion_motorcycles
                        where promotion_id = (v_b->>'promotion_id')::uuid) then
      delete from public.promotions where id = (v_b->>'promotion_id')::uuid;
    end if;

    if v_row.action = 'insert' then
      delete from public.motorcycles where id = v_row.motorcycle_id;
      v_deleted := v_deleted + 1;
    else
      v_m := v_b->'motorcycle';
      update public.motorcycles set
        brand = v_m->>'brand', model = v_m->>'model', category = v_m->>'category',
        short_description = v_m->>'short_description', description = v_m->>'description',
        is_active = (v_m->>'is_active')::boolean, display_order = (v_m->>'display_order')::int,
        deposit_min_sen = (v_m->>'deposit_min_sen')::bigint,
        deposit_max_sen = (v_m->>'deposit_max_sen')::bigint,
        deposit_step_sen = (v_m->>'deposit_step_sen')::bigint,
        financing_plan_id = (v_m->>'financing_plan_id')::uuid,
        -- Snapshots taken before migration 6 have no cash fields: keep current values.
        cash_price_sen    = case when v_m ? 'cash_price_sen' then (v_m->>'cash_price_sen')::bigint else cash_price_sen end,
        cash_discount_sen = case when v_m ? 'cash_discount_sen' then (v_m->>'cash_discount_sen')::bigint else cash_discount_sen end,
        insurance_min_sen = case when v_m ? 'insurance_min_sen' then (v_m->>'insurance_min_sen')::bigint else insurance_min_sen end,
        insurance_max_sen = case when v_m ? 'insurance_max_sen' then (v_m->>'insurance_max_sen')::bigint else insurance_max_sen end
      where id = v_row.motorcycle_id;
      if jsonb_typeof(v_b->'price') = 'object' then
        insert into public.motorcycle_prices (motorcycle_id, selling_price_sen)
        values (v_row.motorcycle_id, (v_b->'price'->>'selling_price_sen')::bigint)
        on conflict (motorcycle_id) do update set selling_price_sen = excluded.selling_price_sen;
      else
        delete from public.motorcycle_prices where motorcycle_id = v_row.motorcycle_id;
      end if;
      v_restored := v_restored + 1;
    end if;
  end loop;

  update public.import_jobs set status = 'rolled_back', rolled_back_at = now() where id = p_job_id;
  return jsonb_build_object('restored', v_restored, 'deleted', v_deleted);
end $$;
