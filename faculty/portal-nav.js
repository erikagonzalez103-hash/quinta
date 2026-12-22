/* ============================================================
   FACULTY PORTAL MENU + THE LIST OF WEEKLY POSTS

   One file, so a link is added or renamed in one place and every
   faculty page follows. Loaded right after </header> on each page.

   TO PUT UP A NEW WEEKLY POST: add one entry at the top of
   QUINTA_KITS with its page and its last day. It becomes "This
   week's post" by itself, and the morning after `until` it moves
   to Past campaigns by itself. Nothing is ever deleted.
   ============================================================ */
(function () {
  "use strict";

  window.QUINTA_KITS = [
    /* { href: "kit-example.html", name: "Name of the week", when: "Jan 4 to Jan 10",
         from: "2027-01-04", until: "2027-01-10", hint: "One line on what to post." }, */
    { href: "kit-cyber.html",     name: "Cyber Week",                         when: "Nov 30 to Dec 6", until: "2026-12-06" },
    { href: "kit-shopsmall.html", name: "Black Friday carousel",              when: "Nov 27",          until: "2026-11-28" },
    { href: "kit-bubbly2.html",   name: "Books Before Bubbly, second post",   when: "Nov 24",          until: "2026-12-15" },
    { href: "kit-bubbly.html",    name: "Books Before Bubbly, first post",    when: "Nov 16",          until: "2026-12-15" },
    { href: "kit-week3.html",     name: "Fork & Femme week 3, the reel",      when: "October",         until: "2026-10-21" },
    { href: "kit-week2.html",     name: "Fork & Femme week 2, the poll",      when: "October",         until: "2026-10-21" },
    { href: "kit.html",           name: "Fork & Femme week 1, the reel",      when: "October",         until: "2026-10-21" }
  ];
  /* Old things that aren't weekly posts. Same shelf, same rule: kept, not current. */
  window.QUINTA_PAST_OTHER = [
    { href: "outreach-oct21.html", name: "Outreach scripts for October 21",   when: "with the October offers" },
    { href: "todo.html",           name: "October 21 to-do list",             when: "with your answers" }
  ];

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  window.quintaCurrentKit = function () {
    var t = today();
    return window.QUINTA_KITS.filter(function (k) { return k.until >= t && (!k.from || k.from <= t); })[0] || null;
  };
  window.quintaPastKits = function () {
    var t = today();
    return window.QUINTA_KITS.filter(function (k) { return k.until < t; }).concat(window.QUINTA_PAST_OTHER);
  };

  var MENU = [
    { label: "To-do", href: "portal.html#home" },
    { label: "My Classes", items: [
      { label: "Schedule",        href: "schedule.html" },
      { label: "Class page",      href: "class-edit.html" },
      { label: "Sign-in codes",   href: "sign-in.html" } ] },
    { label: "Marketing", items: [
      { label: "This week's post", href: "portal.html#post" },
      { label: "Outreach scripts", href: "outreach.html" },
      { label: "My link",          href: "portal.html#link" },
      { label: "Past campaigns",   href: "portal.html#past" } ] },
    { label: "Getting Paid", items: [
      { label: "Set up Gusto",     href: "portal.html#paid" },
      { label: "Pay and 1099s",    href: "gusto-guide.html#faq" } ] },
    { label: "Resources", href: "portal.html#resources" },
    /* Shown to Erika only. The pages and their database calls refuse
       everyone else regardless; this just keeps the menu tidy. */
    { label: "Erika only", admin: true, items: [
      { label: "Students and pay",   href: "students.html" },
      { label: "Check-ins to match", href: "attendance.html" },
      { label: "RSVP lists",         href: "portal.html#rsvps" } ] }
  ];
  /* Pages reached from a view rather than from the menu: which item to light up. */
  var UNDER = { "documents": "portal.html#resources", "profile-edit": "portal.html#resources",
                "resources": "portal.html#resources", "gusto-guide": "portal.html#paid" };

  var page = (location.pathname.split("/").pop() || "portal").replace(/\.html$/, "");
  function isPastPage() {
    return window.quintaPastKits().some(function (k) { return k.href === page + ".html"; });
  }
  function currentHref() {
    if (page === "portal") return "portal.html#" + (window.quintaPortalView ? window.quintaPortalView() : (location.hash.slice(1) || "home"));
    if (page === "gusto-guide" && location.hash === "#faq") return "gusto-guide.html#faq";
    if (isPastPage()) return "portal.html#past";
    var kit = window.quintaCurrentKit();
    if (kit && kit.href === page + ".html") return "portal.html#post";
    return UNDER[page] || page + ".html";
  }

  /* Who is signed in, read from where the sign-in library keeps it. Used ONLY
     to decide whether to draw the menu; every page still checks for itself. */
  function signedInEmail() {
    try {
      var raw = localStorage.getItem("sb-pmpaslevwimofohirves-auth-token");
      if (!raw) return "";
      var s = JSON.parse(raw);
      return String((s && s.user && s.user.email) || "").toLowerCase();
    } catch (e) { return ""; }
  }

  var CARET = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5L7 9.5L11 5"/></svg>';
  var header = document.querySelector("body > header");
  var aside = null, toggle = null, drawnFor = null;

  function link(it) {
    var a = document.createElement("a");
    a.className = "fp-item"; a.href = it.href; a.textContent = it.label;
    a.addEventListener("click", function () { setOpen(false); });
    return a;
  }
  function setOpen(on) {
    document.body.classList.toggle("fp-open", on);
    if (toggle) { toggle.setAttribute("aria-expanded", String(on)); toggle.textContent = on ? "Close" : "Menu"; }
  }
  function expand(btn, on) {
    btn.setAttribute("aria-expanded", String(on));
    btn.nextElementSibling.hidden = !on;
  }

  function draw(email) {
    if (aside) aside.remove();
    if (toggle) toggle.remove();
    aside = document.createElement("aside");
    aside.className = "fp-menu"; aside.id = "fp-menu";
    var home = document.createElement("a");
    home.className = "fp-logo"; home.href = "../index.html";
    home.innerHTML = '<img src="../brand/logo-stacked-sage.svg" alt="Quinta &amp; Co. home" width="171" height="32">';
    aside.appendChild(home);
    var nav = document.createElement("nav");
    nav.setAttribute("aria-label", "Faculty portal");
    var ul = document.createElement("ul");
    MENU.forEach(function (g) {
      if (g.admin && email !== "erika@quintaand.co") return;
      var li = document.createElement("li");
      if (g.admin) li.className = "fp-admin";
      if (g.items) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "fp-item";
        b.innerHTML = "<span></span>" + CARET;
        b.firstChild.textContent = g.label;
        var sub = document.createElement("ul");
        g.items.forEach(function (it) { var x = document.createElement("li"); x.appendChild(link(it)); sub.appendChild(x); });
        li.appendChild(b); li.appendChild(sub);
        b.addEventListener("click", function () {
          var on = b.getAttribute("aria-expanded") !== "true";
          Array.prototype.forEach.call(ul.querySelectorAll("button.fp-item"), function (o) { expand(o, o === b && on); });
        });
      } else li.appendChild(link(g));
      ul.appendChild(li);
    });
    nav.appendChild(ul); aside.appendChild(nav);
    var gap = document.createElement("div"); gap.className = "fp-gap"; aside.appendChild(gap);
    var foot = document.createElement("div"); foot.className = "fp-foot";
    foot.innerHTML = '<a href="mailto:hello@quintaand.co">Contact Erika</a><a href="portal.html#sign-out">Sign out</a>';
    aside.appendChild(foot);
    header.parentNode.insertBefore(aside, header.nextSibling);

    toggle = document.createElement("button");
    toggle.type = "button"; toggle.className = "fp-toggle";
    toggle.setAttribute("aria-controls", "fp-menu");
    toggle.addEventListener("click", function () { setOpen(!document.body.classList.contains("fp-open")); });
    header.querySelector(".bar").appendChild(toggle);
    setOpen(false);
    document.body.classList.add("fp-on");
    mark();
  }

  function mark() {
    if (!aside) return;
    var here = currentHref();
    Array.prototype.forEach.call(aside.querySelectorAll("a.fp-item"), function (a) {
      if (a.getAttribute("href") === here) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    Array.prototype.forEach.call(aside.querySelectorAll("button.fp-item"), function (b) {
      expand(b, !!b.nextElementSibling.querySelector('[aria-current="page"]'));
    });
  }
  window.quintaMarkMenu = mark;

  function sync() {
    var email = signedInEmail();
    if (email === drawnFor) return;
    drawnFor = email;
    if (email) draw(email);
    else if (aside) { aside.remove(); toggle.remove(); aside = toggle = null; document.body.classList.remove("fp-on", "fp-open"); }
  }

  if (header) {
    sync();
    window.addEventListener("hashchange", mark);
    window.addEventListener("storage", sync);
    /* A one-time sign-in link lands here before the session is stored, and an
       expired one is cleared a moment after load. Look again for ten seconds. */
    var tries = 0, timer = setInterval(function () { sync(); if (++tries > 20) clearInterval(timer); }, 500);
  }

  /* Old campaign pages stay open, but say plainly that they're over. */
  if (isPastPage()) document.addEventListener("DOMContentLoaded", function () {
    var main = document.querySelector("main");
    if (!main) return;
    var note = document.createElement("div");
    note.className = "fp-past"; note.setAttribute("role", "note");
    note.innerHTML = '<strong>Past campaign.</strong> The dates, prices, and offers on this page have ended, so please don’t send or post them as they are. <a href="portal.html#past">Back to past campaigns</a>';
    main.insertBefore(note, main.firstChild);
  });
})();
