-- =============================================================================
-- FR MOTOR — Migration 8: catalogue sorting, stock status, unified save.
--
-- 1. Stock (availability) status per motorcycle: READY STOCK / PRE-ORDER /
--    OUT OF STOCK. Not an inventory: no quantities. NULL = not set yet (no
--    label shown), so existing motorcycles are not mislabelled.
-- 2. Catalogue order stays in motorcycles.display_order (no new table):
--    - existing values are renumbered 1..n in their CURRENT public order;
--    - new motorcycles without an explicit order are appended at the end;
--    - reorder_motorcycles() saves a drag-and-drop order atomically.
-- 3. save_motorcycle_all(): one transaction for content + stock +
--    specifications (+ pricing for the Owner). All or nothing.
--
-- Both functions run as the CALLER (security invoker), so RLS and the
-- existing guard triggers (Staff cannot change prices) still apply.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Stock status
-- ---------------------------------------------------------------------------
create type public.stock_status as enum ('ready_stock', 'pre_order', 'out_of_stock');

alter table public.motorcycles
  add column stock_status  public.stock_status,
  add column preorder_wait text check (preorder_wait is null or char_length(preorder_wait) between 1 and 60),
  add column stock_note    text check (stock_note is null or char_length(stock_note) between 1 and 300),
  -- Pre-order details only exist for PRE-ORDER, so they can never be shown by mistake.
  add constraint motorcycles_preorder_details_only_for_preorder
    check (stock_status = 'pre_order' or (preorder_wait is null and stock_note is null));

grant select (stock_status, preorder_wait, stock_note) on public.motorcycles to anon;

-- ---------------------------------------------------------------------------
-- 2. Catalogue order
-- ---------------------------------------------------------------------------
-- Renumber 1..n keeping today's public order (display_order, brand, model).
-- Only display_order changes; no other data is touched.
with ordered as (
  select id, row_number() over (order by display_order, brand, model, id) as n
    from public.motorcycles
)
update public.motorcycles m set display_order = o.n
  from ordered o
 where o.id = m.id and m.display_order is distinct from o.n;

-- New motorcycle with no explicit position (0 or less) → end of the list.
create function public.append_display_order() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.display_order is null or new.display_order <= 0 then
    -- Serialise concurrent inserts so two new motorcycles never get the same number.
    perform pg_advisory_xact_lock(hashtext('motorcycles.display_order'));
    select coalesce(max(display_order), 0) + 1 into new.display_order from public.motorcycles;
  end if;
  return new;
end $$;
create trigger motorcycles_append_display_order before insert on public.motorcycles
  for each row execute function public.append_display_order();

-- Save a new order. p_ids must list EVERY active motorcycle exactly once
-- (otherwise the list changed since the page was loaded and the save is
-- refused). Active → 1..n in the given order; inactive ones follow (n+1..),
-- keeping their relative order, so numbers are always unique.
create function public.reorder_motorcycles(p_ids uuid[])
returns int
language plpgsql set search_path = '' as $$
declare
  v_active uuid[];
  v_changed int;
begin
  if not public.is_admin() then
    raise exception 'Tidak dibenarkan.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('motorcycles.display_order'));

  if p_ids is null or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'Senarai susunan tidak sah.' using errcode = '22023';
  end if;
  select coalesce(array_agg(id order by id), '{}') into v_active from public.motorcycles where is_active;
  if v_active <> (select coalesce(array_agg(x order by x), '{}') from unnest(p_ids) x) then
    raise exception 'Senarai motosikal aktif telah berubah. Sila muat semula halaman dan susun semula.' using errcode = 'P0001';
  end if;

  with wanted as (
    select x.id, x.ord::int as n from unnest(p_ids) with ordinality as x(id, ord)
    union all
    select m.id, (cardinality(p_ids) + row_number() over (order by m.display_order, m.brand, m.model, m.id))::int
      from public.motorcycles m where not m.is_active
  ), upd as (
    update public.motorcycles m set display_order = w.n
      from wanted w
     where w.id = m.id and m.display_order <> w.n
    returning 1
  )
  select count(*) into v_changed from upd;
  return v_changed;
end $$;
revoke all on function public.reorder_motorcycles(uuid[]) from public, anon;
grant execute on function public.reorder_motorcycles(uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Unified save: content + stock + specifications (+ pricing, Owner only)
-- ---------------------------------------------------------------------------
-- p_content keys: brand, model, slug, category, short_description, description,
--   whatsapp_message, is_active, stock_status, preorder_wait, stock_note
-- p_specs: [{label, value}, …] (same rules as replace_specifications)
-- p_pricing (NULL = leave pricing untouched, as Staff always does):
--   selling_price_sen, deposit_min_sen, deposit_max_sen, deposit_step_sen,
--   cash_price_sen, cash_discount_sen, insurance_min_sen, insurance_max_sen
-- Any error raises and the WHOLE call is rolled back.
create function public.save_motorcycle_all(p_motorcycle_id uuid, p_content jsonb, p_specs jsonb, p_pricing jsonb default null)
returns void
language plpgsql set search_path = '' as $$
declare
  v_status public.stock_status;
  v_plan uuid;
begin
  if not public.is_admin() then
    raise exception 'Tidak dibenarkan.' using errcode = '42501';
  end if;
  if p_pricing is not null and not public.is_owner() then
    raise exception 'Hanya Owner boleh menukar harga dan pembiayaan.' using errcode = '42501';
  end if;
  v_status := nullif(p_content->>'stock_status', '')::public.stock_status;

  update public.motorcycles set
    brand             = p_content->>'brand',
    model             = p_content->>'model',
    slug              = p_content->>'slug',
    category          = coalesce(p_content->>'category', ''),
    short_description = coalesce(p_content->>'short_description', ''),
    description       = coalesce(p_content->>'description', ''),
    whatsapp_message  = coalesce(p_content->>'whatsapp_message', ''),
    is_active         = (p_content->>'is_active')::boolean,
    stock_status      = v_status,
    preorder_wait     = case when v_status = 'pre_order' then nullif(trim(p_content->>'preorder_wait'), '') end,
    stock_note        = case when v_status = 'pre_order' then nullif(trim(p_content->>'stock_note'), '') end
  where id = p_motorcycle_id
  returning financing_plan_id into v_plan;
  if not found then raise exception 'Motosikal tidak dijumpai.' using errcode = 'P0002'; end if;

  perform public.replace_specifications(p_motorcycle_id, p_specs);

  if p_pricing is not null then
    -- financing_plan_id is deprecated (all active plans apply): keep the stored value.
    perform public.save_motorcycle_pricing(
      p_motorcycle_id,
      (p_pricing->>'selling_price_sen')::bigint,
      (p_pricing->>'deposit_min_sen')::bigint,
      (p_pricing->>'deposit_max_sen')::bigint,
      (p_pricing->>'deposit_step_sen')::bigint,
      v_plan,
      (p_pricing->>'cash_price_sen')::bigint,
      coalesce((p_pricing->>'cash_discount_sen')::bigint, 0),
      (p_pricing->>'insurance_min_sen')::bigint,
      (p_pricing->>'insurance_max_sen')::bigint
    );
  end if;

  -- Check the deferred "deposit below price" rule now, so a violation is
  -- reported by this call (and rolls everything back) instead of at commit.
  set constraints public.motorcycles_deposit_below_price, public.motorcycle_prices_deposit_below_price immediate;
end $$;
revoke all on function public.save_motorcycle_all(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_motorcycle_all(uuid, jsonb, jsonb, jsonb) to authenticated, service_role;
