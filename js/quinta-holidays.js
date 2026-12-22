/* US FEDERAL HOLIDAYS AND EASTER WEEKEND, worked out by rule so no year ever
   needs typing in, and Texas election days, which do.
   quintaHoliday("2027-01-18") -> { name, short } or null.
   A holiday on a Saturday is also observed the Friday before, and one on a
   Sunday the Monday after; both days are marked. Used by faculty/schedule.html. */
(function (root) {
  "use strict";
  var FIXED = [   // month, day
    [1, 1, "New Year's Day", "New Year's"],
    [6, 19, "Juneteenth", "Juneteenth"],
    [7, 4, "Independence Day", "July 4th"],
    [11, 11, "Veterans Day", "Veterans Day"],
    [12, 25, "Christmas Day", "Christmas"]
  ];
  var FLOATING = [   // month, weekday (0 = Sunday), which one (-1 = last)
    [1, 1, 3, "Martin Luther King Jr. Day", "MLK Day"],
    [2, 1, 3, "Presidents' Day", "Presidents' Day"],
    [5, 1, -1, "Memorial Day", "Memorial Day"],
    [9, 1, 1, "Labor Day", "Labor Day"],
    [10, 1, 2, "Columbus Day", "Columbus Day"],
    [11, 4, 4, "Thanksgiving", "Thanksgiving"]
  ];
  /* TEXAS ELECTION DAYS. A typed list, not a rule: the state sets these and
     the Legislature can move them. From the Secretary of State's "Important
     Election Dates" page (sos.texas.gov), read 22 Dec 2026, which says the
     November 2027 date may still change. Add each new year once the state
     posts it. Election Day only, not early voting. */
  var ELECTIONS = {
    "2027-05-01": "Texas Election Day",
    "2027-11-02": "Texas Election Day"
  };
  var cache = {};

  function iso(d) { return d.toISOString().slice(0, 10); }
  function utc(y, m, d) { return new Date(Date.UTC(y, m - 1, d)); }

  /* Easter Sunday, Gregorian calendar (the "anonymous" / Meeus method). */
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
        f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
        h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
        l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
        n = h + l - 7 * m + 114;
    return utc(y, Math.floor(n / 31), n % 31 + 1);
  }

  function build(year) {
    var out = {};
    function add(d, name, short) { if (d.getUTCFullYear() === year && !out[iso(d)]) out[iso(d)] = { name: name, short: short }; }
    FLOATING.forEach(function (f) {
      var d;
      if (f[2] > 0) {
        d = utc(year, f[0], 1);
        d.setUTCDate(1 + (f[1] - d.getUTCDay() + 7) % 7 + (f[2] - 1) * 7);
      } else {
        d = utc(year, f[0] + 1, 0);
        d.setUTCDate(d.getUTCDate() - (d.getUTCDay() - f[1] + 7) % 7);
      }
      add(d, f[3], f[4]);
    });
    // Easter weekend, Friday to Monday.
    var e = easter(year);
    [[-2, "Good Friday"], [-1, "Easter Saturday"], [0, "Easter Sunday"], [1, "Easter Monday"]].forEach(function (x) {
      add(new Date(e.getTime() + x[0] * 86400000), x[1], x[1]);
    });
    // Next year's too: a Saturday January 1 is observed on December 31.
    [year, year + 1].forEach(function (y) {
      FIXED.forEach(function (f) {
        var d = utc(y, f[0], f[1]), dow = d.getUTCDay();
        add(d, f[2], f[3]);
        if (dow === 6 || dow === 0) {
          add(utc(y, f[0], f[1] + (dow === 6 ? -1 : 1)), f[2] + " (observed)", f[3] + " (observed)");
        }
      });
    });
    Object.keys(ELECTIONS).forEach(function (k) {
      if (k.slice(0, 4) === String(year) && !out[k]) out[k] = { name: ELECTIONS[k], short: "Election Day" };
    });
    return out;
  }

  root.quintaHoliday = function (date) {
    var year = parseInt(String(date).slice(0, 4), 10);
    if (!year) return null;
    return (cache[year] = cache[year] || build(year))[String(date).slice(0, 10)] || null;
  };
})(typeof window !== "undefined" ? window : globalThis);
