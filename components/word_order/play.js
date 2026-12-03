/* word_order — play.mount(el, variant, ctx, report) (contract §4).
 * For each sentence: "my sentence" (places in the sentence's own direction: right to left in Arabic, the end mark
 * after the last place) above a tray of mixed word tiles. Tapping a tile puts it in the next empty place; tapping a
 * placed word sends it back (the words after it close up). In French/English the first place shows a capital
 * (sample.js `cap`). "Check" (all places filled) reports once:
 *   {correct, score (right sentences), max, response, detail}
 * response = "produced" when every sentence has at least 4 tiles (24+ orders: a guess almost never lands), else
 * "selected". Then each sentence shows ✓, or ✗ and the right sentence. Lesson text only through textContent.
 * An item with a problem (see sample.js) throws: the shell skips it and records nothing.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.word_order = SLK.components.word_order || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("word_order " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var done = false;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }

      var box = node("div", "c-word_order wor-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "wor-q", v.prompt || tx.prompt)).setAttribute("dir", "auto");
      box.appendChild(node("p", "wor-how", tx.how));

      var lines = v.lines.map(function (l) {
        var S = { line: l, placed: [], wrap: node("div", "wor-sent") };
        S.wrap.setAttribute("dir", l.dir === "ltr" ? "ltr" : "rtl");
        S.ans = node("div", "wor-ans");
        S.ans.setAttribute("role", "group");
        S.ans.setAttribute("aria-label", tx.mine);
        S.tray = node("div", "wor-tray");
        S.tray.setAttribute("role", "group");
        S.tray.setAttribute("aria-label", tx.words);
        S.btns = l.tiles.map(function (w, i) {
          var b = node("button", "wor-tile", w);
          b.type = "button";
          b.addEventListener("click", function () {
            if (done || S.placed.indexOf(i) >= 0) return;
            S.placed.push(i);
            paint();
          });
          S.tray.appendChild(b);
          return b;
        });
        S.wrap.appendChild(S.ans);
        S.wrap.appendChild(S.tray);
        box.appendChild(S.wrap);
        return S;
      });

      var check = node("button", "wor-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function full(S) { return S.placed.length === S.line.tiles.length; }

      function paint() {
        lines.forEach(function (S) {
          var l = S.line;
          while (S.ans.firstChild) S.ans.removeChild(S.ans.firstChild);
          S.placed.forEach(function (ti, pos) {
            var b = node("button", "wor-tile wor-in", C.atPlace(l, l.tiles[ti], pos));
            b.type = "button";
            b.disabled = done;
            b.addEventListener("click", function () {
              if (done) return;
              S.placed.splice(pos, 1);
              paint();
            });
            S.ans.appendChild(b);
          });
          for (var k = S.placed.length; k < l.tiles.length; k++) S.ans.appendChild(node("span", "wor-gap"));
          if (l.end) S.ans.appendChild(node("span", "wor-end", l.end));
          S.btns.forEach(function (b, i) {
            var used = S.placed.indexOf(i) >= 0;
            b.classList.toggle("wor-used", used);
            b.disabled = done || used;
          });
          S.tray.classList.toggle("wor-empty", full(S));
        });
        check.disabled = done || !lines.every(full);
      }

      function finish() {
        if (done || !lines.every(full)) return;
        done = true;
        var score = 0, detail = [], produced = true;
        lines.forEach(function (S) {
          var l = S.line, given = S.placed.map(function (ti, pos) { return C.atPlace(l, l.tiles[ti], pos); });
          var ok = C.right(l, given);
          if (ok) score++;
          if (l.tiles.length < 4) produced = false;
          detail.push({ given: given.join(" ") + (l.end || ""), expected: l.sentence, right: ok });
          S.ans.classList.add(ok ? "wor-ok" : "wor-bad");
          if (!ok) {
            var fix = node("p", "wor-fix");
            fix.appendChild(node("span", "wor-fix-h", tx.right));
            fix.appendChild(doc.createTextNode(" "));
            fix.appendChild(node("b", null, l.sentence));
            S.wrap.appendChild(fix);
          }
        });
        box.classList.add("wor-done");
        check.hidden = true;
        paint();
        report({ correct: score === lines.length, score: score, max: lines.length,
          response: produced ? "produced" : "selected", detail: { sentences: detail } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
