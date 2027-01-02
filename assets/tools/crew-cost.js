/* Cost of Crew (Camera to Files, for teams) for the calculator on camera-to-files-crew.html.
   Runs in the browser only; nothing is sent or saved.
   Crew is billed for each spot the boss picks, boss included, from 1 to 100 people.
   All sums are in whole cents. If the US price changes, change PRICES here and the page's text and table
   (the node test compares them). */
(function (root) {
  "use strict";
  var PRICES = { monthly: 499, yearly: 4999 };   // US cents per person
  var MIN = 1, MAX = 100;

  /* "ok", or why the number of people can't be used: "blank", "unreadable", "whole", "range". */
  function check(people) {
    if (people === null || people === undefined) return "blank";
    if (typeof people !== "number" || isNaN(people)) return "unreadable";
    if (people < MIN || people > MAX) return "range";
    return Math.floor(people) === people ? "ok" : "whole";
  }

  /* What Crew costs, after the trial and before any tax. billed is one charge: a month or a year. */
  function crew(people, plan) {
    if (check(people) !== "ok" || !PRICES.hasOwnProperty(plan)) return null;
    var billed = people * PRICES[plan];
    return {
      people: people, plan: plan, each: PRICES[plan], billed: billed,
      perMonth: plan === "yearly" ? Math.round(billed / 12) : billed,
      perYear: plan === "yearly" ? billed : billed * 12,
      yearlySaves: people * (PRICES.monthly * 12 - PRICES.yearly)
    };
  }

  /* Compares a year of Crew with a year of another app's monthly bill (dollars, for the whole team).
     difference is above 0 when Crew costs less. */
  function compare(people, plan, monthlyBill) {
    var c = crew(people, plan);
    if (!c || typeof monthlyBill !== "number" || !isFinite(monthlyBill) || monthlyBill < 0) return null;
    var other = Math.round(monthlyBill * 100) * 12;
    return { crewYear: c.perYear, otherYear: other, difference: other - c.perYear };
  }

  var api = { PRICES: PRICES, MIN: MIN, MAX: MAX, check: check, crew: crew, compare: compare };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CrewCost = api;
})(this);
