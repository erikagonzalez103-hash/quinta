/**
 * Books Before Bubbly (Tue 15 Dec 2026) class lists for the teachers.
 *
 * WHY THIS EXISTS
 * Erika's plan (29 Nov): each teacher sends ONE Zoom link to all of her
 * online students the day before. BBB is paid on Stripe, so no teacher sees
 * her students in Cal.com; this emails each teacher her list, Erika copied.
 *
 * TWO SENDS (Dallas time), each exactly once:
 *   first - Monday 14 Dec, morning: everyone booked so far, with the online
 *           students' emails in one line to paste into the Zoom email.
 *   final - Tuesday 15 Dec, early morning, after sales closed at midnight:
 *           the complete list, with anyone who booked after the first list
 *           called out, so a late online student still gets the link.
 * .github/workflows/bbb-roster.yml fires several times (GitHub drops
 * scheduled runs) and commits a marker after a send; a run that finds the
 * marker does nothing.
 *
 * Seats come from the enrollments ledger (session_on 2026-12-15, booked or
 * taken), which holds both the Stripe sales and the earlier Cal.com ones.
 *
 * SECRETS: SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY (same as the daily report).
 *
 *   node tools/bbb-roster.mjs --phase first --dry-run
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const SUPABASE_URL = "https://pmpaslevwimofohirves.supabase.co";
const SEND_FROM = "Quinta & Co. <hello@quintaand.co>";
const ERIKA = "erika@quintaand.co";
const DAY = "2026-12-15";
const TZ = "America/Chicago";

export const CLASSES = [
  { slug: "bookkeeping-1", name: "Bookkeeping 1", when: "10:00 to 11:30 AM" },
  { slug: "bookkeeping-2", name: "Bookkeeping 2", when: "11:30 AM to 1:00 PM" },
  { slug: "year-end-tax", name: "Year-End Tax Readiness", when: "1:30 to 3:00 PM" },
];
// Same fallback stripe-webhook keeps for the class with no portal dates.
const TEACHER_FALLBACK = {
  "year-end-tax": { instructor_email: "lupe@gbarrazacpa.com", instructor_name: "Guadalupe Barraza" },
};

export function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
export function dallasDay(d) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}
export function phaseFor(now) {
  const d = dallasDay(now);
  return d === "2026-12-14" ? "first" : d === DAY ? "final" : null;
}

// Quinta doesn't create the Zoom meetings; each teacher sets up her own (Erika, 13 Dec).
export const ZOOM_NOTE = "Please set up your own Zoom meeting for your class time. Quinta doesn't create one for you, so the link your online students get has to come from you.";

/* One email per class. `students` are that class's ledger rows; `since` (ms)
   marks who is new since the first list, for the final send. */
export function buildRoster(cls, teacher, students, phase, since = 0) {
  const hi = String(teacher?.instructor_name || "").split(/\s+/)[0] || "there";
  const sorted = students.slice().sort((a, b) =>
    String(a.student_name || a.student_email).localeCompare(String(b.student_name || b.student_email)));
  const online = sorted.filter((s) => s.attending === "online");
  const fresh = phase === "final" && since ? online.filter((s) => Date.parse(s.created_at) > since) : [];
  const n = sorted.length;
  const count = `${n} ${n === 1 ? "student" : "students"}${online.length ? `, ${online.length} online` : ""}`;
  const title = `${cls.name}, ${cls.when}`;

  const lead = phase === "final"
    ? "Booking has closed, so this is your complete list for today."
    : "Here's who is booked so far. Booking stays open until midnight Monday night (December 14), and you'll get the complete list early Tuesday morning.";
  let box = "";
  if (phase === "first" && online.length) {
    box = `<p style="margin:0 0 16px;padding:12px 14px;background:#EEF2EC;border-left:3px solid #4F6B5C">
      <strong>Today, please send your Zoom link to ${online.length === 1 ? "your online student" : `all ${online.length} online students`}.</strong>
      Paste this into the To line (or Bcc) of one email:<br><span style="font-family:monospace">${esc(online.map((s) => s.student_email).join(", "))}</span></p>`;
  } else if (phase === "final" && fresh.length) {
    box = `<p style="margin:0 0 16px;padding:12px 14px;background:#FFF6E0;border-left:3px solid #CAA871">
      <strong>${fresh.length === 1 ? "One online student" : `${fresh.length} online students`} booked after the first list.</strong>
      Please send them the Zoom link this morning:<br><span style="font-family:monospace">${esc(fresh.map((s) => s.student_email).join(", "))}</span></p>`;
  } else if (phase === "final" && online.length) {
    box = `<p style="margin:0 0 16px;font-size:15px">No new online students since the first list, so your Zoom email already reached everyone.</p>`;
  }
  const rows = sorted.map((s) =>
    `<tr><td style="padding:6px 12px 6px 0">${esc(s.student_name || "(no name given)")}</td>` +
    `<td style="padding:6px 12px 6px 0">${esc(s.student_email)}</td>` +
    `<td style="padding:6px 0">${s.attending === "online" ? "<strong>Online</strong>" : "In person"}</td></tr>`).join("");
  const html = `<div style="font-family:Georgia,serif;color:#2B3A33;line-height:1.6;max-width:560px">
    <p style="margin:0 0 16px">Hi ${esc(hi)},</p>
    <p style="margin:0 0 16px"><strong>${esc(title)}</strong> at Books Before Bubbly, Tuesday, December 15 (Dallas time) &middot; ${esc(count)}.</p>
    <p style="margin:0 0 16px">${esc(lead)}</p>
    <p style="margin:0 0 16px"><strong>Zoom:</strong> ${esc(ZOOM_NOTE)}</p>
    ${box}
    ${n ? `<table style="border-collapse:collapse;font-size:15px;margin:0 0 18px">${rows}</table>`
        : `<p style="margin:0 0 16px">Nobody has booked this class yet.</p>`}
    <p style="margin:0 0 16px;font-size:14px;color:#5A5E55">In person: kiln Preston Hollow, 9850 N Central Expy #230, Dallas.
      Anyone who turns up and isn't on this list: let them in and tell Erika.</p>
    <p style="margin:24px 0 0;color:#8A8E83;font-size:13px">Quinta &amp; Co. · Dallas, Texas</p></div>`;
  const pasteText = phase === "first" && online.length
    ? `SEND YOUR ZOOM LINK TODAY TO: ${online.map((s) => s.student_email).join(", ")}\n\n`
    : fresh.length ? `NEW SINCE THE FIRST LIST - SEND THE ZOOM LINK TO: ${fresh.map((s) => s.student_email).join(", ")}\n\n` : "";
  const text = `Hi ${hi},\n\n${title} at Books Before Bubbly, Tuesday, December 15 (Dallas time) - ${count}.\n\n${lead}\n\n`
    + `ZOOM: ${ZOOM_NOTE}\n\n`
    + pasteText
    + (n ? sorted.map((s) => `- ${s.student_name || "(no name given)"}  ${s.student_email}  ${s.attending === "online" ? "ONLINE" : "in person"}`).join("\n")
         : "Nobody has booked this class yet.") + "\n";
  return {
    to: teacher?.instructor_email || ERIKA,
    subject: `${phase === "final" ? "Final list" : "Your class list + Zoom link"}: ${cls.name}, Books Before Bubbly (${count})`,
    html, text,
  };
}

export async function run({ fetch, env, now = new Date(), phase, dryRun = false, log = console.log, markerDir = "tools/state" }) {
  phase = phase || phaseFor(now);
  if (!phase) { log(`Not a roster day in Dallas (${dallasDay(now)}) - nothing to do.`); return { sent: 0 }; }
  const marker = `${markerDir}/bbb-roster-${phase}.sent`;
  if (existsSync(marker) && !dryRun) { log(`The ${phase} list already went out (${marker}) - nothing to do.`); return { sent: 0 }; }
  // When the first list went out, so the final can call out later bookings.
  let since = 0;
  try { since = Date.parse(readFileSync(`${markerDir}/bbb-roster-first.sent`, "utf8").match(/at (\S+)/)?.[1] || "") || 0; } catch { /* no first send */ }

  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || (!env.RESEND_API_KEY && !dryRun)) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY or RESEND_API_KEY");
  const get = async (path) => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) throw new Error(`${path.split("?")[0]}: ${r.status} ${await r.text()}`);
    return r.json();
  };
  const seats = await get(`enrollments?session_on=eq.${DAY}&status=in.(booked,taken)`
    + `&select=class_slug,student_name,student_email,attending,created_at`);

  let sent = 0;
  for (const cls of CLASSES) {
    let teacher = null;
    for (const q of [`&session_date=eq.${DAY}`, ""]) {
      const rows = await get(`class_sessions?select=instructor_email,instructor_name&class_slug=eq.${cls.slug}${q}&limit=1`);
      if (rows[0]?.instructor_email) { teacher = rows[0]; break; }
    }
    teacher = teacher || TEACHER_FALLBACK[cls.slug] || null;
    const mail = buildRoster(cls, teacher, seats.filter((x) => x.class_slug === cls.slug), phase, since);
    if (dryRun) { log(`[dry run] to ${mail.to}: ${mail.subject}`); continue; }
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: SEND_FROM, to: [mail.to], cc: mail.to === ERIKA ? undefined : [ERIKA],
                             reply_to: ERIKA, subject: mail.subject, html: mail.html, text: mail.text }),
    });
    if (!r.ok) throw new Error(`Resend refused the list for ${cls.name}: ${r.status} ${await r.text()}`);
    log(`Sent - ${mail.subject} -> ${mail.to}`);
    sent++;
  }
  if (!dryRun) {
    mkdirSync(markerDir, { recursive: true });
    writeFileSync(marker, `Sent ${sent} class lists at ${now.toISOString()}\n`);
  }
  return { sent, phase };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("bbb-roster.mjs")) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : undefined; };
  run({ fetch: globalThis.fetch, env: process.env, phase: arg("--phase"), dryRun: process.argv.includes("--dry-run") })
    .catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
}
