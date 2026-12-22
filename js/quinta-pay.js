/* ===========================================================================
   QUINTA'S MONEY RULES, in one place (22 Dec 2026).

   Used by the student page (/faculty/students.html), the Revenue Allocator
   (/allocator/) and the sales page (/sales/), so all three always agree on
   what a class sold for and what a teacher is owed. Rules, roster and class
   prices that Erika edits on the allocator's "Rules & roster" tab are passed
   in as `state` and win over the defaults here. Nothing here moves money.
   =========================================================================== */
(function (root) {
  "use strict";

  var DEFAULT_SETTINGS = {
    taxPct: 30,        // of Quinta's profit, set aside for estimated taxes
    ownerPct: 50,      // of what's left after tax; the rest goes to Operating
    stripePct: 2.9,    // fallback card fee when Stripe's real fee isn't known
    stripeFlat: 30,    // cents, once per charge (not per class in a bundle)
    floor: 15000,      // cents: the minimum for one class, unless she agreed to teach without it
    stdPct: 50,        // faculty share of the REGULAR price, any seat
    ownRefPct: 85,     // full-price single seat sold through her own link
    colRefPct: 35      // full-price single seat a colleague's link sold: to the colleague
  };
  /* THE STANDING RULE (Erika, 22 Dec 2026): teachers are always paid from a
     class's REGULAR price. A discount or bundle comes out of Quinta's share,
     never theirs. It is their promise, so it is not a setting.

     A MISSED SEAT pays nobody until the student takes the class; then whoever
     teaches that class is paid. A refunded seat never pays. (Same day.) */

  /* owner: true -> her classes have no faculty split (like consulting) and her
     own referral link earns nothing extra; it's all Quinta's anyway. */
  var DEFAULT_ROSTER = [
    { id: "erika",     name: "Erika",                  codes: "erika, erika26",          rate: "", link: true, owner: true },
    { id: "tara",      name: "Tara Johnson",           codes: "tara, tara26",            rate: "", link: true },
    { id: "stephanie", name: "Stephanie Tatum Wagner", codes: "stephanie, stephanie26",  rate: "", link: true },
    { id: "nik",       name: "Nik Sallie",             codes: "nik, nik26",              rate: "", link: true },
    { id: "joshlyn",   name: "Joshlyn Ross",           codes: "joshlyn, joshlyn26",      rate: "", link: true },
    { id: "robin",     name: "Robin Frazier",          codes: "robin, robin26",          rate: "", link: true },
    { id: "lupe",      name: "Lupe Barraza",           codes: "lupe, lupe26, guadalupe", rate: "", link: true }
  ];
  /* Classes the ledger can hold that classes.js doesn't list. */
  var EXTRA_CLASSES = { "year-end-tax": { name: "Year-End Tax Readiness (Books & Bubbly)", price: 9900, teacher: "lupe" } };

  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function orderKey(r) { return String(r.order_ref || r.id || "").split(":")[0]; }

  /* A rule book for one page: state = allocator_state.data (or {}),
     classes = QUINTA_CLASSES from classes.js. */
  function book(state, classes) {
    state = state || {};
    var S = state.settings || {}, R = state.roster || DEFAULT_ROSTER, C = state.catalog || {};
    var base = {};
    (classes || []).forEach(function (c) {
      var id = teacherId(c.teacher, DEFAULT_ROSTER);
      base[c.slug] = { name: c.name, price: c.free ? 0 : (c.price == null ? null : Math.round(c.price * 100)), teacher: id, free: !!c.free };
    });
    Object.keys(EXTRA_CLASSES).forEach(function (k) { if (!base[k]) base[k] = EXTRA_CLASSES[k]; });

    function setting(k) { var v = S[k]; return v === undefined || v === null || v === "" ? DEFAULT_SETTINGS[k] : Number(v); }
    function person(id) { for (var i = 0; i < R.length; i++) if (R[i].id === id) return R[i]; return null; }
    function byCode(code) {
      code = String(code || "").trim().toLowerCase(); if (!code) return null;
      for (var i = 0; i < R.length; i++) if (String(R[i].codes || "").toLowerCase().split(/[\s,]+/).indexOf(code) !== -1) return R[i];
      return null;
    }
    function rate(p) { return p && p.rate !== "" && p.rate != null && !isNaN(Number(p.rate)) ? Number(p.rate) : setting("stdPct"); }
    function cat(slug) {
      var b = base[slug] || { name: slug, price: null, teacher: "" }, o = C[slug] || {};
      return { slug: slug, name: b.name, free: b.free, price: "price" in o ? o.price : b.price, teacher: "teacher" in o ? o.teacher : b.teacher };
    }
    return { state: state, setting: setting, person: person, byCode: byCode, rate: rate, cat: cat,
             teacherId: function (name) { return teacherId(name, R); } };
  }

  /* "Guadalupe Barraza" -> "lupe". First name, then any code on the roster. */
  function teacherId(name, roster) {
    var first = String(name || "").trim().split(/\s+/)[0].toLowerCase();
    if (!first) return "";
    for (var i = 0; i < roster.length; i++) {
      if (roster[i].id === first || String(roster[i].name).split(/\s+/)[0].toLowerCase() === first ||
          String(roster[i].codes || "").toLowerCase().split(/[\s,]+/).indexOf(first) !== -1) return roster[i].id;
    }
    return "";
  }

  /* WHAT EACH CLASS REALLY SOLD FOR.
     Groups ledger rows by order and gives every row:
       share    what was paid for this class, after any discount or bundle split
       refund   what went back
       kept     share - refund
       regular  the class's regular price
       full     a full-price single seat (referral rates only apply to these)
     When the order recorded a price on every class, those are used as they
     are. When it didn't (a Cal.com bundle puts the whole price on its first
     class), the order's money is spread by regular price. Refunded classes
     stay in the split, so a refund never shifts money onto the others. */
  function split(rows, B) {
    var g = {}, keys = [];
    rows.forEach(function (r) {
      if (r.status === "pending") { r.share = r.refund = r.kept = 0; r.regular = num(B.cat(r.class_slug).price); r.full = false; r.order = orderKey(r); return; }
      var k = orderKey(r);
      if (!g[k]) { g[k] = []; keys.push(k); }
      g[k].push(r);
    });
    keys.forEach(function (k) {
      var all = g[k];
      all.forEach(function (r) {
        var p = B.cat(r.class_slug).price;
        r.order = k; r.noPrice = p == null;
        r.regular = p == null ? num(r.amount_cents) : p;
      });
      var paid = all.filter(function (r) { return r.source !== "comp"; });
      all.forEach(function (r) { if (r.source === "comp") r.share = num(r.amount_cents); });
      var total = paid.reduce(function (t, r) { return t + num(r.amount_cents); }, 0);
      var recorded = paid.every(function (r) { return num(r.amount_cents) > 0; });
      var sumR = paid.reduce(function (t, r) { return t + r.regular; }, 0), left = total;
      paid.forEach(function (r, i) {
        r.share = recorded ? num(r.amount_cents)
          : i === paid.length - 1 ? left : Math.round(sumR > 0 ? total * r.regular / sumR : total / paid.length);
        left -= r.share;
      });
      all.forEach(function (r) {
        var back = num(r.refund_cents);
        if (r.status === "refunded" && !back) back = r.share;      // refunded before refunds were logged
        r.refund = Math.min(back, r.share);
        r.kept = r.share - r.refund;
        r.full = all.length === 1 && r.regular > 0 && r.share >= Math.round(r.regular * 0.99) && !r.refund;
      });
    });
    return rows;
  }

  /* WHERE A SEAT STANDS. canceled(slug, day) says whether that date was
     called off. The point of this list: a date passing is not attendance. */
  function seatState(r, today, canceled) {
    if (r.status === "pending") return "pending";
    if (r.status === "refunded") return "refunded";
    if (r.status === "taken") return "came";
    if (r.status === "expired") return r.missed_on ? "missed" : "expired";
    if (r.status === "booked" && r.session_on) {
      if (canceled && canceled(r.class_slug, r.session_on)) return "canceled";
      return r.session_on < today ? "unmarked" : "booked";
    }
    return r.missed_on || r.moved ? "rescheduling" : "owed";
  }

  /* WHAT ONE SEAT PAYS, in cents, always from the class's regular price.
     Returns [{ who, cents, pct, kind }]: the teacher's line, and a
     colleague's line when her link sold a full-price single seat. */
  function seatLines(r, teacher, B) {
    var out = [];
    if (r.share <= 0 || r.kept <= 0) return out;                   // free, comped or fully refunded
    var t = teacher ? B.person(teacher) : null, ref = B.byCode(r.ref_code);
    var uses = r.full && ref && ref.link !== false;
    function add(who, pct, kind) { var c = Math.round(r.regular * pct / 100); if (c > 0) out.push({ who: who, cents: c, pct: pct, kind: kind }); }
    if (!t) add("unassigned", B.setting("stdPct"), "teaching");
    else if (!t.owner) {
      if (uses && ref.id === t.id) add(t.id, B.setting("ownRefPct"), "own link");
      else add(t.id, B.rate(t), "teaching");
    }
    if (uses && (!t || ref.id !== t.id) && !ref.owner) add(ref.id, B.setting("colRefPct"), "referral");
    return out;
  }

  /* THE $150 MINIMUM (Erika, 22 Dec 2026): when a class won't reach it, Erika
     asks the instructor whether she still wants to teach. If she says yes, she
     is paid her share with no top-up; if no, the class is canceled. So each
     class carries a mark, kept in allocator_state.data.floors under
     floorKey(slug, day):
       "agreed"   taught without the minimum: her share, no top-up
       "minimum"  Erika is paying the minimum anyway
     No mark on a class under the minimum = undecided. The pages flag it and
     never decide it for her. */
  function floorKey(slug, day) { return slug + "|" + String(day || "").slice(0, 10); }
  function floorMark(state, slug, day) { var m = ((state && state.floors) || {})[floorKey(slug, day)]; return m === "agreed" || m === "minimum" ? m : null; }
  function minimum(share, floor, mark) {
    var under = share < floor;
    return { under: under, topup: under && mark === "minimum" ? floor - share : 0, undecided: under && !mark };
  }

  /* WHAT ONE CLASS PAYS. seats = the ledger rows that count for it. */
  function classPay(seats, teacher, B, mark) {
    var t = teacher ? B.person(teacher) : null, share = 0, referrals = {}, bySeat = {}, owner = !!(t && t.owner);
    seats.forEach(function (r) {
      seatLines(r, teacher, B).forEach(function (l) {
        if (l.kind === "referral") { referrals[l.who] = (referrals[l.who] || 0) + l.cents; return; }
        share += l.cents; bySeat[r.id] = l;
      });
    });
    var m = owner || !seats.length ? { under: false, topup: 0, undecided: false } : minimum(share, B.setting("floor"), mark);
    return { owner: owner, seats: share, floor: B.setting("floor"), under: m.under, topup: m.topup, undecided: m.undecided,
             total: owner ? 0 : share + m.topup, referrals: referrals, bySeat: bySeat };
  }

  root.QuintaPay = { DEFAULT_SETTINGS: DEFAULT_SETTINGS, DEFAULT_ROSTER: DEFAULT_ROSTER, EXTRA_CLASSES: EXTRA_CLASSES,
                     book: book, orderKey: orderKey, split: split, seatState: seatState,
                     seatLines: seatLines, classPay: classPay, floorKey: floorKey, floorMark: floorMark, minimum: minimum };
})(typeof window !== "undefined" ? window : globalThis);
