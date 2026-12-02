-- ===========================================================================
-- Webinars: registration + contacts + email log (2 Dec 2026)
--
-- First milestone of the Webinar Command Center (WEBINAR-APP-BRIEF.md):
-- a visitor registers on /webinar/?w=<slug>, she is saved as a contact and
-- tagged "registered", and tools/webinar-emails.mjs (GitHub Actions, every
-- 15 minutes) sends her the confirmation through Resend.
--
-- FOUR TABLES
--   webinars               one row per webinar. You create these by hand in
--                          the Supabase Table Editor for now (an admin page
--                          comes later).
--   webinar_contacts       one row per person, however many webinars she
--                          registers for. The "CRM-lite" from the brief.
--   webinar_registrations  one row per person per webinar, with her status:
--                          registered / attended / no_show / converted.
--   webinar_emails         every email the app has sent (or deliberately
--                          skipped), one per registration per kind. The
--                          unique key is what makes a double-send impossible.
--
-- WHAT THE PUBLIC PAGE MAY DO
--   - read a published webinar's title, time and description (not its join
--     link: that only goes out by email, to people who registered)
--   - call register_for_webinar(). It cannot read, list or change any
--     contact, registration or email - not even its own.
-- Everything else is service-role only (the email job, and later the
-- dashboard).
--
-- Run once in the Supabase SQL Editor. Safe to run twice.
-- ===========================================================================

create table if not exists public.webinars (
  id            bigserial primary key,
  created_at    timestamptz not null default now(),
  slug          text not null unique,          -- the ?w= in the page address
  title         text not null,
  subtitle      text,
  description   text,                          -- a short paragraph for the page
  learn         text[] not null default '{}',  -- "What you'll learn" bullets
  host          text not null default 'Erika Gonzalez Harrison',
  starts_at     timestamptz not null,
  duration_min  integer not null default 60,
  join_url      text,                          -- Zoom/Meet link; email only, never on the page
  replay_url    text,
  cta_1_text    text,
  cta_1_url     text,
  cta_2_text    text,
  cta_2_url     text,
  published     boolean not null default false, -- false = the page says "not found"
  constraint webinars_slug_shape check (slug ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  constraint webinars_duration check (duration_min between 10 and 480)
);

create table if not exists public.webinar_contacts (
  id          bigserial primary key,
  created_at  timestamptz not null default now(),
  email       text not null unique,          -- always stored lowercased
  name        text not null,
  phone       text,
  tags        text[] not null default '{}',
  notes       text,
  constraint webinar_contacts_email check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and email = lower(email))
);

create table if not exists public.webinar_registrations (
  id             bigserial primary key,
  contact_id     bigint not null references public.webinar_contacts(id) on delete cascade,
  webinar_id     bigint not null references public.webinars(id) on delete cascade,
  status         text not null default 'registered'
                 check (status in ('registered', 'attended', 'no_show', 'converted')),
  registered_at  timestamptz not null default now(),
  attended_at    timestamptz,
  src            text,              -- which link brought her (e.g. "ig-bio")
  utm_source     text,
  utm_medium     text,
  utm_campaign   text,
  utm_content    text,
  unique (contact_id, webinar_id)
);

create table if not exists public.webinar_emails (
  id               bigserial primary key,
  registration_id  bigint not null references public.webinar_registrations(id) on delete cascade,
  kind             text not null check (kind in
                   ('confirmation', 'reminder_24h', 'reminder_1h', 'attendee_followup', 'noshow_followup')),
  created_at       timestamptz not null default now(),
  sent_at          timestamptz,     -- null when skipped
  skipped_reason   text,            -- why it deliberately wasn't sent
  resend_id        text,            -- Resend's id, for opens/clicks later
  opened_at        timestamptz,
  clicked_at       timestamptz,
  unique (registration_id, kind)
);

-- ------------------------------------------------------------- who may do what

alter table public.webinars              enable row level security;
alter table public.webinar_contacts      enable row level security;
alter table public.webinar_registrations enable row level security;
alter table public.webinar_emails        enable row level security;

revoke all on public.webinars, public.webinar_contacts,
              public.webinar_registrations, public.webinar_emails
  from anon, authenticated;

-- The page may read only these columns, and only of published webinars.
grant select (slug, title, subtitle, description, learn, host, starts_at, duration_min, published)
  on public.webinars to anon, authenticated;
drop policy if exists "published webinars are public" on public.webinars;
create policy "published webinars are public" on public.webinars
  for select to anon, authenticated using (published);

-- New tables give the service role nothing in this project (see
-- 2026-10-06-service-role-ledger-grants.sql), so the email job needs this.
grant select, insert, update, delete on public.webinars, public.webinar_contacts,
  public.webinar_registrations, public.webinar_emails to service_role;
grant usage on sequence public.webinars_id_seq, public.webinar_contacts_id_seq,
  public.webinar_registrations_id_seq, public.webinar_emails_id_seq to service_role;

-- ------------------------------------------------------------- registering
--
-- One call does the whole thing, so the page never needs to read contacts.
-- Returns:
--   'registered'  new registration - a confirmation will follow
--   'already'     this email is already registered for this webinar
--   'closed'      no such published webinar, or it has already started
--
-- A returning contact keeps the name and phone she gave first: the form has
-- no login, so letting it overwrite them would let anyone who knows her email
-- rename her. A phone is only filled in if we had none.

create or replace function public.register_for_webinar(
  p_slug text, p_name text, p_email text, p_phone text default null,
  p_src text default null, p_utm_source text default null, p_utm_medium text default null,
  p_utm_campaign text default null, p_utm_content text default null
) returns text
language plpgsql security definer set search_path = public as $$
declare
  w_id bigint; c_id bigint; r_id bigint;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name  text := trim(coalesce(p_name, ''));
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  select id into w_id from webinars
   where slug = p_slug and published and starts_at > now();
  if w_id is null then return 'closed'; end if;

  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then
    raise exception 'That email address does not look right' using errcode = '22023';
  end if;
  if length(v_name) not between 1 and 120 then
    raise exception 'Please give a name' using errcode = '22023';
  end if;
  if v_phone is not null and (length(v_phone) > 30 or v_phone !~ '^[0-9+() .-]+$') then
    raise exception 'That phone number does not look right' using errcode = '22023';
  end if;

  insert into webinar_contacts (email, name, phone, tags)
  values (v_email, v_name, v_phone, array['registered'])
  on conflict (email) do update
     set phone = coalesce(webinar_contacts.phone, excluded.phone),
         tags  = case when 'registered' = any(webinar_contacts.tags) then webinar_contacts.tags
                      else webinar_contacts.tags || 'registered' end
  returning id into c_id;

  insert into webinar_registrations
    (contact_id, webinar_id, src, utm_source, utm_medium, utm_campaign, utm_content)
  values (c_id, w_id, left(p_src, 40), left(p_utm_source, 200), left(p_utm_medium, 200),
          left(p_utm_campaign, 200), left(p_utm_content, 200))
  on conflict (contact_id, webinar_id) do nothing
  returning id into r_id;

  return case when r_id is null then 'already' else 'registered' end;
end $$;

revoke all on function public.register_for_webinar(text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.register_for_webinar(text, text, text, text, text, text, text, text, text)
  to anon, authenticated;

-- ------------------------------------------------------------- what the email job reads
--
-- Registrations that have no confirmation row yet. The job sends (or skips)
-- each one and writes the row, so it drops off this list.

create or replace view public.webinar_confirmations_due
with (security_invoker = true) as
select r.id            as registration_id,
       r.registered_at,
       c.name, c.email,
       w.slug, w.title, w.starts_at, w.duration_min, w.join_url, w.host
  from public.webinar_registrations r
  join public.webinar_contacts c on c.id = r.contact_id
  join public.webinars w         on w.id = r.webinar_id
 where not exists (select 1 from public.webinar_emails e
                    where e.registration_id = r.id and e.kind = 'confirmation')
 order by r.registered_at;

revoke all on public.webinar_confirmations_due from anon, authenticated;
grant select on public.webinar_confirmations_due to service_role;

-- ------------------------------------------------------------- a test webinar
--
-- Lives at https://quintaand.co/webinar/?w=test, two weeks from whenever this
-- runs. Change anything about it in Table Editor -> webinars. To hide it,
-- untick "published".

insert into public.webinars (slug, title, subtitle, description, learn, starts_at, duration_min)
values ('test',
        'Test webinar',
        'For checking the registration page - not for sharing',
        'A practice run of the webinar sign-up, so we can see the whole round trip work before a real one goes out.',
        array['That the page saves your registration',
              'That the confirmation email arrives',
              'That the date and time read right in your inbox'],
        date_trunc('hour', now() + interval '14 days'),
        60)
on conflict (slug) do nothing;

-- Useful in the SQL Editor:
--   who registered for what
-- select w.slug, c.name, c.email, r.status, r.registered_at
--   from webinar_registrations r join webinar_contacts c on c.id = r.contact_id
--   join webinars w on w.id = r.webinar_id order by r.registered_at desc;
--   what was emailed
-- select * from webinar_emails order by created_at desc;
