/* CLASS REMINDERS - the day-before email to teachers, at 9 AM (22 Dec 2026).

   Supabase's own clock calls this on the hour (see
   supabase/sql/2026-12-22-class-reminders-9am.sql). It emails the teacher of
   each of tomorrow's classes, once. reminders.mjs has the email and the rules.

   Nothing about who, what, or when comes from the caller, and the answer
   holds only counts. So a stranger calling it could at most set off the
   day's own reminders, between 9 AM and 6:59 PM, once.

   POST            sends what is due
   POST ?dry_run=1 says how many classes are due, sends nothing

   Deploy with --no-verify-jwt, both files (index.ts and reminders.mjs).
   Secrets: RESEND_API_KEY (already set for the booking emails).
   SUPABASE_SERVICE_ROLE_KEY is there by default. */
import { run } from "./reminders.mjs";

Deno.serve(async (req: Request) => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const done = await run({
      fetch,
      env: {
        SUPABASE_SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
        RESEND_API_KEY: Deno.env.get("RESEND_API_KEY"),
        DRY_RUN: new URL(req.url).searchParams.has("dry_run") ? "1" : "",
      },
    });
    return json(done);
  } catch (e) {
    // The details go to the function's own log, not to the caller.
    console.error("class-reminders failed:", e instanceof Error ? e.message : e);
    return json({ error: "failed" }, 500);
  }
});
