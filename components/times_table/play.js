/* times_table — play.mount(el, variant, ctx, report) (contract §4).
 * sprint: one row per fact, "3 × 4 = [ ]" left to right, a number box with the phone's number keys; Enter goes to
 *         the next box. grid: the table with the asked boxes to fill. No time limit, ever: with timer: true a
 *         stopwatch counts up (detail.seconds), nothing else changes.
 * "Check" (once every box has a number) reports once: {correct, score, max: boxes, response: "produced",
 * detail: {blanks: [{given, expected: [answer], result}], seconds?}}; then each box shows ✓ or the right number.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.times_table = SLK.components.times_table || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("times_table " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var qs = v.qs || [], done = false, inputs = [], started = Date.now(), timer = null, clock = null;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function input(i, label) {
        var inp = doc.createElement("input");
        inp.type = "text";
        inp.className = "tt-in";
        inp.setAttribute("inputmode", "numeric");
        inp.setAttribute("autocomplete", "off");
        inp.setAttribute("dir", "ltr");
        inp.setAttribute("aria-label", K.digits(label, ctx));
        inp.maxLength = 3;
        inp.addEventListener("input", paint);
        inp.addEventListener("keydown", function (e) {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (inputs[i + 1]) inputs[i + 1].focus(); else if (!check.disabled) finish();
        });
        inputs[i] = inp;
        return inp;
      }
      function label(q) { return tx.fact.replace("{a}", q.a).replace("{b}", q.hide === "b" ? "…" : q.b); }

      var box = node("div", "c-times_table tt-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "tt-q", v.prompt || tx[v.task]));
      box.appendChild(node("p", "tt-how", tx.how));
      if (v.timer === true) {
        clock = node("p", "tt-clock", "⏱ 0:00");
        clock.setAttribute("dir", "ltr");
        box.appendChild(clock);
        timer = setInterval(tick, 1000);
      }
      var zone = node("div", "tt-zone");
      zone.setAttribute("dir", "ltr");
      box.appendChild(zone);

      if (v.task === "grid") {
        var tbl = node("table", "tt-grid"), head = node("tr"), holes = Object.create(null);
        qs.forEach(function (q, i) { holes[q.a + "x" + q.b] = i; });
        head.appendChild(node("th", null, "×"));
        v.cols.forEach(function (a) { head.appendChild(node("th", null, String(a))); });
        tbl.appendChild(head);
        for (var b = 1; b <= v.upto; b++) {
          var tr = node("tr");
          tr.appendChild(node("th", null, String(b)));
          v.cols.forEach(function (a) {
            var i = holes[a + "x" + b];
            if (i === undefined) { tr.appendChild(node("td", null, String(a * b))); return; }
            var td = node("td", "tt-hole");
            td.appendChild(input(i, tx.fact.replace("{a}", a).replace("{b}", b)));
            tr.appendChild(td);
          });
          tbl.appendChild(tr);
        }
        zone.appendChild(tbl);
      } else {
        var list = node("div", "tt-facts");
        qs.forEach(function (q, i) {
          var row = node("div", "tt-fact");
          row.appendChild(node("span", "tt-n", String(q.a)));
          row.appendChild(node("span", "tt-op", "×"));
          if (q.hide === "b") row.appendChild(input(i, label(q))); else row.appendChild(node("span", "tt-n", String(q.b)));
          row.appendChild(node("span", "tt-op", "="));
          if (q.hide === "b") row.appendChild(node("span", "tt-n", String(q.p))); else row.appendChild(input(i, label(q)));
          list.appendChild(row);
        });
        zone.appendChild(list);
      }

      var check = node("button", "tt-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function secs() { return Math.round((Date.now() - started) / 1000); }
      function tick() {
        if (!clock) return;
        var s = secs();
        clock.textContent = K.digits("⏱ " + Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60), ctx);
      }
      function val(i) { return SLK.digits.toWestern(inputs[i].value || "").replace(/\s/g, ""); }
      function paint() { check.disabled = done || inputs.some(function (inp, i) { return val(i) === ""; }); }

      function finish() {
        if (done || check.disabled) return;
        done = true;
        if (timer) { clearInterval(timer); timer = null; tick(); }
        var score = 0, blanks = [];
        qs.forEach(function (q, i) {
          var want = String(C.answer(q)), got = val(i).replace(/^0+(?=\d)/, ""), ok = got === want;
          if (ok) score++;
          var inp = inputs[i];
          inp.readOnly = true;
          inp.classList.add(ok ? "tt-ok" : "tt-bad");
          if (!ok) {
            var fix = node("span", "tt-fix", want);
            inp.parentNode.insertBefore(fix, inp.nextSibling);
          }
          blanks.push({ given: got, expected: [want], result: ok ? "exact" : "wrong" });
        });
        box.classList.add("tt-done");
        check.hidden = true;
        paint();
        var detail = { blanks: blanks };
        if (v.timer === true) detail.seconds = secs();
        report({ correct: score === qs.length, score: score, max: qs.length, response: "produced", detail: detail });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (timer) clearInterval(timer); if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
