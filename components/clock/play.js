/* clock — play.mount(el, variant, ctx, report) (contract §4). One card per clock.
 * read: the dial with its hands and two number boxes "[ ] h [ ] min" (only the hour at the "hours" level); 3 and 15
 *       are both right for three o'clock (a 12-hour dial). Response "produced".
 * set:  the time is written; − and + buttons move the short hand an hour and the long hand by the level's step
 *       (the short hand follows the minutes, as on a real clock). Response "action".
 * "Check" (once every clock is answered or touched) reports once: {correct, score, max: clocks, response,
 * detail: {blanks: [{given, expected, result}]}}. Then ✓ or the right time on each card.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.clock = SLK.components.clock || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("clock " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var qs = v.qs || [], done = false, set = v.task === "set";
      var pos = qs.map(function (q) { return set ? { h: q.start.h, m: q.start.m, moved: false } : null; });
      var cards = [];

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text, label) {
        var b = node("button", cls, text);
        b.type = "button";
        if (label) b.setAttribute("aria-label", K.digits(label, ctx));
        return b;
      }
      function numInput(label) {
        var inp = doc.createElement("input");
        inp.type = "text";
        inp.className = "ck-in";
        inp.setAttribute("inputmode", "numeric");
        inp.setAttribute("autocomplete", "off");
        inp.setAttribute("dir", "ltr");
        inp.maxLength = 2;
        inp.setAttribute("aria-label", K.digits(label, ctx));
        inp.addEventListener("input", paint);
        return inp;
      }

      var box = node("div", "c-clock ck-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "ck-q", v.prompt || tx.prompt));
      box.appendChild(node("p", "ck-how", set ? tx.set : tx.read));
      var list = node("div", "ck-list");
      box.appendChild(list);

      qs.forEach(function (q, i) {
        var card = node("div", "ck-card"), c = { el: card };
        card.setAttribute("aria-label", K.digits(tx.clock.replace("{n}", i + 1), ctx));
        if (set) card.appendChild(node("p", "ck-time", C.timeText(q.h, q.m, ctx)));
        c.dial = node("div", "ck-dial");
        c.dial.setAttribute("dir", "ltr");
        card.appendChild(c.dial);
        if (set) {
          var ctl = node("div", "ck-ctl");
          ctl.setAttribute("dir", "ltr");
          ctl.appendChild(group(i, "h", tx.hourHand, "ck-hgrp"));
          if (v.step < 60) ctl.appendChild(group(i, "m", tx.minHand, "ck-mgrp"));
          card.appendChild(ctl);
        } else {
          var row = node("div", "ck-row");
          row.setAttribute("dir", ctx.dir || "rtl"); // the hour first: "3 سا 30 د" reads right to left
          c.h = numInput(tx.hours);
          row.appendChild(c.h);
          row.appendChild(node("span", "ck-unit", tx.h));
          if (v.step < 60) {
            c.m = numInput(tx.minutes);
            row.appendChild(c.m);
            row.appendChild(node("span", "ck-unit", tx.m));
          }
          card.appendChild(row);
        }
        cards.push(c);
        list.appendChild(card);
      });

      function group(i, which, label, cls) {
        var g = node("div", "ck-grp " + cls);
        g.setAttribute("role", "group");
        g.setAttribute("aria-label", label);
        var minus = button("ck-btn", "−", label + " — " + tx.back), plus = button("ck-btn", "+", label + " — " + tx.fwd);
        minus.addEventListener("click", function () { turn(i, which, -1); });
        plus.addEventListener("click", function () { turn(i, which, 1); });
        g.appendChild(minus);
        g.appendChild(node("span", "ck-glabel " + (which === "h" ? "ck-lh" : "ck-lm"), label));
        g.appendChild(plus);
        return g;
      }

      function turn(i, which, d) {
        if (done) return;
        var p = pos[i];
        if (which === "h") p.h = ((p.h - 1 + d + 12) % 12) + 1;
        else {
          var total = (p.h % 12) * 60 + p.m + d * v.step;
          total = (total + 720) % 720;
          p.h = Math.floor(total / 60) || 12;
          p.m = total % 60;
        }
        p.moved = true;
        paint();
      }

      function num(inp) { return inp ? SLK.digits.toWestern(inp.value || "").replace(/\s/g, "") : ""; }
      function answered(i) {
        if (set) return pos[i].moved;
        return num(cards[i].h) !== "" && (!cards[i].m || num(cards[i].m) !== "");
      }
      function given(i) {
        if (set) return { h: pos[i].h, m: pos[i].m };
        var h = parseInt(num(cards[i].h), 10), m = cards[i].m ? parseInt(num(cards[i].m), 10) : 0;
        return { h: isNaN(h) ? -1 : h, m: isNaN(m) ? -1 : m };
      }
      function right(i) {
        var g = given(i), q = qs[i];
        if (set) return C.same(g.h, g.m, q.h, q.m);
        return g.h >= 0 && g.h <= 24 && C.same(g.h, g.m, q.h, q.m);
      }

      function paint() {
        cards.forEach(function (c, i) {
          var q = qs[i], h = set ? pos[i].h : q.h, m = set ? pos[i].m : q.m;
          while (c.dial.firstChild) c.dial.removeChild(c.dial.firstChild);
          c.dial.appendChild(C.svgDom(C.face(h, m, ctx), doc));
        });
        check.disabled = done || !qs.every(function (_, i) { return answered(i); });
      }

      var check = button("ck-check", t("check"));
      check.addEventListener("click", finish);
      box.appendChild(check);

      function finish() {
        if (done || check.disabled) return;
        done = true;
        var score = 0, blanks = [];
        qs.forEach(function (q, i) {
          var ok = right(i), g = given(i), c = cards[i];
          if (ok) score++;
          c.el.classList.add(ok ? "ck-ok" : "ck-bad");
          Array.prototype.forEach.call(c.el.querySelectorAll("button, input"), function (b) { if (b.tagName === "INPUT") b.readOnly = true; else b.disabled = true; });
          if (!ok) c.el.appendChild(node("p", "ck-fix", (ctx.dir === "rtl" ? "← " : "→ ") + C.timeText(q.h, q.m, ctx)));
          blanks.push({ given: g.h + ":" + (g.m < 10 ? "0" : "") + g.m, expected: [q.h + ":" + (q.m < 10 ? "0" : "") + q.m], result: ok ? "exact" : "wrong" });
        });
        box.classList.add("ck-done");
        check.hidden = true;
        paint();
        report({ correct: score === qs.length, score: score, max: qs.length, response: set ? "action" : "produced", detail: { blanks: blanks } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
