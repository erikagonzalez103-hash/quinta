-- ===========================================================================
-- admin_canceled_classes(): canceled class dates, for the Revenue Allocator
-- 2 Dec 2026
--
-- The allocator decides a class was taught when a seat is booked on a date
-- that has passed. A seat left booked on a CANCELED date (Shanna, Entity
-- Building, 12 Nov) then looked taught: the teacher was shown as earning it
-- and topped up to the $150 floor. This lists every class + date whose
-- sessions were all canceled, so the allocator can leave those seats unpaid
-- and flag them.
--
-- class_sessions is locked to the page, so this reads it on Erika's behalf
-- and refuses every other email - the same rule as admin_sales().
--
-- Safe to run twice.
-- ===========================================================================

create or replace function public.admin_canceled_classes()
returns jsonb
language plpgsql
security definer
set search_path = public
as $cc$
declare
  me   text := lower(coalesce(auth.jwt() ->> 'email', ''));
  out  jsonb;
begin
  if me <> 'erika@quintaand.co' then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('class_slug', x.class_slug, 'day', x.session_date)
                            order by x.session_date desc), '[]'::jsonb)
    into out
    from (
      select cs.class_slug, cs.session_date
        from public.class_sessions cs
       where cs.class_slug is not null and cs.session_date is not null
       group by cs.class_slug, cs.session_date
      having bool_and(cs.status = 'canceled')      -- a date with any session still on is not canceled
    ) x;
  return jsonb_build_object('ok', true, 'canceled', out);
end;
$cc$;

revoke all on function public.admin_canceled_classes() from public, anon;
grant execute on function public.admin_canceled_classes() to authenticated;

-- Check (expect ok:false here - the SQL Editor isn't signed in as Erika):
-- select public.admin_canceled_classes();
