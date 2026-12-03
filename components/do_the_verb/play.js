/* do_the_verb — play.mount(el, variant, ctx, report) (contract §4).
 * The instruction as on the school sheet, then:
 *   circle / underline / cross out: each word (or sentence) is a button; a tap marks it with the verb's own mark (a
 *     ring, a line under, a line through), a second tap takes the mark off. Score = right marks − wrong marks (≥ 0),
 *     max = the words to mark.
 *   connect: two columns; tap one text, then its partner (either column first); both show the same number. Several
 *     texts may go to one partner (a word to its group). Tapping a linked first-column text undoes its link.
 *   number: tap the texts in order; each gets the next free number; tapping a numbered one rubs its number out.
 * "Check" reports once: {correct, score, max, response (the variant's: "action", or "selected" for one word to pick),
 * detail}. Then the right answer shows, and a small line shows what the verb means with its mark on a sample word, so
 * the child sees the instruction once more. Lesson text is set with textContent only.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.do_the_verb = SLK.components.do_the_verb || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("do_the_verb " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var done = false;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) {
        var b = node("button", cls, text);
        b.type = "button";
        if (text !== undefined) b.setAttribute("dir", "auto");
        return b;
      }

      var box = node("div", "c-verb dv-play dv-" + v.action);
      box.setAttribute("dir", ctx.dir || "rtl");
      var p = C.prompt(v, ctx), q = node("p", "dv-q");
      q.setAttribute("dir", "auto");
      String(p.text).split("{g}").forEach(function (x, i) {
        if (i > 0 && p.group) q.appendChild(node("b", null, "«" + p.group + "»"));
        if (x) q.appendChild(node("span", null, x));
      });
      box.appendChild(q);
      if (v.sheet) {
        // the teacher's form of the verb, beside the app's: «صِلْ بِسَهْمٍ» = أَرْبِطُ
        var sh = node("p", "dv-sheet", tx.sheet + " ");
        var sb = node("b", null, "«" + v.sheet + "»");
        sb.setAttribute("dir", "auto");
        sh.appendChild(sb);
        sh.appendChild(node("span", null, " = " + tx.verb[v.action]));
        box.appendChild(sh);
      }
      if (v.question) box.appendChild(node("p", "dv-ctx", v.question)).setAttribute("dir", "auto");
      var how = node("p", "dv-how", v.mode === "join" ? tx.tapJoin : v.mode === "order" ? tx.tapOrder : tx.tapPick);
      box.appendChild(how);

      var check = button("dv-check");
      check.textContent = t("check");
      var state = v.mode === "pick" ? pick() : v.mode === "join" ? join() : order();
      check.addEventListener("click", function () { if (!done && !check.disabled) state.finish(); });
      box.appendChild(check);

      // ---------------------------------------------------------- circle / underline / cross out
      function pick() {
        var holder = node(v.list === false ? "p" : "div", v.list === false ? "dv-sent" : v.lines ? "dv-lines" : "dv-words");
        // a sentence of word buttons: dir="auto" would skip the buttons (they have their own dir) and fall back to
        // left to right, so an Arabic sentence would read backwards; its own direction is set instead
        holder.setAttribute("dir", v.list === false ? C.dirOf(v.text, ctx) : "auto");
        box.appendChild(holder);
        var outRow = null;
        if (v.action === "extract") {
          // what the child picked out, in the order tapped, as on the sheet's lines
          box.appendChild(node("p", "dv-outh", tx.out));
          outRow = node("div", "dv-outp");
          outRow.setAttribute("dir", "auto");
          box.appendChild(outRow);
        }
        var order = [];
        var toks = [];
        v.tokens.forEach(function (x) {
          if (x.gap !== undefined) { holder.appendChild(node("span", null, x.gap)); return; }
          var b = button("dv-w", x.t);
          b.setAttribute("aria-pressed", "false");
          var tk = { x: x, b: b, on: false };
          b.addEventListener("click", function () {
            if (done) return;
            tk.on = !tk.on;
            if (tk.on) order.push(tk); else order.splice(order.indexOf(tk), 1);
            paint();
          });
          holder.appendChild(b);
          toks.push(tk);
        });
        function paint() {
          toks.forEach(function (tk) {
            tk.b.classList.toggle("dv-m", tk.on);
            tk.b.classList.toggle("dv-m-" + v.action, tk.on);
            tk.b.setAttribute("aria-pressed", tk.on ? "true" : "false");
          });
          check.disabled = done || !toks.some(function (tk) { return tk.on; });
          if (outRow) {
            outRow.textContent = "";
            order.forEach(function (tk) { outRow.appendChild(node("span", "dv-outw", tk.x.t)).setAttribute("dir", "auto"); });
          }
        }
        paint();
        return {
          finish: function () {
            done = true;
            var hits = 0, extra = 0, max = 0;
            toks.forEach(function (tk) {
              if (tk.x.target) max++;
              if (tk.on && tk.x.target) hits++;
              if (tk.on && !tk.x.target) extra++;
              tk.b.disabled = true;
              if (tk.on) tk.b.classList.add(tk.x.target ? "dv-ok" : "dv-bad");
              else if (tk.x.target) {
                // the one the child left: shown with the mark, dashed
                tk.b.classList.add("dv-m", "dv-m-" + v.action, "dv-miss");
                tk.b.setAttribute("aria-label", K.digits(tk.x.t, ctx) + " (" + tx.missed + ")");
              }
            });
            var score = Math.max(0, hits - extra);
            end(score, max, {
              marked: toks.filter(function (tk) { return tk.on; }).map(function (tk) { return tk.x.t; }),
              expected: toks.filter(function (tk) { return tk.x.target; }).map(function (tk) { return tk.x.t; })
            });
          }
        };
      }

      // ---------------------------------------------------------- connect
      function join() {
        // short partners (true / false, group names) next to longer texts: the first column gets more room
        var short = v.right.every(function (r, j) { return Array.from(C.right(v, j, ctx)).length <= 14; }) &&
          v.left.some(function (l) { return Array.from(l).length > 18; });
        var grid = node("div", "dv-cols" + (short ? " dv-cols-short" : ""));
        box.appendChild(grid);
        var colA = node("div", "dv-col"), colB = node("div", "dv-col dv-colb");
        colA.setAttribute("role", "group");
        colB.setAttribute("role", "group");
        grid.appendChild(colA);
        grid.appendChild(colB);
        var link = v.left.map(function () { return -1; }), sel = null;
        function item(col, text, side, i) {
          var b = button("dv-item");
          b.setAttribute("aria-pressed", "false");
          var badge = node("span", "dv-badge");
          badge.setAttribute("aria-hidden", "true");
          var label = node("span", "dv-text", text);
          label.setAttribute("dir", "auto");
          b.appendChild(badge);
          b.appendChild(label);
          b.addEventListener("click", function () { tap(side, i); });
          col.appendChild(b);
          return { b: b, badge: badge };
        }
        var A = v.left.map(function (s, i) { return item(colA, s, "a", i); });
        var B = v.right.map(function (s, j) { return item(colB, C.right(v, j, ctx), "b", j); });
        function tap(side, i) {
          if (done) return;
          if (side === "a") {
            if (sel && sel.side === "b") { link[i] = sel.i; sel = null; }
            else if (link[i] >= 0) { link[i] = -1; sel = { side: "a", i: i }; }
            else sel = sel && sel.side === "a" && sel.i === i ? null : { side: "a", i: i };
          } else if (sel && sel.side === "a") { link[sel.i] = i; sel = null; }
          else sel = sel && sel.side === "b" && sel.i === i ? null : { side: "b", i: i };
          paint();
        }
        function color(b, k) {
          for (var c = 0; c < 8; c++) b.classList.remove("dv-c" + c);
          if (k >= 0) b.classList.add("dv-c" + (k % 8));
        }
        function paint() {
          A.forEach(function (a, i) {
            var on = !!(sel && sel.side === "a" && sel.i === i);
            a.badge.textContent = link[i] >= 0 ? K.digits(String(i + 1), ctx) : "";
            a.b.classList.toggle("dv-sel", on);
            a.b.setAttribute("aria-pressed", on ? "true" : "false");
            color(a.b, link[i] >= 0 ? i : -1);
          });
          B.forEach(function (x, j) {
            var on = !!(sel && sel.side === "b" && sel.i === j), mine = [];
            link.forEach(function (to, i) { if (to === j) mine.push(K.digits(String(i + 1), ctx)); });
            x.badge.textContent = mine.join(ctx.dir === "rtl" ? "، " : ", ");
            x.b.classList.toggle("dv-sel", on);
            x.b.setAttribute("aria-pressed", on ? "true" : "false");
            color(x.b, mine.length === 1 ? link.indexOf(j) : -1);
            x.b.classList.toggle("dv-many", mine.length > 1);
          });
          check.disabled = done || link.indexOf(-1) >= 0;
        }
        paint();
        return {
          finish: function () {
            done = true;
            sel = null;
            var score = 0, links = [];
            A.forEach(function (a, i) {
              var ok = link[i] === v.partner[i];
              if (ok) score++;
              links.push({ first: v.left[i], second: C.right(v, link[i], ctx), right: ok });
              a.b.disabled = true;
              a.b.classList.add(ok ? "dv-ok" : "dv-bad");
              if (!ok) {
                var fix = node("span", "dv-fix", C.right(v, v.partner[i], ctx));
                fix.setAttribute("dir", "auto");
                a.b.appendChild(fix);
              }
            });
            B.forEach(function (x) { x.b.disabled = true; });
            paint();
            end(score, v.left.length, { links: links });
          }
        };
      }

      // ---------------------------------------------------------- number
      function order() {
        var list = node("div", "dv-steps");
        box.appendChild(list);
        var num = v.steps.map(function () { return 0; });
        var S = v.steps.map(function (s, i) {
          var b = button("dv-step");
          var nb = node("span", "dv-box");
          nb.setAttribute("aria-hidden", "true");
          var label = node("span", "dv-text", s.t);
          label.setAttribute("dir", "auto");
          b.appendChild(nb);
          b.appendChild(label);
          b.addEventListener("click", function () {
            if (done) return;
            if (num[i]) num[i] = 0;
            else { var k = 1; while (num.indexOf(k) >= 0) k++; num[i] = k; }
            paint();
          });
          list.appendChild(b);
          return { b: b, nb: nb };
        });
        function paint() {
          S.forEach(function (x, i) {
            x.nb.textContent = num[i] ? K.digits(String(num[i]), ctx) : "";
            x.b.classList.toggle("dv-numbered", !!num[i]);
            x.b.setAttribute("aria-label", K.digits(v.steps[i].t, ctx) + (num[i] ? " (" + K.digits(String(num[i]), ctx) + ")" : ""));
          });
          check.disabled = done || num.indexOf(0) >= 0;
        }
        paint();
        return {
          finish: function () {
            done = true;
            var score = 0;
            S.forEach(function (x, i) {
              var ok = num[i] === v.steps[i].n;
              if (ok) score++;
              x.b.disabled = true;
              x.b.classList.add(ok ? "dv-ok" : "dv-bad");
              if (!ok) x.b.appendChild(node("span", "dv-fix", String(v.steps[i].n)));
            });
            paint();
            end(score, v.steps.length, { given: num.slice(), expected: v.steps.map(function (s) { return s.n; }) });
          }
        };
      }

      // ---------------------------------------------------------- after "Check": what the verb means
      function end(score, max, detail) {
        box.classList.add("dv-done");
        check.hidden = true;
        how.hidden = true;
        var m = node("p", "dv-meaning");
        m.appendChild(node("span", "dv-meaning-h", tx.meaning));
        m.appendChild(node("b", null, tx.verb[v.action]));
        var demo = node("span", "dv-demo");
        if (v.mode === "pick") demo.appendChild(node("span", "dv-w dv-m dv-m-" + v.action, tx.sample));
        else if (v.mode === "join") { demo.appendChild(node("span", "dv-dotx")); demo.appendChild(node("span", "dv-line")); demo.appendChild(node("span", "dv-dotx")); }
        else ["1", "2", "3"].forEach(function (d) { demo.appendChild(node("span", "dv-box", d)); });
        demo.setAttribute("aria-hidden", "true");
        m.appendChild(demo);
        box.appendChild(m);
        detail.verb = v.action;
        report({ correct: score === max, score: score, max: max, response: v.response || "action", detail: detail });
      }

      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
