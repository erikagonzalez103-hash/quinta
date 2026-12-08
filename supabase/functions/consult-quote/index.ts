/* CONSULT QUOTE - the "See my quote" button on consult/quote/ (8 Dec 2026).

   POST { name, email, business, codes, readable, k, test, website }
   1. Works out the ballpark quote with rules.js (the only place prices live).
      The friends rate applies only when k matches the FRIENDS_QUOTE_KEY secret.
   2. Saves the answers + quote to public.consult_survey (client "quote", or
      "quote-test" when the page had ?test).
   3. Emails the quote to the visitor (reply goes to Erika) and the answers +
      quote to Erika (reply goes to the visitor).
   4. Returns the quote for the page to show.

   Spam guards: a hidden "website" field bots fill in, length caps, and at most
   3 quote emails to the same address per hour (the quote still shows).

   Secrets: RESEND_API_KEY (already set), FRIENDS_QUOTE_KEY (new; any long
   random word - it goes in the private friends link as ?k=...).
   Deploy: supabase functions deploy consult-quote --no-verify-jwt */
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { buildQuote } from "./rules.js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "https://pmpaslevwimofohirves.supabase.co";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const PUBLIC_KEY = "sb_publishable_t7U8S0paeslz99Y600_ixA_PHauIQcf";   // public by design
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const FRIENDS_KEY = Deno.env.get("FRIENDS_QUOTE_KEY") || "";
const SITE = "https://quintaand.co";
const ORIGINS = [SITE, "http://localhost:8137", "http://localhost:8141"];
const ERIKA = "erika@quintaand.co";
const SEND_FROM = "Erika at Quinta & Co. <hello@quintaand.co>";

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : SITE,
    "Access-Control-Allow-Headers": "authorization, content-type, apikey",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

// deno-lint-ignore no-explicit-any
function quoteHtml(q: any) {
  const p = (t: string, style = "") => `<p style="margin:0 0 10px;${style}">${t}</p>`;
  // deno-lint-ignore no-explicit-any
  const pkgs = q.packages.map((k: any) =>
    `<div style="border:1px solid #D5DED8;border-radius:8px;padding:14px 16px;margin:0 0 12px">` +
    (k.tag ? `<div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#4F6B5C">${esc(k.tag)}</div>` : "") +
    `<div style="font-size:18px;font-weight:600">${esc(k.name)}</div>` +
    `<div style="color:#5A5E55;font-size:14px">${esc(k.length)}</div>` +
    `<div style="font-size:22px;margin:8px 0 4px">${esc(k.price)} <span style="font-size:13px;color:#5A5E55">ballpark</span></div>` +
    `<div>${esc(k.detail)}</div></div>`).join("");
  const ret = q.retainer
    ? `<div style="border:1px solid #D5DED8;border-radius:8px;padding:14px 16px;margin:0 0 12px">` +
      `<div style="font-size:18px;font-weight:600">${esc(q.retainer.name)}</div>` +
      // deno-lint-ignore no-explicit-any
      `<ul style="margin:8px 0">${q.retainer.tiers.map((t: any) =>
        `<li>${t.hours} hours: ${esc(t.price)} (${esc(t.save)})${t.suggested ? " <b>suggested</b>" : ""}</li>`).join("")}</ul>` +
      `<div>${esc(q.retainer.detail)}</div></div>`
    : "";
  return p(`<strong>${esc(q.headline)}</strong>`, "font-size:18px") +
    p(esc(q.ballpark), "background:#F1F3EC;border-left:3px solid #4F6B5C;padding:10px 14px") +
    pkgs + ret +
    p("<strong>What we'd work on</strong>", "margin-top:18px") +
    `<ul style="margin:0 0 12px">${q.learn.map((l: string) => `<li>${esc(l)}</li>`).join("")}</ul>` +
    q.notes.map((n: string) => p(esc(n))).join("");
}

serve(async (req) => {
  const head = cors(req.headers.get("origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...head } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: head });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  try {
    const b = await req.json().catch(() => ({}));
    const name = clip(b?.name, 120), email = clip(b?.email, 200).toLowerCase(), business = clip(b?.business, 200);
    const test = !!b?.test;
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "bad_contact" }, 400);
    const codes = b?.codes && typeof b.codes === "object" ? b.codes : {};
    const readable = b?.readable && typeof b.readable === "object" ? b.readable : {};
    if (JSON.stringify(readable).length > 20000) return json({ error: "too_long" }, 400);

    const friends = !!FRIENDS_KEY && String(b?.k || "") === FRIENDS_KEY;
    const quote = buildQuote(codes, { friends });

    // A bot filled the hidden field: show a quote, save and send nothing.
    if (clip(b?.website, 200)) return json({ quote, emailed: false });

    const client = test ? "quote-test" : "quote";

    // How many quotes went to this address in the last hour?
    let recent = 0;
    if (SERVICE_KEY) {
      const since = new Date(Date.now() - 3600_000).toISOString();
      const r = await fetch(`${SUPABASE_URL}/rest/v1/consult_survey?select=id&client=like.quote*` +
        `&email=eq.${encodeURIComponent(email)}&created_at=gte.${since}`,
        { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } });
      if (r.ok) recent = (await r.json()).length;
    }

    // Save (the table only lets the public add rows, never read them).
    const saved = await fetch(`${SUPABASE_URL}/rest/v1/consult_survey`, {
      method: "POST",
      headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${PUBLIC_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({
        client, respondent: name, email,
        answers: { business, returning: !!codes.returning, friends_link: friends, intake: readable, codes, quote },
        user_agent: clip(req.headers.get("user-agent"), 300),
      }),
    });
    if (!saved.ok) console.error("save failed", saved.status, await saved.text());

    if (!RESEND_API_KEY) { console.error("RESEND_API_KEY is not set"); return json({ quote, emailed: false }); }
    const send = (payload: Record<string, unknown>) => fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: SEND_FROM, ...payload }),
    });
    const wrap = (inner: string) =>
      `<div style="font-family:Georgia,serif;color:#2B3A33;line-height:1.6;max-width:580px">${inner}</div>`;
    const tag = test ? "[TEST] " : "";
    const first = esc(name.split(" ")[0]);

    // To the visitor
    let emailed = false;
    let emailError = "";
    if (recent < 3) {
      const r = await send({
        to: [email], reply_to: ERIKA,
        subject: `${tag}Your ballpark quote from Quinta & Co.`,
        html: wrap(`<p style="margin:0 0 14px">Hi ${first},</p>` +
          `<p style="margin:0 0 14px">Thanks for telling me about ${business ? esc(business) : "your business"}. Here's your ballpark quote.</p>` +
          quoteHtml(quote) +
          `<p style="margin:18px 0 10px">Just reply to this email and we'll set up a 20-minute call to talk it through and settle your final price.</p>` +
          `<p style="margin:0">Erika<br><span style="color:#5A5E55">Quinta &amp; Co.</span></p>` +
          `<p style="margin:24px 0 0;color:#8A8E83;font-size:12px">Quinta &amp; Co. offers education and consulting. Nothing here is legal, tax or financial advice.</p>`),
      });
      emailed = r.ok;
      if (!r.ok) { emailError = r.status + " " + (await r.text()).slice(0, 300); console.error("visitor email failed", emailError); }
    }

    // To Erika
    const answers = Object.values(readable).map((x) =>
      // deno-lint-ignore no-explicit-any
      `<li><b>${esc((x as any).q)}</b><br>${esc(Array.isArray((x as any).a) ? (x as any).a.join(", ") : (x as any).a)}</li>`).join("");
    const r2 = await send({
      to: [ERIKA], reply_to: email,
      subject: `${tag}New quote: ${name}${business ? " · " + business : ""}${codes.returning ? " (past client)" : ""}${friends ? " (friends link)" : ""}`,
      html: wrap(`<p style="margin:0 0 6px"><strong>${esc(name)}</strong> · ${esc(email)}${business ? " · " + esc(business) : ""}</p>` +
        (codes.returning ? `<p style="margin:0 0 6px;color:#9C1519">Says they're a past client, so the quote includes 10% off. Check before invoicing.</p>` : "") +
        (friends ? `<p style="margin:0 0 6px">Came through the friends link.</p>` : "") +
        (!emailed ? `<p style="margin:0 0 6px;color:#9C1519">Their copy was NOT emailed (${recent >= 3 ? "3+ quotes to this address in the last hour" : "send failed"}).</p>` : "") +
        `<p style="margin:14px 0 6px;font-weight:600">Their answers</p><ul style="margin:0 0 16px">${answers}</ul>` +
        `<p style="margin:14px 0 6px;font-weight:600">The quote they saw</p>` + quoteHtml(quote)),
    });
    if (!r2.ok) console.error("Erika email failed", r2.status, await r2.text());

    return json(test && emailError ? { quote, emailed, email_error: emailError } : { quote, emailed });
  } catch (err) {
    console.error(err);
    return json({ error: "server" }, 500);
  }
});
