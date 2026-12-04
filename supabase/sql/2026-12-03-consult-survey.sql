-- ===========================================================================
--  Private consulting surveys  —  run this ONCE in the Supabase SQL editor.
--  Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
--
--  WHAT IT DOES
--  One table for every private-consulting survey (first: Nik Sallie, 3 Dec
--  2026, page /consult/nik/). The "client" column says whose survey a row is.
--  Visitors can only ADD a row. Nobody can read, change or delete answers
--  with the public key, so the survey page holds nothing private. You read
--  answers here in the dashboard with the queries at the bottom.
--
--  Answers are private: never copy them into the quinta-co repo.
-- ===========================================================================

create table if not exists public.consult_survey (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  client      text not null,            -- e.g. 'nik-sallie' ('-test' on ?test rows)
  respondent  text,                     -- name she typed
  email       text,
  answers     jsonb not null,           -- { question_id: { q: "...", a: ... } }
  user_agent  text
);

create index if not exists consult_survey_client_idx on public.consult_survey (client, created_at desc);

-- --- security -------------------------------------------------------------
-- RLS on, one policy: the public may INSERT only. No select policy exists,
-- so reads are refused even with the public key in hand.
alter table public.consult_survey enable row level security;

drop policy if exists "anon can send a consult survey" on public.consult_survey;
create policy "anon can send a consult survey"
  on public.consult_survey
  for insert
  to anon, authenticated
  with check (char_length(client) <= 60 and pg_column_size(answers) < 200000);

grant insert on public.consult_survey to anon, authenticated;
-- new tables give the service role nothing; grant it so future functions work
grant all on public.consult_survey to service_role;

-- ===========================================================================
--  READING ANSWERS
-- ===========================================================================

-- 1. Who has sent one
-- select created_at, client, respondent, email from public.consult_survey order by created_at desc;

-- 2. Nik's answers, one row per question, in a readable list
-- select key as question_id, answers->key->>'q' as question, answers->key->'a' as answer
-- from public.consult_survey, jsonb_object_keys(answers) as key
-- where client = 'nik-sallie'
-- order by created_at desc;

-- 3. Clear out test rows (sent from the page with ?test)
-- delete from public.consult_survey where client like '%-test';
