-- ===========================================================================
--  Student record, check-in by booking email, and what the pay report reads.
--  22 Dec 2026. Run this ONCE in the Supabase SQL editor. Safe to run twice.
--  Run it BEFORE the new pages go up. No class is running in between, and
--  the old check-in page keeps saving sign-ins either way.
--
--  WHAT CHANGES
--  1. Check-in goes by the EMAIL she booked with, not by name. Same page and
--     same code in the room and in the online chat. The page never learns
--     whether an email is on the list, so nobody can fish for names, and
--     signing in under another person's name no longer uses up her class.
--     What doesn't match still lands on Unmatched check-ins.
--  2. student_log: one dated list per student of what happened. Missed,
--     moved, refunded, and notes. Every change can be undone.
--     A class someone missed, or gave back with no new date, also gets a
--     follow-up date, one month out, that Erika can change.
--  3. The functions behind quintaand.co/faculty/students.html (Erika only).
--  4. admin_sales() also returns refunds and missed dates, so the sales page
--     and the Revenue Allocator count them.
--
--  WHO CAN SEE IT
--  Same lock as the rest: tables closed to the public and signed-in keys,
--  functions that refuse every email except erika@quintaand.co.
-- ===========================================================================

create or replace function public.quinta_is_erika()
returns boolean language sql stable set search_path = public
as $me$ select lower(coalesce(auth.jwt() ->> 'email', '')) = 'erika@quintaand.co' $me$;

-- --------------------------------------------------------------- tables ----
alter table public.attendance add column if not exists email text;
alter table public.attendance add column if not exists dismissed_at timestamptz;
alter table public.enrollments add column if not exists session_id uuid;
alter table public.enrollments add column if not exists attending text;
-- When to check in with her about a class she still has to reschedule. The
-- page only shows it while the class is open: taking it or a refund ends it.
alter table public.enrollments add column if not exists follow_up_on date;

-- Two women with the same name, or two seats on one email, must both fit.
drop index if exists public.attendance_once_per_person;
create unique index if not exists attendance_once_per_person_email
  on public.attendance (session_id, lower(btrim(first_name)), lower(btrim(last_name)),
                        lower(coalesce(email, '')));

create table if not exists public.student_log (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  student_email  text not null,
  enrollment_id  uuid references public.enrollments (id) on delete set null,
  kind           text not null check (kind in ('came','unlinked','missed','moved','refund','note')),
  class_slug     text,
  session_on     date,        -- the class date this is about
  session_id     uuid,
  cents          integer,     -- refunds only
  happened_on    date,        -- refunds: the day the money went back
  stripe_ref     text,        -- refunds found in Stripe, so one is never recorded twice
  note           text,
  prev           jsonb,       -- how the seat stood before, for Undo
  undone_at      timestamptz
);
create index if not exists student_log_email_idx on public.student_log (lower(student_email));
create index if not exists student_log_seat_idx  on public.student_log (enrollment_id);
create unique index if not exists student_log_stripe_once
  on public.student_log (stripe_ref) where stripe_ref is not null and undone_at is null;

alter table public.student_log enable row level security;
revoke all on public.student_log from anon, authenticated;

-- ------------------------------------------------------ check in by email ---
-- Always answers "you're in" for a real code on the class's own day. It never
-- says whether the email matched, because that would tell a stranger who has
-- booked. The matching result is Erika's to see, not the phone's.
create or replace function public.check_in_by_email(p_session uuid, p_email text, p_name text)
returns jsonb
language plpgsql security definer set search_path = public
as $ci$
declare
  s       record;
  em      text := lower(btrim(coalesce(p_email, '')));
  nm      text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  f       text;
  l       text;
  a       record;
  e_id    uuid;
  today   date := (now() at time zone 'America/Chicago')::date;
begin
  select id, class_slug, class_name, session_date into s
    from public.class_sessions where id = p_session;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_session'); end if;
  if s.session_date is null or today < s.session_date or today > s.session_date + 1 then
    return jsonb_build_object('ok', false, 'reason', 'not_today');
  end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(em) > 254 then
    return jsonb_build_object('ok', false, 'reason', 'need_email');
  end if;
  if nm = '' or length(nm) > 120 then
    return jsonb_build_object('ok', false, 'reason', 'need_name');
  end if;
  f := split_part(nm, ' ', 1);
  l := btrim(substr(nm, length(f) + 1));

  -- One scan at a time per class, so two phones can't claim the same seat.
  perform pg_advisory_xact_lock(hashtext(s.id::text));

  -- Already signed in, same person: nothing more to do.
  if exists (select 1 from public.attendance x
              where x.session_id = s.id and x.matched
                and lower(coalesce(x.email, '')) = em
                and lower(btrim(x.first_name)) = lower(f) and lower(btrim(x.last_name)) = lower(l)) then
    return jsonb_build_object('ok', true, 'again', true, 'class_name', s.class_name, 'first', f);
  end if;

  -- Her open seat in this class: this session first, then this date, then
  -- one she hasn't dated yet. Never a seat another scan already used.
  select e.id into e_id
    from public.enrollments e
   where e.class_slug = s.class_slug
     and e.status in ('owed', 'booked')
     and lower(btrim(e.student_email)) = em
     and not exists (select 1 from public.attendance x where x.enrollment_id = e.id)
   order by (e.session_id is not distinct from s.id) desc,
            (e.session_on is not distinct from s.session_date) desc, e.created_at
   limit 1;

  -- Same name, not matched yet: she is fixing a mistyped email, or her
  -- purchase has reached the ledger since. Update that scan, don't add one.
  select x.id into a from public.attendance x
   where x.session_id = s.id and not x.matched
     and lower(btrim(x.first_name)) = lower(f) and lower(btrim(x.last_name)) = lower(l)
   order by (lower(coalesce(x.email, '')) = em) desc limit 1;

  if a.id is not null then
    update public.attendance
       set email = em, enrollment_id = e_id, matched = e_id is not null
     where id = a.id;
  else
    insert into public.attendance (session_id, class_slug, class_name, session_date,
                                   first_name, last_name, email, enrollment_id, matched)
    values (s.id, s.class_slug, s.class_name, s.session_date, f, l, em, e_id, e_id is not null);
  end if;

  if e_id is not null then
    update public.enrollments
       set status = 'taken', session_on = s.session_date, session_id = s.id
     where id = e_id;
  end if;
  return jsonb_build_object('ok', true, 'again', false, 'class_name', s.class_name, 'first', f);
end
$ci$;
revoke all on function public.check_in_by_email(uuid, text, text) from public;
grant execute on function public.check_in_by_email(uuid, text, text) to anon, authenticated;

-- The old name-only check-in. A phone may still have the old page open, so it
-- keeps saving the scan, but a name alone no longer closes anyone's class:
-- the scan goes to Unmatched check-ins for Erika to link.
create or replace function public.check_in(p_session uuid, p_first text, p_last text)
returns jsonb
language plpgsql security definer set search_path = public
as $old$
declare
  s     record;
  f     text := btrim(coalesce(p_first, ''));
  l     text := btrim(coalesce(p_last, ''));
  today date := (now() at time zone 'America/Chicago')::date;
begin
  select id, class_slug, class_name, session_date into s
    from public.class_sessions where id = p_session;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_session'); end if;
  if s.session_date is null or today < s.session_date or today > s.session_date + 1 then
    return jsonb_build_object('ok', false, 'reason', 'not_today');
  end if;
  if f = '' or l = '' then return jsonb_build_object('ok', false, 'reason', 'need_both_names'); end if;
  if exists (select 1 from public.attendance x where x.session_id = s.id
               and lower(btrim(x.first_name)) = lower(f) and lower(btrim(x.last_name)) = lower(l)) then
    return jsonb_build_object('ok', true, 'again', true, 'class_name', s.class_name, 'first', f);
  end if;
  insert into public.attendance (session_id, class_slug, class_name, session_date, first_name, last_name, matched)
  values (s.id, s.class_slug, s.class_name, s.session_date, f, l, false);
  return jsonb_build_object('ok', true, 'again', false, 'class_name', s.class_name, 'first', f);
end
$old$;

-- ------------------------------------------------ Unmatched check-ins ------
-- As before, plus the email she typed, and people with the same name first.
create or replace function public.unmatched_checkins()
returns jsonb
language plpgsql security definer set search_path = public
as $un$
declare out jsonb;
begin
  if not public.quinta_is_erika() then return jsonb_build_object('ok', false, 'reason', 'not_allowed'); end if;
  select coalesce(jsonb_agg(row_to_json(r)::jsonb order by r.created_at desc), '[]'::jsonb) into out
    from (
      select a.id, a.created_at, a.class_slug, a.class_name, a.session_date,
             a.first_name, a.last_name, a.email,
             (select coalesce(jsonb_agg(jsonb_build_object(
                       'id', e.id, 'student_name', e.student_name, 'student_email', e.student_email,
                       'status', e.status, 'source', e.source, 'bundle_key', e.bundle_key)
                     order by (lower(btrim(e.student_name)) = lower(btrim(a.first_name || ' ' || a.last_name))) desc,
                              e.created_at), '[]'::jsonb)
                from public.enrollments e
               where e.class_slug = a.class_slug and e.status in ('owed', 'booked')
                 and not exists (select 1 from public.attendance x where x.enrollment_id = e.id)
             ) as candidates
        from public.attendance a
       where a.matched = false and a.dismissed_at is null
    ) r;
  return jsonb_build_object('ok', true, 'rows', out);
end
$un$;

-- As before, plus: remembers which session the seat was used in.
create or replace function public.link_checkin(p_attendance uuid, p_enrollment uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $lk$
declare a record; e record;
begin
  if not public.quinta_is_erika() then return jsonb_build_object('ok', false, 'reason', 'not_allowed'); end if;
  select * into a from public.attendance where id = p_attendance;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_checkin'); end if;
  if a.matched then return jsonb_build_object('ok', true, 'already', true); end if;
  select * into e from public.enrollments where id = p_enrollment for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_enrollment'); end if;
  if e.class_slug <> a.class_slug then
    return jsonb_build_object('ok', false, 'reason', 'different_class',
                              'checkin_class', a.class_slug, 'enrollment_class', e.class_slug);
  end if;
  if exists (select 1 from public.attendance x where x.enrollment_id = p_enrollment) then
    return jsonb_build_object('ok', false, 'reason', 'seat_already_used');
  end if;
  update public.attendance set enrollment_id = p_enrollment, matched = true where id = p_attendance;
  update public.enrollments
     set status = 'taken', session_on = coalesce(a.session_date, session_on), session_id = a.session_id
   where id = p_enrollment and status in ('owed', 'booked');
  return jsonb_build_object('ok', true, 'class_slug', a.class_slug);
end
$lk$;

-- ------------------------------------------ what the student page reads ----
create or replace function public.admin_student_book()
returns jsonb
language plpgsql security definer set search_path = public
as $book$
begin
  if not public.quinta_is_erika() then return jsonb_build_object('ok', false, 'reason', 'not_allowed'); end if;
  return jsonb_build_object('ok', true,
    'rows', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'created_at', e.created_at, 'student_name', e.student_name, 'student_email', e.student_email,
        'class_slug', e.class_slug, 'class_name', e.class_name, 'source', e.source, 'bundle_key', e.bundle_key,
        'order_ref', e.order_ref, 'amount_cents', e.amount_cents, 'ref_code', e.ref_code, 'status', e.status,
        'session_on', e.session_on, 'session_id', e.session_id, 'attending', e.attending, 'notes', e.notes, 'follow_up_on', e.follow_up_on)
        order by e.created_at), '[]'::jsonb) from public.enrollments e),
    'log', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', g.id, 'created_at', g.created_at, 'student_email', g.student_email, 'enrollment_id', g.enrollment_id,
        'kind', g.kind, 'class_slug', g.class_slug, 'session_on', g.session_on, 'session_id', g.session_id,
        'cents', g.cents, 'happened_on', g.happened_on, 'stripe_ref', g.stripe_ref, 'note', g.note)
        order by g.created_at), '[]'::jsonb) from public.student_log g where g.undone_at is null),
    'scans', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'created_at', a.created_at, 'session_id', a.session_id, 'class_slug', a.class_slug,
        'session_date', a.session_date, 'first_name', a.first_name, 'last_name', a.last_name, 'email', a.email,
        'enrollment_id', a.enrollment_id, 'matched', a.matched, 'dismissed_at', a.dismissed_at)
        order by a.created_at), '[]'::jsonb) from public.attendance a),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', cs.id, 'class_slug', cs.class_slug, 'class_name', cs.class_name, 'session_date', cs.session_date,
        'start_time', cs.start_time, 'format', cs.format, 'status', cs.status, 'instructor_name', cs.instructor_name)
        order by cs.session_date, cs.start_time), '[]'::jsonb)
        from public.class_sessions cs where cs.class_slug is not null and cs.session_date is not null));
end
$book$;

-- ----------------------------------------------- what the page can change --
-- One seat, one action:
--   came          Erika marks her in by hand (no phone, no scan)
--   unlink        that scan wasn't her: the scan goes back to Unmatched
--   missed_keep   didn't come; the class stays hers to rebook
--   missed_final  didn't come; no make-up class
--   move          new date (p_on), or no date yet (p_on null)
--   refund        money already sent back in Stripe. This records it; it
--                 never moves money. p_release frees the seat as well.
create or replace function public.admin_seat_mark(
  p_enrollment uuid, p_action text, p_on date default null, p_cents integer default null,
  p_note text default null, p_release boolean default false, p_stripe text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $mark$
declare
  e       record;
  before  jsonb;
  note_t  text := nullif(btrim(coalesce(p_note, '')), '');
  k       text;
  day     date;
  paid    integer;
  back    integer;
  okey    text;
  later   date := ((now() at time zone 'America/Chicago')::date + interval '1 month')::date;
begin
  if not public.quinta_is_erika() then return jsonb_build_object('ok', false, 'reason', 'not_allowed'); end if;
  select * into e from public.enrollments where id = p_enrollment for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_seat'); end if;
  if e.status in ('refunded', 'pending') and p_action <> 'refund' then
    return jsonb_build_object('ok', false, 'reason', 'seat_is_' || e.status);
  end if;
  before := jsonb_build_object('status', e.status, 'session_on', e.session_on, 'session_id', e.session_id,
                               'follow_up_on', e.follow_up_on);
  day := coalesce(e.session_on, p_on);

  if p_action = 'came' then
    day := coalesce(p_on, e.session_on);
    if day is null then return jsonb_build_object('ok', false, 'reason', 'need_date'); end if;
    if e.status = 'taken' then return jsonb_build_object('ok', true, 'already', true); end if;
    k := 'came';
    update public.enrollments
       set status = 'taken', session_on = day,
           session_id = case when e.session_on is not distinct from day then e.session_id end
     where id = e.id;

  elsif p_action = 'unlink' then
    if not exists (select 1 from public.attendance where enrollment_id = e.id) then
      return jsonb_build_object('ok', false, 'reason', 'no_scan');
    end if;
    k := 'unlinked';
    update public.attendance set enrollment_id = null, matched = false, dismissed_at = null where enrollment_id = e.id;
    update public.enrollments set status = 'booked' where id = e.id;

  elsif p_action in ('missed_keep', 'missed_final') then
    if exists (select 1 from public.attendance where enrollment_id = e.id) then
      return jsonb_build_object('ok', false, 'reason', 'she_signed_in');
    end if;
    if day is null then return jsonb_build_object('ok', false, 'reason', 'need_date'); end if;
    k := 'missed';
    if p_action = 'missed_keep' then
      update public.enrollments set status = 'owed', session_on = null, session_id = null, follow_up_on = later where id = e.id;
    else
      update public.enrollments set status = 'expired', session_on = day where id = e.id;
    end if;

  elsif p_action = 'move' then
    if e.status = 'taken' then return jsonb_build_object('ok', false, 'reason', 'already_taken'); end if;
    k := 'moved'; day := e.session_on;
    update public.enrollments
       set status = case when p_on is null then 'owed' else 'booked' end, session_on = p_on, session_id = null,
           follow_up_on = case when p_on is null then later else follow_up_on end
     where id = e.id;

  elsif p_action = 'refund' then
    if coalesce(p_cents, 0) <= 0 then return jsonb_build_object('ok', false, 'reason', 'need_amount'); end if;
    -- Never more than the whole order brought in, less what already went back.
    okey := split_part(coalesce(e.order_ref, e.id::text), ':', 1);
    select coalesce(sum(o.amount_cents), 0) into paid from public.enrollments o
     where split_part(coalesce(o.order_ref, o.id::text), ':', 1) = okey;
    select coalesce(sum(g.cents), 0) into back from public.student_log g
      join public.enrollments o on o.id = g.enrollment_id
     where g.kind = 'refund' and g.undone_at is null
       and split_part(coalesce(o.order_ref, o.id::text), ':', 1) = okey;
    if back + p_cents > paid then
      return jsonb_build_object('ok', false, 'reason', 'more_than_paid', 'left', paid - back);
    end if;
    if p_stripe is not null and exists (select 1 from public.student_log g
          where g.stripe_ref = p_stripe and g.undone_at is null) then
      return jsonb_build_object('ok', false, 'reason', 'already_recorded');
    end if;
    k := 'refund';
    if p_release then update public.enrollments set status = 'refunded' where id = e.id; end if;

  else
    return jsonb_build_object('ok', false, 'reason', 'unknown_action');
  end if;

  insert into public.student_log (student_email, enrollment_id, kind, class_slug, session_on, session_id,
                                  cents, happened_on, stripe_ref, note, prev)
  values (e.student_email, e.id, k, e.class_slug, day,
          case when e.session_on is not distinct from day then e.session_id end,
          case when k = 'refund' then p_cents end,
          case when k = 'refund' then coalesce(p_on, (now() at time zone 'America/Chicago')::date) end,
          case when k = 'refund' then p_stripe end, note_t, before);
  return jsonb_build_object('ok', true);
end
$mark$;

create or replace function public.admin_student_note(p_email text, p_note text, p_enrollment uuid default null)
returns jsonb
language plpgsql security definer set search_path = public
as $note$
declare slug text; day date;
begin
  if not public.quinta_is_erika() then return jsonb_build_object('ok', false, 'reason', 'not_allowed'); end if;
  if btrim(coalesce(p_note, '')) = '' then return jsonb_build_object('ok', false, 'reason', 'need_note'); end if;
  if p_enrollment is not null then
    select class_slug, session_on into slug, day from public.enrollments
     where id = p_enrollment and lower(btrim(student_email)) = lower(btrim(p_email));
    if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_seat'); end if;
  end if;
  insert into public.student_log (student_email, enrollment_id, kind, class_slug, session_on, note)
  values (lower(btrim(p_email)), p_enrollment, 'note', slug, day, btrim(p_note));
  return jsonb_build_object('ok', true);
end
$note$;

-- Change when to follow up on a class. Null puts it back to no reminder.
create or replace function public.admin_seat_follow(p_enrollment uuid, p_on date default null)
returns jsonb
language plpgsql security definer set search_path = public
as $fu$
begin
  if not public.quinta_is_erika() then return jsonb_build_object('ok', false, 'reason', 'not_allowed'); end if;
  update public.enrollments set follow_up_on = p_on where id = p_enrollment;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_seat'); end if;
  return jsonb_build_object('ok', true);
end
$fu$;

-- Undo one entry. Only the newest change to a seat can be undone, so the seat
-- goes back to exactly how it stood. The entry is kept, just marked undone.
create or replace function public.admin_log_undo(p_log uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $undo$
declare g record; e record;
begin
  if not public.quinta_is_erika() then return jsonb_build_object('ok', false, 'reason', 'not_allowed'); end if;
  select * into g from public.student_log where id = p_log and undone_at is null for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_entry'); end if;
  if g.kind = 'unlinked' then
    return jsonb_build_object('ok', false, 'reason', 'use_unmatched');   -- link the scan again there
  end if;
  if g.kind <> 'note' and g.enrollment_id is not null and g.prev is not null then
    if exists (select 1 from public.student_log n where n.enrollment_id = g.enrollment_id
                 and n.kind <> 'note' and n.undone_at is null and n.created_at > g.created_at) then
      return jsonb_build_object('ok', false, 'reason', 'newer_change');
    end if;
    if exists (select 1 from public.attendance a where a.enrollment_id = g.enrollment_id
                 and a.created_at > g.created_at) and g.kind <> 'refund' then
      return jsonb_build_object('ok', false, 'reason', 'newer_change');
    end if;
    update public.enrollments
       set status = g.prev ->> 'status', session_on = (g.prev ->> 'session_on')::date,
           session_id = (g.prev ->> 'session_id')::uuid, follow_up_on = (g.prev ->> 'follow_up_on')::date
     where id = g.enrollment_id;
  end if;
  update public.student_log set undone_at = now() where id = g.id;
  return jsonb_build_object('ok', true);
end
$undo$;

-- ------------------------------------ admin_sales(): refunds and misses ----
-- Same as 2026-11-10-admin-sales.sql plus four fields at the end of each row.
create or replace function public.admin_sales()
returns jsonb
language plpgsql security definer set search_path = public
as $sales$
declare sales jsonb; teachers jsonb;
begin
  if not public.quinta_is_erika() then return jsonb_build_object('ok', false, 'reason', 'not_allowed'); end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', e.id, 'created_at', e.created_at, 'student_name', e.student_name, 'student_email', e.student_email,
           'class_slug', e.class_slug, 'class_name', e.class_name, 'source', e.source, 'bundle_key', e.bundle_key,
           'order_ref', e.order_ref, 'amount_cents', e.amount_cents, 'ref_code', e.ref_code, 'status', e.status,
           'session_on', e.session_on, 'utm_source', e.utm_source, 'utm_campaign', e.utm_campaign,
           'session_id', e.session_id,
           'refund_cents', (select coalesce(sum(g.cents), 0) from public.student_log g
                             where g.enrollment_id = e.id and g.kind = 'refund' and g.undone_at is null),
           'refunded_on', (select max(g.happened_on) from public.student_log g
                             where g.enrollment_id = e.id and g.kind = 'refund' and g.undone_at is null),
           'missed_on', (select min(g.session_on) from public.student_log g
                             where g.enrollment_id = e.id and g.kind = 'missed' and g.undone_at is null))
         order by e.created_at desc), '[]'::jsonb)
    into sales from public.enrollments e;
  select coalesce(jsonb_object_agg(t.class_slug, t.teacher), '{}'::jsonb) into teachers
    from (select distinct on (cs.class_slug) cs.class_slug,
                 coalesce(nullif(cs.instructor_name, ''), cs.instructor_email) as teacher
            from public.class_sessions cs where cs.class_slug is not null
           order by cs.class_slug, cs.session_date desc) t
   where t.teacher is not null;
  return jsonb_build_object('ok', true, 'rows', sales, 'teachers', teachers);
end
$sales$;

-- --------------------------------------------------------------- grants ----
do $g$
declare f text;
begin
  foreach f in array array[
    'unmatched_checkins()', 'link_checkin(uuid, uuid)', 'admin_student_book()', 'admin_sales()',
    'admin_seat_mark(uuid, text, date, integer, text, boolean, text)',
    'admin_student_note(text, text, uuid)', 'admin_log_undo(uuid)',
    'admin_seat_follow(uuid, date)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end
$g$;

notify pgrst, 'reload schema';   -- let the site see the new functions right away

-- Check (expect "not_allowed" - the SQL editor isn't signed in as Erika):
select public.admin_student_book() ->> 'reason' as should_say_not_allowed;
