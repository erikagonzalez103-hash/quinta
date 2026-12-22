/* ALLOCATOR STRIPE - real Stripe fees for the Revenue Allocator (2 Dec 2026).

   The page at /allocator/ works out how much to move between the Relay
   accounts. Without this function it estimates every Stripe fee at
   2.9% + 30c. With it, the page uses the fee Stripe actually charged, which
   matters most for consulting paid by bank debit (much cheaper than a card).

   READ ONLY. It lists Checkout Sessions and Charges and returns amounts and
   fees. It cannot refund, pay out, or change anything in Stripe, and it
   never touches Relay. Every transfer stays Erika's to make.

   POST { from: "YYYY-MM-DD", to: "YYYY-MM-DD" } with Erika's own sign-in
   token (Authorization: Bearer). Anyone else is refused.

   Returns:
     sessions: { cs_...: { fee, net, amount, charge, available_on } }
       - site checkouts; the ledger's order_ref starts with this id
     charges:  [ { id, amount, fee, net, created, email, name, description,
                   method, available_on, refunded } ]
     refunds:  [ { id, charge, amount, created } ] - money sent back, so the
       student page can ask Erika which class each refund was for (22 Dec).
       null when Stripe won't list them; everything else still works.
       - every charge in the range, so the page can match Cal.com bookings
         and spot payments that are not classes (consulting)
   All money in cents. available_on is when Stripe pays it out (unix secs).

   Secrets: STRIPE_SECRET_KEY (already set for stripe-checkout).
   Deploy:  supabase functions deploy allocator-stripe --no-verify-jwt
            (it checks the sign-in itself, the same way class-edit-done does) */
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "https://pmpaslevwimofohirves.supabase.co";
const PUBLIC_KEY = "sb_publishable_t7U8S0paeslz99Y600_ixA_PHauIQcf";   // public by design
const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY");
const SITE = "https://quintaand.co";
const ORIGINS = [SITE, "http://localhost:8137"];
const ERIKA = "erika@quintaand.co";
const MAX_PAGES = 10;   // 100 per page -> at most 1,000 of each per request

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : SITE,
    "Access-Control-Allow-Headers": "authorization, content-type, apikey",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

// deno-lint-ignore no-explicit-any
async function stripeList(path: string, params: Record<string, string>): Promise<any[]> {
  // deno-lint-ignore no-explicit-any
  const out: any[] = [];
  let after = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    const q = new URLSearchParams(params);
    q.set("limit", "100");
    if (after) q.set("starting_after", after);
    const res = await fetch(`https://api.stripe.com/v1/${path}?${q}`, {
      headers: { Authorization: `Bearer ${STRIPE_SECRET_KEY}` },
    });
    if (!res.ok) throw new Error(`Stripe ${path}: ${res.status} ${await res.text()}`);
    const body = await res.json();
    out.push(...(body.data || []));
    if (!body.has_more || !body.data?.length) break;
    after = body.data[body.data.length - 1].id;
  }
  return out;
}

/* "2026-12-02" in Dallas -> unix seconds. Widened by a day each side so a
   sale late at night Dallas time is never cut off by the UTC boundary; the
   page filters to the exact days itself. */
function unix(day: string, endOfDay: boolean): number {
  const t = Date.parse(`${day}T00:00:00Z`) / 1000;
  return endOfDay ? t + 2 * 86400 : t - 86400;
}

serve(async (req) => {
  const head = cors(req.headers.get("origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...head } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: head });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "not_signed_in" }, 401);
    const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${token}` } });
    if (!u.ok) return json({ error: "not_signed_in" }, 401);
    const email = String((await u.json())?.email || "").toLowerCase();
    if (email !== ERIKA) return json({ error: "not_allowed" }, 403);

    if (!STRIPE_SECRET_KEY) return json({ error: "stripe_key_missing" }, 500);

    const body = await req.json().catch(() => ({}));
    const from = String(body?.from || ""), to = String(body?.to || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return json({ error: "bad_dates" }, 400);
    const range = { "created[gte]": String(unix(from, false)), "created[lte]": String(unix(to, true)) };

    // Site checkouts: session -> payment -> charge -> fee (four levels, Stripe's limit).
    const sessions: Record<string, unknown> = {};
    const cs = await stripeList("checkout/sessions", {
      ...range, status: "complete",
      "expand[]": "data.payment_intent.latest_charge.balance_transaction",
    });
    for (const s of cs) {
      const ch = s?.payment_intent?.latest_charge;
      const bt = ch?.balance_transaction;
      if (!ch || !bt || typeof bt !== "object") continue;
      sessions[s.id] = { fee: bt.fee, net: bt.net, amount: ch.amount, charge: ch.id, available_on: bt.available_on };
    }

    // Every charge, for Cal.com bookings and consulting.
    const ch = await stripeList("charges", { ...range, "expand[]": "data.balance_transaction" });
    const charges = ch
      .filter((c) => c.status === "succeeded" || c.status === "pending")
      .map((c) => {
        const bt = typeof c.balance_transaction === "object" ? c.balance_transaction : null;
        return {
          id: c.id,
          amount: c.amount,
          fee: bt ? bt.fee : null,
          net: bt ? bt.net : null,
          created: c.created,
          email: c.billing_details?.email || c.receipt_email || null,
          name: c.billing_details?.name || null,
          description: c.description || c.calculated_statement_descriptor || null,
          method: c.payment_method_details?.type || null,
          available_on: bt ? bt.available_on : null,
          refunded: c.amount_refunded || 0,
          status: c.status,
        };
      });

    // Refunds are made by hand in Stripe. Never let this lookup break the fees.
    let refunds: unknown[] | null = null;
    try {
      refunds = (await stripeList("refunds", range))
        .filter((r) => r.status !== "failed" && r.status !== "canceled")
        .map((r) => ({ id: r.id, charge: typeof r.charge === "string" ? r.charge : r.charge?.id, amount: r.amount, created: r.created }));
    } catch (e) { console.error("refund list failed", e); }

    return json({ ok: true, sessions, charges, refunds });
  } catch (e) {
    console.error(e);
    return json({ error: "stripe_read_failed", detail: String((e as Error)?.message || e).slice(0, 300) }, 502);
  }
});
