import { run, whenCentral, calendarLink, confirmHtml } from './webinar-emails.mjs';

const NOW = new Date('2026-12-02T18:00:00Z');
const env = { SUPABASE_SERVICE_ROLE_KEY: 'svc', RESEND_API_KEY: 'rsnd' };

function harness({ rows, failSend = false, failRecord = false }) {
  const calls = { emails: [], records: [] };
  const fetch = async (url, init = {}) => {
    if (url.includes('/rest/v1/webinar_confirmations_due'))
      return { ok: true, json: async () => rows };
    if (url.includes('api.resend.com')) {
      const msg = JSON.parse(init.body);
      calls.emails.push({ to: msg.to[0], subject: msg.subject, html: msg.html,
                          key: init.headers['Idempotency-Key'] });
      if (failSend) return { ok: false, status: 422, text: async () => 'domain not verified' };
      return { ok: true, json: async () => ({ id: 'rs_123' }) };
    }
    if (url.includes('/rest/v1/webinar_emails') && init.method === 'POST') {
      calls.records.push(JSON.parse(init.body));
      return failRecord ? { ok: false, status: 401, text: async () => 'no write access' } : { ok: true };
    }
    throw new Error('unexpected fetch: ' + url);
  };
  return { fetch, calls };
}

const base = { registration_id: 7, registered_at: '2026-12-02T17:50:00Z',
  name: 'Dana Example', email: 'dana@example.com', slug: 'test', title: 'Test webinar',
  starts_at: '2026-12-17T18:00:00Z', duration_min: 60, join_url: null, host: 'Erika' };

const log = () => {};
let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${detail}`); }
};

console.log('\n0. Formatting');
check('Central time reads right', whenCentral('2026-12-17T18:00:00Z') === 'Thursday, December 17 at 12:00 PM Central',
  whenCentral('2026-12-17T18:00:00Z'));
check('calendar link has start/end in UTC', calendarLink(base).includes('dates=20261217T180000Z%2F20261217T190000Z'),
  calendarLink(base));
check('no join link yet → says it comes later', /coming in your reminder/.test(confirmHtml(base)));
check('join link shown when set', confirmHtml({ ...base, join_url: 'https://zoom.us/j/1' }).includes('https://zoom.us/j/1'));
check('names are escaped', confirmHtml({ ...base, name: '<b>x</b>' }).includes('&lt;b&gt;x&lt;/b&gt;'));

console.log('\n1. Nothing waiting');
{
  const h = harness({ rows: [] });
  const r = await run({ fetch: h.fetch, env, log, now: () => NOW });
  check('sends nothing', h.calls.emails.length === 0);
  check('records nothing', h.calls.records.length === 0);
  check('reports 0', r.sent === 0);
}

console.log('\n2. A new registration');
{
  const h = harness({ rows: [base] });
  const r = await run({ fetch: h.fetch, env, log, now: () => NOW });
  check('emails her', h.calls.emails[0]?.to === 'dana@example.com');
  check('subject names the webinar', h.calls.emails[0]?.subject === "You're registered: Test webinar");
  check('uses an idempotency key per registration', h.calls.emails[0]?.key === 'webinar-confirmation-7');
  check('records it as sent with Resend id', h.calls.records[0]?.sent_at && h.calls.records[0]?.resend_id === 'rs_123'
    && h.calls.records[0]?.kind === 'confirmation' && h.calls.records[0]?.registration_id === 7);
  check('reports 1', r.sent === 1);
}

console.log('\n3. Webinar already started');
{
  const h = harness({ rows: [{ ...base, starts_at: '2026-12-02T17:00:00Z' }] });
  const r = await run({ fetch: h.fetch, env, log, now: () => NOW });
  check('sends nothing', h.calls.emails.length === 0);
  check('records a skip so it is not retried', /already started/.test(h.calls.records[0]?.skipped_reason || ''));
  check('reports skipped', r.skipped === 1);
}

console.log('\n4. Registration from days ago (after an outage)');
{
  const h = harness({ rows: [{ ...base, registered_at: '2026-11-28T12:00:00Z' }] });
  await run({ fetch: h.fetch, env, log, now: () => NOW });
  check('sends no late confirmation', h.calls.emails.length === 0);
  check('records a skip', !!h.calls.records[0]?.skipped_reason);
}

console.log('\n5. Resend refuses the send');
{
  const h = harness({ rows: [base], failSend: true });
  let threw = null;
  try { await run({ fetch: h.fetch, env, log, now: () => NOW }); } catch (e) { threw = e; }
  check('throws so the workflow goes red', !!threw);
  check('does NOT record — retried next run', h.calls.records.length === 0);
  check('names the cause', /domain not verified/.test(threw?.message || ''), threw?.message);
}

console.log('\n6. Sent but cannot record');
{
  const h = harness({ rows: [base], failRecord: true });
  let threw = null;
  try { await run({ fetch: h.fetch, env, log, now: () => NOW }); } catch (e) { threw = e; }
  check('reports it loudly', /could not record/.test(threw?.message || ''), threw?.message);
}

console.log('\n7. Missing secrets');
{
  const h = harness({ rows: [] });
  let threw = null;
  try { await run({ fetch: h.fetch, env: {}, log, now: () => NOW }); } catch (e) { threw = e; }
  check('refuses to run', /Missing secret/.test(threw?.message || ''), threw?.message);
}

console.log('\n8. Dry run');
{
  const h = harness({ rows: [base] });
  await run({ fetch: h.fetch, env: { DRY_RUN: '1' }, log, now: () => NOW });
  check('sends nothing', h.calls.emails.length === 0);
  check('records nothing', h.calls.records.length === 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
