/**
 * Quinta & Co. — the day-before reminder to teachers
 *
 * WHAT IT DOES
 * The day before each class, from 9 AM Dallas time, emails that class's
 * teacher a link to their slides, with the class's own sign-in code already
 * on the first one. One email per class. Canceled classes get none.
 *
 * WHO GETS IT
 * The teacher on that class date (class_sessions.instructor_email) and
 * nobody else. Replies go to hello@quintaand.co.
 *
 * WHY IT CAN RUN EVERY HOUR AND STILL SEND ONCE
 * GitHub's timer can be late or skip a turn, so this looks every hour from
 * 9 AM to 6 PM. Each email carries a key made of the class and its date, and
 * Resend refuses to send the same key twice within 24 hours. So nothing has
 * to be written to the database, and a class added that afternoon still gets
 * its reminder.
 *
 * SECRETS (already in GitHub for the waitlist alerts)
 *   SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY
 *
 * RUN BY HAND
 *   node tools/class-reminders.mjs --dry-run    says who it would email, sends nothing
 */

const SUPABASE_URL = "https://pmpaslevwimofohirves.supabase.co";
const SITE = "https://quintaand.co";
const SEND_FROM = "Quinta & Co. <hello@quintaand.co>";
const REPLY_TO = "hello@quintaand.co";
const FROM_HOUR = 9, LAST_HOUR = 18;   // Dallas time

const esc = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/* The date and hour in Dallas, whatever clock the runner is on. */
export function dallas(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
export function dayAfter(iso) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const longDate = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US",
  { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
const clock = (t) => { const [h, m] = String(t).split(":"); return `${(h % 12) || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };

export function message(c) {
  const first = String(c.instructor_name || "").trim().split(/\s+/)[0];
  const hello = first ? `Hi ${first},` : "Hi,";
  const online = c.format === "online";
  const when = `${longDate(c.session_date)}, at ${clock(c.start_time)}`;
  const where = online ? "Online, on Teams" : "In person, at Kiln, Preston Hollow";
  /* t and w let the page fill in the teacher's name, photo, and place without a sign-in. */
  const who = String(c.instructor_name || "").toLowerCase().normalize("NFD").replace(/[^a-z\s-]/g, "").trim().replace(/[\s-]+/g, "-");
  const slides = `${SITE}/faculty/slides.html?s=${encodeURIComponent(c.id)}${who ? `&t=${who}` : ""}&w=${online ? "online" : "in-person"}`;
  const signIn = `${SITE}/here/?s=${encodeURIComponent(c.id)}`;
  const chat = online ? "Paste this sign-in link into the Teams chat as well:"
    : "If anyone is joining online, paste this sign-in link into the Teams chat:";

  const intro = "Your class is tomorrow, and your slides are ready. The sign-in code for this class is already on the first slide.";
  const parts = [
    ["Your class", [["Class", c.class_name], ["When", when], ["Where", where]].map(([a, b]) => ({ b: a, t: b }))],
    ["Today", [
      { t: "Download your slides. They open in PowerPoint, Google Slides, or Keynote." },
      { t: "Fill in anything that's still in [brackets]." },
      { t: "Scan the code with your phone, and check that your class name comes up." }]],
    ["Tomorrow", [
      { t: "Put the first slide up as people arrive, and leave it up while they settle in." },
      { t: chat, link: signIn }]],
  ];
  const out = "Already have your slides for this class? You're all set, because the code stays the same.";

  const h2 = 'style="font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#4F6B5C;margin:26px 0 8px"';
  const section = ([title, items]) => `<h2 ${h2}>${title}</h2><ul style="margin:0;padding-left:20px;line-height:1.6">` +
    items.map((i) => `<li style="margin-bottom:6px">${i.b ? `<strong>${i.b}:</strong> ` : ""}${esc(i.t)}` +
      (i.link ? `<br><a href="${i.link}" style="color:#4F6B5C;word-break:break-all">${i.link}</a>` : "") + "</li>").join("") + "</ul>";
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Your class is tomorrow</title></head>
<body style="font-family:Jost,Arial,sans-serif;font-size:16px;background:#FAFAF6;color:#2F332E;margin:0;padding:24px;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E3D7;border-radius:6px;padding:36px 32px;">
    <p style="margin:0 0 16px">${esc(hello)}</p>
    <p style="margin:0;line-height:1.6">${esc(intro)}</p>
    ${section(parts[0])}
    <p style="margin:26px 0 0"><a href="${esc(slides)}" style="display:inline-block;background:#3D544A;color:#FAFAF6;text-decoration:none;padding:14px 26px;border-radius:4px;font-weight:600">Get my slides</a></p>
    ${section(parts[1])}
    ${section(parts[2])}
    <p style="margin:26px 0 0;line-height:1.6">${esc(out)}</p>
    <p style="margin:16px 0 0;line-height:1.6">Questions? Reply to this email.</p>
    <p style="margin:16px 0 0">Quinta &amp; Co.</p>
  </div></body></html>`;
  const plain = ([title, items]) => `${title.toUpperCase()}\n` +
    items.map((i) => `• ${i.b ? i.b + ": " : ""}${i.t}${i.link ? "\n  " + i.link : ""}`).join("\n");
  const text = [hello, intro, plain(parts[0]), `GET MY SLIDES\n${slides}`, plain(parts[1]), plain(parts[2]),
    out, "Questions? Reply to this email.", "Quinta & Co."].join("\n\n");

  return { from: SEND_FROM, to: [String(c.instructor_email).trim()], reply_to: REPLY_TO,
    subject: `Your class is tomorrow: get your slides for ${c.class_name}`, html, text };
}

export async function run({ fetch, env, log = console.log, now = () => new Date() }) {
  const dryRun = !!env.DRY_RUN;
  const missing = ["SUPABASE_SERVICE_ROLE_KEY", "RESEND_API_KEY"].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Missing secret(s): ${missing.join(", ")}`);

  const { day, hour } = dallas(now());
  if (!dryRun && (hour < FROM_HOUR || hour > LAST_HOUR)) {
    log(`It's ${hour}:00 in Dallas. Reminders go out from ${FROM_HOUR}:00 to ${LAST_HOUR}:59.`);
    return { sent: 0, already: 0 };
  }
  const tomorrow = dayAfter(day);
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/class_sessions?session_date=eq.${tomorrow}` +
    "&or=(status.is.null,status.neq.canceled)" +
    "&select=id,class_slug,class_name,instructor_name,instructor_email,session_date,start_time,format&order=start_time",
    { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`Reading tomorrow's classes failed: ${res.status} ${await res.text()}`);
  const classes = await res.json();
  if (!classes.length) { log(`No classes on ${tomorrow}.`); return { sent: 0, already: 0 }; }

  let sent = 0, already = 0;
  const failures = [];
  for (const c of classes) {
    const label = `${c.class_name}, ${tomorrow}`;
    if (!/^\S+@\S+\.\S+$/.test(String(c.instructor_email || "").trim())) { failures.push(`${label}: no teacher email on the class`); continue; }
    if (dryRun) { log(`  [dry run] ${label}: would email the teacher`); continue; }
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json",
        "Idempotency-Key": `class-slides-reminder/${c.id}/${c.session_date}` },
      body: JSON.stringify(message(c)),
    });
    if (r.ok) { sent++; log(`  ✓ ${label}`); continue; }
    const why = await r.text();
    /* Same class, but a detail changed since this morning's email. It has
       had its one reminder. Any other refusal is worth hearing about. */
    if (r.status === 409 && /invalid_idempotent_request/.test(why)) { already++; log(`  · ${label}: already reminded`); continue; }
    failures.push(`${label}: ${r.status} ${why}`);
  }
  if (failures.length) throw new Error("Some reminders failed:\n  " + failures.join("\n  "));
  return { sent, already };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const env = { ...process.env, DRY_RUN: process.argv.includes("--dry-run") ? "1" : "" };
  run({ fetch: globalThis.fetch, env })
    .then((r) => console.log(`Done — ${r.sent} accepted, ${r.already} already reminded.`))
    .catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
}
