/* place_value — play.mount(el, variant, ctx, report) (contract §4).
 * One number at a time (numbered tabs when there are several). The table's columns run left to right as digits are
 * written (… hundreds, tens, units), but the turn starts on the UNITS box and each digit moves it one place to the
 * left: units, then tens, then hundreds, as the book teaches. Keypad 0-9 and erase; a box can be tapped to change it.
 * In the table a 0 or an empty box both count for a place the number does not have (45 has no hundreds).
 * "Check" (once every number has an answer) reports once: {correct, score, max: numbers, response: "produced",
 * detail: {blanks: [{given, expected: [x], result}]}}; then ✓ / ✗ on each tab and the right digits under a wrong one.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.place_value = SLK.components.place_value || {};
  var STEP = {
    ar: { step: "العَدَدُ {n} مِنْ {m}", next: "العَدَدُ التّالي" },
    fr: { step: "Nombre {n} sur {m}", next: "Nombre suivant" },
    en: { step: "Number {n} of {m}", next: "Next number" }
  };

  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("place_value " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var qs = v.qs || [], P = v.places, cur = 0, done = false, results = [];
      var state = qs.map(function () { var a = []; for (var i = 0; i < P; i++) a.push(""); return a; }); // units first
      var active = 0; // place index of the box that takes the next digit

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) { var b = node("button", cls, text); b.type = "button"; return b; }

      var box = node("div", "c-place_value pv-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.tabIndex = -1;
      box.appendChild(node("p", "pv-prompt", v.prompt || tx.prompt));
      box.appendChild(node("p", "pv-how", tx.how));
      var tabs = node("div", "pv-tabs");
      tabs.setAttribute("dir", "ltr");
      var tabBtns = qs.map(function (q, k) {
        var b = button("pv-tab", String(k + 1));
        b.setAttribute("aria-label", K.digits(tx.q.replace("{n}", k + 1), ctx));
        b.addEventListener("click", function () { cur = k; active = 0; paint(); });
        tabs.appendChild(b);
        return b;
      });
      if (qs.length > 1) box.appendChild(tabs);
      // several numbers: say which one is on screen; the main button leads to the next one, then checks
      var SW = STEP[String(ctx.lang || "ar").slice(0, 2)] || STEP.en, many = qs.length > 1;
      var stepLine = node("p", "pv-step");
      if (many) box.appendChild(stepLine);
      var stage = node("div", "pv-stage");
      box.appendChild(stage);

      var pad = node("div", "pv-pad");
      pad.setAttribute("dir", "ltr");
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].forEach(function (d) {
        var b = button("pv-key", String(d));
        b.addEventListener("click", function () { type(String(d)); });
        pad.appendChild(b);
      });
      var del = button("pv-key pv-del", "⌫");
      del.setAttribute("aria-label", tx.erase);
      del.addEventListener("click", erase);
      pad.appendChild(del);
      box.appendChild(pad);
      var check = button("pv-check", t("check"));
      check.addEventListener("click", function () {
        var nxt = nextOpen();
        if (!done && nxt >= 0 && filled(cur)) { cur = nxt; active = 0; paint(); return; }
        finish();
      });
      box.appendChild(check);
      box.addEventListener("keydown", function (e) {
        if (done) return;
        var d = SLK.digits.toWestern(e.key || "");
        if (/^[0-9]$/.test(d)) { e.preventDefault(); type(d); }
        else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); erase(); }
        else return;
        try { box.focus({ preventScroll: true }); } catch (x) { /* old browsers */ }
      });

      function cell(k, p, label) {
        var val = state[k][p], b = button("pv-cell pv-c" + p, val);
        b.setAttribute("aria-label", K.digits(label, ctx) + (val ? " " + K.digits(val, ctx) : ""));
        if (!done && k === cur && p === active) b.classList.add("pv-on");
        if (done) b.disabled = true;
        b.addEventListener("click", function () { active = p; paint(); });
        return b;
      }

      function draw(k) {
        var q = qs[k], wrap = node("div", "pv-one");
        wrap.appendChild(node("p", "pv-ask", tx[q.task]));
        var i;
        if (q.task === "number") {
          var w = node("p", "pv-words", C.words(q, ctx));
          w.setAttribute("dir", ctx.dir || "rtl");
          wrap.appendChild(w);
          var row = node("div", "pv-boxes");
          row.setAttribute("dir", "ltr");
          // each box under the name of its place (the colour alone is not enough to know the place)
          for (i = P - 1; i >= 0; i--) {
            var col = node("span", "pv-bc");
            col.appendChild(node("span", "pv-bh pv-p" + i, tx.places[i]));
            col.appendChild(cell(k, i, tx.places[i]));
            row.appendChild(col);
          }
          wrap.appendChild(row);
        } else {
          var src = node("div", "pv-src");
          src.setAttribute("dir", "ltr");
          if (q.task === "blocks") src.appendChild(C.svgDom(C.blocks(q.x), doc));
          else src.appendChild(node("span", "pv-x", String(q.x)));
          wrap.appendChild(src);
          var tbl = node("table", "pv-table");
          tbl.setAttribute("dir", "ltr");
          var hr = node("tr"), br = node("tr");
          for (i = P - 1; i >= 0; i--) {
            hr.appendChild(node("th", "pv-p" + i, tx.places[i]));
            var td = node("td");
            td.appendChild(cell(k, i, tx.places[i]));
            br.appendChild(td);
          }
          tbl.appendChild(hr);
          tbl.appendChild(br);
          wrap.appendChild(tbl);
        }
        if (done) {
          wrap.classList.add(results[k] ? "pv-ok" : "pv-bad");
          if (!results[k]) {
            var fix = node("p", "pv-fix", (q.task === "number" ? "→ " : (ctx.dir === "rtl" ? "← " : "→ ")) + (q.task === "number" ? String(q.x) : C.words(q, ctx)));
            fix.setAttribute("dir", q.task === "number" ? "ltr" : ctx.dir || "rtl");
            wrap.appendChild(fix);
          }
        }
        return wrap;
      }

      function given(k) { // the digits as typed, read as a number text; "?" when a box inside is left empty
        var a = state[k].slice().reverse(), s = a.join(",").replace(/^,+|,+$/g, "");
        if (/,,/.test(s)) return "?";
        return s.split(",").join("");
      }
      function filled(k) { return state[k].some(function (d) { return d !== ""; }); }
      function nextOpen() { // the next number still empty, after the one on screen (then from the start)
        for (var i = 1; i < qs.length; i++) { var k = (cur + i) % qs.length; if (!filled(k)) return k; }
        return -1;
      }
      function right(k) {
        var q = qs[k], len = String(q.x).length;
        if (q.task === "number") return given(k).replace(/^0+(?=\d)/, "") === String(q.x);
        return state[k].every(function (d, i) { return i < len ? d === String(q.digits[i]) : d === "" || d === "0"; });
      }

      function type(d) {
        if (done) return;
        state[cur][active] = d;
        if (active + 1 < P) active++;
        paint();
      }
      function erase() {
        if (done) return;
        if (state[cur][active] === "" && active > 0) active--;
        state[cur][active] = "";
        paint();
      }

      function paint() {
        while (stage.firstChild) stage.removeChild(stage.firstChild);
        stage.appendChild(draw(cur));
        tabBtns.forEach(function (b, k) {
          b.classList.toggle("pv-cur", k === cur);
          b.setAttribute("aria-current", k === cur ? "true" : "false");
          b.classList.toggle("pv-has", !done && filled(k));
          if (done) { b.classList.toggle("pv-tok", results[k]); b.classList.toggle("pv-tbad", !results[k]); }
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
          var ok = right(k);
          results.push(ok);
          if (ok) score++;
          blanks.push({ given: given(k), expected: [String(q.x)], result: ok ? "exact" : "wrong" });
        });
        var bad = results.indexOf(false);
        if (bad >= 0) cur = bad;
        box.classList.add("pv-done");
        paint();
        report({ correct: score === qs.length, score: score, max: qs.length, response: "produced", detail: { blanks: blanks } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
