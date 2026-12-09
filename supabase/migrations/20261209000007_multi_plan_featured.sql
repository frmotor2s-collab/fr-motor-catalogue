-- =============================================================================
-- FR MOTOR — Migration 7: customers compare every active financing plan.
--
-- Every ACTIVE plan is now offered for every motorcycle that has a financing
-- selling price. The calculator picks the plan with the lowest monthly
-- instalment by default, unless the Owner marks one plan as "Disyorkan"
-- (featured), which is then selected first.
--
-- motorcycles.financing_plan_id is no longer used by the website. It is kept
-- (not dropped) so no data is destroyed; it can be removed later on request.
--
-- Rates, factors and fees stay confidential: financing_plans remains
-- Owner-only. Only the plan NAME and the resulting monthly instalment are
-- shown to customers, computed on the server.
-- =============================================================================

alter table public.financing_plans
  add column is_featured boolean not null default false;

-- At most one featured plan.
create unique index financing_plans_one_featured on public.financing_plans (is_featured) where is_featured;

comment on column public.financing_plans.is_featured is
  'Disyorkan: selected first in the public calculator (otherwise the cheapest plan is selected).';
comment on column public.motorcycles.financing_plan_id is
  'DEPRECATED since migration 7: the website offers all active plans. Kept to avoid data loss.';
