/* Debt snowball / avalanche estimate by month. Runs in the browser only; nothing is sent or saved.
   Rules follow Payoff Planner 1.4.2 (RoadmapEngine.swift): interest = balance x APR x days/365,
   rounded to the cent; snowball = smallest balance first (ties: higher rate), avalanche = highest
   rate first (ties: larger balance); a paid-off debt's minimum rolls into the next one.
   The app plans by paycheck, so its dates can differ a little from this monthly estimate. */
(function (root) {
  "use strict";
  function cents(x) { return Math.round(x * 100) / 100; }
  function daysIn(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }

  function order(debts, strategy) {
    return debts.map(function (d, i) { return i; }).sort(function (a, b) {
      var A = debts[a], B = debts[b];
      if (strategy === "avalanche") { if (A.apr !== B.apr) return B.apr - A.apr; return B.balance - A.balance; }
      if (A.balance !== B.balance) return A.balance - B.balance;
      return B.apr - A.apr;
    });
  }

  /* debts: [{name, balance, apr (percent), minimum}]; extra: per month; start: {y, m} (0-based month) */
  function simulate(debts, extra, strategy, start) {
    var bal = debts.map(function (d) { return d.balance; });
    var ord = strategy === "minimums" ? [] : order(debts, strategy);
    var paidOff = debts.map(function () { return null; });
    var interestTotal = 0, y = start.y, m = start.m, month = 0;
    while (month < 600) {
      if (bal.every(function (b) { return b <= 0.005; })) break;
      var days = daysIn(y, m), pool = strategy === "minimums" ? 0 : extra;
      for (var i = 0; i < debts.length; i++) {
        if (bal[i] <= 0.005) { if (strategy !== "minimums") pool += debts[i].minimum; continue; }  // freed minimum rolls over
        var interest = cents(bal[i] * (debts[i].apr / 100) * days / 365);
        interestTotal += interest;
        bal[i] = cents(bal[i] + interest);
        var pay = Math.min(debts[i].minimum, bal[i]);
        bal[i] = cents(bal[i] - pay);
        if (strategy !== "minimums") pool += debts[i].minimum - pay;     // leftover minimum goes to the target
      }
      for (var k = 0; k < ord.length && pool > 0.005; k++) {
        var j = ord[k];
        if (bal[j] <= 0.005) continue;
        var amt = Math.min(pool, bal[j]);
        bal[j] = cents(bal[j] - amt); pool = cents(pool - amt);
      }
      month++;
      for (var q = 0; q < debts.length; q++) if (paidOff[q] === null && bal[q] <= 0.005) paidOff[q] = { y: y, m: m, month: month };
      m++; if (m > 11) { m = 0; y++; }
    }
    var done = bal.every(function (b) { return b <= 0.005; });
    var seq = debts.map(function (d, i) { return { name: d.name, when: paidOff[i] }; })
      .filter(function (x) { return x.when; }).sort(function (a, b) { return a.when.month - b.when.month; });
    return { done: done, months: done ? month : null, interest: cents(interestTotal), order: seq,
             lastPaid: done ? seq[seq.length - 1].when : null };
  }

  var api = { simulate: simulate, order: order };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PayoffCalc = api;
})(this);
