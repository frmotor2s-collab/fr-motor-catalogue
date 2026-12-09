-- =============================================================================
-- FR MOTOR — Migration 3: atomic admin operations (SECURITY INVOKER: RLS applies).
-- =============================================================================

-- Price + deposit rules + plan in ONE transaction, so the "max deposit < price"
-- rule is checked against the final values regardless of the order of changes.
create function public.save_motorcycle_pricing(
  p_motorcycle_id uuid,
  p_selling_price_sen bigint,
  p_deposit_min_sen bigint,
  p_deposit_max_sen bigint,
  p_deposit_step_sen bigint,
  p_financing_plan_id uuid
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
    financing_plan_id = p_financing_plan_id
  where id = p_motorcycle_id;
  if not found then raise exception 'Motosikal tidak dijumpai.' using errcode = 'P0002'; end if;
  insert into public.motorcycle_prices (motorcycle_id, selling_price_sen)
  values (p_motorcycle_id, p_selling_price_sen)
  on conflict (motorcycle_id) do update set selling_price_sen = excluded.selling_price_sen;
end $$;

-- Replace a motorcycle's specification list atomically.
-- p_specs: [{ "label": "...", "value": "..." }, ...] in display order.
create function public.replace_specifications(p_motorcycle_id uuid, p_specs jsonb)
returns void
language plpgsql set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Tidak dibenarkan.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_specs) <> 'array' or jsonb_array_length(p_specs) > 60 then
    raise exception 'Senarai spesifikasi tidak sah.' using errcode = '22023';
  end if;
  delete from public.motorcycle_specifications where motorcycle_id = p_motorcycle_id;
  insert into public.motorcycle_specifications (motorcycle_id, label, value, sort_order)
  select p_motorcycle_id, trim(e->>'label'), trim(e->>'value'), (ord - 1)::int
    from jsonb_array_elements(p_specs) with ordinality as t(e, ord);
  -- Touch the motorcycle so "recently updated" and caches reflect the change.
  update public.motorcycles set updated_at = now() where id = p_motorcycle_id;
end $$;

-- Make one image the primary image (unique index allows only one).
create function public.set_primary_image(p_image_id uuid)
returns void
language plpgsql set search_path = '' as $$
declare v_moto uuid;
begin
  if not public.is_admin() then
    raise exception 'Tidak dibenarkan.' using errcode = '42501';
  end if;
  select motorcycle_id into v_moto from public.motorcycle_images where id = p_image_id;
  if v_moto is null then raise exception 'Gambar tidak dijumpai.' using errcode = 'P0002'; end if;
  update public.motorcycle_images set is_primary = false where motorcycle_id = v_moto and is_primary;
  update public.motorcycle_images set is_primary = true where id = p_image_id;
end $$;

revoke all on function public.save_motorcycle_pricing(uuid, bigint, bigint, bigint, bigint, uuid),
  public.replace_specifications(uuid, jsonb), public.set_primary_image(uuid) from public, anon;
grant execute on function public.save_motorcycle_pricing(uuid, bigint, bigint, bigint, bigint, uuid),
  public.replace_specifications(uuid, jsonb), public.set_primary_image(uuid) to authenticated, service_role;
