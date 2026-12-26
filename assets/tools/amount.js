/* Reads a typed amount for the free calculators. Runs in the browser only; nothing is sent or saved.
   "1200", "1,200", "$1,200.50", "24.5", "24.5%", "24,5" (comma decimal), "1.234,56", ".5", "2.4 hrs" are fine.
   Blank is null. Anything else is NaN, so the page flags it instead of using part of it or zero
   (Dot D-1225-3, 2026-12-25: "24-5" was read as 24 and "abc" as 0): minus signs, letters,
   two decimal marks, thousands marks not grouped by 3. Same rules as Overtime.parseRate. */
(function (root) {
  "use strict";
  function parse(v) {
    v = String(v === null || v === undefined ? "" : v).replace(/\s*(?:%|hours?|hrs?|h)\s*$/i, "").replace(/[$€£]/g, "").trim();
    if (/^\d{1,3}(?:\s\d{3})+(?:[.,]\d*)?$/.test(v)) v = v.replace(/\s/g, "");   // "1 200"
    if (v === "" || v === "." || v === ",") return null;           // blank, or just starting to type ".5"
    var n = NaN;
    if (/^(?:\d+\.?\d*|\.\d+)$/.test(v)) n = Number(v);
    else if (/^\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(v)) n = Number(v.replace(/,/g, ""));
    else if (/^\d{1,3}(?:\.\d{3})+,\d{0,2}$/.test(v)) n = Number(v.replace(/\./g, "").replace(",", "."));
    else if (/^\d*,\d{0,2}$/.test(v)) n = Number(v.replace(",", "."));
    return isFinite(n) ? n : NaN;
  }

  /* Reads one box: the amount, 0 if blank. A box that doesn't read is marked and its name added to bad. */
  function read(el, bad, name) {
    var n = parse(el.value), invalid = n !== null && isNaN(n);
    el.classList.toggle("bad", invalid);
    if (invalid) { el.setAttribute("aria-invalid", "true"); bad.push(name); } else el.removeAttribute("aria-invalid");
    return invalid || n === null ? 0 : n;
  }

  var api = { parse: parse, read: read };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Amount = api;
})(this);
