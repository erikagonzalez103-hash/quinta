import { run, dallas, dayAfter, message } from "../supabase/functions/class-reminders/reminders.mjs";

const env = { SUPABASE_SERVICE_ROLE_KEY: "svc", RESEND_API_KEY: "rsnd" };
const CLASSES = [
  { id: "aaaaaaaa-0000-4000-8000-000000000001", class_name: "Bookkeeping I", instructor_name: "Sample Teacher", instructor_email: "sample@example.com", session_date: "2027-01-14", start_time: "10:00:00", format: "in-person", status: null },
  { id: "aaaaaaaa-0000-4000-8000-000000000002", class_name: "Pricing & <Profit>", instructor_name: "Demo Person", instructor_email: "demo@example.com", session_date: "2027-01-14", start_time: "13:30:00", format: "online", status: null },
  { id: "aaaaaaaa-0000-4000-8000-000000000003", class_name: "Canceled Class", instructor_name: "Nobody", instructor_email: "no@example.com", session_date: "2027-01-14", start_time: "15:00:00", format: "online", status: "canceled" },
  { id: "aaaaaaaa-0000-4000-8000-000000000004", class_name: "Another Day", instructor_name: "Later", instructor_email: "later@example.com", session_date: "2027-01-15", start_time: "10:00:00", format: "online", status: null },
];
/* A stand-in for Supabase and Resend, once-per-key rule included. */
function world(classes = CLASSES, { broken } = {}) {
  const seen = new Map(), inbox = [];
  const fetch = async (url, init = {}) => {
    if (url.includes("/class_sessions?")) {
      const day = url.match(/session_date=eq\.([\d-]+)/)[1], skip = url.includes("status.is.null,status.neq.canceled");
      return { ok: true, json: async () => classes.filter((c) => c.session_date === day && !(skip && c.status === "canceled")) };
    }
    const key = init.headers["Idempotency-Key"], m = JSON.parse(init.body);
    if (m.to[0] === broken) return { ok: false, status: 500, text: async () => "down" };
    if (seen.has(key)) return seen.get(key) === init.body ? { ok: true } : { ok: false, status: 409, text: async () => '{"name":"invalid_idempotent_request"}' };
    seen.set(key, init.body); inbox.push(m);
    return { ok: true };
  };
  return { fetch, inbox };
}
const go = (w, at, extra = {}) => run({ fetch: w.fetch, env: { ...env, ...extra }, log: () => {}, now: () => new Date(at) });
let bad = 0;
const check = (name, ok) => { if (!ok) bad++; console.log(`  ${ok ? "✓" : "✗"} ${name}`); };

let w = world();
await go(w, "2027-01-13T14:59:00Z");
check("8:59 AM the day before: nothing yet", w.inbox.length === 0);
await go(w, "2027-01-13T15:07:00Z");
check("9:07 AM: one email per class, canceled and other days left out", w.inbox.map((m) => m.to.join()).join(" ") === "sample@example.com demo@example.com");
check("nobody copied, replies to hello@", w.inbox.every((m) => !m.cc && !m.bcc && m.reply_to === "hello@quintaand.co"));
for (let h = 16; h < 24; h++) await go(w, `2027-01-13T${h}:07:00Z`);
await go(w, "2027-01-14T00:07:00Z");
check("every later look that day sends nothing more", w.inbox.length === 2);
const edited = CLASSES.map((c) => ({ ...c, start_time: "11:00:00" }));
const w2 = world(edited); await go(w2, "2027-01-13T15:07:00Z"); edited[0].start_time = "12:00:00"; await go(w2, "2027-01-13T17:07:00Z");
check("a time changed after the reminder doesn't send a second one", w2.inbox.length === 2);
w = world([]); await go(w, "2027-01-13T15:07:00Z");
check("no classes, no email", w.inbox.length === 0);
w = world(); await go(w, "2027-01-13T15:07:00Z", { DRY_RUN: "1" });
check("dry run sends nothing", w.inbox.length === 0);
w = world(CLASSES, { broken: "sample@example.com" });
const err = await go(w, "2027-01-13T15:07:00Z").then(() => "", (e) => e.message);
check("one failure still emails the others, then fails the run out loud", w.inbox.length === 1 && err.includes("Bookkeeping I"));
w = world([{ ...CLASSES[0], instructor_email: null }]);
check("a class with no teacher email fails out loud", await go(w, "2027-01-13T15:07:00Z").then(() => false, () => true));
check("summer time: 9 AM is an hour earlier in UTC", dallas(new Date("2027-07-01T14:05:00Z")).hour === 9 && dallas(new Date("2027-01-13T15:05:00Z")).hour === 9);
check("month and year ends", dayAfter("2026-12-31") === "2027-01-01" && dayAfter("2027-02-28") === "2027-03-01");
const m = message(CLASSES[1]);
check("names are escaped", m.html.includes("Pricing &amp; &lt;Profit&gt;") && !m.html.includes("<Profit>"));
check("both links carry this class's id", m.text.includes("/faculty/slides.html?s=" + CLASSES[1].id) && m.text.includes("/here/?s=" + CLASSES[1].id));
check("the slides link says who and where", m.text.includes("&t=demo-person&w=online"));
if (bad) { console.error(`${bad} failed`); process.exit(1); }
console.log("All good.");
