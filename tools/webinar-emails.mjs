/**
 * Quinta & Co. — webinar emails
 *
 * WHAT IT DOES (first milestone: confirmations only)
 * Finds every webinar registration that hasn't had its confirmation yet,
 * emails it through Resend, and records the send in webinar_emails, which
 * takes it off the list. Reminders and follow-ups will be added here, one
 * kind at a time, and each kind gets its own row per registration.
 *
 * WHY A GITHUB JOB AND NOT A SUPABASE FUNCTION
 * Same reason as tools/waitlist-alerts.mjs: you can read it, run it by hand,
 * see every run on the Actions tab, and GitHub emails you when a run fails.
 *
 * HOW IT AVOIDS SENDING TWICE
 *   1. webinar_emails allows one row per registration per kind.
 *   2. Each send carries a Resend idempotency key built from the
 *      registration id, so even if writing the row fails after a send,
 *      Resend refuses the repeat on the next run (for 24 hours).
 *   3. The workflow never runs two copies at once.
 *
 * WHEN IT DELIBERATELY DOESN'T SEND
 *   - the webinar has already started (a "see you there" would be too late)
 *   - the registration is more than 48 hours old, which only happens after a
 *     long outage; a confirmation days later reads as broken
 * It still writes the row, with skipped_reason, so it isn't retried forever.
 *
 * SECRETS (GitHub → Settings → Secrets and variables → Actions)
 *   SUPABASE_SERVICE_ROLE_KEY  already set for the waitlist job
 *   RESEND_API_KEY             already set for the waitlist job
 *
 * RUN BY HAND
 *   SUPABASE_SERVICE_ROLE_KEY=… RESEND_API_KEY=… node tools/webinar-emails.mjs
 *   Add --dry-run to see what it would send without sending or recording.
 */

const SUPABASE_URL = "https://pmpaslevwimofohirves.supabase.co";
const SEND_FROM = "Quinta & Co. <hello@quintaand.co>";
const REPLY_TO = "hello@quintaand.co";
const SITE = "https://quintaand.co";
const CONFIRM_WITHIN_HOURS = 48;

export function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* "Thursday, December 17 at 12:00 PM Central" — every webinar is run from
   Dallas, so emails state Central time plainly rather than guessing hers. */
export function whenCentral(iso) {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", timeZone: "America/Chicago" });
  const time = d.toLocaleTimeString("en-US", {
    hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
  return `${day} at ${time} Central`;
}

/* A Google Calendar "add event" link. Works without any Google account set
   up on our side; Apple and Outlook users can still copy the time. */
export function calendarLink(r) {
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const start = new Date(r.starts_at);
  const end = new Date(start.getTime() + (r.duration_min || 60) * 60000);
  const details = r.join_url
    ? `Join here: ${r.join_url}`
    : `The join link will be in your reminder email.`;
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `${r.title} — Quinta & Co.`,
    dates: `${stamp(start)}/${stamp(end)}`,
    details,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

export function firstName(name) {
  const first = String(name || "").trim().split(/\s+/)[0];
  return first || "";
}

export function confirmSubject(r) {
  return `You're registered: ${r.title}`;
}

export function confirmHtml(r) {
  const hello = firstName(r.name) ? `${esc(firstName(r.name))},` : "Hello,";
  const join = r.join_url
    ? `<p style="margin:0 0 6px 0;"><strong style="color:#20231F;">Join here:</strong> <a href="${esc(r.join_url)}" style="color:#4F6B5C;">${esc(r.join_url)}</a></p>`
    : `<p style="margin:0 0 6px 0;"><strong style="color:#20231F;">Join link:</strong> coming in your reminder email the day before.</p>`;
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>You're registered</title></head>
<body style="font-family:Georgia,'Times New Roman',serif;background:#FAFAF6;color:#2F332E;margin:0;padding:24px;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #DCD7CB;border-radius:4px;padding:40px 36px;">
    <div style="font-size:11px;letter-spacing:.32em;color:#4F6B5C;text-transform:uppercase;margin-bottom:20px;">Quinta &amp; Co. · Live Webinar</div>
    <h1 style="font-size:26px;color:#20231F;margin:0 0 20px 0;letter-spacing:.02em;">You're registered</h1>
    <p style="margin:0 0 16px 0;line-height:1.65;">${hello}</p>
    <p style="margin:0 0 20px 0;line-height:1.65;">Your seat is saved for <strong>${esc(r.title)}</strong>.</p>
    <div style="background:#F5F2EA;border-left:2px solid #6E8B7A;padding:18px 22px;font-size:15px;line-height:1.6;margin:0 0 22px 0;">
      <p style="margin:0 0 6px 0;"><strong style="color:#20231F;">When:</strong> ${esc(whenCentral(r.starts_at))}</p>
      <p style="margin:0 0 6px 0;"><strong style="color:#20231F;">How long:</strong> ${esc(r.duration_min || 60)} minutes</p>
      ${join}
    </div>
    <p style="margin:0 0 28px 0;"><a href="${esc(calendarLink(r))}" style="display:inline-block;background:#3D544A;color:#FAFAF6;text-decoration:none;font-size:12px;letter-spacing:.14em;text-transform:uppercase;padding:13px 22px;border-radius:2px;">Add it to my calendar</a></p>
    <p style="margin:0 0 16px 0;line-height:1.65;">We'll send a reminder the day before and again an hour before we start. Can't make it live? Stay registered — everyone who registers gets the replay.</p>
    <div style="border-top:1px solid #E8E3D7;padding-top:22px;font-size:13px;color:#8A8E83;line-height:1.6;">
      Practical business &amp; AI education · Dallas, Texas &amp; online<br>
      Questions? Just reply — this address is read by a person.
    </div>
  </div></body></html>`;
}

export function confirmText(r) {
  return `${firstName(r.name) || "Hello"},

Your seat is saved for ${r.title}.

When: ${whenCentral(r.starts_at)}
How long: ${r.duration_min || 60} minutes
${r.join_url ? `Join here: ${r.join_url}` : "Join link: coming in your reminder email the day before."}

Add it to your calendar: ${calendarLink(r)}

We'll send a reminder the day before and again an hour before we start. Can't make it live? Stay registered — everyone who registers gets the replay.

Questions? Just reply — this address is read by a person.
Quinta & Co. · ${SITE}`;
}

/* ---------------------------------------------------------------- the run -- */

export async function run({ fetch, env, log = console.log, now = () => new Date() }) {
  const service = env.SUPABASE_SERVICE_ROLE_KEY;
  const resend = env.RESEND_API_KEY;
  const dryRun = !!env.DRY_RUN;

  const missing = ["SUPABASE_SERVICE_ROLE_KEY", "RESEND_API_KEY"].filter((k) => !env[k]);
  if (missing.length && !dryRun) throw new Error(`Missing secret(s): ${missing.join(", ")}`);

  const db = (path, init = {}) =>
    fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: service, Authorization: `Bearer ${service}`,
                 "Content-Type": "application/json", ...(init.headers || {}) },
    });

  const res = await db("webinar_confirmations_due?select=*");
  if (!res.ok) throw new Error(`Reading registrations failed: ${res.status} ${await res.text()}`);
  const rows = await res.json();

  if (!rows.length) { log("No new registrations."); return { sent: 0, skipped: 0 }; }
  log(`${rows.length} registration(s) waiting for a confirmation.`);

  const failures = [];
  let sent = 0, skipped = 0;

  const record = async (r, fields) => {
    if (dryRun) return;
    const ins = await db("webinar_emails", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ registration_id: r.registration_id, kind: "confirmation", ...fields }),
    });
    /* Unrecorded means it comes back next run. Resend's idempotency key stops
       a second email for 24 hours, but say so loudly rather than rely on it. */
    if (!ins.ok) failures.push(`could not record confirmation for ${r.email}: ${ins.status} ${await ins.text()}`);
  };

  for (const r of rows) {
    const t = now().getTime();
    const ageHours = (t - new Date(r.registered_at).getTime()) / 3600000;

    let skip = null;
    if (new Date(r.starts_at).getTime() <= t) skip = "webinar had already started";
    else if (ageHours > CONFIRM_WITHIN_HOURS) skip = `registered ${Math.round(ageHours)}h earlier`;

    if (skip) {
      log(`  · ${r.email} (${r.slug}) — not sending: ${skip}`);
      await record(r, { skipped_reason: skip });
      skipped++;
      continue;
    }

    if (dryRun) {
      log(`  [dry run] would email ${r.email} — "${confirmSubject(r)}"`);
      sent++;
      continue;
    }

    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resend}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `webinar-confirmation-${r.registration_id}`,
      },
      body: JSON.stringify({
        from: SEND_FROM, to: [r.email], reply_to: REPLY_TO,
        subject: confirmSubject(r), html: confirmHtml(r), text: confirmText(r),
      }),
    });

    if (!resp.ok) {
      /* Not recorded, so the next run tries again. */
      failures.push(`confirmation to ${r.email}: ${resp.status} ${await resp.text()}`);
      log(`  ✗ ${r.email} — send failed, will retry next run`);
      continue;
    }

    let resendId = null;
    try { resendId = (await resp.json()).id || null; } catch { /* id is a nice-to-have */ }
    await record(r, { sent_at: now().toISOString(), resend_id: resendId });
    sent++;
    log(`  ✓ ${r.name} <${r.email}> — ${r.slug}`);
  }

  if (failures.length) throw new Error("Some confirmations failed:\n  " + failures.join("\n  "));
  return { sent, skipped };
}

/* CLI */
if (import.meta.url === `file://${process.argv[1]}`) {
  const env = { ...process.env, DRY_RUN: process.argv.includes("--dry-run") ? "1" : "" };
  run({ fetch: globalThis.fetch, env })
    .then((r) => console.log(`Done — ${r.sent} sent, ${r.skipped} skipped.`))
    .catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
}
