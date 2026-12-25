-- Run once in the selected Supabase project.
begin;
create table public.daily_fms_planners (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object' and payload ? 'tasks'
    and jsonb_typeof(payload->'tasks') = 'array'
    and octet_length(payload::text) <= 6291456
  ),
  updated_at timestamptz not null default now()
);
alter table public.daily_fms_planners enable row level security;
revoke all on public.daily_fms_planners from public, anon, authenticated;
grant select, insert (owner_id,payload), update (payload) on public.daily_fms_planners to authenticated;
create policy read_own on public.daily_fms_planners for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy create_own on public.daily_fms_planners for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy update_own on public.daily_fms_planners for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create function public.daily_fms_increment() returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.daily_fms_increment() from public, anon, authenticated;
create trigger daily_fms_version before update on public.daily_fms_planners
  for each row execute function public.daily_fms_increment();
commit;
