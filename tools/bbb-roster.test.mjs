// Checks for tools/bbb-roster.mjs. Run: node tools/bbb-roster.test.mjs
import assert from "node:assert/strict";
import { phaseFor, buildRoster, CLASSES } from "./bbb-roster.mjs";

// Dallas dates, not UTC: 14 Dec 11pm Dallas is already the 15th in UTC.
assert.equal(phaseFor(new Date("2026-12-14T14:00:00Z")), "first");
assert.equal(phaseFor(new Date("2026-12-15T04:59:00Z")), "first");
assert.equal(phaseFor(new Date("2026-12-15T07:00:00Z")), "final");
assert.equal(phaseFor(new Date("2026-12-13T20:00:00Z")), null);
assert.equal(phaseFor(new Date("2027-12-14T14:00:00Z")), null);

const tara = { instructor_email: "tara@example.com", instructor_name: "Tara Johnson" };
const students = [
  { student_name: "Ann <b>", student_email: "ann@x.com", attending: "online", created_at: "2026-12-10T10:00:00Z" },
  { student_name: "Bea", student_email: "bea@x.com", attending: "in-person", created_at: "2026-12-10T10:00:00Z" },
  { student_name: "Cy", student_email: "cy@x.com", attending: "online", created_at: "2026-12-14T23:00:00Z" },
];

const first = buildRoster(CLASSES[0], tara, students, "first");
assert.equal(first.to, "tara@example.com");
assert.match(first.html, /ann@x\.com, cy@x\.com/);          // paste line has every online student
assert.doesNotMatch(first.html, /bea@x\.com,/);             // in-person not in the paste line
assert.match(first.html, /Ann &lt;b&gt;/);                   // names escaped
assert.match(first.subject, /3 students, 2 online/);

const since = Date.parse("2026-12-14T14:00:00Z");
const final = buildRoster(CLASSES[0], tara, students, "final", since);
assert.match(final.html, /booked after the first list/);
assert.match(final.html, /cy@x\.com<\/span>/);               // only the late one
assert.doesNotMatch(final.html, /ann@x\.com, cy/);

const none = buildRoster(CLASSES[2], null, [], "first");
assert.equal(none.to, "erika@quintaand.co");                 // no teacher found: Erika gets it
assert.match(none.html, /Nobody has booked/);

console.log("bbb-roster: all checks passed");
