-- =============================================================================
-- FR MOTOR — Migration 5: fix rollback_import for jobs that had error rows.
--
-- Staging records a preview action on every row, including rows with errors.
-- commit_import() never applies error rows, but rollback_import() also looked
-- at them and refused ("motosikal telah diubah"). Only rows that were actually
-- applied (not has_errors) are now checked and restored.
-- =============================================================================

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
