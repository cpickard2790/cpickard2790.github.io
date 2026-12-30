/* Feet-inch-fraction calculator. A line-by-line port of Feet Inch Calculator: Jobsite's
   CalcEngine (Rational.swift, Quantity.swift, Parser.swift, Formatter.swift, 1.1.0), so the
   web page gives the same answers as the app. Exact fractions (BigInt), runs in the browser only. */
(function (root) {
  "use strict";
  var MAX = 9223372036854775807n, MIN = -9223372036854775808n;

  function CalcError(kind, msg) { this.kind = kind; this.message = msg || kind; }

  function big(n) { return typeof n === "bigint" ? n : BigInt(n); }
  function abs(n) { return n < 0n ? -n : n; }
  function check(n) { if (n > MAX || n < MIN) throw new CalcError("overflow"); return n; }
  function gcd(a, b) { a = abs(a); b = abs(b); while (b !== 0n) { var t = a % b; a = b; b = t; } return a; }

  /* ---- Rational ---- */
  function R(n, d) {
    n = big(n); d = d === undefined ? 1n : big(d);
    if (d === 0n) throw new CalcError("divideByZero");
    if (d < 0n) { n = -n; d = -d; }
    var g = gcd(n, d);
    if (g > 1n) { n = n / g; d = d / g; }
    return { n: check(n), d: check(d) };
  }
  var ZERO = R(0);
  function add(a, b) {            // Rational.adding: scale by the gcd of the denominators
    var g = gcd(a.d, b.d), ls = b.d / g, rs = a.d / g;
    return R(check(check(a.n * ls) + check(b.n * rs)), check(a.d * ls));
  }
  function neg(a) { return R(-a.n, a.d); }
  function sub(a, b) { return add(a, neg(b)); }
  function mul(a, b) {            // Rational.multiplied: cross-reduce first
    var g1 = gcd(a.n, b.d), g2 = gcd(b.n, a.d);
    var n1 = g1 === 0n ? a.n : a.n / g1, d2 = g1 === 0n ? b.d : b.d / g1;
    var n2 = g2 === 0n ? b.n : b.n / g2, d1 = g2 === 0n ? a.d : a.d / g2;
    return R(check(n1 * n2), check(d1 * d2));
  }
  function div(a, b) { if (b.n === 0n) throw new CalcError("divideByZero"); return mul(a, R(b.d, b.n)); }
  function decimalRational(s) {
    var parts = s.split(".");
    if (parts.length > 2) return null;
    var whole = parts[0];
    if (whole === "" && parts.length === 1) return null;
    if (!/^[0-9]*$/.test(whole) || whole.length > 12) return null;
    var w = whole === "" ? 0n : BigInt(whole);
    if (parts.length === 1) return R(w);
    var frac = parts[1];
    if (!/^[0-9]*$/.test(frac) || frac.length > 6) return null;
    if (frac === "" && whole === "") return null;
    var scale = 10n ** BigInt(frac.length);
    return R(w * scale + (frac === "" ? 0n : BigInt(frac)), scale);
  }
  /* nearest number of 1/d units, half away from zero */
  function roundedUnits(r, d) {
    d = big(d);
    var negative = r.n < 0n, product = check(abs(r.n) * d);
    var q = product / r.d, rem = product % r.d;
    if (rem * 2n >= r.d) q += 1n;
    return negative ? -q : q;
  }
  function decimalString(r, places) {
    var scaled;
    try { scaled = roundedUnits(r, 10n ** BigInt(places)); }
    catch (e) { return (Number(r.n) / Number(r.d)).toFixed(places); }   // Swift: String(format: "%.Nf", doubleValue)
    var negative = scaled < 0n, digits = abs(scaled).toString(), whole, frac;
    if (places === 0) { whole = digits; frac = ""; }
    else {
      var padded = "0".repeat(Math.max(0, places + 1 - digits.length)) + digits;
      whole = padded.slice(0, padded.length - places); frac = padded.slice(padded.length - places);
    }
    frac = frac.replace(/0+$/, "");
    var text = frac === "" ? whole : whole + "." + frac;
    return (negative && text !== "0") ? "-" + text : text;
  }

  /* ---- Quantity: power 0 number, 1 length (inches), 2 area, 3 volume ---- */
  function Q(v, p) { return { v: v, p: p }; }
  function qadd(a, b) { if (a.p !== b.p) throw new CalcError("unitMismatch"); return Q(add(a.v, b.v), a.p); }
  function qsub(a, b) { if (a.p !== b.p) throw new CalcError("unitMismatch"); return Q(sub(a.v, b.v), a.p); }
  function qmul(a, b) { var p = a.p + b.p; if (p > 3) throw new CalcError("unitMismatch"); return Q(mul(a.v, b.v), p); }
  function qdiv(a, b) { if (b.v.n === 0n) throw new CalcError("divideByZero"); var p = a.p - b.p; if (p < 0) throw new CalcError("unitMismatch"); return Q(div(a.v, b.v), p); }

  /* ---- Parser ---- */
  function normalize(s) {
    var out = "";
    for (var ch of s) {
      if (ch === "−" || ch === "–" || ch === "—") out += "-";
      else if (ch === "′" || ch === "’" || ch === "‘") out += "'";
      else if (ch === "″" || ch === "”" || ch === "“") out += "\"";
      else if (ch === "*" || ch === "x" || ch === "X" || ch === "×") out += "×";
      else if (ch === "\n" || ch === "\t") out += " ";
      else out += ch;
    }
    return out;
  }
  function isDigit(c) { return c !== undefined && c >= "0" && c <= "9"; }
  function isLetter(c) { return c !== undefined && /\p{L}/u.test(c); }

  function Cursor(text) { this.c = Array.from(text); this.i = 0; }
  Cursor.prototype.atEnd = function () { return this.i >= this.c.length; };
  Cursor.prototype.peek = function (o) { return this.c[this.i + (o || 0)]; };
  Cursor.prototype.consume = function (ch) { if (this.c[this.i] === ch) { this.i++; return true; } return false; };
  Cursor.prototype.skipSpaces = function (limit) { var n = 0; limit = limit === undefined ? Infinity : limit; while (this.c[this.i] === " " && n < limit) { this.i++; n++; } };
  Cursor.prototype.digits = function () { var s = ""; while (isDigit(this.c[this.i])) { s += this.c[this.i]; this.i++; } return s === "" ? null : s; };
  Cursor.prototype.letters = function () { var s = ""; while (isLetter(this.c[this.i])) { s += this.c[this.i]; this.i++; } return s; };

  function evaluate(text) {
    var p = new Cursor(normalize(text));
    p.skipSpaces();
    if (p.atEnd()) throw new CalcError("syntax", "empty");
    var result = expression(p);
    p.skipSpaces();
    if (!p.atEnd()) throw new CalcError("syntax", "unexpected " + p.peek());
    return result;
  }
  function expression(p) {
    var left = term(p);
    for (;;) {
      p.skipSpaces();
      if (p.consume("+")) left = qadd(left, term(p));
      else if (p.consume("-")) left = qsub(left, term(p));
      else return left;
    }
  }
  function term(p) {
    var left = factor(p);
    for (;;) {
      p.skipSpaces();
      if (p.consume("×")) left = qmul(left, factor(p));
      else if (p.consume("÷")) left = qdiv(left, factor(p));
      else return left;
    }
  }
  function factor(p) {
    p.skipSpaces();
    if (p.consume("-")) { var f = factor(p); return Q(neg(f.v), f.p); }
    if (p.consume("+")) return factor(p);
    if (p.consume("(")) {
      var inner = expression(p);
      p.skipSpaces();
      if (!p.consume(")")) throw new CalcError("syntax", "missing )");
      return inner;
    }
    return literal(p);
  }
  function literal(p) {
    var start = p.i, first = number(p, false);
    if (first === null) throw new CalcError("syntax", p.atEnd() ? "number expected" : "unexpected " + p.peek());
    var end = p.i;
    if (p.consume("'")) { refuseJoined(p, start, end); return feet(first, p); }
    if (p.consume("\"")) { refuseJoined(p, start, end); return Q(first, 1); }
    var save = p.i;
    p.skipSpaces(1);
    var word = p.letters();
    if (word !== "") {
      switch (word.toLowerCase()) {
        case "ft": refuseJoined(p, start, end); return feet(first, p);
        case "in": refuseJoined(p, start, end); return Q(first, 1);
        case "yd": refuseJoined(p, start, end); return Q(mul(first, R(36)), 1);
        case "mm": return Q(mul(first, R(5, 127)), 1);
        case "cm": return Q(mul(first, R(50, 127)), 1);
        case "m": return Q(mul(first, R(5000, 127)), 1);
        default: throw new CalcError("syntax", "unknown unit " + word);
      }
    }
    p.i = save;
    return Q(first, 0);
  }
  // Feet already read, with the inches that may follow: 5'3 1/2", 5'-3, 5 ft 3 in.
  function feet(ft, p) {
    var inches = ZERO;
    if (p.peek() === "-" && (isDigit(p.peek(1)) || p.peek(1) === ".")) p.consume("-");
    var save = p.i;
    p.skipSpaces();
    var c = p.peek(), n = isDigit(c) || c === "." ? number(p, true) : null;
    if (n !== null) {
      inches = n;
      if (!p.consume("\"")) {
        var end = p.i;
        p.skipSpaces(1);
        if (p.letters().toLowerCase() !== "in") p.i = end;
      }
    } else { p.i = save; }
    return Q(add(mul(ft, R(12)), inches), 1);
  }
  // 117/8 for 11 7/8. Not 9/8, which no missing space explains.
  function refuseJoined(p, start, end) {
    var m = /^(\d+)\/(\d+)$/.exec(p.c.slice(start, end).join(""));
    if (!m || BigInt(m[1]) < BigInt(m[2])) return;
    var advice = split(m[1], BigInt(m[2]), false);
    if (advice !== null) throw new CalcError("fraction", advice);
  }
  // Every way 117/8 could be a whole number and a fraction, or null when there is none.
  function split(top, d, afterFeet) {
    var found = [];
    for (var i = 1; i < top.length; i++) {
      var whole = BigInt(top.slice(0, i)), n = BigInt(top.slice(i));
      if (top[i] === "0" || whole <= 0n || n >= d) continue;
      found.push({ whole: whole, text: whole + " " + n + "/" + d });
    }
    // Next to feet, inches past 12 are the unlikely ones.
    if (afterFeet && found.some(function (f) { return f.whole < 12n; })) found = found.filter(function (f) { return f.whole < 12n; });
    return found.length === 0 ? null : "Did you mean " + found.map(function (f) { return f.text; }).join(" or ") + "? Put a space before the fraction.";
  }
  function rewrite(typed, whole, n, d) {
    var sum = add(whole, R(n, d)), left = sum.n % sum.d;
    return "Write " + typed + " as " + sum.n / sum.d + (left > 0n ? " " + left + "/" + sum.d : "") + ".";
  }
  // Reads 12, 12.5, 3/4, or a mixed number: 3 3/4 or 3-3/4.
  function number(p, afterFeet) {
    var start = p.i, text = "";
    while (isDigit(p.peek()) || p.peek() === ".") { text += p.peek(); p.i++; }
    if (text === "") { p.i = start; return null; }
    var whole = decimalRational(text);
    if (whole === null) throw new CalcError("invalidInput", text);
    var isInteger = text.indexOf(".") === -1;
    if (isInteger && p.peek() === "/") {
      p.i++;
      var den = p.digits();
      if (den === null) throw new CalcError("syntax", "fraction needs a denominator");
      var top = BigInt(text), d = BigInt(den);
      if (afterFeet && top >= d && d > 0n) throw new CalcError("fraction", split(text, d, true) || rewrite(text + "/" + den, ZERO, top, d));
      return R(top, d);
    }
    var gap = p.peek();
    if (isInteger && (gap === " " || gap === "-")) {
      var save = p.i;
      p.i++;
      var numText = p.digits();
      if (numText !== null && p.peek() === "/") {
        p.i++;
        var denText = p.digits();
        if (denText === null) throw new CalcError("syntax", "fraction needs a denominator");
        var fn = BigInt(numText), fd = BigInt(denText);
        if (fn >= fd && fd > 0n) throw new CalcError("fraction", rewrite(text + gap + numText + "/" + denText, whole, fn, fd));
        return add(whole, R(fn, fd));
      }
      p.i = save;
    }
    return whole;
  }

  /* ---- Formatter ---- */
  function feetInchesFraction(inches, precision) {
    var P = BigInt(precision), units = roundedUnits(inches, P), negative = units < 0n, u = abs(units);
    var wholeInches = u / P, fracNum = u % P, fracDen = P, g = gcd(fracNum, fracDen);
    if (g > 1n) { fracNum /= g; fracDen /= g; }
    var feet = wholeInches / 12n, inch = wholeInches % 12n, inchPart = "";
    if (inch > 0n || fracNum > 0n) {
      var showWhole = inch > 0n || feet > 0n;
      inchPart = showWhole ? inch.toString() : "";
      if (fracNum > 0n) inchPart += (showWhole ? " " : "") + fracNum + "/" + fracDen;
      inchPart += "\"";
    }
    var text = feet > 0n ? feet + "'" + (inchPart === "" ? "-0\"" : "-" + inchPart) : (inchPart === "" ? "0\"" : inchPart);
    if (negative && units !== 0n) text = "-" + text;
    return { text: text, rounded: R(units, P) };
  }
  function display(q, precision, metric) {
    precision = precision || 16;
    try {
      if (q.p === 0) {
        var alts = [], units = roundedUnits(q.v, BigInt(precision)), whole = abs(units) / BigInt(precision);
        var num = abs(units) % BigInt(precision), den = BigInt(precision), g = gcd(num, den);
        if (g > 1n) { num /= g; den /= g; }
        if (num > 0n) { var sign = units < 0n ? "-" : ""; alts.push(whole > 0n ? sign + whole + " " + num + "/" + den : sign + num + "/" + den); }
        return { primary: decimalString(q.v, 6), alternates: alts, roundingNote: null };
      }
      if (q.p === 1) {
        var f = feetInchesFraction(q.v, precision), diff = sub(f.rounded, q.v), note = null;
        if (diff.n !== 0n) {
          var amount = decimalString(diff.n < 0n ? neg(diff) : diff, 4);
          note = "rounded to 1/" + precision + "\", " + amount + "\" " + (diff.n < 0n ? "short" : "long");
        }
        var mm = mul(q.v, R(127, 5));
        var la = [decimalString(q.v, 4) + "\"", decimalString(div(q.v, R(12)), 4) + " ft", decimalString(mm, 1) + " mm"];
        if (metric) return { primary: decimalString(mm, 1) + " mm", alternates: [f.text].concat(la.slice(0, 2)), roundingNote: null };
        return { primary: f.text, alternates: la, roundingNote: note };
      }
      if (q.p === 2) {
        var sqFt = div(q.v, R(144)), sqM = mul(q.v, R(64516, 100000000));
        return { primary: decimalString(sqFt, 3) + " sq ft", alternates: [decimalString(q.v, 2) + " sq in", decimalString(div(sqFt, R(9)), 3) + " sq yd", decimalString(sqM, 4) + " m²"], roundingNote: null };
      }
      var cuFt = div(q.v, R(1728)), cuYd = div(q.v, R(46656));
      return { primary: decimalString(cuFt, 3) + " cu ft", alternates: [decimalString(cuYd, 3) + " cu yd", decimalString(q.v, 1) + " cu in"], roundingNote: null };
    } catch (e) {
      return { primary: "Too large", alternates: [], roundingNote: null };
    }
  }

  var api = { evaluate: evaluate, display: display, CalcError: CalcError };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FeetInch = api;
})(this);
