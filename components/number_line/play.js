/* number_line — play.mount(el, variant, ctx, report) (contract §4). The line runs left to right (smallest on the
 * left) on every page.
 * read:    numbered arrows on the line; one number box per arrow (the phone's number keys). Response "produced".
 * place:   number cards above the line; the child taps a card, then the line: the card goes to the nearest tick
 *          (two buttons move the chosen card one tick left or right, for small fingers; it stays chosen until
 *          another card is tapped). Response "action".
 * compare: "a [<] [=] [>] b" rows, one sign chosen per row. Response "selected".
 * add/sub: cards "340 + 30"; the child puts each card where the jump lands (as in place). Response "action".
 * "Check" (once everything is answered) reports once: {correct, score, max, response, detail: {blanks: [...]}}.
 * Numbers are made by sample.js; text is set with textContent; the drawing is built with createElementNS.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.number_line = SLK.components.number_line || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("number_line " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var qs = v.qs || [], done = false, jump = v.task === "add" || v.task === "sub";
      var ans = qs.map(function () { return null; }); // read: text; place: tick index; compare: sign
      var sel = 0;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) { var b = node("button", cls, text); b.type = "button"; return b; }

      var box = node("div", "c-number_line nl-play nl-" + v.task);
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "nl-q", v.prompt || tx.prompt));
      if (jump) box.appendChild(node("p", "nl-q2", tx[v.task]));
      box.appendChild(node("p", "nl-how", v.task === "place" || jump ? tx.how : tx[v.task]));
      var zone = node("div", "nl-zone");
      box.appendChild(zone);
      var check = button("nl-check", t("check"));
      check.addEventListener("click", finish);

      var inputs = [], chips = [], signBtns = [], lineHost = null, nudge = null;

      if (v.task === "read") {
        lineHost = node("div", "nl-line");
        lineHost.setAttribute("dir", "ltr");
        zone.appendChild(lineHost);
        var list = node("div", "nl-inputs");
        qs.forEach(function (q, i) {
          var lab = node("label", "nl-field");
          lab.appendChild(node("b", null, String(i + 1)));
          lab.appendChild(node("span", null, "="));
          var inp = doc.createElement("input");
          inp.type = "text";
          inp.className = "nl-in";
          inp.setAttribute("inputmode", "numeric");
          inp.setAttribute("autocomplete", "off");
          inp.setAttribute("dir", "ltr");
          inp.setAttribute("aria-label", K.digits(tx.arrow.replace("{n}", i + 1), ctx));
          inp.addEventListener("input", function () { ans[i] = inp.value; paint(); });
          inp.addEventListener("keydown", function (e) {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (inputs[i + 1]) inputs[i + 1].focus(); else if (!check.disabled) finish();
          });
          lab.appendChild(inp);
          inputs.push(inp);
          list.appendChild(lab);
        });
        zone.appendChild(list);
      } else if (v.task === "place" || jump) {
        var tray = node("div", "nl-chips");
        tray.setAttribute("dir", "ltr");
        qs.forEach(function (q, i) {
          var c = button("nl-chip", jump ? q.from + " " + q.op + " " + q.d : String(q.x));
          c.addEventListener("click", function () { if (!done) { sel = i; paint(); } });
          chips.push(c);
          tray.appendChild(c);
        });
        zone.appendChild(tray);
        lineHost = node("div", "nl-line nl-tap");
        lineHost.setAttribute("dir", "ltr");
        lineHost.addEventListener("click", function (e) {
          if (done || sel < 0) return;
          var svg = lineHost.querySelector("svg");
          if (!svg) return;
          var r = svg.getBoundingClientRect();
          if (!r.width) return;
          var xv = (e.clientX - r.left) / r.width * 606; // the drawing is 606 units wide
          var k = Math.round((xv - 30) / (540 / v.m));
          put(Math.max(0, Math.min(v.m, k)));
        });
        zone.appendChild(lineHost);
        nudge = node("div", "nl-nudge");
        nudge.setAttribute("dir", "ltr");
        var lb = button("nl-arrow", "◀"), rb = button("nl-arrow", "▶");
        lb.setAttribute("aria-label", tx.left);
        rb.setAttribute("aria-label", tx.right);
        lb.addEventListener("click", function () { move(-1); });
        rb.addEventListener("click", function () { move(1); });
        nudge.appendChild(lb);
        nudge.appendChild(rb);
        zone.appendChild(nudge);
      } else {
        var rows = node("div", "nl-rows");
        qs.forEach(function (q, i) {
          var row = node("div", "nl-row");
          row.setAttribute("dir", "ltr");
          row.appendChild(node("span", "nl-num", String(q.a)));
          var grp = node("span", "nl-signs");
          grp.setAttribute("role", "group");
          var bs = ["<", "=", ">"].map(function (s) {
            var b = button("nl-signbtn", s);
            b.setAttribute("aria-label", K.digits(q.a + " " + (s === "<" ? tx.less : s === ">" ? tx.more : tx.same) + " " + q.b, ctx));
            b.setAttribute("aria-pressed", "false");
            b.addEventListener("click", function () { if (!done) { ans[i] = s; paint(); } });
            grp.appendChild(b);
            return b;
          });
          signBtns.push(bs);
          row.appendChild(grp);
          row.appendChild(node("span", "nl-num", String(q.b)));
          rows.appendChild(row);
        });
        zone.appendChild(rows);
      }
      box.appendChild(check);

      function put(k) {
        ans.forEach(function (a, j) { if (a === k && j !== sel) ans[j] = null; }); // one card per tick
        ans[sel] = k; // the card stays chosen, so the arrows can move it a tick; the child taps the next card
        paint();
      }
      function move(d) {
        if (done || sel < 0 || ans[sel] === null) return;
        var k = Math.max(0, Math.min(v.m, ans[sel] + d));
        ans.forEach(function (a, j) { if (a === k && j !== sel) ans[j] = null; });
        ans[sel] = k;
        paint();
      }

      function right(i) {
        var q = qs[i], a = ans[i];
        if (v.task === "read") return a !== null && SLK.digits.toWestern(String(a)).replace(/[\s.,٬ ]/g, "") === String(q.x);
        if (v.task === "place" || jump) return a === q.k;
        return a === q.sign;
      }

      function drawLine() {
        if (!lineHost) return;
        var marks;
        if (v.task === "read") marks = qs.map(function (q, i) { return { k: q.k, text: String(i + 1), cls: done ? (right(i) ? "nl-ok" : "nl-bad") : "" }; });
        else {
          marks = [];
          qs.forEach(function (q, i) {
            if (ans[i] !== null) marks.push({ k: ans[i], text: done && !right(i) ? "" : jump ? String(v.min + ans[i] * v.step) : String(q.x), cls: (done ? (right(i) ? "nl-ok" : "nl-bad") : i === sel ? "nl-sel" : "") });
            if (done && !right(i)) marks.push({ k: q.k, text: String(q.x), cls: "nl-fix" });
          });
        }
        while (lineHost.firstChild) lineHost.removeChild(lineHost.firstChild);
        lineHost.appendChild(C.svgDom(C.line(v, marks, ctx), doc));
      }

      function paint() {
        drawLine();
        chips.forEach(function (c, i) {
          c.classList.toggle("nl-sel", !done && i === sel);
          c.classList.toggle("nl-placed", ans[i] !== null);
          c.setAttribute("aria-pressed", !done && i === sel ? "true" : "false");
          if (done) { c.disabled = true; c.classList.add(right(i) ? "nl-ok" : "nl-bad"); }
        });
        signBtns.forEach(function (bs, i) {
          bs.forEach(function (b) {
            var on = ans[i] === b.textContent || ans[i] === SLK.digits.toWestern(b.textContent);
            b.classList.toggle("nl-on", on);
            b.setAttribute("aria-pressed", on ? "true" : "false");
            if (done) {
              b.disabled = true;
              if (on) b.classList.add(right(i) ? "nl-ok" : "nl-bad");
              if (b.textContent === qs[i].sign && !right(i)) b.classList.add("nl-fix");
            }
          });
        });
        if (nudge) nudge.hidden = done || sel < 0 || ans[sel] === null;
        check.disabled = done || ans.some(function (a) { return a === null || a === ""; });
        check.hidden = done;
      }

      function finish() {
        if (done || check.disabled) return;
        done = true;
        var score = 0, blanks = [];
        qs.forEach(function (q, i) {
          var ok = right(i);
          if (ok) score++;
          var given = v.task === "place" || jump ? String(v.min + ans[i] * v.step) : v.task === "compare" ? q.a + " " + ans[i] + " " + q.b : String(ans[i]);
          var exp = v.task === "compare" ? q.a + " " + q.sign + " " + q.b : String(q.x);
          blanks.push({ given: given, expected: [exp], result: ok ? "exact" : "wrong" });
        });
        inputs.forEach(function (inp, i) {
          inp.readOnly = true;
          inp.classList.add(right(i) ? "nl-ok" : "nl-bad");
          if (!right(i)) inp.parentNode.appendChild(node("span", "nl-fixtext", (ctx.dir === "rtl" ? "← " : "→ ") + qs[i].x));
        });
        box.classList.add("nl-done");
        paint();
        report({ correct: score === qs.length, score: score, max: qs.length, response: C.RESPONSE[v.task], detail: { blanks: blanks } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
