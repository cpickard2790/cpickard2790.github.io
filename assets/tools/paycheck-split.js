/* Which bills does each paycheck cover? Runs in the browser only; nothing is sent or saved.
   Pay-period rules match Bills Due Tracker 2.12.0 (PaydaySchedule.swift, PaycheckPlanView):
   a period runs from one payday up to the day before the next; a bill due on payday
   belongs to that day's paycheck; monthly due days past the month's end use its last day. */
(function (root) {
  "use strict";
  var DAY = 86400000;
  function ymd(y, m, d) { return Date.UTC(y, m, d); }            // m is 0-based
  function parts(t) { var d = new Date(t); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]; }
  function daysIn(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }
  function clampDay(y, m, day) { var last = daysIn(y, m); return day === 0 ? last : Math.min(Math.max(day, 1), last); }

  function advance(t, s) {
    var p = parts(t);
    if (s.frequency === "weekly") return t + 7 * DAY;
    if (s.frequency === "monthly") {
      var y = p[0], m = p[1] + 1; if (m > 11) { m = 0; y++; }
      return ymd(y, m, clampDay(y, m, s.anchorDay));
    }
    if (s.frequency === "semimonthly") {
      function list(y, m) {
        var a = ymd(y, m, clampDay(y, m, s.day1)), b = ymd(y, m, clampDay(y, m, s.day2));
        return a === b ? [a] : [a, b].sort(function (x, z) { return x - z; });
      }
      var here = list(p[0], p[1]).filter(function (x) { return x > t; });
      if (here.length) return here[0];
      var y2 = p[0], m2 = p[1] + 1; if (m2 > 11) { m2 = 0; y2++; }
      return list(y2, m2)[0];
    }
    return t + 14 * DAY; // every 2 weeks
  }

  /* settings: {frequency, anchor (UTC ms of a payday), day1, day2}; bills: [{name, amount, day}] */
  function plan(settings, bills, count, pay) {
    var s = Object.assign({}, settings, { anchorDay: parts(settings.anchor)[2] });
    var periods = [], start = settings.anchor;
    for (var i = 0; i < count; i++) {
      var end = advance(start, s), items = [];
      // walk the months the period touches
      var p = parts(start), y = p[0], m = p[1];
      for (var k = 0; k < 3; k++) {
        bills.forEach(function (b) {
          var due = ymd(y, m, clampDay(y, m, b.day));
          if (due >= start && due < end) items.push({ name: b.name, amount: b.amount, due: due });
        });
        m++; if (m > 11) { m = 0; y++; }
        if (ymd(y, m, 1) >= end) break;
      }
      items.sort(function (a, b) { return a.due - b.due || a.name.localeCompare(b.name); });
      var total = Math.round(items.reduce(function (t, b) { return t + b.amount * 100; }, 0)) / 100;
      periods.push({ payday: start, nextPayday: end, lastDay: end - DAY, bills: items, total: total,
                     left: pay > 0 ? Math.round((pay - total) * 100) / 100 : null });
      start = end;
    }
    return periods;
  }

  var api = { plan: plan, advance: advance, ymd: ymd };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PaycheckSplit = api;
})(this);
