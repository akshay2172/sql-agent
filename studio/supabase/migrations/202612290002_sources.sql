begin;
alter table public.studio_sources drop constraint if exists studio_sources_kind_check;
alter table public.studio_sources add constraint studio_sources_kind_check
  check (kind in ('PostgreSQL','MySQL','BigQuery','CSV','Excel','Sample'));
alter table public.studio_answers add column if not exists assumptions text
  check (length(assumptions) <= 1000);
commit;
