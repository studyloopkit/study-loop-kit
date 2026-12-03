/* transform — play.mount(el, variant, ctx, report) (contract §4).
 * One row per drawn pair: the base, an arrow in the reading direction, a box to type the result. "Check" compares
 * each box with C.match (see sample.js: vowel marks forgiven, ة/ه and ى/ي kept, hamza kept when strict). If a box
 * is "near" on the first check, those boxes turn amber and the child may check once more; nothing is reported until
 * the final check. Then each box shows ✓ or the right result, and nothing can change.
 * Reports once: {correct, score, max (rows), response: "produced", detail}. Lesson text only through textContent.
 * An item with a problem (see sample.js) throws: the shell skips it and records nothing.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.transform = SLK.components.transform || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("transform " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var done = false, tries = 0;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }

      var box = node("div", "c-transform trf-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "trf-q", C.prompt(v, ctx))).setAttribute("dir", "auto");
      box.appendChild(node("p", "trf-how", tx.how));

      var head = node("div", "trf-head");
      head.appendChild(node("span", "trf-from", v.from || ""));
      head.appendChild(node("span", "trf-ar", C.arrow(ctx)));
      head.appendChild(node("span", "trf-to", v.to || ""));
      box.appendChild(head);

      var list = node("div", "trf-rows");
      box.appendChild(list);
      var rows = v.rows.map(function (r, i) {
        var row = node("div", "trf-row");
        var base = node("span", "trf-base", r.base);
        base.setAttribute("dir", "auto");
        row.appendChild(base);
        row.appendChild(node("span", "trf-ar", C.arrow(ctx)));
        var inp = doc.createElement("input");
        inp.type = "text";
        inp.className = "trf-in trf-w" + C.width(r.alts);
        inp.setAttribute("dir", "auto");
        inp.setAttribute("aria-label", K.digits(r.base, ctx) + " " + C.arrow(ctx) + " " + tx.answer);
        inp.setAttribute("autocomplete", "off");
        inp.setAttribute("autocapitalize", "off");
        inp.setAttribute("autocorrect", "off");
        inp.spellcheck = false;
        inp.addEventListener("input", function () { inp.classList.remove("trf-near"); paint(); });
        inp.addEventListener("keydown", function (e) {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (i + 1 < rows.length) rows[i + 1].inp.focus();
          else if (!check.disabled) finish();
        });
        row.appendChild(inp);
        list.appendChild(row);
        return { row: row, inp: inp, alts: r.alts, base: r.base };
      });

      var msg = node("p", "trf-msg");
      msg.setAttribute("aria-live", "polite");
      msg.hidden = true;
      box.appendChild(msg);

      var check = node("button", "trf-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function paint() {
        check.disabled = done || !rows.some(function (r) { return r.inp.value.trim() !== ""; });
      }

      function finish() {
        if (done || check.disabled) return;
        tries++;
        var res = rows.map(function (r) { return C.match(r.inp.value, r.alts, v, ctx); });
        if (tries === 1 && res.indexOf("near") >= 0) {
          rows.forEach(function (r, k) { r.inp.classList.toggle("trf-near", res[k] === "near"); });
          // the letters (ة/ه, ى/ي, hamza) are named only when they are the slip; an ordinary typo gets a plain line
          var letters = rows.some(function (r, k) { return res[k] === "near" && C.letterSlip(r.inp.value, r.alts, v, ctx); });
          msg.textContent = letters ? tx.near : tx.nearTypo;
          msg.hidden = false;
          try { rows[res.indexOf("near")].inp.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
          return;
        }
        done = true;
        msg.hidden = true;
        var score = 0;
        rows.forEach(function (r, k) {
          var ok = res[k] === "exact";
          if (ok) score++;
          r.inp.classList.remove("trf-near");
          r.inp.classList.add(ok ? "trf-ok" : "trf-bad");
          r.inp.readOnly = true;
          if (!ok) {
            var fix = node("span", "trf-fix", r.alts[0]);
            fix.setAttribute("dir", "auto");
            r.row.appendChild(fix);
          }
        });
        box.classList.add("trf-done");
        check.hidden = true;
        paint();
        report({
          correct: score === rows.length, score: score, max: rows.length, response: "produced",
          detail: {
            tries: tries,
            rows: rows.map(function (r, k) { return { base: r.base, given: r.inp.value, expected: r.alts.slice(), result: res[k] }; })
          }
        });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
