-- Keep the row's original spreadsheet values so the admin can correct a row in
-- the preview and so the downloadable error report shows what was uploaded.
alter table public.import_rows add column raw jsonb not null default '{}'::jsonb;
