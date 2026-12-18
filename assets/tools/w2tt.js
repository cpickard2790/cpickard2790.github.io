/* W-2 Box 12 code TT check and the overtime / tips deduction estimate. Runs in the browser only;
   nothing is sent or saved. A port of Work Hours Tracker 1.2.0's engine
   (HourlyPay/Engine/Sources/PayEngine/TaxDeductions.swift: cents, TaxDeductions, W2Check.compare(boxTT:quickStart:),
   W2QuickStart.estimate), with the app's own words for the verdicts and caveats (App/W2CheckLogic.swift).
   Estimates, not tax advice. If the Swift engine changes, re-run the parity check
   (app-analytics/research/w2-tool-2026-12-17/). Every amount is rounded the way the engine rounds it. */
(function (root) {
  "use strict";

  // Same numbers as TaxDeductions and W2Check in the app (2026 Schedule 1-A, IRS FS-2026-13 Q2).
  var OVERTIME_CAP = 12500, OVERTIME_CAP_JOINT = 25000, TIPS_CAP = 25000;
  var PHASE_OUT_START = 150000, PHASE_OUT_START_JOINT = 300000, REDUCTION_PER_THOUSAND = 100;
  var TOLERANCE_FLOOR = 25, TOLERANCE_SHARE = 0.05;
  var LETTER_FLOOR = 100, LETTER_SHARE = 0.10;
  var DISAGREE_SHARE = 0.10;

  /* Swift's Double.rounded(): to the nearest whole number, a half away from zero. */
  function roundHalfAway(x) {
    var t = Math.trunc(x), f = x - t;
    if (f >= 0.5) return t + 1;
    if (f <= -0.5) return t - 1;
    return t;
  }

  /* Money to cents, half a cent away from zero, with the engine's tiny nudge so 18.125 (stored as
     18.124999...) rounds to 18.13. */
  function cents(x) {
    var scaled = x * 100;
    return roundHalfAway(scaled + (scaled >= 0 ? 1e-7 : -1e-7)) / 100;
  }

  function present(x) { return x !== null && x !== undefined && !isNaN(x); }

  /* The tolerance: the larger of $25 and 5% of the larger amount (W2Check.tolerance). */
  function tolerance(boxTT, estimate) {
    return Math.max(TOLERANCE_FLOOR, TOLERANCE_SHARE * Math.max(Math.abs(boxTT), Math.abs(estimate)));
  }

  /* A short TT must be more than this before suggesting a W-2c (W2Check.letterThreshold). */
  function letterThreshold(boxTT, estimate) {
    return Math.max(LETTER_FLOOR, LETTER_SHARE * Math.max(Math.abs(boxTT), Math.abs(estimate)));
  }

  /* W2QuickStart.estimate: the qualified overtime premium from a final pay stub's year totals.
     i: { overtimePay, overtimeMultiplier (1.5 default), overtimeHours, regularRate, overtimePremium };
     a missing value is null. Caveats are the engine's raw names, in the engine's order. */
  function quickStart(i) {
    i = i || {};
    var pay = present(i.overtimePay) ? i.overtimePay : null;
    var mult = present(i.overtimeMultiplier) ? i.overtimeMultiplier : 1.5;
    var hours = present(i.overtimeHours) ? i.overtimeHours : null;
    var rate = present(i.regularRate) ? i.regularRate : null;
    var premium = present(i.overtimePremium) ? i.overtimePremium : null;

    var a = null, b = null, c = null;
    if (pay !== null && pay > 0 && mult > 1) a = cents(pay * 0.5 / mult);
    if (hours !== null && rate !== null && hours > 0 && rate > 0) b = cents(hours * rate * 0.5);
    if (premium !== null && premium > 0) c = cents(premium);

    var caveats = [];
    if (c !== null) caveats.push("premiumFromStub");
    if (a !== null) caveats.push("overtimePayMayIncludeStateOvertime");
    if (b !== null) caveats.push("rateMayMissExtras");
    var list = [a, b, c].filter(function (x) { return x !== null; });
    var low = list.length ? Math.min.apply(null, list) : null;
    var high = list.length ? Math.max.apply(null, list) : null;
    if (low !== null && high - low > Math.max(TOLERANCE_FLOOR, DISAGREE_SHARE * high)) caveats.unshift("methodsDisagree");
    // The premium is part of overtime pay, so it can't be more (a cent of rounding aside).
    if (c !== null && pay !== null && pay > 0 && c > cents(pay) + 0.01) caveats.unshift("premiumMoreThanOvertimePay");
    var ab = [a, b].filter(function (x) { return x !== null; });
    var best = c !== null ? c : (ab.length ? Math.min.apply(null, ab) : null);
    return {
      fromOvertimePay: a, fromHoursAndRate: b, fromPremium: c, estimate: best, low: low, high: high, caveats: caveats,
      isRange: caveats.indexOf("methodsDisagree") > -1 && low !== null && high !== null,
      hasImpossibleInput: caveats.indexOf("premiumMoreThanOvertimePay") > -1
    };
  }

  /* W2Check.compare(boxTT:quickStart:). null when there's no estimate. verdict: "looksRight",
     "looksLow" or "looksHigh"; by: the gap for low and high (else null). For a range, TT looks low
     only below the lowest estimate minus the tolerance and high only above the highest plus it;
     in between is "looksRight" with uncertain true ("probably"). */
  function compare(boxTT, q) {
    if (!q || q.estimate === null || q.low === null || q.high === null) return null;
    var tt = Math.max(0, cents(boxTT));
    var lo = cents(q.low), hi = cents(q.high), e = cents(q.estimate);
    if (!q.isRange) {
      var tol1 = tolerance(tt, e), diff = cents(e - tt);
      var v = diff > tol1 ? "looksLow" : -diff > tol1 ? "looksHigh" : "looksRight";
      return {
        verdict: v, by: v === "looksLow" ? diff : v === "looksHigh" ? -diff : null,
        boxTT: tt, estimate: e, difference: diff, tolerance: tol1,
        suggestCorrectionLetter: diff > tol1 && diff > letterThreshold(tt, e),
        uncertain: false, estimateLow: null, estimateHigh: null, isRange: false
      };
    }
    var tolLow = tolerance(tt, lo), tolHigh = tolerance(tt, hi);
    var verdict, by = null, basis, tol = tolLow, letter = false;
    if (lo - tt > tolLow) {
      verdict = "looksLow"; by = cents(lo - tt); basis = lo;
      letter = lo - tt > letterThreshold(tt, lo);
    } else if (tt - hi > tolHigh) {
      verdict = "looksHigh"; by = cents(tt - hi); basis = hi; tol = tolHigh;
    } else {
      verdict = "looksRight"; basis = Math.min(hi, Math.max(lo, tt));
    }
    return {
      verdict: verdict, by: by, boxTT: tt, estimate: basis, difference: cents(basis - tt), tolerance: tol,
      suggestCorrectionLetter: letter, uncertain: true, estimateLow: lo, estimateHigh: hi, isRange: true
    };
  }

  /* TaxDeductions.phaseOutReduction: $100 for each full $1,000 of MAGI over $150,000 ($300,000 joint).
     MAGI is rounded to whole dollars first; fractions of $1,000 are dropped. */
  function phaseOutReduction(magi, status) {
    var start = status === "marriedJointly" ? PHASE_OUT_START_JOINT : PHASE_OUT_START;
    var over = roundHalfAway(magi) - start;
    if (!(over > 0)) return 0;
    return Math.floor(over / 1000) * REDUCTION_PER_THOUSAND;
  }

  /* status: "single" (single, head of household or qualifying surviving spouse), "marriedJointly",
     "marriedSeparately" (not allowed). */
  function deduction(reported, cap, magi, status) {
    var amount = Math.max(0, cents(reported));
    if (status === "marriedSeparately") return { reported: amount, cap: 0, capped: 0, reduction: 0, deduction: 0, allowed: false };
    var capped = Math.min(amount, cap), reduction = phaseOutReduction(magi, status);
    return { reported: amount, cap: cap, capped: capped, reduction: reduction, deduction: Math.max(0, capped - reduction), allowed: true };
  }
  function overtimeDeduction(qualifiedOvertime, magi, status) {
    return deduction(qualifiedOvertime, status === "marriedJointly" ? OVERTIME_CAP_JOINT : OVERTIME_CAP, magi, status);
  }
  function tipsDeduction(qualifiedTips, magi, status) {
    return deduction(qualifiedTips, TIPS_CAP, magi, status);
  }

  /* A typed amount, read like the app's money fields (MoneyText.parse with US number rules):
     "$1,234.56", "1234.56", "1234,56", "24.50/hr" and spaces are fine. Blank is null. Anything
     else is NaN, so the page can flag it and leave it out: a minus or plus sign, exponents ("1e3"),
     letters, two decimal marks ("23.5."). Rounded to 4 places, like the app. */
  var UNIT = /\s*(\/\s*(hours?|hrs?|h|horas?)|(per|an|a|each|por|la|cada)\s+(hours?|hr|hora)|hourly|hours?|hrs?|h|horas?)\s*\.?\s*$/i;
  function parseMoney(text) {
    var s = String(text === null || text === undefined ? "" : text);
    if (!s.trim()) return null;
    s = s.replace(UNIT, "").replace(/[$€£]/g, "").replace(/[\s  ]/g, "");
    if (!s) return NaN;
    if (!/^[0-9.,]+$/.test(s)) return NaN;
    var normalized = s, last = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
    if (last > -1) {
      var mark = s[last], after = s.slice(last + 1);
      if (mark === "." || after.length <= 2) {
        if (s.split(mark).length - 1 !== 1) return NaN;
        // Stricter than the app: thousands marks before the decimal mark must group by 3, so a
        // typo like "12.50," or "1.5," is flagged instead of read as 1250 or 15.
        var whole = s.slice(0, last);
        if (/[.,]/.test(whole) && !/^\d{1,3}([.,]\d{3})+$/.test(whole)) return NaN;
        normalized = whole.replace(/[^0-9]/g, "") + "." + after;
      } else {
        // A comma with 3+ digits after it is a thousands mark: "1,234" or "1,234,567" only, so
        // "1,2345" and "1.234,567" are flagged (the app reads them as 12345 and 1234567).
        if (!/^\d{1,3}(,\d{3})+$/.test(s)) return NaN;
        normalized = s.replace(/[^0-9]/g, "");
      }
    }
    if (!/^[0-9]*\.?[0-9]*$/.test(normalized) || !/[0-9]/.test(normalized)) return NaN;
    var v = Number(normalized);
    if (!isFinite(v) || v < 0) return NaN;
    return roundHalfAway(v * 10000) / 10000;
  }

  // The app's words (W2Logic.text in App/W2CheckLogic.swift, for a W-2 that has code TT).
  var fmt = typeof Intl !== "undefined" ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }) : null;
  function money(x) { return fmt ? fmt.format(x) : "$" + x.toFixed(2); }

  function caveatText(caveat, q) {
    switch (caveat) {
      case "methodsDisagree": return "Your numbers give different answers, " + money(q.low || 0) + " to " + money(q.high || 0) + ". Daily overtime, double time, more than one rate or extra pay usually explain it.";
      case "overtimePayMayIncludeStateOvertime": return "From overtime pay: assumes all of it was federal overtime. State daily overtime, double time or union overtime makes this too high.";
      case "rateMayMissExtras": return "From hours and rate: night pay, bonuses or piece pay raise the overtime rate, so this may be a little low.";
      case "premiumFromStub": return "Uses the overtime premium from your stub as it is. If it includes state or union overtime, part of it doesn't count.";
      case "premiumMoreThanOvertimePay": return "The overtime premium is more than the overtime pay. The premium is only the extra part of overtime pay, so check both numbers on your stub.";
    }
    return "";
  }

  /* { title, detail, tone: "good" | "warning" | "info" } for a comparison. */
  function verdictText(c) {
    if (c.verdict === "looksRight") {
      if (c.uncertain) return { title: "TT is probably about right", tone: "good",
        detail: "Your numbers don't quite agree with each other, so this is a rough check. A stub that shows the overtime premium on its own gives a closer one." };
      return { title: "TT looks right", tone: "good",
        detail: money(c.boxTT) + " is within " + money(c.tolerance) + " of the estimate, " + money(c.estimate) + ". Small gaps are rounding." };
    }
    if (c.verdict === "looksLow") {
      var lead = c.estimateLow !== null ? "Even the lowest of your estimates is " + money(c.estimateLow) + ". " : "";
      var detail = c.suggestCorrectionLetter
        ? "Only the amount on your W-2 can be deducted, so if it's short, ask your employer to check it and send a corrected W-2 (Form W-2c)."
        : "The gap is small. It can be rounding, or overtime paid in January or December of another year.";
      return { title: "TT may be low by about " + money(c.by), tone: "warning", detail: lead + detail };
    }
    var leadHigh = c.estimateHigh !== null ? "Even the highest of your estimates is " + money(c.estimateHigh) + ". " : "";
    return { title: "TT is " + money(c.by) + " higher than the estimate", tone: "info",
      detail: leadHigh + "Bonuses or extra pay this estimate doesn't know about raise the overtime rate. If it still looks too high, ask payroll how it was figured: only overtime premium actually paid can be deducted." };
  }

  var api = {
    OVERTIME_CAP: OVERTIME_CAP, OVERTIME_CAP_JOINT: OVERTIME_CAP_JOINT, TIPS_CAP: TIPS_CAP,
    PHASE_OUT_START: PHASE_OUT_START, PHASE_OUT_START_JOINT: PHASE_OUT_START_JOINT,
    cents: cents, tolerance: tolerance, letterThreshold: letterThreshold,
    quickStart: quickStart, compare: compare,
    phaseOutReduction: phaseOutReduction, overtimeDeduction: overtimeDeduction, tipsDeduction: tipsDeduction,
    parseMoney: parseMoney, money: money, caveatText: caveatText, verdictText: verdictText
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.W2TT = api;
})(this);
