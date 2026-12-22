-- Send the day-before class reminders at 9 AM. Run once in the SQL editor,
-- after the class-reminders function is deployed.
--
-- WHY
-- GitHub's timer runs hours late, so teachers' reminders could land any time
-- in the day. The database has its own clock that runs on the minute.
--
-- WHAT IT DOES
-- On the hour, 14:00 to 23:00 and 00:00 UTC, calls the class-reminders
-- function. That covers 9 AM to 6 PM in Dallas, summer and winter. The
-- function checks the Dallas hour itself, so the 8 AM call in winter sends
-- nothing. The first call at 9 AM sends the emails. The later ones only pick
-- up a class added that day, or one that failed the first time.
--
-- TO TURN IT OFF:   select cron.unschedule('class-reminders-9am');
-- TO SEE ITS RUNS:  select * from cron.job_run_details order by start_time desc limit 20;
-- Safe to run more than once: the same name replaces the old timer.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'class-reminders-9am',
  '0 0,14-23 * * *',
  $$
  select net.http_post(
    url := 'https://pmpaslevwimofohirves.supabase.co/functions/v1/class-reminders',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Should say one timer, on.
select jobname, schedule, active from cron.job where jobname = 'class-reminders-9am';
