-- =============================================================================
-- FR MOTOR — Migration 2: Excel import commit & rollback.
--
-- Flow:  upload → server validates & STAGES rows (import_rows) → admin previews
--        → commit_import() applies all valid rows in ONE transaction
--        → rollback_import() can undo a committed job from saved before-images.
--
-- Rules:
--   * Only rows in the file are touched. Images are never modified by an import.
--   * A key that is absent from a row's `data` means "keep the existing value".
--   * The mode is re-checked at commit time against the live database
--     (a motorcycle may have been added/removed since staging).
--   * Both functions are SECURITY INVOKER: they run with the caller's rights,
--     so RLS (owner only) and the audit triggers apply as normal.
--
-- import_rows.data keys (all optional except slug, brand, model):
--   slug, brand, model, category, short_description, description,
--   is_active (bool), display_order (int), selling_price_sen, deposit_min_sen,
--   deposit_max_sen, deposit_step_sen (int), financing_plan_id (uuid),
--   promotion: { title, description, badge_label, starts_on, ends_on }
-- =============================================================================

create function public.commit_import(p_job_id uuid)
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
                                 then (v_d->>'financing_plan_id')::uuid else financing_plan_id end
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
                                      deposit_step_sen, financing_plan_id)
      values (v_d->>'brand', v_d->>'model', v_d->>'slug',
              coalesce(v_d->>'category', ''), coalesce(v_d->>'short_description', ''),
              coalesce(v_d->>'description', ''),
              coalesce((v_d->>'is_active')::boolean, true),
              coalesce((v_d->>'display_order')::int, 0),
              coalesce((v_d->>'deposit_min_sen')::bigint, 0),
              coalesce((v_d->>'deposit_max_sen')::bigint, 0),
              coalesce((v_d->>'deposit_step_sen')::bigint, 10000),
              (v_d->>'financing_plan_id')::uuid)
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

-- Undo a committed import. All-or-nothing: refuses if any affected motorcycle
-- (or its price) was changed after the import, or if a new motorcycle has since
-- received images, so later manual work is never silently thrown away.
create function public.rollback_import(p_job_id uuid)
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
     where job_id = p_job_id and action in ('insert', 'update') order by row_number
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
     where job_id = p_job_id and action in ('insert', 'update') order by row_number desc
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
        financing_plan_id = (v_m->>'financing_plan_id')::uuid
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

revoke all on function public.commit_import(uuid), public.rollback_import(uuid) from public, anon;
grant execute on function public.commit_import(uuid), public.rollback_import(uuid) to authenticated, service_role;
