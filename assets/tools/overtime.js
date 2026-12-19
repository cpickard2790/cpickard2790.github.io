/* Overtime for one 7-day workweek at one hourly rate. Runs in the browser only; nothing is sent or saved.
   A port of Hours & Pay 1.0.0 (HourlyPay/Engine/Sources/PayEngine: OvertimeRules.swift, PayCalculator.swift),
   limited to the workweek presets: daily overtime and double time first, then the weekly limit counts
   only regular hours, California's and Kentucky's 7th-day rules, Nevada's daily-overtime rate limit.
   One rate means the regular rate is that rate. Estimates, not legal or payroll advice.
   If the Swift engine changes, re-run the parity check (app-analytics/research/overtime-tool-2026-12-10/). */
(function (root) {
  "use strict";
  var NV_LIMIT = 12.0 * 1.5; // 1.5 x Nevada's $12.00 minimum wage

  // Same numbers as OvertimePreset.rules() in the app.
  var PRESETS = {
    federal:       { title: "Most states (over 40 a week)", weekly: 40 },
    california:    { title: "California", weekly: 40, daily: 8, dailyDouble: 12, seventhDay: true },
    alaska:        { title: "Alaska", weekly: 40, daily: 8 },
    colorado:      { title: "Colorado", weekly: 40, daily: 12 },
    nevada:        { title: "Nevada", weekly: 40, daily: 8, dailyRateLimit: NV_LIMIT },
    kentucky:      { title: "Kentucky", weekly: 40, seventhDayAll: true },
    puertoRico:    { title: "Puerto Rico", weekly: 40, daily: 8 },
    oregonFactory: { title: "Oregon factory or cannery", weekly: 40, daily: 10 },
    ontario:       { title: "Canada: Ontario", weekly: 44 },
    britishColumbia: { title: "Canada: British Columbia", weekly: 40, daily: 8, dailyDouble: 12 },
    alberta:       { title: "Canada: Alberta", weekly: 44, daily: 8 }
  };

  function r2(x) { return Math.round(x * 100) / 100; }

  /* hours: 7 numbers, the workweek's days in order; rate: dollars per hour; preset: key of PRESETS.
     Returns per-day and total regular / overtime / double time hours and pay. */
  function week(hours, rate, preset) {
    var p = PRESETS[preset] || PRESETS.federal;
    var ot = 1.5, dt = 2.0;
    var workIdx = [];
    hours.forEach(function (h, i) { if (h > 0) workIdx.push(i); });
    var workedEveryDay = workIdx.length === 7;
    var lastWork = workIdx.length ? workIdx[workIdx.length - 1] : -1;
    var regularSoFar = 0, weekHours = 0, days = [];
    for (var i = 0; i < 7; i++) {
      var h = Math.max(0, hours[i] || 0);
      var regular = h, over = 0, dbl = 0;
      var seventh = workedEveryDay && i === lastWork;
      var dailyApplies = p.dailyRateLimit === undefined ? true : (h === 0 || rate < p.dailyRateLimit);
      if (p.seventhDay && seventh) {
        over = Math.min(h, 8); dbl = Math.max(0, h - 8); regular = 0;
      } else if (p.seventhDayAll && seventh && weekHours + h > (p.weekly || 40)) {
        over = h; regular = 0;
      } else if (dailyApplies) {
        if (p.dailyDouble !== undefined && h > p.dailyDouble) dbl = h - p.dailyDouble;
        if (p.daily !== undefined) {
          var cap = p.dailyDouble !== undefined ? Math.min(h, p.dailyDouble) : h;
          over = Math.max(0, cap - p.daily);
        }
        regular = h - over - dbl;
      }
      if (p.weekly !== undefined) {
        var room = Math.max(0, p.weekly - regularSoFar);
        if (regular > room) { over += regular - room; regular = room; }
      }
      regularSoFar += regular;
      weekHours += h;
      days.push({ hours: h, regular: regular, overtime: over, double: dbl });
    }
    var t = days.reduce(function (a, d) {
      a.hours += d.hours; a.regular += d.regular; a.overtime += d.overtime; a.double += d.double; return a;
    }, { hours: 0, regular: 0, overtime: 0, double: 0 });
    // Straight time for every hour, plus the extra half (or whole) for overtime and double time.
    var straight = t.hours * rate;
    var premium = t.overtime * (ot - 1) * rate + t.double * (dt - 1) * rate;
    return {
      rule: p, days: days, hours: t.hours, regular: t.regular, overtime: t.overtime, double: t.double,
      regularPay: r2(t.regular * rate), overtimePay: r2(t.overtime * ot * rate), doublePay: r2(t.double * dt * rate),
      gross: r2(straight + premium)
    };
  }

  /* "8", "8.5", "8,5", ".5", "8:30", "8h 30m", "8 h" -> hours; blank -> 0.
     Anything else is NaN, so the page can flag it and leave it out of pay: a minus sign
     ("-8", "-8:30"), exponents ("1e3"), minutes of 60 or more ("8:75"), or more than 24 hours. */
  function parseHours(v) {
    v = String(v || "").trim().toLowerCase();
    if (!v) return 0;
    var n = NaN, m = v.match(/^(\d{1,2})\s*(?::|h)\s*(?:(\d{1,2})\s*m?)?$/);
    if (m) {
      if (m[2] === undefined || Number(m[2]) < 60) n = Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
    } else if (/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(v)) {
      n = parseFloat(v.replace(",", "."));
    }
    return isFinite(n) && n >= 0 && n <= 24 ? n : NaN;
  }

  /* Hourly rate: "22", "22.50", "$22.50", ".5", "1,200", "1,200.50", "22,50" (comma decimal) -> dollars; blank -> 0.
     Anything else is NaN, so the page flags it and shows no dollar totals (Dot D-1219-1, 2026-12-19:
     "22-50" was read as $22 and "1.2.3" as $1.20): minus signs, letters, two decimal marks,
     thousands commas not grouped by 3. A trailing "." or "," while typing ("22.") counts as whole dollars. */
  function parseRate(v) {
    v = String(v || "").trim();
    if (!v) return 0;
    v = v.replace(/^\$\s*/, "");
    var n = NaN;
    if (/^\d+\.?\d*$/.test(v) || /^\.\d+$/.test(v)) n = Number(v.replace(/\.$/, ""));
    else if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(v)) n = Number(v.replace(/,/g, "").replace(/\.$/, ""));
    else if (/^\d+,\d{0,2}$/.test(v)) n = Number(v.replace(",", ".").replace(/\.$/, ""));
    return isFinite(n) && n >= 0 ? n : NaN;
  }

  var api = { PRESETS: PRESETS, week: week, parseHours: parseHours, parseRate: parseRate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Overtime = api;
})(this);
