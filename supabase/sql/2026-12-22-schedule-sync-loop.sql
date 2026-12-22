-- Stop the schedule sync from setting itself off. Run once in the SQL editor.
--
-- THE BUG (22 Dec 2026)
-- Saving or canceling a class fires the "class-session-sync" webhook, which
-- runs the schedule-sync Worker. The Worker rebuilds the class in Cal.com and
-- then writes its answer back to class_sessions, one row per date. The webhook
-- fired on ANY update, so each of those write-backs ran the Worker again, once
-- per row, and each of those runs did the same. One save became dozens of runs
-- in a few seconds, until Cal.com refused every request (429, too many).
--
-- For up to a minute after that, Cal.com refuses everything, so the next real
-- change is lost: the Worker stops with an error and nothing tries again. That
-- is how four January classes never got to Cal.com, and how Get Certified on
-- 13 January stayed on sale after it was canceled 42 seconds after a save.
--
-- WHAT THIS CHANGES
-- The webhook still fires on every new class, every delete, and every update
-- to something about the class itself. It no longer fires when only the
-- Worker's own three columns change (calcom_synced, sync_note, synced_at).
-- Saving a row again with nothing changed still runs the sync, which is how
-- tools/publish-class-edits.mjs and the portal's "Try again" ask for one.
--
-- The webhook's address and secret are carried over by the database itself.
-- They are not in this file and are not shown.
--
-- If this webhook is ever edited under Database > Webhooks in Supabase, that
-- page rebuilds it to fire on every update. Run this file again afterwards.
-- Safe to run more than once.

do $$
declare
  was text;
  now_def text;
begin
  select pg_get_triggerdef(oid) into was
    from pg_trigger
   where tgrelid = 'public.class_sessions'::regclass
     and tgname = 'class-session-sync' and not tgisinternal;

  if was is null then
    raise exception 'No class-session-sync webhook on class_sessions. Nothing was changed.';
  end if;
  if was like '% UPDATE OF %' then
    raise notice 'Already fixed. Nothing was changed.';
    return;
  end if;

  now_def := replace(was, ' UPDATE ON public.class_sessions ',
    ' UPDATE OF class_slug, class_name, session_date, start_time, daypart, format, status,'
    || ' instructor_email, instructor_name ON public.class_sessions ');
  if now_def = was then
    raise exception 'The webhook is not written the way this expects. Nothing was changed.';
  end if;

  drop trigger "class-session-sync" on public.class_sessions;
  execute now_def;
end $$;

-- Should say: 1 webhook, 9 columns watched, on.
select count(*) || ' webhook, ' || max(coalesce(array_length(tgattr::int2[], 1), 0)) || ' columns watched, '
       || case when bool_and(tgenabled = 'O') then 'on' else 'NOT ON' end as result
  from pg_trigger
 where tgrelid = 'public.class_sessions'::regclass
   and tgname = 'class-session-sync' and not tgisinternal;
