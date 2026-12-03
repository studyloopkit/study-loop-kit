/* cloze — play.mount(el, variant, ctx, report) (contract §4).
 * With tiles (item has a bank): tap a tile, it goes into the coloured blank; tap a filled blank to take the word
 *   back (that blank becomes the coloured one); tap an empty blank to colour it. Response "selected".
 * Without tiles: one box per hidden blank, typed. Answers are compared with SLK.compare.match (vowel marks,
 *   hamza forms, case forgiven). If a box is "near" (one letter off) on the first check, those boxes are marked
 *   "almost" and the child may check once more: nothing is reported until that final check. Response "produced".
 *   Letters written against a blank (وَبِ{الجِلْدِ}) may be typed again in the box (بِالجِلْدِ): see C.accepts.
 * Lesson texts carry dir="auto", so a French sentence in an Arabic lesson keeps its own direction.
 * "Check" reports once: {correct, score, max (hidden blanks), response, detail}. Then each blank shows ✓ or the
 * right answer, and nothing can change. Lesson text is set with textContent only.
 * A text with no blank (see sample.js) throws: the shell skips it and records nothing.
 * Fading (fade.js): a blank marked `typed` is a box to type in even when the item has tiles; the bank then holds only
 *   the other blanks' words. Response "selected" while any tile is left, "produced" when every blank is typed.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.cloze = SLK.components.cloze || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("cloze " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var tiles = Array.isArray(v.tiles) ? v.tiles : null;
      var mixed = C.mixed(v);
      var done = false, tries = 0;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }

      var box = node("div", "c-cloze cz-play" + (tiles ? " cz-tap" : " cz-typed"));
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "cz-q", v.prompt || C.promptOf(v, tx))).setAttribute("dir", "auto");
      box.appendChild(node("p", "cz-how", mixed ? tx.mixed : tiles ? tx.tap : tx.type));

      var para = node("p", "cz-text");
      para.setAttribute("dir", "auto"); // a French text in an Arabic lesson keeps its own direction
      box.appendChild(para);
      var blanks = []; // {alts, el, value, tile}
      C.glued(v).forEach(function (g) {
        var p = g.part, holder = para;
        if (!p.blank) { para.appendChild(node("span", null, p.text)); return; }
        if (g.before || g.after) { holder = node("span", "cz-nb"); para.appendChild(holder); }
        if (g.before) holder.appendChild(node("span", null, g.before));
        if (!p.hide) {
          holder.appendChild(node("span", "cz-given", p.blank[0]));
          if (g.after) holder.appendChild(node("span", null, g.after));
          return;
        }
        var n = blanks.length + 1, b = { alts: p.blank, accept: C.accepts(g), value: "", tile: -1, typed: !tiles || !!p.typed };
        var label = K.digits(tx.blank.replace("{n}", n), ctx);
        if (!b.typed) {
          b.el = node("button", "cz-slot cz-w" + C.width(p.blank));
          b.el.type = "button";
          b.el.setAttribute("aria-label", label);
          b.el.addEventListener("click", function () { slot(blanks.indexOf(b)); });
        } else {
          b.el = doc.createElement("input");
          b.el.type = "text";
          b.el.className = "cz-in cz-w" + C.width(p.blank);
          b.el.setAttribute("aria-label", label);
          b.el.setAttribute("dir", "auto");
          b.el.setAttribute("autocomplete", "off");
          b.el.setAttribute("autocapitalize", "off");
          b.el.setAttribute("autocorrect", "off");
          b.el.spellcheck = false;
          b.el.addEventListener("input", function () { b.value = b.el.value; b.el.classList.remove("cz-near"); paint(); });
          b.el.addEventListener("keydown", function (e) {
            if (e.key !== "Enter") return;
            e.preventDefault();
            var k = blanks.indexOf(b), nx = -1;
            for (var j = k + 1; j < blanks.length && nx < 0; j++) if (blanks[j].typed) nx = j;
            if (nx >= 0) blanks[nx].el.focus();
            else if (!check.disabled) finish();
          });
        }
        holder.appendChild(b.el);
        if (g.after) holder.appendChild(node("span", null, g.after));
        blanks.push(b);
      });

      var bankEl = null, tileBtns = [], active = 0;
      if (tiles) {
        bankEl = node("div", "cz-bank");
        bankEl.setAttribute("role", "group");
        bankEl.setAttribute("aria-label", K.digits(tx.bank, ctx));
        tileBtns = tiles.map(function (w, i) {
          var tb = node("button", "cz-tile", w);
          tb.setAttribute("dir", "auto");
          tb.type = "button";
          tb.addEventListener("click", function () { put(i); });
          bankEl.appendChild(tb);
          return tb;
        });
        box.appendChild(bankEl);
      }

      var msg = node("p", "cz-msg");
      msg.setAttribute("aria-live", "polite");
      msg.hidden = true;
      box.appendChild(msg);

      var check = node("button", "cz-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      // ---- tiles (only the blanks that are not typed take them)
      function firstEmpty(from) {
        for (var k = 0; k < blanks.length; k++) {
          var j = (from + k) % blanks.length;
          if (!blanks[j].typed && blanks[j].tile < 0) return j;
        }
        return -1;
      }
      active = firstEmpty(0);

      function put(i) {
        if (done) return;
        var target = blanks[active] && !blanks[active].typed && blanks[active].tile < 0 ? active : firstEmpty(Math.max(0, active));
        if (target < 0) return;
        blanks[target].tile = i;
        blanks[target].value = tiles[i];
        var next = firstEmpty(target + 1);
        active = next < 0 ? target : next;
        paint();
      }

      function slot(k) {
        if (done || k < 0 || blanks[k].typed) return;
        if (blanks[k].tile >= 0) { blanks[k].tile = -1; blanks[k].value = ""; }
        active = k;
        paint();
      }

      function paint() {
        if (tiles) {
          var used = blanks.map(function (b) { return b.tile; });
          tileBtns.forEach(function (tb, i) {
            var u = used.indexOf(i) >= 0;
            tb.disabled = done || u;
            tb.classList.toggle("cz-used", u);
          });
          blanks.forEach(function (b, k) {
            if (b.typed) return;
            b.el.textContent = b.tile >= 0 ? K.digits(tiles[b.tile], ctx) : "";
            b.el.classList.toggle("cz-filled", b.tile >= 0);
            b.el.classList.toggle("cz-active", !done && k === active && b.tile < 0);
          });
          check.disabled = done || blanks.some(function (b) { return !b.typed && b.tile < 0; });
        } else {
          check.disabled = done || !blanks.some(function (b) { return b.value.trim() !== ""; });
        }
      }

      function finish() {
        if (done || check.disabled) return;
        tries++;
        // a tapped tile is right or wrong; only a typed answer can be "near"
        var res = blanks.map(function (b) {
          var r = C.match(b.value, b.typed ? b.accept : b.alts, v, ctx);
          return r === "near" && !b.typed ? "wrong" : r;
        });
        // typed answers one letter off: one more try, nothing reported yet (contract §7)
        if (tries === 1 && res.indexOf("near") >= 0) {
          blanks.forEach(function (b, k) { b.el.classList.toggle("cz-near", res[k] === "near"); });
          msg.textContent = tx.near;
          msg.hidden = false;
          var first = res.indexOf("near");
          try { blanks[first].el.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
          return;
        }
        done = true;
        msg.hidden = true;
        var score = 0;
        blanks.forEach(function (b, k) {
          var ok = res[k] === "exact";
          if (ok) score++;
          b.el.classList.remove("cz-near", "cz-active");
          b.el.classList.add(ok ? "cz-ok" : "cz-bad");
          if (b.typed) b.el.readOnly = true; else b.el.disabled = true;
          if (!ok) {
            var fix = node("span", "cz-fix", b.alts[0]);
            fix.setAttribute("dir", "auto");
            b.el.parentNode.insertBefore(fix, b.el.nextSibling);
          }
        });
        box.classList.add("cz-done");
        check.hidden = true;
        paint();
        report({
          correct: score === blanks.length, score: score, max: blanks.length,
          response: tiles ? "selected" : "produced",
          detail: {
            tries: tries,
            stage: typeof v.stage === "number" ? v.stage : null,
            blanks: blanks.map(function (b, k) { return { given: b.value, expected: b.alts.slice(), result: res[k], typed: b.typed }; })
          }
        });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
