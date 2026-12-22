-- ===========================================================================
--  FACULTY DOCUMENT UPLOADS (22 Dec 2026)
--  Run this ONCE in the Supabase SQL editor. Safe to run twice.
--
--  WHY: "My documents" in the faculty portal was built, but the two things it
--  saves into were never created, so no signed agreement or media release
--  could be uploaded. This makes both:
--
--  1. storage bucket "faculty-docs" - the files. PRIVATE: no public address,
--     only one-minute links. PDF, PNG or JPG, up to 15 MB.
--  2. public.faculty_documents - one row per file: who sent it and what it is.
--
--  WHO CAN SEE WHAT: an instructor, only her own. Erika, everyone's.
--  WHO CAN UPLOAD: someone on the faculty list, into her own folder only.
--  WHO CAN REMOVE: only the person who uploaded it. A signed-out visitor can
--  do nothing at all.
--
--  Uploading is not signing. faculty.agreement_signed_on and
--  media_release_signed_on are not touched here; Erika still sets those.
-- ===========================================================================

create table if not exists public.faculty_documents (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid(),
  instructor_email  text not null,
  instructor_name   text,
  kind              text not null check (kind in ('agreement', 'media_release', 'other')),
  label             text check (length(label) <= 80),
  file_path         text not null unique,
  file_name         text not null check (length(file_name) <= 255),
  size_bytes        bigint,
  uploaded_at       timestamptz not null default now()
);

create index if not exists faculty_documents_user_idx on public.faculty_documents (user_id);

alter table public.faculty_documents enable row level security;

drop policy if exists "faculty docs: read own, Erika reads all" on public.faculty_documents;
drop policy if exists "faculty docs: add own"                   on public.faculty_documents;
drop policy if exists "faculty docs: remove own"                on public.faculty_documents;

create policy "faculty docs: read own, Erika reads all"
  on public.faculty_documents for select to authenticated
  using (user_id = auth.uid()
         or lower(auth.jwt() ->> 'email') = 'erika@quintaand.co');

-- Her own id, her own email, a file in her own folder, and she is on the
-- faculty list (a login alone isn't enough).
create policy "faculty docs: add own"
  on public.faculty_documents for insert to authenticated
  with check (user_id = auth.uid()
              and instructor_email = lower(auth.jwt() ->> 'email')
              and split_part(file_path, '/', 1) = auth.uid()::text
              and exists (select 1 from public.faculty f
                           where lower(f.email) = lower(auth.jwt() ->> 'email')));

create policy "faculty docs: remove own"
  on public.faculty_documents for delete to authenticated
  using (user_id = auth.uid());

-- RLS decides which rows; the grant decides whether the role reaches the
-- table at all. No update for anyone: to change a file, remove it and resend.
revoke all on public.faculty_documents from anon, authenticated;
grant select, insert, delete on public.faculty_documents to authenticated;
grant select, insert, update, delete on public.faculty_documents to service_role;

-- --- the files --------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('faculty-docs', 'faculty-docs', false, 15728640,
        array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "faculty-docs: read own, Erika reads all" on storage.objects;
drop policy if exists "faculty-docs: add own"                   on storage.objects;
drop policy if exists "faculty-docs: remove own"                on storage.objects;

create policy "faculty-docs: read own, Erika reads all"
  on storage.objects for select to authenticated
  using (bucket_id = 'faculty-docs'
         and ((storage.foldername(name))[1] = auth.uid()::text
              or lower(auth.jwt() ->> 'email') = 'erika@quintaand.co'));

create policy "faculty-docs: add own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'faculty-docs'
              and (storage.foldername(name))[1] = auth.uid()::text
              and exists (select 1 from public.faculty f
                           where lower(f.email) = lower(auth.jwt() ->> 'email')));

create policy "faculty-docs: remove own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'faculty-docs'
         and (storage.foldername(name))[1] = auth.uid()::text);

-- Tell the API about the new table right away.
notify pgrst, 'reload schema';

-- Check: three rows. Private bucket, 3 table rules, 3 file rules.
select 'faculty-docs bucket' as what,
       case when public then 'PUBLIC - tell Claude' else 'private' end as detail
  from storage.buckets where id = 'faculty-docs'
union all
select 'rules on faculty_documents', count(*)::text
  from pg_policies where schemaname = 'public' and tablename = 'faculty_documents'
union all
select 'rules on the files', count(*)::text
  from pg_policies where schemaname = 'storage' and tablename = 'objects'
   and policyname like 'faculty-docs:%';
