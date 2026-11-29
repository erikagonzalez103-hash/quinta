/* ============================================================
   Quinta & Co. — rendering + launch gate

   Three jobs:
   1. Launch gate: if SITE_LIVE is false and the URL has no
      ?preview, show the "launching soon" screen instead.
   2. Build the class lists on the hub pages from classes.js.
   3. Build the class detail page from classes.js.

   You shouldn't need to edit this file to change content —
   edit classes.js for classes, config.js for the launch switch.
   ============================================================ */

(function () {
  "use strict";

  /* Referral attribution: faculty share links like quintaand.co/?ref=tara —
     the code works on ANY page (class page, blog post, homepage). It's kept
     for 60 days so the visitor can browse, leave, and come back with the
     referring teacher still credited. Most recent link clicked wins. The
     waitlist form reads it back when she signs up. */
  try {
    var refParam = new URLSearchParams(window.location.search).get("ref");
    if (refParam) {
      refParam = refParam.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24);
      if (refParam) localStorage.setItem("quinta_ref", JSON.stringify({ code: refParam, at: Date.now() }));
    }
  } catch (e) { /* private browsing etc. — attribution is best-effort, never breaks the page */ }

  /* Carry that code through to Cal.com on every "book" button. Each class
     event has a hidden "ref" booking field, and Cal.com fills it from the
     ?ref= in the URL — so the booking itself records who sent her, which is
     what the faculty leaderboard counts. Same 60-day window as the waitlist. */
  function storedRef() {
    try {
      var s = JSON.parse(localStorage.getItem("quinta_ref") || "null");
      if (s && s.code && Date.now() - s.at < 60 * 24 * 60 * 60 * 1000) return s.code;
    } catch (e) { /* best-effort */ }
    return "";
  }
  function bookingUrl(url) {
    var code = storedRef();
    if (!url || !code) return url;
    return url + (url.indexOf("?") === -1 ? "?" : "&") + "ref=" + encodeURIComponent(code);
  }

  /* ------------------------------------------------------------------
     BOOKING FUNNEL TRACKING

     Until now GA could see a class page view and, at the far end, a
     booking_complete on booked.html — and nothing whatsoever in between.
     That gap is exactly where a booking is won or lost, so "why isn't
     anyone booking?" had no answer in the data. It does now.

     Deliberately wrapped so a blocked or absent gtag can never break a
     Book button. An ad blocker must not cost a booking — the same rule
     waitlist.html follows. Nothing here is personal: which class, which
     page, whether a referral code was carried. No name, no email.
     ------------------------------------------------------------------ */
  function qtrack(name, props) {
    try {
      if (typeof gtag === "function") gtag("event", name, props || {});
    } catch (e) { /* never let analytics break a link */ }
  }

  /* GA4's built-in reports — Purchase journey, Ecommerce purchases — only
     understand their own vocabulary: view_item, begin_checkout, purchase.
     Firing our names alongside theirs makes both work: the standard events
     light up the reports Erika already opens, the custom ones carry detail
     those reports can't hold (which teacher's code, which page it came from).

     ON add_to_cart: there is no cart — a seat is chosen and booked in one
     move — so it fires at the same instant as begin_checkout, on the Book
     click. That is a compromise, and worth understanding before reading the
     report: the Add to cart -> Begin checkout step will always show 100%,
     because they are the same action.

     The alternative was leaving it out, which is more literally true and
     much more misleading: GA's Purchase journey is a CLOSED funnel by
     default, so a step nobody reaches zeroes every step after it. The report
     would show a wall of 0% and read as "the funnel is broken" — exactly the
     false alarm that sent us looking in the first place.

     The three moments we can genuinely observe are: she looked at a class,
     she left for Cal.com, she came back booked. Those are view_item,
     begin_checkout and purchase. The gap between the last two is the
     Cal.com drop-off, and it is the number that actually matters. */
  /* THE PUBLIC SITE ALWAYS SHOWS THE FULL PRICE.
     The fall sale is deliberately NOT applied here. The discount lives on a
     separate hidden Cal.com event that only /fall25/ links to, so someone who
     arrives from Google during the sale sees, and pays, the real price. If a
     sale price ever appears on a class page again, the gate has been lost and
     every organic visitor is being discounted by accident. */

  function priceLabel(c) {
    if (c.free) return "Free";
    return (typeof c.price === "number" && c.price > 0) ? "$" + c.price : null;
  }

  /* The line under a Book button. It exists because the button used to hand
     her to a different company's checkout with no warning and no price — she
     met the number for the first time on cal.com, mid-decision, on a domain
     that isn't ours. Saying it in advance costs nothing; a surprise costs the
     booking. */
  function bookNoteText(c) {
    var bits = [];
    var money = priceLabel(c);
    if (money) bits.push(money);
    if (c.format) bits.push(String(c.format).split("·")[0].trim());
    /* Where it happens is one of the four things she needs before she'll
       book, and until now the site answered it nowhere at all — a woman
       could pay and still not know whether to drive to Dallas. */
    if (c.venue) bits.push(c.venue);
    bits.push("opens Cal.com to pick your date");
    return bits.join(" · ");
  }

  function ga4Item(c) {
    return {
      item_id: c.slug,
      item_name: c.name,
      item_category: c.track === "practice" ? "The Practice" : "The Foundations",
      item_variant: c.free ? "free" : (priceLabel(c) || "price not set"),
      quantity: 1
    };
  }

  /* Fires as she leaves for Cal.com. Paired with the purchase event on
     booked.html, the gap between the two IS the drop-off on Cal.com — the
     number nobody could see before. */
  function wireBookClick(el, c, where) {
    el.addEventListener("click", function () {
      qtrack("booking_start", {
        class_slug: c.slug,
        class_name: c.name,
        price: c.free ? "free" : "paid",
        referred: storedRef() ? "yes" : "no",
        clicked_from: where          // "card" or "class_page"
      });
      qtrack("add_to_cart", { currency: "USD", items: [ga4Item(c)] });
      qtrack("begin_checkout", { currency: "USD", items: [ga4Item(c)] });
    });
  }

  /* The other two exits from a class page, so a "coming soon" class is
     measured rather than looking like an abandonment. */
  function wireAltClick(el, c, name, where) {
    el.addEventListener("click", function () {
      qtrack(name, { class_slug: c.slug, class_name: c.name, clicked_from: where });
    });
  }

  /* The brand sprout — drawn once here so every wordmark (header, footer,
     holding screen, any future page) carries it. Brand recognition first. */
  var SPROUT_SVG = '<svg class="sprout" viewBox="0 0 18 13.5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="0.5" aria-hidden="true"><path d="M9 8.5 V 13.5"/><path d="M9 8.5 C6.5 7.9 2.8 6 1 1.1 C4 0 7.8 2.9 9 8.5 Z"/><path d="M9 8.5 C11.5 7.9 15.2 6 17 1.1 C14 0 10.2 2.9 9 8.5 Z"/><circle cx="9" cy="3.5" r="0.8" fill="currentColor" stroke="none"/></svg>';

  /* Our social profiles — the one place to edit them. Used by the footer
     "Follow along" row and the end-of-post follow card.
     NOTE: must be assigned up here, before the page renders (the renderers
     run mid-file, so anything assigned below them isn't ready in time). */
  var SOCIAL = {
    li: "https://www.linkedin.com/company/quintaandco/",
    ig: "https://www.instagram.com/quintapractice/"
  };

  // Put the sprout in front of any wordmark that doesn't already have it.
  function decorateWordmarks() {
    var marks = document.querySelectorAll(".wordmark");
    Array.prototype.forEach.call(marks, function (m) {
      // Skip marks that already carry the sprout — an inline SVG or the full logo image.
      if (!m.querySelector("svg,img")) m.insertAdjacentHTML("afterbegin", SPROUT_SVG);
    });
  }

  /* The blog's action row (Erika, 19 Nov): "This helped" heart on the left,
     Share on the right, placed where the article ends - ABOVE the sources,
     which fold away into a closed "Sources" box. Nobody scrolls past a long
     source list to like or share.

     Share follows what most blogs and news sites do now:
       - phones and tablets: ONE "Share" button that opens the phone's own
         share menu (Messages, Instagram, WhatsApp, LinkedIn... whatever the
         reader actually uses);
       - computers: small recognisable icons - LinkedIn, Facebook, X, email,
         copy link.
     Built here, not in each post, so every post (and every new one from the
     template or the Studio) gets the same thing. The old Share bar in the
     HTML is reused as the container. */
  var SHARE_ICONS = {
    linkedin: '<path fill="currentColor" d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z"/>',
    facebook: '<path fill="currentColor" d="M13.4 21.5v-8.2h2.75l.42-3.2H13.4V8.05c0-.93.26-1.56 1.6-1.56h1.7V3.63a22.6 22.6 0 0 0-2.48-.13c-2.45 0-4.13 1.5-4.13 4.24v2.36H7.33v3.2h2.76v8.2h3.31z"/>',
    x: '<path fill="currentColor" d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.78L17.75 3zm-1.08 16.2h1.7L7.4 4.73H5.58L16.67 19.2z"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    copy: '<path d="M10 13.5a4.5 4.5 0 0 0 6.8.5l2.7-2.7a4.5 4.5 0 0 0-6.4-6.4l-1.5 1.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M14 10.5a4.5 4.5 0 0 0-6.8-.5l-2.7 2.7a4.5 4.5 0 0 0 6.4 6.4l1.5-1.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    share: '<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function shareSvg(k) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' + SHARE_ICONS[k] + "</svg>";
  }

  function wireShare() {
    var box = document.querySelector(".post-share");
    if (!box) return;
    var canonical = document.querySelector('link[rel="canonical"]');
    var url = canonical ? canonical.href : window.location.href;
    var ogt = document.querySelector('meta[property="og:title"]');
    var title = ogt ? ogt.getAttribute("content") : document.title;
    var u = encodeURIComponent(url), t = encodeURIComponent(title);
    var links = {
      linkedin: "https://www.linkedin.com/sharing/share-offsite/?url=" + u,
      facebook: "https://www.facebook.com/sharer/sharer.php?u=" + u,
      x: "https://twitter.com/intent/tweet?url=" + u + "&text=" + t,
      email: "mailto:?subject=" + t + "&body=" + encodeURIComponent(title + "\n\n" + url)
    };
    var names = { linkedin: "LinkedIn", facebook: "Facebook", x: "X" };
    // Which post, for Google Analytics and the heart: the file name, e.g. "texas-llc-cost".
    var slug = (url.split("?")[0].split("#")[0].split("/").pop() || "").replace(/\.html$/, "");
    // GA4's own "share" event (Reports > Engagement > Events): method = where it
    // went, spot = "top" (under the title) or "end" (end of the article).
    var trackShare = function (method, spot) {
      qtrack("share", { method: method, content_type: "article", item_id: slug, share_spot: spot });
    };
    var phone = !!navigator.share && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    var nativeShare = function (spot) {
      trackShare("device_menu", spot);
      navigator.share({ title: title, url: url }).catch(function () { /* closed the menu */ });
    };

    // The five icons (LinkedIn, Facebook, X, email, copy link) plus a "Share" label.
    function addIcons(el, spot) {
      var label = document.createElement("span");
      label.className = "post-share-label";
      label.textContent = "Share";
      label.setAttribute("aria-live", "polite");
      el.appendChild(label);
      ["linkedin", "facebook", "x", "email"].forEach(function (k) {
        var a = document.createElement("a");
        a.className = "share-icon";
        a.href = links[k];
        a.title = k === "email" ? "Share by email" : "Share on " + names[k];
        a.setAttribute("aria-label", a.title);
        if (k !== "email") { a.target = "_blank"; a.rel = "noopener"; }
        a.innerHTML = shareSvg(k);
        a.addEventListener("click", function () { trackShare(k, spot); });
        el.appendChild(a);
      });
      if (navigator.clipboard) {
        var copy = document.createElement("button");
        copy.type = "button";
        copy.className = "share-icon";
        copy.title = "Copy link";
        copy.setAttribute("aria-label", "Copy link");
        copy.innerHTML = shareSvg("copy");
        copy.addEventListener("click", function () {
          trackShare("copy_link", spot);
          navigator.clipboard.writeText(url).then(function () {
            label.textContent = "Link copied";
            copy.classList.add("is-copied");
            setTimeout(function () { label.textContent = "Share"; copy.classList.remove("is-copied"); }, 1800);
          });
        });
        el.appendChild(copy);
      }
    }

    // 1. Fold the sources into a closed "Sources (12)" box.
    var src = document.querySelector(".post-sources");
    var sourcesBox = null;
    if (src) {
      var head = src.previousElementSibling;
      if (!(head && /^H[234]$/.test(head.tagName) && /source/i.test(head.textContent))) head = null;
      sourcesBox = document.createElement("details");
      sourcesBox.className = "post-sources-box";
      sourcesBox.innerHTML = '<summary><h2 class="post-sources-title">Sources</h2>'
        + '<span class="post-sources-count">' + src.querySelectorAll("li").length + "</span></summary>";
      src.parentNode.insertBefore(sourcesBox, head || src);
      if (head) head.parentNode.removeChild(head);
      sourcesBox.appendChild(src);
    }

    // 2. The end-of-article row: just above the sources, or where the Share bar was.
    var row = document.createElement("div");
    row.className = "post-actions";
    if (sourcesBox) sourcesBox.parentNode.insertBefore(row, sourcesBox);
    else box.parentNode.insertBefore(row, box);
    row.appendChild(box);
    box.innerHTML = "";
    if (phone) {
      var main = document.createElement("button");
      main.type = "button";
      main.className = "share-main";
      main.innerHTML = shareSvg("share") + "<span>Share</span>";
      main.addEventListener("click", function () { nativeShare("end"); });
      box.appendChild(main);
    } else {
      addIcons(box, "end");
    }

    // 3. The small row under the title, Substack-style (Erika, 19 Nov): a heart
    //    and a Share button for people who skim. On a computer, Share opens a
    //    little menu with the same five icons.
    var rows = [row];
    var h1 = document.querySelector("article h1");
    if (h1) {
      var afterTitle = h1.nextElementSibling && h1.nextElementSibling.classList.contains("post-deck") ? h1.nextElementSibling : h1;
      var top = document.createElement("div");
      top.className = "post-actions-top";
      var topShare = document.createElement("div");
      topShare.className = "post-share-top";
      var sb = document.createElement("button");
      sb.type = "button";
      sb.className = "share-top-btn";
      sb.innerHTML = shareSvg("share") + "<span>Share</span>";
      topShare.appendChild(sb);
      if (phone) {
        sb.addEventListener("click", function () { nativeShare("top"); });
      } else {
        var pop = document.createElement("div");
        pop.className = "share-pop";
        pop.hidden = true;
        addIcons(pop, "top");
        topShare.appendChild(pop);
        sb.setAttribute("aria-expanded", "false");
        var setOpen = function (open) {
          pop.hidden = !open;
          sb.setAttribute("aria-expanded", open ? "true" : "false");
        };
        sb.addEventListener("click", function (e) { e.stopPropagation(); setOpen(pop.hidden); });
        document.addEventListener("click", function (e) { if (!topShare.contains(e.target)) setOpen(false); });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
      }
      top.appendChild(topShare);
      afterTitle.parentNode.insertBefore(top, afterTitle.nextSibling);
      rows.push(top);
    }
    wireLike(rows, slug);
  }

  /* The "This helped" heart (Erika, 19 Nov): one at the end of the article
     (with its label) and a small one under the title. Both show the same
     state - tapping either one likes the post once.
     Counts live in Supabase (supabase/sql/2026-11-19-blog-likes.sql). The
     browser keeps a random id, nothing personal, so a second tap takes the
     heart back rather than counting twice. The number shows only once a post
     has LIKE_SHOW_AT hearts: "0" on a new post reads worse than no number.
     If Supabase can't be reached (or the SQL hasn't been run yet), no heart
     appears at all. */
  var LIKE_SHOW_AT = 5;
  var HEART_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 20.3l-1.3-1.2C5.9 14.8 3 12.2 3 8.9 3 6.3 5 4.3 7.6 4.3c1.5 0 2.9.7 3.8 1.8l.6.7.6-.7c.9-1.1 2.3-1.8 3.8-1.8C19 4.3 21 6.3 21 8.9c0 3.3-2.9 5.9-7.7 10.2L12 20.3z"/></svg>';
  /* Blog post videos (.post-video): tell GA when someone presses play and
     when they watch to the end, once each per page view. Nothing personal. */
  /* BLACK FRIDAY + SMALL BUSINESS SATURDAY (Erika, 26 Nov 2026)
     Fri 27 Nov 12 a.m. to Sun 29 Nov 12 a.m., Dallas time, this:
     - puts a sale bar above the header on every page that loads app.js
     - points every full-price Cal.com Book link for a sale class at
       /cyber/?c=<slug> (was /shopsmall/ for Black Friday), so nobody pays full price on Cal.com by mistake
     - on an undated sale class page, adds the sale button ahead of the
       waitlist (which becomes the second choice)
     It switches itself off, and does nothing outside the window. Keep the
     class list in step with SELLABLE in cyber/index.html and PRICES in
     the stripe-checkout function. ?sale=1 on localhost previews it.
     CYBER WEEK (Erika, 29 Nov): the same sale again, Mon 30 Nov 12 a.m. to
     Mon 7 Dec 12 a.m. Dallas time, with CYBERWEEK15 applied on Stripe.
     The window, wording and GA promotion name below are Cyber Week's now.
     Safe to delete after 7 Dec. */
  var SALE = {
    start: Date.parse("2026-11-30T06:00:00Z"),
    end: Date.parse("2026-12-07T06:00:00Z"),
    bar: "Cyber Week: <strong>15% off every class</strong>, through Sunday, December 6. ",
    promoId: "cyberweek",
    promoName: "Cyber Week sale",
    slugs: ["entity-setup", "landlord", "rental-management", "rental-growth", "bookkeeping-1", "bookkeeping-2", "taxes",
            "certification", "financial-planning", "tax-strategy", "trademarks",
            "brand-101", "module-1", "module-2", "module-3"]
  };
  function saleOn() {
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]sale=1/.test(location.search)) return true;
    var now = Date.now();
    return now >= SALE.start && now < SALE.end;
  }
  function wireSale() {
    if (!saleOn()) return;
    try {
      var all = (typeof QUINTA_CLASSES !== "undefined" && QUINTA_CLASSES) || [];
      var bySlug = {};
      all.forEach(function (c) { bySlug[c.slug] = c; });
      function dollars(c) { var v = Math.round(Number(c) || 0); return "$" + (v % 100 === 0 ? v / 100 : (v / 100).toFixed(2)); }
      function saleNote(c) {
        var full = Math.round(Number(c.price || 0) * 100);
        return "<s>" + dollars(full) + "</s> " + dollars(Math.round(full * 0.85));
      }

      var bar = document.createElement("div");
      bar.className = "sale-bar";
      bar.setAttribute("style", "background:#4F6B5C;color:#FAFAF6;text-align:center;font-size:14.5px;" +
        "line-height:1.45;padding:10px 16px");
      bar.innerHTML = SALE.bar +
        '<a href="/cyber/" style="color:#FAFAF6;font-weight:600;text-decoration:underline;white-space:nowrap">Shop the sale &rarr;</a>';
      document.body.insertBefore(bar, document.body.firstChild);

      /* GA4's standard promotion events (Reports > Monetization > Promotions):
         view_promotion when the bar shows, select_promotion on any click
         into the sale - the bar, a card, or a class page button - with
         clicked_from saying which, as the Book buttons do. */
      var PROMO = { promotion_id: SALE.promoId, promotion_name: SALE.promoName };
      function promo(name, slot, slug) {
        var p = { promotion_id: PROMO.promotion_id, promotion_name: PROMO.promotion_name,
                  creative_slot: slot, clicked_from: slot };
        if (slug) { p.class_slug = slug; p.items = [{ item_id: slug, item_name: (bySlug[slug] || {}).name || slug }]; }
        qtrack(name, p);
      }
      promo("view_promotion", "sale_bar");
      bar.querySelector("a").addEventListener("click", function () { promo("select_promotion", "sale_bar"); });
      function whereIs(a) { return a.closest && a.closest("#class-detail") ? "class_page" : "card"; }

      var links = document.querySelectorAll('a[href*="cal.com/quintaandco/"]');
      Array.prototype.forEach.call(links, function (a) {
        var m = String(a.getAttribute("href")).match(/cal\.com\/quintaandco\/([a-z0-9-]+)/);
        var c = m && SALE.slugs.indexOf(m[1]) !== -1 ? bySlug[m[1]] : null;
        if (!c) return;
        /* A fresh copy of the button drops its Cal.com listeners, so this
           click isn't also counted as booking_start / begin_checkout for a
           Cal.com booking that never happens. */
        var fresh = a.cloneNode(true);
        a.parentNode.replaceChild(fresh, a);
        fresh.setAttribute("href", "/cyber/?c=" + encodeURIComponent(m[1]));
        fresh.textContent = "Buy at 15% off";
        var slot = whereIs(fresh), slug = m[1];
        fresh.addEventListener("click", function () { promo("select_promotion", slot, slug); });
        var note = fresh.nextElementSibling;
        if (note && /price-note/.test(note.className)) note.innerHTML = saleNote(c);
      });

      // An undated sale class: the sale is the better offer than the waitlist.
      var slug = document.body.getAttribute("data-class");
      var detail = document.getElementById("class-detail");
      var c = slug && SALE.slugs.indexOf(slug) !== -1 ? bySlug[slug] : null;
      if (c && detail && !detail.querySelector('a[href^="/cyber/"]')) {
        var first = detail.querySelector(".book");
        if (first) {
          var book = document.createElement("div");
          book.className = "book";
          var b = document.createElement("a");
          b.className = "btn btn-solid";
          b.href = "/cyber/?c=" + encodeURIComponent(slug);
          b.textContent = "Buy at 15% off";
          b.addEventListener("click", function () { promo("select_promotion", "class_page", slug); });
          book.appendChild(b);
          var pn = document.createElement("span");
          pn.className = "price-note";
          pn.innerHTML = saleNote(c) + " &middot; pick your date when it's posted";
          book.appendChild(pn);
          first.parentNode.insertBefore(book, first);
          Array.prototype.forEach.call(first.querySelectorAll(".btn-solid"), function (x) {
            x.className = x.className.replace("btn-solid", "btn-ghost");
          });
          var oldNote = first.querySelector(".price-note");
          if (oldNote) oldNote.parentNode.removeChild(oldNote);
        }
      }
    } catch (e) { /* the sale bar must never break a page */ }
  }

  function wirePostVideo() {
    var vids = document.querySelectorAll(".post-video video");
    Array.prototype.forEach.call(vids, function (v) {
      var title = v.getAttribute("data-title") || document.title;
      var started = false, done = false;
      v.addEventListener("play", function () {
        if (started) return; started = true;
        qtrack("video_start", { video_title: title, video_provider: "quinta" });
      });
      v.addEventListener("ended", function () {
        if (done) return; done = true;
        qtrack("video_complete", { video_title: title, video_provider: "quinta" });
      });
    });
  }

  function wireLike(rows, slug) {
    if (!slug || !/^[a-z0-9-]{3,80}$/.test(slug) || !window.fetch || !window.Promise) return;
    var SB = "https://pmpaslevwimofohirves.supabase.co/rest/v1/rpc/";
    var K = "sb_publishable_t7U8S0paeslz99Y600_ixA_PHauIQcf";
    var rpc = function (fn, body) {
      return fetch(SB + fn, {
        method: "POST",
        headers: { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    };
    var store = {
      get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
      set: function (k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
    };
    var visitor = store.get("q_visitor");
    if (!visitor) {
      visitor = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
        : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
            var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16);
          });
      store.set("q_visitor", visitor);
    }
    var key = "q_liked:" + slug;
    var liked = store.get(key) === "1";

    rpc("blog_like_count", { p_slug: slug }).then(function (n) {
      var count = Number(n) || 0;
      var btns = rows.map(function (row, i) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = i === 0 ? "like-btn" : "like-btn like-btn-top";
        btn.innerHTML = HEART_SVG + (i === 0 ? '<span class="like-label">This helped</span>' : "") + '<span class="like-count"></span>';
        if (i !== 0) { btn.title = "This helped"; btn.setAttribute("aria-label", "This helped"); }
        row.insertBefore(btn, row.firstChild);
        return btn;
      });
      var paint = function () {
        btns.forEach(function (btn, i) {
          btn.classList.toggle("is-liked", liked);
          btn.setAttribute("aria-pressed", liked ? "true" : "false");
          btn.querySelector(".like-count").textContent = count >= LIKE_SHOW_AT ? (i === 0 ? "· " : "") + count : "";
        });
      };
      paint();
      var busy = false;
      var toggle = function () {
        if (busy) return;
        busy = true;
        liked = !liked;
        count = Math.max(0, count + (liked ? 1 : -1));
        paint();
        if (liked) qtrack("blog_like", { content_type: "article", item_id: slug });
        rpc("blog_like", { p_slug: slug, p_visitor: visitor, p_on: liked }).then(function (m) {
          count = Number(m) || 0;
          store.set(key, liked ? "1" : null);
          paint();
        }).catch(function () {
          liked = !liked;                       // didn't save: put the heart back as it was
          count = Math.max(0, count + (liked ? 1 : -1));
          paint();
        }).then(function () { busy = false; });
      };
      btns.forEach(function (btn) { btn.addEventListener("click", toggle); });
    }).catch(function () { /* Supabase unreachable or not set up: no heart */ });
  }

  /* ---------- 1. Launch gate ---------- */
  var cfg = window.QUINTA_CONFIG || { SITE_LIVE: true };
  var hasPreview = new URLSearchParams(window.location.search).has("preview");

  if (!cfg.SITE_LIVE && !hasPreview) {
    showHolding(cfg.LAUNCH_NOTE || "Launching soon");
    return; // stop here — don't render the real page
  }

  /* ---------- run renderers once the DOM is ready ---------- */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderPage);
  } else {
    renderPage();
  }

  function renderPage() {
    var foundationsList = document.getElementById("foundations-list");
    if (foundationsList) renderFoundations(foundationsList);

    var practiceList = document.getElementById("practice-list");
    if (practiceList) renderPractice(practiceList);

    if (document.body.getAttribute("data-page") === "class") renderClassDetail();

    var carousel = document.getElementById("tcarousel");
    if (carousel) renderTestimonials(carousel);

    renderBlogTeasers();

    wireToggles();
    decorateWordmarks();
    wireShare();
    wirePostVideo();
    wireSale();
    setupMobileNav();
    injectFooterSocial();
    injectPostFollow();
    if (document.querySelector(".scroll-cue")) {
      window.addEventListener("scroll", function () {
        document.body.classList.toggle("scrolled", window.scrollY > 40);
      }, { passive: true });
    }

    // Footer disclaimer: start the second sentence ("For decisions…") on its own line.
    var disc = document.querySelector(".legal-disclaimer");
    if (disc) disc.innerHTML = disc.innerHTML.replace("advice. For decisions", "advice.<br>For decisions");

    var y = document.getElementById("year");
    if (y) y.textContent = String(new Date().getFullYear());
  }

  // Mobile hamburger nav — the header markup is shared across every page, so we
  // inject the toggle here rather than editing 18 files. On phones the long Coffee
  // button is moved into the dropdown so it can't overflow the bar.
  function setupMobileNav() {
    var barRight = document.querySelector("header .bar .bar-right");
    var nav = barRight && barRight.querySelector("nav.top");
    if (!barRight || !nav) return;
    var btn = document.createElement("button");
    btn.className = "nav-toggle";
    btn.type = "button";
    btn.setAttribute("aria-label", "Open menu");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = "<span></span><span></span><span></span>";
    barRight.appendChild(btn); // hamburger sits far right — the standard spot
    var coffee = barRight.querySelector(".btn-coffee");
    if (coffee) {
      var c = coffee.cloneNode(true);
      c.className = "btn btn-solid nav-coffee";
      nav.appendChild(c);
    }
    function close() { document.body.classList.remove("nav-open"); btn.setAttribute("aria-expanded", "false"); }
    btn.addEventListener("click", function () {
      var open = document.body.classList.toggle("nav-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) close(); });
    window.addEventListener("resize", function () { if (window.innerWidth >= 760) close(); });
  }

  // Social follow — injected site-wide: footer row on every page + an
  // end-of-post prompt on blog articles. Profile URLs live in SOCIAL up top.
  function socialIcon(kind) {
    if (kind === "li") {
      return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3zM9 9h3.8v1.64h.05c.53-1 1.83-2.05 3.76-2.05C20.4 8.59 21 10.94 21 14.05V21h-4v-6.16c0-1.47-.03-3.36-2.05-3.36-2.05 0-2.36 1.6-2.36 3.25V21H9z"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5.2"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r="1.15" fill="currentColor" stroke="none"/></svg>';
  }
  function socialLink(kind, cls) {
    var url = SOCIAL[kind], name = kind === "li" ? "LinkedIn" : "Instagram";
    return '<a class="' + cls + '" href="' + url + '" target="_blank" rel="noopener" aria-label="Quinta & Co. on ' + name + '">' + socialIcon(kind);
  }
  function injectFooterSocial() {
    var frow = document.querySelector("footer .frow");
    if (!frow || document.querySelector(".social-row")) return;
    var row = document.createElement("div");
    row.className = "social-row";
    row.innerHTML = '<span class="social-label">Follow along</span>' +
      socialLink("li", "social-ico") + '</a>' +
      socialLink("ig", "social-ico") + '</a>';
    frow.parentNode.insertBefore(row, frow.nextSibling);
  }
  function injectPostFollow() {
    var share = document.querySelector("article .post-share");
    if (!share || document.querySelector(".post-follow")) return;
    var card = document.createElement("div");
    card.className = "post-follow";
    card.innerHTML =
      '<p class="pf-lead">Enjoyed this? Follow along for a practical AI tip every week.</p>' +
      '<div class="pf-links">' +
        socialLink("li", "pf-btn") + '<span>LinkedIn</span></a>' +
        socialLink("ig", "pf-btn") + '<span>Instagram</span></a>' +
      '</div>';
    // After the heart + Share row when wireShare() built one (above the folded sources).
    var after = share.closest(".post-actions") || share;
    after.parentNode.insertBefore(card, after.nextSibling);
  }

  /* ---------- 2. Hub lists ---------- */

  // A single class row, rendered as a link to its detail page.
  function classRow(c) {
    var a = document.createElement("a");
    a.className = "cls";
    a.href = c.url || "classes/" + encodeURIComponent(c.slug) + ".html";

    var name = document.createElement("span");
    name.className = "cls-name";
    name.textContent = c.name;
    if (isSoon(c)) {
      var tag = document.createElement("span");
      tag.className = "tag-soon";
      tag.textContent = soonLabel(c);
      name.appendChild(tag);
    }
    if (c.stage) {
      var stg = document.createElement("span");
      stg.className = "stage-tag";
      stg.innerHTML = '<span class="stage-ico">' + stageIcon(c.stage) + "</span>" + escapeHtml(c.stage);
      name.appendChild(stg);
    }

    var desc = document.createElement("span");
    desc.className = "cls-desc";
    desc.textContent = c.desc;

    a.appendChild(name);
    a.appendChild(desc);
    return a;
  }

  // A compact row (name only) for the home-page track blocks.
  function classRowCompact(c) {
    var a = document.createElement("a");
    a.className = "cls-mini";
    a.href = c.url || "classes/" + encodeURIComponent(c.slug) + ".html";
    var name = document.createElement("span");
    name.className = "cls-mini-name";
    name.textContent = c.name;
    a.appendChild(name);
    if (isSoon(c)) {
      var tag = document.createElement("span");
      tag.className = "tag-soon";
      tag.textContent = soonLabel(c);
      a.appendChild(tag);
    }
    return a;
  }

  // Foundations phase icons — pulled from the shared icon library (icons.js).
  function phaseIcon(num) {
    var map = { "01": "phase-start", "02": "phase-books", "03": "phase-build" };
    return (typeof quintaIcon === "function" && map[num]) ? quintaIcon(map[num]) : "";
  }

  // Stage → growth icon (the journey motif, reused from the home page).
  function stageIcon(stage) {
    var map = { "Just starting": "growth-sprout", "Up and running": "growth-leafing", "Established": "growth-bloom" };
    return (typeof quintaIcon === "function" && map[stage]) ? quintaIcon(map[stage]) : "";
  }

  // Phase header → growth-icon plate (01 sprout · 02 leafing · 03 bloom progression).
  function phaseGrowth(num) {
    var map = { "01": "growth-sprout", "02": "growth-leafing", "03": "growth-bloom" };
    return (typeof quintaIcon === "function") ? quintaIcon(map[num] || "growth-sprout") : "";
  }

  // A small chip used for the stage tag (icon + label).
  function stageChip(stage) {
    if (!stage) return "";
    return '<span class="stage-tag"><span class="stage-ico">' + stageIcon(stage) + "</span>" + escapeHtml(stage) + "</span>";
  }

  // ---- Coming-soon helpers --------------------------------------------------
  // A class is "soon" if it's flagged soon, or it's a Foundations class and the
  // Foundations aren't open yet (config FOUNDATIONS_OPEN:false). A class with
  // `open:true` is always treated as open (early-open escape hatch).
  function foundationsOpen() {
    return !!(window.QUINTA_CONFIG && window.QUINTA_CONFIG.FOUNDATIONS_OPEN);
  }
  /* 13 Nov 2026 (Erika): "Open now" means the class has a teacher; "Coming
     soon" means it doesn't yet. Dates are a separate question - a class with
     a teacher but no dates on the calendar is open, and offers "Get the next
     date" (the waitlist) instead of a booking button that leads nowhere. */
  function isSoon(c) {
    if (c.open) return false;
    return !c.teacher;
  }
  function hasDates(c) { return !!(c.open || c.free); }
  function nextDateNoteHTML(c) {
    var coffee = '<a href="' + pageRoot() + 'coffee.html">Coffee with Quinta</a>';
    return "New dates for this class are on the way. Join the list and you'll hear the day they open — and grab a free hour in the meantime at " + coffee + ".";
  }
  function soonLabel(c) {
    // Was "Coming this fall" for Foundations — wrong once part of the
    // catalogue had real September dates and part didn't. "Coming soon" is
    // true of any class without dates, whichever track it's on.
    return "Coming soon";
  }
  // Pages in subfolders (the generated classes/ pages) set data-root="../" on <body>
  // so links we build here resolve correctly from anywhere.
  function pageRoot() {
    return document.body.getAttribute("data-root") || "";
  }
  function soonNoteHTML(c) {
    var coffee = '<a href="' + pageRoot() + 'coffee.html">Coffee with Quinta</a>';
    // Don't say "The Foundations open this fall" — several Foundations classes
    // are already on the September calendar. Only THIS class is waiting.
    return "Dates for this class aren't set yet. Be first to hear — and grab a free hour in the meantime — at " + coffee + ".";
  }

  // The stage filter bar (All + each stage that actually appears in this track).
  function buildStageFilter(classes) {
    var order = ["Just starting", "Up and running", "Established"];
    var present = order.filter(function (s) { return classes.some(function (c) { return c.stage === s; }); });
    var nav = document.createElement("nav");
    nav.className = "stage-filter";
    nav.setAttribute("aria-label", "Filter classes by stage");
    function chip(label, val, active) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "stage-chip" + (active ? " is-active" : "");
      b.setAttribute("data-stage", val);
      b.innerHTML = (val ? '<span class="chip-ico">' + stageIcon(val) + "</span>" : "") + escapeHtml(label);
      return b;
    }
    nav.appendChild(chip("All", "", true));

    /* "Open now" sits first among the real choices because it answers the
       question people actually arrive with. Only shown when some classes are
       open and some aren't — when everything is bookable it would be noise,
       and when nothing is it would be a cruel joke. */
    var openCount = classes.filter(function (c) { return !isSoon(c); }).length;
    if (openCount > 0 && openCount < classes.length) {
      var ob = document.createElement("button");
      ob.type = "button";
      ob.className = "stage-chip chip-open";
      ob.setAttribute("data-stage", "");
      ob.setAttribute("data-open", "yes");
      ob.innerHTML = '<span class="chip-dot" aria-hidden="true"></span>Open now · ' + openCount;
      nav.appendChild(ob);
    }

    present.forEach(function (s) { nav.appendChild(chip(s, s, false)); });
    return nav;
  }

  /* Wire the filter. Chips now come in two kinds — a stage ("Just starting")
     and openness ("Open now") — because the most common question isn't which
     stage a class suits, it's "what can I actually book today?". Fifteen of
     the nineteen classes have no dates yet, and mixed into one list they made
     the four that DO look like part of a catalogue nobody can buy. */
  function wireStageFilter(container) {
    var chips = container.querySelectorAll(".stage-chip");
    var items = container.querySelectorAll(".acc, .pcard");
    Array.prototype.forEach.call(chips, function (chip) {
      chip.addEventListener("click", function () {
        var stage = chip.getAttribute("data-stage");
        var openOnly = chip.getAttribute("data-open") === "yes";
        Array.prototype.forEach.call(chips, function (c) { c.classList.toggle("is-active", c === chip); });
        Array.prototype.forEach.call(items, function (it) {
          var hide = false;
          if (openOnly) hide = it.getAttribute("data-open") !== "yes";
          else if (stage) hide = it.getAttribute("data-stage") !== stage;
          it.hidden = hide;
        });
        Array.prototype.forEach.call(container.querySelectorAll(".acc-group"), function (g) {
          g.hidden = !g.querySelector(".acc:not([hidden]), .pcard:not([hidden])");
        });
        qtrack("catalogue_filtered", { filter: openOnly ? "open-now" : (stage || "all") });
      });
    });
  }

  // One expandable class row (Foundations accordion).
  function accRow(c) {
    var row = document.createElement("div");
    /* NOT "is-open" for the bookable ones, however tempting the name looks.
       is-open is the accordion's own state class (see wireAccordion), and the
       body renders hidden — so pre-setting it meant the first tap REMOVED it,
       the toggle reported "closed", and nothing opened. Every class you could
       actually buy needed two taps; the coming-soon ones worked fine. */
    row.className = "acc" + (isSoon(c) ? " is-soon" : "");
    row.setAttribute("data-stage", c.stage || "");
    row.setAttribute("data-open", isSoon(c) ? "no" : "yes");

    var head = document.createElement("button");
    head.type = "button";
    head.className = "acc-head";
    head.setAttribute("aria-expanded", "false");
    head.innerHTML =
      '<span class="acc-main">' +
        '<span class="acc-name">' + escapeHtml(c.name) + "</span>" +
        '<span class="acc-badges">' +
          (c.format ? '<span class="acc-format">' + escapeHtml(c.format) + "</span>" : "") +
          stageChip(c.stage) +
          // The "coming soon" note used to live only inside the collapsed body,
          // so scanning the list told you nothing about what you could book.
          (isSoon(c) ? '<span class="tag-soon acc-soon">Coming soon</span>' : "") +
        "</span>" +
      "</span>" +
      '<span class="acc-toggle" aria-hidden="true"></span>';

    var body = document.createElement("div");
    body.className = "acc-body";
    body.hidden = true;
    var html = "";
    if (c.desc) html += '<p class="acc-desc">' + escapeHtml(c.desc) + "</p>";
    if (c.covers && c.covers.length) {
      html += '<p class="syl-label">What we\'ll cover</p><ul class="syl-list">' +
        c.covers.map(function (x) { return "<li>" + escapeHtml(x) + "</li>"; }).join("") + "</ul>";
    }
    if (c.walkout) html += '<p class="syl-label">What you\'ll walk out with</p><p class="syl-walkout">' + escapeHtml(c.walkout) + "</p>";
    body.innerHTML = html;

    if (!hasDates(c)) {
      var s = document.createElement("p");
      s.className = "soon-note";
      s.innerHTML = isSoon(c) ? soonNoteHTML(c) : nextDateNoteHTML(c);
      body.appendChild(s);
    }
    var foot = document.createElement("div");
    foot.className = "acc-foot";
    if (!isSoon(c) && !hasDates(c)) {
      var nd = document.createElement("div");
      nd.className = "book";
      var ndb = document.createElement("a");
      ndb.className = "btn btn-solid";
      ndb.href = pageRoot() + "waitlist.html?c=" + encodeURIComponent(c.slug);
      ndb.textContent = "Get the next date";
      wireAltClick(ndb, c, "waitlist_from_card", "card");
      nd.appendChild(ndb);
      var ndMoney = priceLabel(c);
      if (ndMoney) {
        var ndp = document.createElement("span");
        ndp.className = "price-note";
        ndp.textContent = ndMoney;
        nd.appendChild(ndp);
      }
      foot.appendChild(nd);
    }
    if (hasDates(c) && c.booking) {
      var bk = document.createElement("div");
      bk.className = "book";
      var b = document.createElement("a");
      b.className = "btn btn-solid";
      b.href = bookingUrl(c.booking);
      b.textContent = c.free ? "Save your seat" : "See dates & book";
      wireBookClick(b, c, "card");
      bk.appendChild(b);
      var cardMoney = priceLabel(c);
      if (cardMoney) {
        var fn = document.createElement("span");
        fn.className = c.free ? "free-note" : "price-note";
        fn.textContent = cardMoney;
        bk.appendChild(fn);
      }
      /* The hub card showed a price and a Book button and never said where.
         A founder in Houston could read "$175", click through to Cal.com and
         only discover at the end that it's a room in Preston Hollow. The
         class page has said this since this afternoon; the card is where
         most people decide. */
      if (c.venue) {
        var vn = document.createElement("span");
        vn.className = "card-venue";
        vn.textContent = c.venue;
        bk.appendChild(vn);
      }
      foot.appendChild(bk);
    }
    var more = document.createElement("a");
    more.className = "acc-more";
    more.href = c.url || "classes/" + encodeURIComponent(c.slug) + ".html";
    more.textContent = "Full details →";
    foot.appendChild(more);
    body.appendChild(foot);

    row.appendChild(head);
    row.appendChild(body);
    return row;
  }

  function wireAccordion(scope) {
    Array.prototype.forEach.call(scope.querySelectorAll(".acc-head"), function (head) {
      head.addEventListener("click", function () {
        var row = head.parentNode;
        var body = row.querySelector(".acc-body");
        var open = row.classList.toggle("is-open");
        head.setAttribute("aria-expanded", open ? "true" : "false");
        body.hidden = !open;
      });
    });
  }

  // FOUNDATIONS — filterable accordion grouped by phase.
  function renderFoundations(container) {
    container.textContent = "";
    var compact = container.dataset.compact === "true";
    var classes = quintaByTrack("foundations");

    if (compact) {
      var order0 = [], groups0 = {};
      classes.forEach(function (c) { var k = c.phaseNum + "|" + c.phase; if (!groups0[k]) { groups0[k] = []; order0.push(k); } groups0[k].push(c); });
      order0.forEach(function (k) {
        var p = k.split("|"), lab = document.createElement("p"); lab.className = "track-phase";
        lab.appendChild(document.createTextNode(p[0] + " " + p[1]));
        container.appendChild(lab);
        groups0[k].forEach(function (c) { container.appendChild(classRowCompact(c)); });
      });
      return;
    }

    container.appendChild(buildStageFilter(classes));
    var list = document.createElement("div");
    list.className = "hub-list";

    var order = [], groups = {};
    classes.forEach(function (c) {
      var key = c.phaseNum + "|" + c.phase;
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(c);
    });

    order.forEach(function (key) {
      var parts = key.split("|");
      // No phase-level badge any more. It marked a whole phase "Coming this
      // fall" if ANY class in it lacked dates, which read as "none of this is
      // available" even when several classes were open and bookable. The
      // per-class "Coming soon" tag says the true thing.
      var group = document.createElement("section");
      group.className = "acc-group";

      var head = document.createElement("div");
      head.className = "phase-head";
      head.innerHTML =
        '<span class="phase-plate">' + phaseGrowth(parts[0]) + "</span>" +
        '<span class="phase-head-text"><span class="phase-head-num">Phase ' + parts[0] + '</span>' +
        '<span class="phase-head-name">' + escapeHtml(parts[1]) + "</span></span>";
      group.appendChild(head);

      var accList = document.createElement("div");
      accList.className = "acc-list";
      /* Bookable first inside each phase. The curriculum order still reads
         correctly, but the classes she can actually buy are the ones her eye
         lands on rather than the ones she has to hunt for. */
      groups[key]
        .slice()
        .sort(function (a, b) { return (isSoon(a) ? 1 : 0) - (isSoon(b) ? 1 : 0); })
        .forEach(function (c) { accList.appendChild(accRow(c)); });
      group.appendChild(accList);
      list.appendChild(group);
    });

    container.appendChild(list);
    wireAccordion(list);
    wireStageFilter(container);
  }

  // PRACTICE — filterable cards.
  function practiceCard(c) {
    var a = document.createElement("a");
    a.className = "pcard";
    a.href = c.url || "classes/" + encodeURIComponent(c.slug) + ".html";
    a.setAttribute("data-stage", c.stage || "");
    /* The "Open now" chip filters on this. Without it every Practice card —
       including the free Coffee — was hidden by the one control that promises
       to show what you can book today. */
    a.setAttribute("data-open", isSoon(c) ? "no" : "yes");
    var html = '<span class="pcard-badges">';
    if (c.free) html += '<span class="pcard-free">Free</span>';
    html += stageChip(c.stage);
    if (isSoon(c)) html += '<span class="tag-soon">' + soonLabel(c) + '</span>';
    html += "</span>";
    html += '<span class="pcard-name">' + escapeHtml(c.name) + "</span>";
    if (c.desc) html += '<span class="pcard-desc">' + escapeHtml(c.desc) + "</span>";
    if (c.format) html += '<span class="pcard-format">' + escapeHtml(c.format) + "</span>";
    html += '<span class="pcard-link">Details &amp; book →</span>';
    a.innerHTML = html;
    return a;
  }

  function renderPractice(container) {
    container.textContent = "";
    var compact = container.dataset.compact === "true";
    var classes = quintaByTrack("practice");
    if (compact) {
      classes.forEach(function (c) { container.appendChild(classRowCompact(c)); });
      return;
    }
    container.appendChild(buildStageFilter(classes));
    var grid = document.createElement("div");
    grid.className = "pcard-grid";
    classes.forEach(function (c) { grid.appendChild(practiceCard(c)); });
    container.appendChild(grid);
    wireStageFilter(container);
  }

  // Open/close the home-page track dropdowns (they start open).
  function wireToggles() {
    var toggles = document.querySelectorAll(".track-toggle");
    Array.prototype.forEach.call(toggles, function (btn) {
      btn.addEventListener("click", function () {
        var block = btn.closest(".track-block");
        if (!block) return;
        var open = block.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", open ? "true" : "false");
      });
    });
  }

  /* ---------- 2b. Testimonial coverflow carousel ---------- */

  function renderTestimonials(mount) {
    var data = window.QUINTA_TESTIMONIALS || [];
    var stage = mount.querySelector(".tstage");
    var nav = mount.querySelector(".tnav");
    if (!stage || !data.length) { if (mount) mount.style.display = "none"; return; }

    var n = data.length;
    var active = 0;

    var cards = data.map(function (t, i) {
      var card = document.createElement("article");
      card.className = "tcard";

      var bg = document.createElement("div");
      bg.className = "tcard-bg";
      if (t.bg) { bg.classList.add("has-photo"); bg.style.backgroundImage = 'url("' + String(t.bg).replace(/["'()]/g, "") + '")'; }
      else bg.classList.add("tcard-bg--g" + (i % 4)); // brand-green fallback, rotates
      card.appendChild(bg);

      var inner = document.createElement("div");
      inner.className = "tcard-inner";
      inner.innerHTML =
        '<span class="tcard-mark" aria-hidden="true">&ldquo;</span>' +
        '<blockquote class="tcard-quote">' + escapeHtml(t.quote) + "</blockquote>" +
        '<figcaption class="tcard-author">' + escapeHtml(t.author) +
        (t.role ? '<span class="tcard-role">' + escapeHtml(t.role) + "</span>" : "") +
        "</figcaption>";
      card.appendChild(inner);

      card.addEventListener("click", function () {
        if (i !== active) { active = i; layout(); }
      });
      stage.appendChild(card);
      return card;
    });

    function layout() {
      cards.forEach(function (card, i) {
        var rel = i - active;
        if (rel > n / 2) rel -= n;
        if (rel < -n / 2) rel += n;
        var abs = Math.abs(rel);
        var dir = rel > 0 ? 1 : -1;
        var base = "translate(-50%,-50%) ";
        if (abs === 0) {
          card.style.transform = base + "translateX(0) rotateY(0deg) scale(1)";
          card.style.opacity = "1";
          card.style.zIndex = "30";
          card.style.pointerEvents = "auto";
          card.classList.add("is-active");
        } else if (abs === 1) {
          card.style.transform = base + "translateX(" + (dir * 62) + "%) rotateY(" + (-dir * 38) + "deg) scale(.82)";
          card.style.opacity = ".5";
          card.style.zIndex = "20";
          card.style.pointerEvents = "auto";
          card.classList.remove("is-active");
        } else {
          card.style.transform = base + "translateX(" + (dir * 104) + "%) rotateY(" + (-dir * 42) + "deg) scale(.64)";
          card.style.opacity = "0";
          card.style.zIndex = "10";
          card.style.pointerEvents = "none";
          card.classList.remove("is-active");
        }
      });
    }

    function go(step) { active = (active + step + n) % n; layout(); }

    var prev = mount.querySelector(".tprev");
    var next = mount.querySelector(".tnext");
    if (prev) prev.addEventListener("click", function () { go(-1); });
    if (next) next.addEventListener("click", function () { go(1); });

    mount.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    });

    // Touch swipe
    var x0 = null;
    stage.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      x0 = null;
    });

    if (n < 2 && nav) nav.style.display = "none";
    layout();
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // "From the blog" teasers on the hub pages — newest 3 posts from blog/posts.js.
  function renderBlogTeasers() {
    var box = document.getElementById("blog-teaser-list");
    if (!box || typeof QUINTA_POSTS === "undefined") return;
    var months = ["January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"];
    function fmt(d) {
      var p = (d || "").split("-");
      return p.length === 3 ? months[parseInt(p[1], 10) - 1] + " " + parseInt(p[2], 10) + ", " + p[0] : (d || "");
    }
    var posts = QUINTA_POSTS.slice().sort(function (a, b) {
      return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0);
    }).slice(0, 3);
    box.innerHTML = "";
    posts.forEach(function (p) {
      var a = document.createElement("a");
      a.className = "bt-card";
      a.href = "blog/" + p.slug + ".html";
      var html = "";
      if (p.image) html += '<span class="bt-thumb"><img src="images/' + escapeHtml(p.image) + '" alt="" loading="lazy"></span>';
      html += '<p class="bt-meta">' + fmt(p.date) + "</p>";
      html += '<h3 class="bt-card-title">' + escapeHtml(p.title) + "</h3>";
      html += '<p class="bt-excerpt">' + escapeHtml(p.excerpt || "") + "</p>";
      html += '<span class="bt-link">Read more &rarr;</span>';
      a.innerHTML = html;
      box.appendChild(a);
    });
  }

  /* ---------- 3. Class detail page ---------- */

  // Inject per-class OpenGraph/Twitter tags so shared class links unfurl correctly
  // (the static class.html head has none, and every class would otherwise look identical).
  function setClassOG(c) {
    var base = "https://quintaand.co/";
    var url = classUrl(c);
    var img = base + "images/og-" + (c.track === "foundations" ? "foundations" : "practice") + ".jpg";
    var tags = [
      ["property", "og:type", "website"],
      ["property", "og:site_name", "Quinta & Co."],
      ["property", "og:title", c.name],
      ["property", "og:description", c.desc],
      ["property", "og:url", url],
      ["property", "og:image", img],
      ["name", "twitter:card", "summary_large_image"],
      ["name", "twitter:title", c.name],
      ["name", "twitter:image", img]
    ];
    tags.forEach(function (t) {
      var sel = "meta[" + t[0] + '="' + t[1] + '"]';
      var el = document.head.querySelector(sel);
      if (!el) { el = document.createElement("meta"); el.setAttribute(t[0], t[1]); document.head.appendChild(el); }
      el.setAttribute("content", t[2]);
    });
  }

  // A class's public URL — each class has a pre-rendered static page under classes/,
  // unless it claims its own page (e.g. Coffee with Quinta at coffee.html) via `url`.
  function classUrl(c) {
    return "https://quintaand.co/" + (c.url || "classes/" + encodeURIComponent(c.slug) + ".html");
  }

  function renderClassDetail() {
    // The slug comes from ?c=<slug>, or from data-class on <body> for classes
    // that have their own page (coffee.html).
    var slug = new URLSearchParams(window.location.search).get("c") || document.body.getAttribute("data-class");
    var c = slug ? quintaBySlug(slug) : null;
    var mount = document.getElementById("class-detail");
    if (!mount) return;

    if (!c) {
      mount.innerHTML = "";
      var miss = document.createElement("div");
      miss.className = "detail";
      var h = document.createElement("h1");
      h.textContent = "Class not found";
      var p = document.createElement("p");
      p.className = "desc";
      var back = document.createElement("a");
      back.href = "index.html";
      back.textContent = "Back to the home page";
      p.appendChild(back);
      miss.appendChild(h); miss.appendChild(p);
      mount.appendChild(miss);
      return;
    }

    document.title = c.name + " — Quinta & Co.";
    setMetaTag("description", c.desc);
    setCanonical(classUrl(c));
    setClassOG(c);
    injectCourseSchema(c);

    // Breadcrumb back to the right hub
    var hubHref = pageRoot() + (c.track === "foundations" ? "foundations.html" : "practice.html");
    var hubName = c.track === "foundations" ? "The Foundations" : "The Practice";

    var crumb = document.createElement("nav");
    crumb.className = "crumb wrap";
    var crumbLink = document.createElement("a");
    crumbLink.href = hubHref;
    crumbLink.textContent = "← " + hubName;
    crumb.appendChild(crumbLink);

    var detail = document.createElement("section");
    detail.className = "detail wrap";

    // Track / phase label
    var label = document.createElement("p");
    label.className = "phase-label";
    label.textContent = c.phase ? (hubName + " · " + c.phase) : hubName;
    if (c.stage) {
      var dstg = document.createElement("span");
      dstg.className = "stage-tag";
      dstg.innerHTML = '<span class="stage-ico">' + stageIcon(c.stage) + "</span>" + escapeHtml(c.stage);
      label.appendChild(dstg);
    }
    detail.appendChild(label);

    var h1 = document.createElement("h1");
    // Glue the last two words so a class title never drops a single-word widow.
    h1.innerHTML = escapeHtml(c.name).replace(/ ([^ ]+)$/, " $1");
    detail.appendChild(h1);

    /* The first measurable step of the funnel: she is looking at one specific
       class. Fired here rather than on page load so it only counts a page
       that actually rendered a class — a broken slug shouldn't look like
       interest in something that never appeared. */
    if (c.venue) {
      var vn = document.createElement("p");
      vn.className = "venue-line";
      vn.innerHTML = '<span class="venue-label">Where</span>' + escapeHtml(c.venue);
      detail.appendChild(vn);
    }

    qtrack("view_item", { currency: "USD", items: [ga4Item(c)] });
    qtrack("class_viewed", { class_slug: c.slug, class_name: c.name,
                             bookable: hasDates(c) ? "yes" : "no",
                             referred: storedRef() ? "yes" : "no" });

    var desc = document.createElement("p");
    desc.className = "desc";
    desc.textContent = c.desc;
    detail.appendChild(desc);

    // Syllabus
    if (c.format) {
      var fmt = document.createElement("p");
      fmt.className = "syl-format";
      fmt.textContent = c.format;
      detail.appendChild(fmt);
    }
    if (c.covers && c.covers.length) {
      var coversLabel = document.createElement("p");
      coversLabel.className = "syl-label";
      coversLabel.textContent = "What we'll cover";
      detail.appendChild(coversLabel);
      var ul = document.createElement("ul");
      ul.className = "syl-list";
      c.covers.forEach(function (item) {
        var li = document.createElement("li");
        li.textContent = item;
        ul.appendChild(li);
      });
      detail.appendChild(ul);
    }
    if (c.walkout) {
      var walkLabel = document.createElement("p");
      walkLabel.className = "syl-label";
      walkLabel.textContent = "What you'll walk out with";
      detail.appendChild(walkLabel);
      var walk = document.createElement("p");
      walk.className = "syl-walkout";
      walk.textContent = c.walkout;
      detail.appendChild(walk);
    }
    /* Hard eligibility rules set by an outside body (e.g. what WBENC requires
       before you can even apply). Shown right above the Book button on purpose —
       this is what stops someone paying for a class she can't act on. */
    if (c.requires && c.requires.length) {
      var reqLabel = document.createElement("p");
      reqLabel.className = "syl-label";
      reqLabel.textContent = c.requiresLabel || "Before you register";
      detail.appendChild(reqLabel);
      var reqList = document.createElement("ul");
      reqList.className = "syl-list";
      c.requires.forEach(function (item) {
        var li = document.createElement("li");
        li.textContent = item;
        reqList.appendChild(li);
      });
      detail.appendChild(reqList);
      if (c.requiresNote) {
        var reqNote = document.createElement("p");
        reqNote.className = "syl-prereq";
        reqNote.appendChild(document.createTextNode(c.requiresNote));
        (c.requiresLinks || []).forEach(function (l, i) {
          reqNote.appendChild(document.createTextNode(i === 0 ? " " : " · "));
          var a = document.createElement("a");
          a.href = l.url;
          a.target = "_blank";
          a.rel = "noopener";
          a.textContent = l.label;
          reqNote.appendChild(a);
        });
        detail.appendChild(reqNote);
      }
    }
    if (c.prereq) {
      var prereqLabel = document.createElement("p");
      prereqLabel.className = "syl-label";
      prereqLabel.textContent = "Know before you go";
      detail.appendChild(prereqLabel);
      var prereq = document.createElement("p");
      prereq.className = "syl-prereq";
      prereq.textContent = c.prereq;
      detail.appendChild(prereq);
    }

    // Booking area
    if (!hasDates(c)) {
      var soon = document.createElement("p");
      soon.className = "soon-note";
      soon.innerHTML = isSoon(c) ? soonNoteHTML(c) : nextDateNoteHTML(c);
      detail.appendChild(soon);
      var cbook = document.createElement("div");
      cbook.className = "book";
      var wbtn = document.createElement("a");
      wbtn.className = "btn btn-solid";
      wbtn.href = pageRoot() + "waitlist.html?c=" + encodeURIComponent(c.slug);
      wbtn.textContent = isSoon(c) ? "Join the waitlist" : "Get the next date";
      wireAltClick(wbtn, c, "waitlist_from_class", "class_page");
      cbook.appendChild(wbtn);
      /* A class with no dates yet still has a price, and she still wants to
         know it — deciding whether to wait for something is easier when you
         know what it costs. */
      var soonMoney = priceLabel(c);
      if (soonMoney) {
        var sp = document.createElement("span");
        sp.className = c.free ? "free-note" : "price-note";
        sp.textContent = soonMoney;
        cbook.appendChild(sp);
      }
      var cbtn = document.createElement("a");
      cbtn.className = "btn btn-ghost";
      cbtn.href = pageRoot() + "coffee.html";
      cbtn.textContent = "Start free: Coffee with Quinta";
      wireAltClick(cbtn, c, "coffee_from_class", "class_page");
      cbook.appendChild(cbtn);
      detail.appendChild(cbook);
    } else if (c.booking) {
      var book = document.createElement("div");
      book.className = "book";
      var btn = document.createElement("a");
      btn.className = "btn btn-solid";
      btn.href = bookingUrl(c.booking);
      btn.textContent = c.free ? "Save your seat" : "See dates & book";
      wireBookClick(btn, c, "class_page");
      book.appendChild(btn);
      if (c.free) {
        var freeNote = document.createElement("span");
        freeNote.className = "free-note";
        freeNote.textContent = "Free";
        book.appendChild(freeNote);
      } else {
        var money = priceLabel(c);
        if (money) {
          var pn = document.createElement("span");
          pn.className = "price-note";
          pn.textContent = money;
          book.appendChild(pn);
        }
      }
      detail.appendChild(book);

      var bn = document.createElement("p");
      bn.className = "book-note";
      bn.textContent = bookNoteText(c);
      detail.appendChild(bn);
    }

    if (c.disclaimer) {
      var disc = document.createElement("p");
      disc.className = "class-disclaimer";
      disc.textContent = c.disclaimer;
      detail.appendChild(disc);
    }

    mount.innerHTML = "";
    mount.appendChild(crumb);
    mount.appendChild(detail);
  }

  /* ---------- SEO helpers (per-class meta + structured data) ---------- */
  function setMetaTag(name, content) {
    var m = document.querySelector('meta[name="' + name + '"]');
    if (!m) { m = document.createElement("meta"); m.setAttribute("name", name); document.head.appendChild(m); }
    m.setAttribute("content", content);
  }
  function setCanonical(url) {
    var l = document.querySelector('link[rel="canonical"]');
    if (!l) { l = document.createElement("link"); l.setAttribute("rel", "canonical"); document.head.appendChild(l); }
    l.setAttribute("href", url);
  }
  function injectCourseSchema(c) {
    // Pages with the schema baked in statically (coffee.html, generated class pages)
    // shouldn't get a duplicate injected on top.
    if (document.querySelector("script[data-course-schema]")) return;
    var data = {
      "@context": "https://schema.org",
      "@type": "Course",
      "name": c.name,
      "description": c.desc,
      "provider": { "@type": "EducationalOrganization", "name": "Quinta & Co.", "url": "https://quintaand.co/", "sameAs": ["https://www.linkedin.com/company/quintaandco/", "https://www.instagram.com/quintapractice/"] },
      "url": classUrl(c)
    };
    var s = document.createElement("script");
    s.type = "application/ld+json";
    s.textContent = JSON.stringify(data);
    document.head.appendChild(s);
  }

  /* ---------- launching-soon screen ---------- */
  function showHolding(note) {
    function build() {
      var el = document.createElement("div");
      el.className = "holding";
      el.innerHTML =
        '<span class="wordmark">' + SPROUT_SVG + 'Quinta &amp; Co.</span>' +
        '<h1>Practical business education for women founders.</h1>' +
        '<p>The doors aren\'t open just yet — but they will be soon.</p>' +
        '<p class="when">' + note + "</p>";
      document.body.innerHTML = "";
      document.body.appendChild(el);
    }
    if (document.body) build();
    else document.addEventListener("DOMContentLoaded", build);
  }
})();
