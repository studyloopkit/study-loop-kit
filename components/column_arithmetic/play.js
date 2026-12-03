/* column_arithmetic — play.mount(el, variant, ctx, report) (contract §4).
 * One sum at a time (numbered tabs when there are several), laid out in columns left to right like the book. The
 * child taps a box and types with the keypad: in an answer the next box is the one to the LEFT (units first, then
 * tens…), so the digits go in right to left; a small box above a column takes a carry and then gives the turn back
 * to that column's answer box. A division's quotient is written left to right, as it is worked out.
 * "Check" (once every sum has an answer) reports once: {correct, score, max: sums, response: "produced",
 * detail: {blanks: [{given, expected: [answer], result: "exact"|"wrong"}]}}. Then every tab shows ✓ or ✗ and a wrong
 * sum shows the right answer under it. Only numbers made here are shown; text is set with textContent.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.column_arithmetic = SLK.components.column_arithmetic || {};
  var STEP = {
    ar: { step: "العَمَلِيَّةُ {n} مِنْ {m}", next: "العَمَلِيَّةُ التّالِيَة" },
    fr: { step: "Opération {n} sur {m}", next: "Opération suivante" },
    en: { step: "Sum {n} of {m}", next: "Next sum" }
  };

  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("column_arithmetic " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var qs = v.qs || [], cur = 0, done = false, results = [];
      // per sum: fields {name: [digit|"" per place, units first]}, carries [place]
      var state = qs.map(function (q) {
        var a = C.answers(q), f = {};
        Object.keys(a).forEach(function (k) { f[k] = blank(k === "rem" ? 1 : q.width); });
        // work rows (a two-digit multiplier's partial products) and the compensation marks under the bottom number:
        // written to help, never marked
        var w = {};
        Object.keys(C.work(q)).forEach(function (k) { w[k] = blank(q.width); });
        return { fields: f, work: w, carry: blank(q.width), comp: blank(q.width) };
      });
      var active = start(0);

      function blank(n) { var o = []; for (var i = 0; i < n; i++) o.push(""); return o; }
      function start(k) {
        var q = qs[k];
        if (q && q.op === "div") return { k: k, f: "q", p: q.width - 1 };
        return { k: k, f: q && q.p1 !== undefined ? "p1" : "r", p: 0 };
      }
      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) { var b = node("button", cls, text); b.type = "button"; return b; }

      var box = node("div", "c-column_arithmetic ca-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.tabIndex = -1;
      box.appendChild(node("p", "ca-q", v.prompt || tx[v.op] || tx.add));
      box.appendChild(node("p", "ca-how", v.op === "div" ? tx.howDiv : v.method === "compensation" && v.op === "sub" ? tx.howComp :
        v.op === "mul" && v.by === 2 ? tx.howMul2 : tx.how));

      var tabs = node("div", "ca-tabs");
      tabs.setAttribute("dir", "ltr");
      var tabBtns = qs.map(function (q, k) {
        var b = button("ca-tab", String(k + 1));
        b.setAttribute("aria-label", K.digits(tx.sum.replace("{n}", k + 1), ctx));
        b.addEventListener("click", function () { cur = k; if (!done) active = start(k); paint(); });
        tabs.appendChild(b);
        return b;
      });
      if (qs.length > 1) box.appendChild(tabs);
      // several sums: say which one is on screen; the main button leads to the next one, then checks
      var SW = STEP[String(ctx.lang || "ar").slice(0, 2)] || STEP.en, many = qs.length > 1;
      var stepLine = node("p", "ca-step");
      if (many) box.appendChild(stepLine);

      var stage = node("div", "ca-stage");
      stage.setAttribute("dir", "ltr");
      box.appendChild(stage);

      var pad = node("div", "ca-pad");
      pad.setAttribute("dir", "ltr");
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].forEach(function (d) {
        var b = button("ca-key", String(d));
        b.addEventListener("click", function () { type(String(d)); });
        pad.appendChild(b);
      });
      var del = button("ca-key ca-del", "⌫");
      del.setAttribute("aria-label", tx.erase);
      del.addEventListener("click", erase);
      pad.appendChild(del);
      box.appendChild(pad);

      var check = button("ca-check", t("check"));
      check.addEventListener("click", function () {
        var nxt = nextOpen();
        if (!done && nxt >= 0 && filled(cur)) { cur = nxt; active = start(nxt); paint(); return; }
        finish();
      });
      function nextOpen() { // the next sum still empty, after the one on screen (then from the start)
        for (var i = 1; i < qs.length; i++) { var k = (cur + i) % qs.length; if (!filled(k)) return k; }
        return -1;
      }
      box.appendChild(check);

      box.addEventListener("keydown", function (e) {
        if (done) return;
        var d = SLK.digits.toWestern(e.key || "");
        if (/^[0-9]$/.test(d)) { e.preventDefault(); type(d); }
        else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); erase(); }
        else return;
        try { box.focus({ preventScroll: true }); } catch (x) { /* old browsers */ } // the typed-on box was redrawn
      });

      function arrOf(k, f) {
        var s = state[k];
        return f === "c" ? s.carry : f === "m" ? s.comp : s.work[f] || s.fields[f];
      }
      function cellBtn(k, f, p, cls, label) {
        var val = arrOf(k, f)[p];
        var b = button(cls, val);
        b.setAttribute("aria-label", K.digits(label, ctx) + (val ? " " + K.digits(val, ctx) : ""));
        var on = !done && active.k === k && active.f === f && active.p === p;
        if (on) b.classList.add("ca-on");
        if (val) b.classList.add("ca-filled");
        if (done) b.disabled = true;
        b.addEventListener("click", function () { active = { k: k, f: f, p: p }; paint(); });
        return b;
      }

      function digitsRow(str, width, signText) {
        var tr = node("tr");
        tr.appendChild(node("td", "ca-sign", signText || ""));
        var s = String(str);
        for (var i = 0; i < width; i++) {
          var j = i - (width - s.length);
          tr.appendChild(node("td", "ca-d", j >= 0 ? s.charAt(j) : ""));
        }
        return tr;
      }

      function fieldRow(k, f, width, cls) {
        var wrap = node("div", "ca-field " + cls);
        for (var p = width - 1; p >= 0; p--) wrap.appendChild(cellBtn(k, f, p, "ca-cellbtn", tx.cell.replace("{n}", width - p)));
        return wrap;
      }

      function drawSum(k) {
        var q = qs[k], s = state[k], wrap = node("div", "ca-sum");
        if (q.op === "div") {
          var tbl = node("table", "ca-div");
          var r1 = node("tr");
          r1.appendChild(node("td", "ca-dd", String(q.a)));
          r1.appendChild(node("td", "ca-dv", String(q.b)));
          tbl.appendChild(r1);
          var r2 = node("tr");
          r2.appendChild(node("td", "ca-work"));
          var qt = node("td", "ca-qt");
          qt.appendChild(fieldRow(k, "q", q.width, "ca-qrow"));
          r2.appendChild(qt);
          tbl.appendChild(r2);
          wrap.appendChild(tbl);
          if (s.fields.rem) {
            var rp = node("p", "ca-rem");
            rp.appendChild(node("span", null, tx.rem));
            rp.appendChild(fieldRow(k, "rem", 1, "ca-remrow"));
            wrap.appendChild(rp);
          }
        } else {
          var t2 = node("table", "ca-cells"), compen = q.method === "compensation", two = q.p1 !== undefined;
          var cr = node("tr", "ca-crow");
          cr.appendChild(node("td"));
          for (var i = q.width - 1; i >= 0; i--) {
            var td = node("td");
            // compensation: the box above column i takes the 10 added to the top digit (columns that can borrow)
            if (compen ? i < q.width - 1 : i >= 1) td.appendChild(cellBtn(k, "c", i, "ca-crbtn", compen ? tx.compCell : tx.carryCell));
            cr.appendChild(td);
          }
          if (!two) t2.appendChild(cr);
          t2.appendChild(digitsRow(q.a, q.width, ""));
          t2.appendChild(digitsRow(q.b, q.width, C.SIGN[q.op]));
          if (compen) {
            // under the bottom number: the 1 added to its next digit
            var mr = node("tr", "ca-crow ca-comprow");
            mr.appendChild(node("td"));
            for (var j = q.width - 1; j >= 0; j--) {
              var tm = node("td");
              if (j >= 1) tm.appendChild(cellBtn(k, "m", j, "ca-crbtn", tx.compCell));
              mr.appendChild(tm);
            }
            t2.appendChild(mr);
          }
          if (two) {
            ["p1", "p2"].forEach(function (f, n) {
              var wr = node("tr", n === 0 ? "ca-line" : null);
              wr.appendChild(node("td", "ca-sign", n === 1 ? "+" : ""));
              var wtd = node("td");
              wtd.colSpan = q.width;
              wtd.appendChild(fieldRow(k, f, q.width, "ca-rrow ca-wkrow"));
              wr.appendChild(wtd);
              t2.appendChild(wr);
            });
          }
          var ar = node("tr", "ca-line");
          ar.appendChild(node("td", "ca-sign"));
          var cellTd = node("td");
          cellTd.colSpan = q.width;
          cellTd.appendChild(fieldRow(k, "r", q.width, "ca-rrow"));
          ar.appendChild(cellTd);
          t2.appendChild(ar);
          wrap.appendChild(t2);
        }
        if (done && results[k] && !results[k].right) {
          var fix = node("p", "ca-fix", "→ " + results[k].expected);
          fix.setAttribute("dir", "ltr");
          wrap.appendChild(fix);
        }
        if (done && results[k]) wrap.classList.add(results[k].right ? "ca-ok" : "ca-bad");
        return wrap;
      }

      function read(arr) { // digits as typed, units first -> the number text, or null when a gap is left inside
        var s = arr.slice().reverse().join(",").replace(/^(,)+|(,)+$/g, "");
        if (s === "" || /,,/.test(s)) return s === "" ? "" : null;
        return s.split(",").join("").replace(/^0+(?=\d)/, "");
      }
      function given(k) {
        var f = state[k].fields;
        return Object.keys(f).map(function (n) { var r = read(f[n]); return r === null ? "?" : r; });
      }
      function filled(k) {
        var f = state[k].fields;
        return Object.keys(f).every(function (n) { return read(f[n]) !== ""; });
      }

      function type(d) {
        if (done) return;
        var k = active.k, q = qs[k], s = state[k];
        if (active.f === "c" || active.f === "m") {
          arrOf(k, active.f)[active.p] = d === "0" ? "" : d;
          // back to the answer box of that column (a compensation mark above column p is for column p itself)
          active = { k: k, f: q.op === "div" ? "q" : "r", p: active.f === "c" && q.method !== "compensation" ? active.p : Math.max(0, Math.min(q.width - 1, active.f === "m" ? active.p - 1 : active.p)) };
        } else {
          var arr = arrOf(k, active.f);
          arr[active.p] = d;
          if (q.op === "div" && active.f === "q") { if (active.p > 0) active.p--; else if (s.fields.rem) active = { k: k, f: "rem", p: 0 }; }
          else if (active.f !== "rem" && active.p + 1 < arr.length) active.p++;
        }
        paint();
      }

      function erase() {
        if (done) return;
        var s = state[active.k];
        var arr = arrOf(active.k, active.f);
        if (arr[active.p] === "" && active.f !== "c" && active.f !== "m") {
          var back = qs[active.k].op === "div" ? active.p + 1 : active.p - 1;
          if (back >= 0 && back < arr.length) active.p = back;
        }
        arr[active.p] = "";
        paint();
      }

      function paint() {
        while (stage.firstChild) stage.removeChild(stage.firstChild);
        stage.appendChild(drawSum(cur));
        tabBtns.forEach(function (b, k) {
          b.classList.toggle("ca-cur", k === cur);
          b.setAttribute("aria-current", k === cur ? "true" : "false");
          b.classList.toggle("ca-has", !done && filled(k));
          if (done) { b.classList.toggle("ca-ok", results[k].right); b.classList.toggle("ca-bad", !results[k].right); }
        });
        var allIn = qs.every(function (_, k) { return filled(k); });
        if (many && !allIn) { check.textContent = SW.next; check.disabled = done || !filled(cur); }
        else { check.textContent = t("check"); check.disabled = done || !allIn; }
        stepLine.textContent = K.digits(SW.step.replace("{n}", cur + 1).replace("{m}", qs.length), ctx);
        stepLine.hidden = done;
        pad.hidden = done;
        check.hidden = done;
      }

      function finish() {
        if (done || check.disabled) return;
        done = true;
        var score = 0, blanks = [];
        qs.forEach(function (q, k) {
          var a = C.answers(q), want = Object.keys(a).map(function (n) { return a[n]; });
          var got = given(k), right = got.join(" ") === want.join(" ");
          if (right) score++;
          var exp = q.op === "div" ? want.join(" · " + tx.rem + " ") : want[0];
          results.push({ right: right, expected: exp });
          blanks.push({ given: got.join(" "), expected: [want.join(" ")], result: right ? "exact" : "wrong",
            sum: q.a + " " + C.SIGN[q.op] + " " + q.b });
        });
        box.classList.add("ca-done");
        // after the check, the first wrong sum is shown (the child sees the fix), else the one on screen
        var bad = results.map(function (r) { return r.right; }).indexOf(false);
        if (bad >= 0) cur = bad;
        paint();
        report({ correct: score === qs.length, score: score, max: qs.length, response: "produced", detail: { blanks: blanks } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
