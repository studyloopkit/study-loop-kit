/* copy_text — play.mount(el, variant, ctx, report) (contract §4). "Trace, copy, then alone."
 * Four help stages as buttons (the variant's stage, from the child's answers, is chosen; the child may pick another before finishing):
 *   0 trace   the text in grey with a drawing layer on it: the child writes over it with a finger
 *   1 copy    the text, and a ruled pad below to write on (or the notebook)
 *   2 hints   the first letter of each word with a gap, and the pad
 *   3 alone   no text, the pad; the text appears after "I've finished"
 * The trace stage shows one piece at a time (a line, or 8 words of a long one) with Previous / Next, so the drawing
 * layer never covers the whole page. "I've finished" shows the whole text and asks the child to hand the phone to
 * the adult, who presses and holds (C.HOLD_MS) to see Right / Not yet. One report {correct, score 1|0, max 1,
 * response: "produced", by: "parent_tap", support: "unknown" when any stage below 3 was open during the attempt (the
 * text or its letters were in sight, so it is not an alone answer), detail: {stage: the lowest stage shown, judged}}.
 * The text is set with textContent, exactly as written (Quran text: no digit change). Nothing global is touched.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.copy_text = SLK.components.copy_text || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("copy_text " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, win = doc.defaultView || root, K = SLK.kit, tx = C.text(ctx);
      var stage = C.stageOf(v), done = false, unlocked = false;
      // the most help the child saw during this attempt: a lower stage opened once means the answer is not alone
      var lowest = stage, piece = 0;
      var pieces = C.chunks(v).filter(function (c) { return c.trim(); });
      if (!pieces.length) pieces = [""];

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) { var b = node("button", cls, text); b.type = "button"; return b; }

      // the lesson's text, exactly as written (never through K.digits when it is Quran text); only: one piece of it
      function model(st, only) {
        var m = node("div", "cpy-model cpy-s" + st);
        m.setAttribute("dir", "auto");
        (only !== undefined ? [only] : C.lines(v)).forEach(function (line, i) {
          if (i) m.appendChild(doc.createElement("br"));
          var l = node("span", "cpy-l");
          if (st !== 2) l.textContent = C.plain(line, v, ctx);
          else C.words(line).forEach(function (w) {
            if (w.space !== undefined) { l.appendChild(doc.createTextNode(C.plain(w.space, v, ctx))); return; }
            var s = node("span", "cpy-w");
            s.appendChild(doc.createTextNode(C.plain(C.hintHead(w), v, ctx)));
            if (w.rest) {
              var g = node("span", "cpy-gap");
              g.style.width = Math.min(8, 0.45 * w.rest + 0.3).toFixed(2) + "em";
              s.appendChild(g);
            }
            l.appendChild(s);
          });
          m.appendChild(l);
        });
        return m;
      }

      // a drawing layer: finger or mouse, sized to its box when the first stroke starts
      function pad(cls) {
        var c = doc.createElement("canvas"), g = null, last = null;
        c.className = cls;
        c.setAttribute("aria-hidden", "true");
        function fit() {
          var r = c.getBoundingClientRect(), dpr = win.devicePixelRatio || 1;
          var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
          if (w && h && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; g = null; }
          if (!g && c.getContext) g = c.getContext("2d");
          if (g) { g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = 3.5 * dpr; g.strokeStyle = "#1f3a93"; }
          return dpr;
        }
        function at(e) {
          var r = c.getBoundingClientRect(), dpr = win.devicePixelRatio || 1;
          return { x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr };
        }
        c.addEventListener("pointerdown", function (e) {
          if (done) return;
          fit();
          if (!g) return;
          e.preventDefault();
          try { c.setPointerCapture(e.pointerId); } catch (x) { /* old browsers */ }
          last = at(e);
          g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(last.x + 0.1, last.y + 0.1); g.stroke();
        });
        c.addEventListener("pointermove", function (e) {
          if (!last || !g) return;
          e.preventDefault();
          var p = at(e);
          g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(p.x, p.y); g.stroke();
          last = p;
        });
        function up() { last = null; }
        c.addEventListener("pointerup", up);
        c.addEventListener("pointercancel", up);
        return { el: c, clear: function () { if (g) g.clearRect(0, 0, c.width, c.height); } };
      }

      var box = node("div", "c-copy_text cpy-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      if (v.prompt) box.appendChild(node("p", "cpy-q", v.prompt)).setAttribute("dir", "auto");
      if (v.title) box.appendChild(node("p", "cpy-title", v.title)).setAttribute("dir", "auto");

      var chips = node("div", "cpy-stages");
      chips.setAttribute("role", "group");
      var chipBtns = tx.stages.map(function (name, s) {
        var b = button("cpy-stage", name);
        b.addEventListener("click", function () {
          if (done || !judge.hidden || s === stage) return;
          stage = s;
          lowest = Math.min(lowest, s);
          draw();
        });
        chips.appendChild(b);
        return b;
      });
      box.appendChild(chips);
      var how = node("p", "cpy-how");
      box.appendChild(how);
      var area = node("div", "cpy-area");
      box.appendChild(area);

      var finished = button("cpy-done-btn", tx.finished);
      box.appendChild(finished);
      // the verdict is the adult's: the child hands the phone over, the adult presses and holds to see the two buttons
      var judge = node("div", "cpy-judge");
      judge.hidden = true;
      var give = node("p", "cpy-give", tx.give);
      judge.appendChild(give);
      var gate = button("cpy-hold", tx.hold);
      judge.appendChild(gate);
      var ask = node("p", "cpy-ask", tx.ask);
      ask.hidden = true;
      judge.appendChild(ask);
      var row = node("div", "cpy-row");
      row.hidden = true;
      var yes = button("cpy-yes", tx.right), no = button("cpy-no", tx.notyet);
      row.appendChild(yes);
      row.appendChild(no);
      judge.appendChild(row);
      box.appendChild(judge);

      var current = null;
      function draw() {
        chipBtns.forEach(function (b, s) {
          b.setAttribute("aria-pressed", s === stage ? "true" : "false");
          b.classList.toggle("cpy-on", s === stage);
        });
        how.textContent = K.digits(tx.play[stage], ctx);
        area.textContent = "";
        if (stage === 0) {
          // one piece at a time (a line, or 8 words of a long line): the drawing layer stays small, the page scrolls
          piece = Math.max(0, Math.min(pieces.length - 1, piece));
          var trace = node("div", "cpy-trace");
          trace.appendChild(model(0, pieces[piece]));
          current = pad("cpy-ink cpy-over");
          trace.appendChild(current.el);
          area.appendChild(trace);
          if (pieces.length > 1) {
            var nav = node("div", "cpy-nav");
            var prev = button("cpy-navb", (ctx.dir === "rtl" ? "→ " : "← ") + tx.prev);
            var next = button("cpy-navb", tx.next + (ctx.dir === "rtl" ? " ←" : " →"));
            var at = node("span", "cpy-at", (piece + 1) + " / " + pieces.length);
            at.setAttribute("dir", "ltr");
            prev.disabled = piece === 0;
            next.disabled = piece === pieces.length - 1;
            prev.addEventListener("click", function () { if (!done && piece > 0) { piece--; draw(); } });
            next.addEventListener("click", function () { if (!done && piece < pieces.length - 1) { piece++; draw(); } });
            nav.appendChild(prev);
            nav.appendChild(at);
            nav.appendChild(next);
            area.appendChild(nav);
          }
        } else {
          if (stage < 3) area.appendChild(model(stage));
          area.appendChild(node("p", "cpy-padh", tx.pad));
          var holder = node("div", "cpy-padbox");
          holder.style.height = Math.min(8, Math.max(3, C.lines(v).length + 1)) * 46 + "px";
          current = pad("cpy-ink");
          holder.appendChild(current.el);
          area.appendChild(holder);
        }
        var clear = button("cpy-clear", tx.clear);
        clear.addEventListener("click", function () { if (!done && current) current.clear(); });
        area.appendChild(clear);
      }

      finished.addEventListener("click", function () {
        if (done || !judge.hidden) return;
        // the whole text, to compare with what was written (stages 2 and 3 did not show it)
        if (stage >= 2) {
          var reveal = node("div", "cpy-reveal");
          reveal.appendChild(node("p", "cpy-padh", tx.text));
          reveal.appendChild(model(1));
          area.insertBefore(reveal, area.firstChild);
        }
        chipBtns.forEach(function (b) { b.disabled = true; });
        finished.hidden = true;
        judge.hidden = false;
        try { gate.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
      });

      var held = 0, holdTimer = null;
      function unlock() {
        if (unlocked || done) return;
        unlocked = true;
        held = 0;
        gate.hidden = true;
        give.hidden = true;
        ask.hidden = false;
        row.hidden = false;
      }
      function hold(on) {
        if (unlocked || done || judge.hidden) return;
        if (on) {
          held = Date.now();
          gate.classList.add("cpy-holding");
          if (win.setTimeout) holdTimer = win.setTimeout(function () { if (held) unlock(); }, C.HOLD_MS);
        } else {
          var long = held && Date.now() - held >= C.HOLD_MS;
          held = 0;
          gate.classList.remove("cpy-holding");
          if (holdTimer && win.clearTimeout) win.clearTimeout(holdTimer);
          holdTimer = null;
          if (long) unlock();
        }
      }
      gate.addEventListener("pointerdown", function (e) { if (e && e.preventDefault) e.preventDefault(); hold(true); });
      ["pointerup", "pointerleave", "pointercancel"].forEach(function (t) { gate.addEventListener(t, function () { hold(false); }); });
      gate.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && !held) hold(true); });
      gate.addEventListener("keyup", function (e) { if (e.key === "Enter" || e.key === " ") hold(false); });
      gate.addEventListener("contextmenu", function (e) { if (e && e.preventDefault) e.preventDefault(); });

      function mark(right) {
        if (done || judge.hidden || !unlocked) return;
        done = true;
        yes.disabled = true;
        no.disabled = true;
        (right ? yes : no).classList.add("cpy-picked");
        box.classList.add("cpy-done");
        var r = { correct: right, score: right ? 1 : 0, max: 1, response: "produced", by: "parent_tap",
          detail: { stage: lowest, judged: right ? "right" : "not_yet" } };
        if (lowest < 3) r.support = "unknown";
        report(r);
      }
      yes.addEventListener("click", function () { mark(true); });
      no.addEventListener("click", function () { mark(false); });

      draw();
      el.appendChild(box);
      return { destroy: function () { done = true; if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
