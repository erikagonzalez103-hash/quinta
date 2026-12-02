-- ===========================================================================
-- Revenue Allocator: saved settings (quintaand.co/allocator/)
-- 2 Dec 2026
--
-- The allocator keeps a few things only Erika enters: the rules (tax %,
-- splits, faculty floor), the faculty roster and class prices, consulting
-- jobs, faculty payouts already made, Relay balances, and which batches of
-- moves are done. Without this table those live in one browser only.
-- With it they follow her to any computer she signs in on.
--
-- Same lock as admin_sales(): RLS on with no policies, so the public and
-- signed-in keys can't reach the table; two functions read and write it on
-- Erika's behalf and refuse every other email.
--
-- Run once in the Supabase SQL Editor. Safe to run twice.
-- ===========================================================================

create table if not exists public.allocator_state (
  id          int primary key default 1 check (id = 1),   -- one row, ever
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

alter table public.allocator_state enable row level security;
revoke all on public.allocator_state from anon, authenticated;

create or replace function public.admin_allocator_get()
returns jsonb
language plpgsql
security definer
set search_path = public
as $get$
declare
  me  text := lower(coalesce(auth.jwt() ->> 'email', ''));
  d   jsonb;
  at  timestamptz;
begin
  if me <> 'erika@quintaand.co' then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  select s.data, s.updated_at into d, at from public.allocator_state s where s.id = 1;
  return jsonb_build_object('ok', true, 'data', coalesce(d, '{}'::jsonb), 'updated_at', at);
end;
$get$;

create or replace function public.admin_allocator_save(p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $save$
declare
  me  text := lower(coalesce(auth.jwt() ->> 'email', ''));
  at  timestamptz := now();
begin
  if me <> 'erika@quintaand.co' then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  insert into public.allocator_state (id, data, updated_at) values (1, coalesce(p_data, '{}'::jsonb), at)
  on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at;
  return jsonb_build_object('ok', true, 'updated_at', at);
end;
$save$;

revoke all on function public.admin_allocator_get() from public, anon;
revoke all on function public.admin_allocator_save(jsonb) from public, anon;
grant execute on function public.admin_allocator_get() to authenticated;
grant execute on function public.admin_allocator_save(jsonb) to authenticated;

-- Check (expect ok:false here - the SQL Editor isn't signed in as Erika):
-- select public.admin_allocator_get();
