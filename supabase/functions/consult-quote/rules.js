/* CONSULTING QUOTE RULES (8 Dec 2026)
   The one place prices and package choices live. Used by:
     - supabase/functions/consult-quote/index.ts (the real quote, sent by email)
     - consult/quote/index.html (only for a local preview on this computer)
   Plain JavaScript on purpose so both can load it. Change a price here and
   both follow. Decided with Erika in a multiple-choice interview, 8 Dec 2026.

   The friends rate only applies when the server has checked the private link
   key, so the public page never quotes it on its own. */

export const PRICES = {
  call: 250,                 // strategy call, 60-90 min
  consult: 2000,             // 4-hour virtual consult, public
  friendsHourly: [350, 375], // 4-hour consult for friends & colleagues, per hour
  onsiteBase: 2500,          // team half-day on-site, covers up to 3 people
  onsiteIncluded: 3,
  onsitePerPerson: 300,      // each person past 3
  hourly: 500,               // base for the retainer discounts
  retainer: [                // monthly blocks
    { hours: 5, off: 0.10 },
    { hours: 10, off: 0.15 },
    { hours: 20, off: 0.20 },
  ],
  returningOff: 0.10,        // past clients: 10% off the call, consult and on-site
};

export const BALLPARK =
  "This is a ballpark, not a final price. We'll set the final price together once we've talked by phone or in person.";

// Answer codes the form sends (keep in step with consult/quote/index.html)
//   people:   "1" | "2-3" | "4-6" | "7+"
//   location: "dallas" | "texas" | "outside" | "virtual"
//   ai:       "never" | "tried" | "weekly" | "built"
//   tasks:    array of "email" | "social" | "books" | "followup" | "docs" | "schedule" | "research"
//   looking:  "one" | "ongoing" | "unsure"
//   mode:     "learn" | "done" | "mix"
//   timing:   "month" | "soon" | "exploring"
//   returning: true | false

const TASK_LESSONS = {
  email: "Drafting and answering email with AI, in your own voice",
  social: "Planning and writing a month of posts from one short brief",
  books: "Using AI to match receipts and spot mistakes (you still check the numbers)",
  followup: "Client follow-ups that go out on time, without writing each one from scratch",
  docs: "Turning rough notes into proposals and documents",
  schedule: "Cutting the back-and-forth on scheduling",
  research: "Faster research you can trust: asking for sources and checking them",
};

const AI_LESSON = {
  never: "The basics: which AI tool to use for which job, and how to ask so you get a usable answer",
  tried: "Getting past one-off chats: saved instructions and prompts you can reuse",
  weekly: "Setting AI up to know your business, so you stop re-explaining it every time",
  built: "Connecting AI to the tools you already use, and keeping it reliable",
};

const money = (n) => "$" + Math.round(n).toLocaleString("en-US");
const range = (a, b) => (a === b ? money(a) : money(a) + "–" + money(b));

export function buildQuote(a, opts) {
  const friends = !!(opts && opts.friends);
  const returning = !!a.returning;
  const off = returning ? 1 - PRICES.returningOff : 1;
  const tasks = Array.isArray(a.tasks) ? a.tasks : [];
  const packages = [];
  const notes = [];

  const unsure = a.looking === "unsure" && a.timing === "exploring";
  const team = a.people && a.people !== "1";

  // --- strategy call: only when they're unsure ---
  const call = {
    key: "call",
    name: "Strategy call",
    length: "60–90 minutes, by video",
    price: money(PRICES.call * off),
    detail: "We look at your business together and pick the first thing worth fixing. " +
      "The " + money(PRICES.call * off) + " counts toward any package you book within 30 days.",
  };

  // --- 4-hour virtual consult ---
  let consultPrice;
  if (friends) {
    const [lo, hi] = PRICES.friendsHourly;
    consultPrice = range(lo * 4, hi * 4);
  } else {
    consultPrice = money(PRICES.consult * off);
  }
  const consult = {
    key: "consult",
    name: "4-hour virtual consult",
    length: "4 hours, by video",
    price: consultPrice,
    detail: team
      ? "A working session by video for your team. Everyone works on their own computer as we go."
      : "A working session by video. You work on your own computer as we go, so you leave with it set up and know how to run it.",
  };
  if (friends) consult.tag = "Friends & colleagues rate";

  // --- team on-site (not offered when they said "virtual only") ---
  let onsite = null;
  if (team && a.location !== "virtual") {
    const extra = (n) => Math.max(0, n - PRICES.onsiteIncluded) * PRICES.onsitePerPerson;
    const base = PRICES.onsiteBase;
    let lo, hi, plus = "";
    if (a.people === "2-3") { lo = hi = base; }
    else if (a.people === "4-6") { lo = base + extra(4); hi = base + extra(6); }
    else { lo = base + extra(7); hi = null; plus = "+"; }
    const price = hi === null ? money(lo * off) + plus : range(lo * off, hi * off);
    const travel = a.location === "dallas"
      ? "No travel charge in the Dallas area."
      : "Travel is added on top, depending on distance.";
    onsite = {
      key: "onsite",
      name: "Team half-day on-site",
      length: "Half a day, at your office",
      price: price,
      detail: "I come to you and teach your team together. Covers up to 3 people; " +
        money(PRICES.onsitePerPerson * off) + " for each extra person. " + travel,
    };
  }

  // --- choose what to show ---
  let headline;
  if (unsure) {
    packages.push(call);
    headline = "Start with a strategy call";
  } else if (onsite) {
    packages.push(onsite, consult);
    headline = "Two ways to work with your team. Pick the one that suits you";
  } else {
    packages.push(consult);
    headline = "Recommended: the 4-hour virtual consult";
  }

  // --- retainer: they want ongoing help, list 3+ tasks, or are a past client ---
  let retainer = null;
  if (a.looking === "ongoing" || tasks.length >= 3 || returning) {
    const bigTeam = a.people === "4-6" || a.people === "7+";
    const pick = tasks.length >= 5 || bigTeam ? 10 : 5;
    retainer = {
      key: "retainer",
      name: "Monthly retainer",
      length: "A block of hours each month",
      tiers: PRICES.retainer.map((t) => ({
        hours: t.hours,
        price: money(t.hours * PRICES.hourly * (1 - t.off)) + "/month",
        save: Math.round(t.off * 100) + "% off",
        suggested: t.hours === pick,
      })),
      detail: "Ongoing help, used however you need it: sessions, check-ins, or the next thing you want to learn.",
    };
  }

  // --- what they'll learn ---
  const learn = [];
  if (AI_LESSON[a.ai]) learn.push(AI_LESSON[a.ai]);
  tasks.forEach((t) => { if (TASK_LESSONS[t]) learn.push(TASK_LESSONS[t]); });
  learn.push("How to check AI's work before it reaches a client");
  const MAX = 5;
  let more = 0;
  if (learn.length > MAX) { more = learn.length - MAX; learn.splice(MAX - 1, more); }
  // (keeps the first 4 plus "check AI's work" last)

  // --- notes ---
  if (a.mode === "done" || a.mode === "mix") {
    notes.push("You mentioned wanting it built for you. I teach instead of building, " +
      "and here's why: when something you built yourself breaks, you can fix it in minutes. " +
      "When someone else built it, you're stuck waiting on them. You'll leave able to run it and change it yourself.");
  }
  if (more) {
    notes.push("Your list has " + more + " more topic" + (more > 1 ? "s" : "") +
      " than fit in one session. A retainer gives us room for the rest.");
  }
  if (returning) {
    notes.push("Welcome back. As a past client you get 10% off, already taken off the prices above.");
  }

  return {
    headline,
    packages,
    retainer,
    learn,
    notes,
    ballpark: BALLPARK,
    friends,
    returning,
  };
}
