/* ============================================================
   GET MY SLIDES

   Hands a teacher the Quinta class slides template with that one
   class's own sign-in code already on the opening slide. The code
   is made here, in the teacher's browser, from the class date's id,
   so there is never a code for anyone to build or send.

   Used by the portal home (My next class) and by slides.html, which
   is where the day-before reminder email points.

   THE TEMPLATE is faculty/kit/quinta-class-slides.pptx. To change the
   slides, replace that one file. This finds the opening slide by its
   [bracketed] words and the code spots by their picture descriptions,
   so slides can move, be added, or be restyled. If it can't find them
   it stops and says so rather than hand out a file with no code.

   THE GOOGLE REVIEW CODE on the end slide is already in the template,
   the same for every class. Nothing here touches it.
   ============================================================ */
(function () {
  "use strict";

  /* THE TEACHERS, for the photo on "Meet your instructor". Each key is a
     picture in images/faculty/slides/, tall, at the slide's own shape
     (680 x 1080). A teacher who isn't here, or whose picture won't load,
     keeps the "Your photo goes here" spot. To add one: a line here and
     the picture. Replacing a picture needs nothing here but PHOTOS + 1. */
  var PHOTOS = 1;
  var TEACHERS = {
    erika:     { name: "Erika Gonzalez Harrison", last: ["gonzalez", "harrison"] },
    guadalupe: { name: "Guadalupe Barraza",       last: ["barraza"], also: ["lupe"] },
    joshlyn:   { name: "Joshlyn Ross",            last: ["ross"] },
    nik:       { name: "Nik Sallie",              last: ["sallie"] },
    robin:     { name: "Robin Frazier",           last: ["frazier"] },
    stephanie: { name: "Stephanie Tatum Wagner",  last: ["tatum", "wagner"] },
    tara:      { name: "Tara Johnson",            last: ["johnson"] }
  };

  var SIGN_IN = "https://quintaand.co/here/?s=";   // same address as sign-in.html and slide.html
  var here = (document.currentScript && document.currentScript.src) || location.href;
  var files = {
    template: new URL("../faculty/kit/quinta-class-slides.pptx?v=3", here).href,
    zip: new URL("jszip-3.10.2.min.js", here).href,
    qr: new URL("qrcode-1.4.4.min.js", here).href
  };
  var photos = new URL("../images/faculty/slides/", here).href;
  var PNG = "image/png";
  var PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

  function script(src, ready) {
    if (ready()) return Promise.resolve();
    return new Promise(function (ok, no) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = function () { if (ready()) ok(); else no(new Error("didn't start: " + src)); };
      s.onerror = function () { no(new Error("didn't load: " + src)); };
      document.head.appendChild(s);
    });
  }
  function xml(t) {
    return String(t == null ? "" : t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* "Tara Johnson" or "tara-johnson" -> who that is. A first name alone will
     do; a first name with somebody else's last name won't, so a new teacher
     never gets another teacher's face. */
  function teacher(name) {
    var w = String(name || "").toLowerCase().normalize("NFD").replace(/[^a-z\s-]/g, "").split(/[\s-]+/).filter(Boolean);
    var key = Object.keys(TEACHERS).filter(function (k) { return w[0] === k || (TEACHERS[k].also || []).indexOf(w[0]) !== -1; })[0];
    if (!key || (w.length > 1 && !w.slice(1).some(function (x) { return TEACHERS[key].last.indexOf(x) !== -1; }))) return null;
    return { key: key, name: TEACHERS[key].name };
  }
  function photo(name) {
    var t = teacher(name);
    if (!t) return Promise.resolve(null);
    return fetch(photos + t.key + ".jpg?v=" + PHOTOS).then(function (r) { return r.ok ? r.arrayBuffer() : null; })
      .catch(function (e) { console.error(e); return null; });
  }

  /* ---- words ---- */
  function dateWords(iso, size) {
    var p = String(iso || "").split("-");
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return isNaN(d) ? "" : d.toLocaleDateString("en-US", { weekday: size, month: size, day: "numeric" });
  }
  function longDate(iso) { return dateWords(iso, "long"); }
  function clock(t) {
    var p = String(t || "").split(":"), h = Number(p[0]);
    return t && !isNaN(h) ? ((h % 12) || 12) + ":" + (p[1] || "00") + (h < 12 ? " AM" : " PM") : "";
  }
  function place(format) {
    return format === "in-person" ? "Kiln, Preston Hollow" : format === "online" ? "Online" : "";
  }

  /* ---- the code ---- */
  function qrCanvas(url) {
    var q = qrcode(0, "M");
    q.addData(url);
    q.make();
    var n = q.getModuleCount(), quiet = 4, cell = Math.max(8, Math.round(880 / (n + quiet * 2)));
    var c = document.createElement("canvas");
    c.width = c.height = cell * (n + quiet * 2);
    var x = c.getContext("2d");
    x.fillStyle = "#FFFFFF"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#3D544A";
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) {
      if (q.isDark(r, k)) x.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
    }
    return c;
  }
  function qrPng(url) { return qrCanvas(url).toDataURL(PNG).split(",")[1]; }

  /* PowerPoint doesn't shrink a long title until someone types in it, so
     pick the size here. Boxes are the template's, in its 1920-wide units;
     a unit is half a point. A slightly smaller size wins if it saves the
     last line from being one lonely word. */
  function fit(text, font, weight, spacing, start, least, width, height, lineHeight) {
    var x = document.createElement("canvas").getContext("2d");
    var words = String(text).toUpperCase().split(/\s+/);
    var best = 0;
    for (var size = start; size > least && !(best && size < best * 0.8); size -= 2) {
      x.font = weight + " " + size + "px " + font + ", Georgia, serif";
      var wide = function (t) { return x.measureText(t).width + t.length * spacing * size; };
      var lines = 1, cur = "", ok = true;
      for (var i = 0; i < words.length; i++) {
        if (wide(words[i]) > width) { ok = false; break; }
        var t = (cur + " " + words[i]).trim();
        if (wide(t) <= width) cur = t; else { lines++; cur = words[i]; }
      }
      if (!ok || lines * size * lineHeight > height) continue;
      if (lines === 1 || words.length < 3 || cur.indexOf(" ") !== -1) return size;
      best = best || size;
    }
    return best || least;
  }

  /* ---- the file ---- */
  function relTarget(rels, id) {
    var tag = (rels.match(new RegExp('<Relationship\\b[^>]*\\bId="' + id + '"[^>]*>')) || [])[0] || "";
    return ((tag.match(/\bTarget="([^"]+)"/) || [])[1] || "").replace(/^\.\.\//, "ppt/").replace(/^\//, "");
  }
  function relsPath(p) { return p.replace(/slides\/(slide\d+\.xml)$/, "slides/_rels/$1.rels"); }
  /* Every slide's XML, keyed by its path. */
  function readSlides(zip) {
    var names = Object.keys(zip.files).filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); });
    return Promise.all(names.map(function (n) { return zip.file(n).async("string"); }))
      .then(function (all) { return names.map(function (n, i) { return { path: n, xml: all[i] }; }); });
  }
  function setText(x, from, to, size) {
    var run = "<a:t>" + xml(from) + "</a:t>";
    if (x.indexOf(run) === -1) throw new Error("template is missing " + from);
    if (!to) return x;
    var at = x.indexOf(run), before = x.slice(0, at), after = x.slice(at + run.length);
    if (size) {
      var open = before.lastIndexOf("<a:r>");
      before = before.slice(0, open) + '<a:r><a:rPr lang="en-US" sz="' + size * 50 + '"/>';
    }
    return before + "<a:t>" + xml(to) + "</a:t>" + after;
  }
  /* Give one picture on one slide a new image and a true description.
     as is what to call it in the file; a photo is a JPEG, a code is a PNG. */
  function setPicture(zip, slide, words, image, says, as) {
    var pic = (slide.xml.match(/<p:pic>[\s\S]*?<\/p:pic>/g) || []).filter(function (p) {
      return ((p.match(/\bdescr="([^"]*)"/) || [])[1] || "").indexOf(words) !== -1;
    })[0];
    if (!pic) throw new Error("template is missing its picture for " + words);
    return zip.file(relsPath(slide.path)).async("string").then(function (rels) {
      var target = relTarget(rels, (pic.match(/r:embed="([^"]+)"/) || [])[1]);
      if (!target || !zip.file(target)) throw new Error("template picture not found for " + words);
      /* Its own new file: the placeholder may be shared with another slide. */
      var jpg = typeof image !== "string", name = "quinta-" + as + (jpg ? ".jpg" : ".png"), id = "rIdQuinta" + as;
      zip.file("ppt/media/" + name, image, { base64: !jpg });
      zip.file(relsPath(slide.path), rels.replace("</Relationships>",
        '<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + name + '"/></Relationships>'));
      var fresh = pic.replace(/\bdescr="[^"]*"/, function () { return 'descr="' + xml(says) + '"'; })
        .replace(/r:embed="[^"]+"/, 'r:embed="' + id + '"').replace(/<a:srcRect\b[^>]*\/>/, "<a:srcRect/>");
      slide.xml = slide.xml.split(pic).join(fresh);
      zip.file(slide.path, slide.xml);
      if (!jpg) return;
      return zip.file("[Content_Types].xml").async("string").then(function (t) {   // say what a .jpg is, if the template had none
        if (!/Extension="jpg"/i.test(t)) zip.file("[Content_Types].xml", t.replace(/(<Types\b[^>]*>)/, '$1<Default Extension="jpg" ContentType="image/jpeg"/>'));
      });
    });
  }

  /* c is a class date: { id, class_name, class_slug, session_date, start_time, format, instructor_name }.
     Whatever is missing keeps its [brackets], which the template already
     tells teachers to fill in. */
  function make(c) {
    if (!c || !c.id) return Promise.reject(new Error("no class"));
    var url = SIGN_IN + c.id;
    return Promise.all([
      script(files.zip, function () { return typeof JSZip !== "undefined"; }),
      script(files.qr, function () { return typeof qrcode !== "undefined"; }),
      fetch(files.template).then(function (r) {
        if (!r.ok) throw new Error("template " + r.status);
        return r.arrayBuffer();
      }),
      photo(c.instructor_name),
      document.fonts && document.fonts.load ? document.fonts.load("600 84px Cinzel").catch(function () {}) : null
    ]).then(function (got) { return JSZip.loadAsync(got[2]).then(function (zip) {
      var face = got[3];
      return readSlides(zip).then(function (slides) {
        var first = slides.filter(function (s) { return s.xml.indexOf("<a:t>[Your class title]</a:t>") !== -1; })[0];
        if (!first) throw new Error("template has no opening slide");
        var when = [longDate(c.session_date) || "[Day and date]", clock(c.start_time) || "[Time]", place(c.format) || "[Place or online]"].join(" · ");
        first.xml = setText(first.xml, "[Your class title]", c.class_name, c.class_name && fit(c.class_name, "Cinzel", 600, 0.05, 84, 44, 1020, 385, 1.12));
        slides.forEach(function (s) {   // the opening slide, and Meet your instructor
          if (s !== first && s.xml.indexOf("<a:t>[Your name]</a:t>") === -1) return;
          s.xml = setText(s.xml, "[Your name]", c.instructor_name);
          zip.file(s.path, s.xml);
        });
        first.xml = setText(first.xml, "[Day and date] · [Time] · [Place or online]", when, fit(when, "Cinzel", 600, 0.18, 26, 16, 1030, 40, 1.3));
        return setPicture(zip, first, "sign-in QR code", qrPng(url),
          "Sign-in QR code for " + (c.class_name || "this class") + (c.session_date ? ", " + longDate(c.session_date) : ""), "sign-in")
          .then(function () {
            var meet = face && slides.filter(function (s) { return s.xml.indexOf("the instructor’s photo") !== -1; })[0];
            if (meet) return setPicture(zip, meet, "the instructor’s photo", face, "Photo of " + c.instructor_name, "photo");
          })
          .then(function () { return zip.file(relsPath(first.path)).async("string"); })
          .then(function (rels) {   // the same link in the speaker notes, to paste into the Teams chat
            var m = rels.match(/Target="\.\.\/(notesSlides\/notesSlide\d+\.xml)"/), p = m && "ppt/" + m[1];
            if (!p || !zip.file(p)) return;
            return zip.file(p).async("string").then(function (n) { zip.file(p, n.split("{{SIGN-IN LINK}}").join(xml(url))); });
          })
      }).then(function () { return zip.generateAsync({ type: "blob", mimeType: PPTX, compression: "DEFLATE" }); });
    }); });
  }
  function fileName(c) {
    /* Plain letters only: some computers drop a name with a long dash in it. */
    var name = String(c.class_name || c.class_slug || "class").replace(/[\u2012-\u2015]/g, "-").normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/[\/\\:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 70);
    return "Quinta slides, " + name + (c.session_date ? ", " + c.session_date : "") + ".pptx";
  }
  function save(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }

  /* Wire one button to one class. note is where a problem is said out loud. */
  function button(btn, c, note) {
    var label = btn.textContent;
    btn.addEventListener("click", function (ev) {
      ev.preventDefault();
      if (btn.getAttribute("aria-busy") === "true") return;
      btn.setAttribute("aria-busy", "true");
      btn.textContent = "Getting your slides…";
      if (note) note.textContent = "";
      make(c).then(function (blob) { return api.save(blob, fileName(c)); }).then(function () {
        btn.textContent = "Downloaded ✓";
        setTimeout(function () { btn.textContent = label; }, 4000);
      }).catch(function (e) {
        console.error(e);
        btn.textContent = label;
        if (note) note.textContent = "Your slides didn't download. Refresh the page and try once more, or email hello@quintaand.co.";
      }).then(function () { btn.removeAttribute("aria-busy"); });
    });
  }

  var api = window.quintaSlides = {
    files: files, make: make, teacher: teacher, save: save, fileName: fileName, button: button,
    link: function (id) { return SIGN_IN + id; },
    qr: function (id) { return script(files.qr, function () { return typeof qrcode !== "undefined"; }).then(function () { return qrCanvas(SIGN_IN + id); }); },
    longDate: longDate, shortDate: function (iso) { return dateWords(iso, "short"); }, clock: clock, place: place
  };
})();
