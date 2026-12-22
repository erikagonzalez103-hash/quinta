/**
 * Quinta & Co. — the day-before reminder to teachers, run from GitHub
 *
 * The backup. The email, the rules, and how it avoids sending twice are all
 * in supabase/functions/class-reminders/reminders.mjs, which Supabase's own
 * clock runs at 9 AM Dallas time.
 *
 * SECRETS (already in GitHub for the waitlist alerts)
 *   SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY
 *
 * RUN BY HAND
 *   node tools/class-reminders.mjs --dry-run    says who it would email, sends nothing
 */
import { run } from "../supabase/functions/class-reminders/reminders.mjs";

if (import.meta.url === `file://${process.argv[1]}`) {
  const env = { ...process.env, DRY_RUN: process.argv.includes("--dry-run") ? "1" : "" };
  run({ fetch: globalThis.fetch, env })
    .then((r) => console.log(`Done — ${r.sent} accepted, ${r.already} already reminded.`))
    .catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
}
