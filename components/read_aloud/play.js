/* read_aloud — play.mount(el, variant, ctx, report) (contract §4). For the adult beside the child; no microphone.
 * The text is shown word by word (each word a 44 px button). "Start" runs a clock; while the child reads, the adult
 * taps each word read wrong (tap again to undo). "Stop" stops the clock and shows the time, the words read, the
 * mistakes and the right words per minute (and the goal when there is one). A run stopped under 10 s is not counted.
 * If the child did not reach the end, the adult picks "Last word read" and taps that word; the words after it are not
 * counted. Saving is a press and hold (C.HOLD_MS), the adult's gesture; it reports once: {correct, score: words read
 * right, max: words read, response: "produced", by: "parent_tap", support: "oral_only", detail: {seconds, words, read,
 * wrong, wcpm, goal, misread: [words]}}. correct = 95 % of the words read right and the goal reached (no goal: the
 * whole text read). The shell hides its Listen button ("listen": false in component.json).
 * With oral questions (optional `questions`), saving opens them one at a time for the adult (the question, its expected
 * answer, Right / Not yet); the one report then counts the reading 1 and each question 1 (max 1 + questions), the
 * reading's numbers kept in detail (detail.reading, detail.questions).
 * Lesson text is only ever set with textContent. The clock is cleared by destroy(). Nothing global is touched.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.read_aloud = SLK.components.read_aloud || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("read_aloud " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, win = doc.defaultView || root, K = SLK.kit, tx = C.text(ctx);
      var total = v.words, wrong = Object.create(null), end = total - 1, mode = "wrong";
      var phase = "ready", t0 = 0, secs = 0, timer = null;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) { var b = node("button", cls, text); b.type = "button"; return b; }

      var box = node("div", "c-read_aloud rda-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "rda-q", v.prompt || tx.prompt)).setAttribute("dir", "auto");
      if (v.title) box.appendChild(node("p", "rda-title", v.title)).setAttribute("dir", "auto");

      var textBox = node("div", "rda-text");
      textBox.setAttribute("dir", "auto");
      var wordBtns = [];
      C.paragraphs(v).forEach(function (para) {
        var p = node("p", "rda-para");
        para.forEach(function (w) {
          if (w.space !== undefined) { p.appendChild(doc.createTextNode(" ")); return; }
          if (w.n < 0) { p.appendChild(node("span", "rda-mark", w.word)); return; }
          var b = button("rda-word", w.word);
          b.setAttribute("aria-pressed", "false");
          b.addEventListener("click", function () { tap(w.n); });
          wordBtns[w.n] = b;
          p.appendChild(b);
        });
        textBox.appendChild(p);
      });
      box.appendChild(textBox);

      var adult = node("div", "rda-adult");
      adult.appendChild(node("p", "rda-help", tx.adult));
      var bar = node("div", "rda-bar");
      var clock = node("span", "rda-clock", C.clock(0, ctx));
      clock.setAttribute("aria-live", "off");
      var go = button("rda-go", tx.start);
      bar.appendChild(clock);
      bar.appendChild(go);
      adult.appendChild(bar);

      var modes = node("div", "rda-modes");
      modes.setAttribute("role", "group");
      var mWrong = button("rda-mode", tx.modeWrong), mEnd = button("rda-mode", tx.modeEnd);
      mWrong.addEventListener("click", function () { mode = "wrong"; paint(); });
      mEnd.addEventListener("click", function () { mode = "end"; paint(); });
      modes.appendChild(mWrong);
      modes.appendChild(mEnd);
      adult.appendChild(modes);
      var endHelp = node("p", "rda-help rda-endhelp", tx.endHelp);
      adult.appendChild(endHelp);

      var sum = node("dl", "rda-sum");
      sum.setAttribute("aria-live", "polite");
      adult.appendChild(sum);
      var shortNote = node("p", "rda-help rda-short", tx.short.replace("{n}", String(C.MIN_SECONDS)));
      shortNote.hidden = true;
      adult.appendChild(shortNote);
      var kind = node("p", "rda-kind");
      kind.hidden = true;
      adult.appendChild(kind);
      // saving is the adult's: a press and hold, so a quick tap of the child's finger never saves a result
      var save = button("rda-save", tx.save);
      adult.appendChild(save);
      box.appendChild(adult);

      function nudge() {
        go.classList.remove("rda-nudge");
        void go.offsetWidth;
        go.classList.add("rda-nudge");
      }

      function tap(n) {
        if (phase === "done") return;
        if (phase === "ready") { nudge(); return; }
        if (mode === "end") { end = n; mode = "wrong"; }
        else if (n <= end) { if (wrong[n]) delete wrong[n]; else wrong[n] = true; }
        paint();
      }

      function elapsed() { return phase === "run" ? (Date.now() - t0) / 1000 : secs; }

      go.addEventListener("click", function () {
        if (phase === "ready") {
          phase = "run";
          t0 = Date.now();
          timer = win.setInterval(function () { clock.textContent = C.clock(elapsed(), ctx); }, 250);
        } else if (phase === "run") {
          secs = (Date.now() - t0) / 1000;
          if (timer) { win.clearInterval(timer); timer = null; }
          // too short to be a reading (a double tap, a slip): not counted, back to Start
          if (secs < C.MIN_SECONDS) { phase = "ready"; secs = 0; wrong = Object.create(null); end = total - 1; shortNote.hidden = false; }
          else { phase = "stopped"; shortNote.hidden = true; }
        }
        paint();
      });

      function result() {
        var bad = 0;
        Object.keys(wrong).forEach(function (k) { if (Number(k) <= end) bad++; });
        return C.result({ words: total, read: end + 1, wrong: bad, seconds: elapsed(), goal: v.wpm });
      }

      function row(label, value) {
        var d = node("div", "rda-row");
        d.appendChild(node("dt", null, label));
        d.appendChild(node("dd", null, value));
        sum.appendChild(d);
      }

      function paint() {
        var r = result();
        wordBtns.forEach(function (b, n) {
          b.classList.toggle("rda-wrong", !!wrong[n] && n <= end);
          b.classList.toggle("rda-after", n > end);
          b.classList.toggle("rda-end", n === end && end < total - 1);
          b.setAttribute("aria-pressed", wrong[n] && n <= end ? "true" : "false");
          b.disabled = phase === "done";
        });
        // one rounding for the big clock and the result (whole seconds, down)
        clock.textContent = C.clock(phase === "run" ? elapsed() : r.seconds, ctx);
        go.textContent = K.digits(phase === "ready" ? tx.start : tx.stop, ctx);
        go.hidden = phase === "stopped" || phase === "done";
        go.classList.toggle("rda-stop", phase === "run");
        modes.hidden = phase === "ready" || phase === "done";
        endHelp.hidden = modes.hidden;
        mWrong.setAttribute("aria-pressed", mode === "wrong" ? "true" : "false");
        mEnd.setAttribute("aria-pressed", mode === "end" ? "true" : "false");
        box.classList.toggle("rda-pick-end", mode === "end");
        sum.textContent = "";
        sum.hidden = phase === "ready" || phase === "run";
        if (!sum.hidden) {
          row(tx.time, C.clock(r.seconds, ctx));
          row(tx.read, r.read + " / " + total);
          row(tx.wrong, String(r.wrong));
          row(tx.wcpm, r.wcpm === null ? "—" : String(r.wcpm));
          if (v.wpm) row(tx.goal.replace("{n}", v.wpm), r.met === true ? "✓" : r.met === false ? "…" : "—");
        }
        // a kind line for the child: the goal reached, or "again soon" (never a red count)
        kind.hidden = sum.hidden || !v.wpm || r.met === null;
        kind.textContent = kind.hidden ? "" : K.digits(r.met ? tx.met : tx.notYet, ctx);
        save.hidden = phase !== "stopped";
      }

      var held = 0, holdTimer = null;
      function hold(on) {
        if (phase !== "stopped") return;
        if (on) {
          held = Date.now();
          save.classList.add("rda-holding");
          if (win.setTimeout) holdTimer = win.setTimeout(function () { if (held) finish(); }, C.HOLD_MS);
        } else {
          var long = held && Date.now() - held >= C.HOLD_MS;
          held = 0;
          save.classList.remove("rda-holding");
          if (holdTimer && win.clearTimeout) win.clearTimeout(holdTimer);
          holdTimer = null;
          if (long) finish();
        }
      }
      save.addEventListener("pointerdown", function (e) { if (e && e.preventDefault) e.preventDefault(); hold(true); });
      ["pointerup", "pointerleave", "pointercancel"].forEach(function (t) { save.addEventListener(t, function () { hold(false); }); });
      // a keyboard (desktop, switch access): Enter or Space held down
      save.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && !held) hold(true); });
      save.addEventListener("keyup", function (e) { if (e.key === "Enter" || e.key === " ") hold(false); });
      save.addEventListener("contextmenu", function (e) { if (e && e.preventDefault) e.preventDefault(); });

      function finish() {
        if (phase !== "stopped") return;
        held = 0;
        save.classList.remove("rda-holding");
        phase = "done";
        var r = result(), misread = [];
        wordBtns.forEach(function (b, n) { if (wrong[n] && n <= end) misread.push(b.textContent); });
        paint();
        var reading = {
          // right = the words read were read well (95 %) and the goal, when there is one, is reached; a timed minute need
          // not reach the end of the text. score / max = words read right / words read.
          correct: r.accuracy >= 0.95 && (r.met === true || (r.met === null && r.read === total)),
          score: r.right, max: Math.max(1, r.read), response: "produced", by: "parent_tap", support: "oral_only",
          detail: { seconds: r.seconds, words: total, read: r.read, wrong: r.wrong, wcpm: r.wcpm, goal: v.wpm || null,
            misread: misread.slice(0, 20) }
        };
        if (!qs.length) { box.classList.add("rda-done"); report(reading); return; }
        askOral(reading);
      }

      // the oral questions (optional `questions`): one at a time for the adult, with the expected answer; then ONE
      // report: the reading counts 1 (right as above), each question 1; the reading's numbers stay in detail
      var qs = C.questions(v).slice(0, C.MAX_QUESTIONS);
      var orals = node("div", "rda-orals");
      orals.hidden = true;
      box.appendChild(orals);
      function askOral(reading) {
        var at = 0, got = [];
        orals.hidden = false;
        orals.appendChild(node("p", "rda-oh", tx.oral));
        orals.appendChild(node("p", "rda-help", tx.oralHow));
        var count = node("p", "rda-help");
        count.setAttribute("dir", "ltr");
        var qText = node("p", "rda-oqtext"), qAns = node("p", "rda-oqa");
        qText.setAttribute("dir", "auto");
        qAns.setAttribute("dir", "auto");
        var row2 = node("div", "rda-row2");
        var yes = button("rda-qyes", tx.qRight), no = button("rda-qno", tx.qNot);
        row2.appendChild(yes);
        row2.appendChild(no);
        [count, qText, qAns, row2].forEach(function (x) { orals.appendChild(x); });
        function show() {
          count.textContent = K.digits((at + 1) + " / " + qs.length, ctx);
          qText.textContent = K.digits(qs[at].q, ctx);
          qAns.textContent = K.digits(tx.expected + " " + qs[at].a, ctx);
        }
        function judge(ok) {
          if (at >= qs.length) return;
          got.push(ok);
          at++;
          if (at < qs.length) { show(); return; }
          yes.disabled = true;
          no.disabled = true;
          row2.hidden = true;
          qAns.textContent = "";
          qText.textContent = K.digits(tx.oralDone, ctx);
          box.classList.add("rda-done");
          var right = got.filter(Boolean).length, score = (reading.correct ? 1 : 0) + right;
          var d = reading.detail;
          d.reading = { correct: reading.correct, score: reading.score, max: reading.max };
          d.questions = got.map(function (x) { return x ? "right" : "not_yet"; });
          report({ correct: reading.correct && right === qs.length, score: score, max: 1 + qs.length, response: "produced",
            by: "parent_tap", support: "oral_only", detail: d });
        }
        yes.addEventListener("click", function () { judge(true); });
        no.addEventListener("click", function () { judge(false); });
        show();
        try { yes.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
      }

      paint();
      el.appendChild(box);
      return {
        destroy: function () {
          if (timer) { win.clearInterval(timer); timer = null; }
          phase = "done";
          if (box.parentNode) box.parentNode.removeChild(box);
        }
      };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
