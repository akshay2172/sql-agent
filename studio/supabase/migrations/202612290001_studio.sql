begin;
create table public.studio_sources (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check(length(name) between 1 and 80),
 kind text not null check(kind in ('PostgreSQL','CSV','Excel','Sample')),
 payload text not null check(length(payload)<=3000000),
 created_at timestamptz not null default now(),
 unique(owner,id)
);
create table public.studio_answers (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 source_id uuid not null,
 thread uuid not null,
 question text not null check(length(question) between 1 and 1000),
 statement text not null,
 elapsed_ms integer not null,
 pinned boolean not null default false,
 created_at timestamptz not null default now(),
 foreign key(owner,source_id) references public.studio_sources(owner,id) on delete cascade
);
create index studio_history on public.studio_answers(owner,source_id,created_at desc);
alter table public.studio_sources enable row level security;
alter table public.studio_answers enable row level security;
revoke all on public.studio_sources,public.studio_answers from public,anon,authenticated;
grant select,insert,delete on public.studio_sources,public.studio_answers to authenticated;
grant update(pinned) on public.studio_answers to authenticated;
create policy own_sources on public.studio_sources for all to authenticated
 using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
create policy own_answers on public.studio_answers for all to authenticated
 using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
commit;
