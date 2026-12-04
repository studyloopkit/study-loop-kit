/* column_arithmetic — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for
 * the same t, every text escaped. The sums stand posed (always left to right, as in the book); then one sum after the
 * other is worked the way the child writes it: the units column first (its digit, then the carry over the next
 * column), then the tens, then the hundreds; the column being worked is lit. Compensation: the 10 above and the 1
 * under the next column come before the digit. A two-digit multiplier: the first line, the second (its 0 first),
 * then the sum of the two. A division: the quotient digit by digit, then the remainder. At most 6 sums are drawn
 * (the sheet keeps the rest). At t = 1 every answer is written.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.column_arithmetic = SLK.components.column_arithmetic || {};

  var MAX = 6;
  var SIGN = { add: "+", sub: "−", mul: "×", div: "÷" };

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function digitsOf(s) { return String(s); }
  // the digit of the number s at place i (0 = units), or ""
  function at(s, i) { s = String(s); return i < s.length ? s.charAt(s.length - 1 - i) : ""; }

  // the writing events of one sum, in the child's order: [{row, places: [i…], col}] (col = the column lit)
  function events(q) {
    var out = [], i, k;
    if (q.op === "div") {
      var qs = String(q.q);
      for (k = 0; k < qs.length; k++) out.push({ row: "q", places: [qs.length - 1 - k], col: -1 });
      if (q.withRem) out.push({ row: "rem", places: [0], col: -1 });
      return out;
    }
    if (q.p1 !== undefined) {
      var rows = [["p1", String(q.p1)], ["p2", String(q.p2)], ["r", String(q.r)]];
      rows.forEach(function (rw) { for (k = 0; k < rw[1].length; k++) out.push({ row: rw[0], places: [k], col: k }); });
      return out;
    }
    var cols = Math.max(String(q.a).length, String(q.b).length), rs = String(q.r);
    for (i = 0; i < cols; i++) {
      var comp = q.method === "compensation" && q.comp && q.comp[i];
      if (comp) out.push({ row: "comp", places: [i], col: i });
      var places = [i];
      if (i === cols - 1) for (k = i + 1; k < rs.length; k++) places.push(k); // the last column writes what is left
      out.push({ row: "r", places: places, col: i });
      if (q.method !== "compensation" && q.carries && q.carries[i] && i + 1 < cols) out.push({ row: "carry", places: [i + 1], col: i });
    }
    return out;
  }

  // progress 0..1 of each event of a sum whose own progress is P
  function timing(evs, P) {
    var n = evs.length, F = SLK.film;
    return evs.map(function (e, j) { return n ? F.ease(F.phase(P, j / n, (j + 0.85) / n)) : 1; });
  }

  function cell(txt, p, cls, lit, ctx) {
    var F = SLK.film, K = SLK.kit;
    var c = "sca-c" + (cls ? " " + cls : "") + (lit ? " sca-lit" : "");
    return "<td class=\"" + c + "\"><span" + (txt === "" ? "" : SLK.act.land(p, 28)) + ">" + K.show(txt, ctx) + "</span></td>";
  }

  // one sum as a table (dir ltr); P = its progress 0..1
  function sum(q, P, ctx) {
    var F = SLK.film, K = SLK.kit, evs = events(q), ps = timing(evs, P);
    var shown = {}, lit = -1;
    evs.forEach(function (e, j) {
      e.places.forEach(function (pl) { shown[e.row + ":" + pl] = ps[j]; });
      if (ps[j] > 0 && ps[j] < 1 && e.col >= 0) lit = e.col;
    });
    function pOf(row, pl) { return shown[row + ":" + pl] === undefined ? 0 : shown[row + ":" + pl]; }
    if (q.op === "div") {
      var qs = String(q.q), w = Math.max(q.width || 1, qs.length), qrow = "";
      for (var j = w - 1; j >= 0; j--) qrow += cell(at(qs, j), pOf("q", j), "sca-box", false, ctx);
      var rem = q.withRem ?
        "<div class=\"sca-rem\"><span class=\"sca-remw\">" + K.esc(C.text(ctx).rem) + "</span> <span class=\"sca-c sca-box sca-one\"><span" +
          SLK.act.land(pOf("rem", 0), 28) + ">" + K.show(String(q.rem), ctx) + "</span></span></div>" : "";
      return "<div class=\"sca-div\" dir=\"ltr\"><div class=\"sca-dd\">" + K.show(String(q.a), ctx) + "</div>" +
        "<div class=\"sca-dv\"><div class=\"sca-dvn\">" + K.show(String(q.b), ctx) + "</div>" +
        "<table class=\"sca-t\"><tr>" + qrow + "</tr></table></div></div>" + rem;
    }
    var W = q.width, two = q.p1 !== undefined, comp = q.method === "compensation", rows = "", i, line;
    function plain(num, cls) { // a number posed in the sum
      var s = "";
      for (var x = W - 1; x >= 0; x--) s += "<td class=\"sca-c" + (cls ? " " + cls : "") + (lit === x ? " sca-lit" : "") + "\">" + K.show(at(num, x), ctx) + "</td>";
      return s;
    }
    function marks(row, cls) { // the small boxes above (carries, the 10) or under (the 1 added)
      var s = "";
      for (var x = W - 1; x >= 0; x--) {
        var txt = "", p = 0;
        if (row === "carry" && shown["carry:" + x] !== undefined) { txt = String(q.carries[x - 1]); p = pOf("carry", x); }
        if (row === "ten" && shown["comp:" + x] !== undefined) { txt = "1"; p = pOf("comp", x); }
        if (row === "plus" && shown["comp:" + (x - 1)] !== undefined) { txt = "+1"; p = pOf("comp", x - 1); }
        s += cell(txt, p, "sca-mk " + cls, lit === x, ctx);
      }
      return s;
    }
    if (!two) rows += "<tr class=\"sca-mrow\"><td class=\"sca-s\"></td>" + marks(comp ? "ten" : "carry", "sca-up") + "</tr>";
    rows += "<tr><td class=\"sca-s\"></td>" + plain(q.a) + "</tr>";
    rows += "<tr><td class=\"sca-s\">" + K.esc(SIGN[q.op] || "") + "</td>" + plain(q.b) + "</tr>";
    if (comp) rows += "<tr class=\"sca-mrow\"><td class=\"sca-s\"></td>" + marks("plus", "sca-down") + "</tr>";
    function answer(row, num, cls) {
      var s = "";
      for (var x = W - 1; x >= 0; x--) s += cell(at(num, x), pOf(row, x), "sca-ans " + (cls || ""), lit === x, ctx);
      return s;
    }
    if (two) {
      rows += "<tr class=\"sca-line\"><td class=\"sca-s\"></td>" + answer("p1", String(q.p1), "sca-wk") + "</tr>";
      rows += "<tr><td class=\"sca-s\">+</td>" + answer("p2", String(q.p2), "sca-wk") + "</tr>";
    }
    line = "<tr class=\"sca-line\"><td class=\"sca-s\"></td>" + answer("r", String(q.r)) + "</tr>";
    return "<table class=\"sca-t\" dir=\"ltr\">" + rows + line + "</table>";
  }

  C.slide = {
    css: [
      /* each sum is a card; the cards share the board and the digits are as large as the board allows */
      ".sl-column_arithmetic{gap:12px}",
      ".sca-grid{flex:1;min-height:0;display:grid;gap:16px 22px;align-content:center;justify-content:center}",
      ".sca-one{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:14px 20px 18px;border-radius:28px;min-width:0}",
      ".sca-t{border-collapse:collapse;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;line-height:1}",
      ".sca-c{width:.78em;height:1.18em;text-align:center;vertical-align:middle;padding:0;border-radius:.16em}",
      ".sca-c span{display:inline-block}",
      ".sca-s{width:.7em;text-align:center;vertical-align:middle;padding:0 .1em 0 0}",
      ".sca-lit{background:rgba(183,121,31,.2)}",
      ".sca-mrow .sca-c{height:.7em;font-size:.55em;width:1.42em}",
      ".sca-mk{color:#b45309}",
      ".sca-line td{border-top:.08em solid currentColor}",
      ".sca-ans{color:#0b6e60}",
      ".sca-wk{color:#6b6257}",
      ".sca-div{display:flex;align-items:flex-start;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;line-height:1.15}",
      ".sca-dd{padding:0 .35em .2em 0;min-width:2.2em;text-align:right}",
      ".sca-dv{border-left:.08em solid currentColor;padding-left:.3em}",
      ".sca-dvn{border-bottom:.08em solid currentColor;padding:0 .2em .05em}",
      ".sca-dv .sca-c{color:#0b6e60}",
      ".sca-rem{margin-top:.25em;font-size:.62em;display:flex;align-items:center;gap:.3em;justify-content:center;font-weight:700}",
      ".sca-remw{color:#6b6257}",
      ".sca-rem .sca-c{display:inline-flex;align-items:center;justify-content:center;font-size:1.4em;color:#0b6e60;border:.05em dashed currentColor}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs.slice(0, MAX), n = qs.length;
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      // the board's plan (1152 x 413 px under the prompt): up to four sums in one row, five or six in two rows; the
      // digits as large as the tallest and the widest sum allow (a sum's size in em: its rows, its columns)
      var cols = n <= 4 ? n : 3, rws = Math.ceil(n / cols), eh = 1, ew = 1;
      qs.forEach(function (q) {
        var W = Math.max(1, +q.width || 1), h, wd;
        if (q.op === "div") { h = 2.5 + (q.withRem ? 1.25 : 0); wd = 2.9 + Math.max(String(q.b).length * 0.62 + 0.4, Math.max(W, String(q.q).length) * 0.78) + 0.4; }
        else { h = q.p1 !== undefined ? 6.1 : q.method === "compensation" ? 4.4 : 4.0; wd = 0.8 + W * 0.78; }
        eh = Math.max(eh, h); ew = Math.max(ew, wd);
      });
      var fs = Math.floor(Math.min(n === 1 ? 112 : 100, (413 - (rws - 1) * 16 - rws * 36) / (rws * eh), (1152 - (cols - 1) * 22 - cols * 48) / (cols * ew)));
      fs = Math.max(26, fs);
      var cw = Math.round(Math.min((1152 - (cols - 1) * 22) / cols, ew * fs + (n <= 2 ? 200 : 110)));
      var a = 0.18, b = 0.96, slot = (b - a) / n;
      var cards = qs.map(function (q, k) {
        var P = clamp01((t - a - slot * k) / (slot * 0.94));
        return "<div class=\"sl-card sca-one\"" + F.enter(posed, 12) + ">" + sum(q, P, ctx) + "</div>";
      }).join("");
      return "<div class=\"sl sl-column_arithmetic\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || tx[v.op] || tx.add, ctx) + "</div>" +
        "<div class=\"sca-grid\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0," + cw + "px));font-size:" + fs + "px\">" + cards + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
