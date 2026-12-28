/* Every payday in a year, and the months with an extra one. Runs in the browser only; nothing is sent or saved.
   Payday steps come from paycheck-split.js (the same rules as Bills Due Tracker). */
(function (root) {
  "use strict";
  var DAY = 86400000;
  var P = typeof module !== "undefined" && module.exports ? require("./paycheck-split.js") : root.PaycheckSplit;
  // Days the Federal Reserve's banks close in 2027, so a direct deposit can land the business day before.
  // Juneteenth, Christmas and New Year's Day 2028 fall on Saturdays; Fed banks stay open the Friday before.
  var CLOSED = { 2027: ["1-1", "1-18", "2-15", "5-31", "7-5", "9-6", "10-11", "11-11", "11-25"] };

  function year(settings, y) {
    var from = Date.UTC(y, 0, 1), to = Date.UTC(y + 1, 0, 1), days = [], t = settings.anchor;
    var step = settings.frequency === "weekly" ? 7 : settings.frequency === "biweekly" ? 14 : 0;
    if (step) {
      t = from + ((((settings.anchor - from) / DAY) % step + step) % step) * DAY;   // first payday on or after Jan 1
      for (; t < to; t += step * DAY) days.push(t);
    } else {
      var s = Object.assign({}, settings, { anchorDay: new Date(settings.anchor).getUTCDate() });
      for (t = P.advance(from - DAY * 32, s); t < to; t = P.advance(t, s)) if (t >= from) days.push(t);
    }
    var usual = { weekly: 4, biweekly: 2, semimonthly: 2, monthly: 1 }[settings.frequency], months = [];
    for (var m = 0; m < 12; m++) {
      var list = days.filter(function (d) { return new Date(d).getUTCMonth() === m; });
      months.push({ month: m, days: list, extra: list.length > usual });
    }
    var closed = CLOSED[y] || [];
    return { days: days, months: months, closed: days.filter(function (d) { var x = new Date(d); return closed.indexOf((x.getUTCMonth() + 1) + "-" + x.getUTCDate()) >= 0; }) };
  }
  var api = { year: year };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Paydays = api;
})(this);
