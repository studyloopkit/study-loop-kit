/* truefalse — play.mount(el, variant, ctx, report) (contract §4).
 * One row per sentence with two big buttons, true / false (صَحيح / خَطَأ). With "rewrite", choosing false opens a
 * line where the child may write the sentence correctly: it is practice only (shown next to the right sentence
 * after the check, never scored by the app). "Check" reports once: {correct, score, max, response: "selected",
 * detail}, score = right choices. Then each row shows ✓ or ✗, the right choice, and the correction when there is
 * one. Lesson text is only ever set with textContent. Nothing global is touched.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.truefalse = SLK.components.truefalse || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var list = C.list(v), n = list.length;
      var said = list.map(function () { return null; });
      var done = false;

      function node(tag, cls, text) {
        var x = doc.createElement(tag);
        if (cls) x.className = cls;
        if (text !== undefined) x.textContent = K.digits(text, ctx);
        return x;
      }

      var box = node("div", "c-truefalse tf-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "tf-q", v.prompt || tx.prompt));
      box.appendChild(node("p", "tf-how", tx.tap));

      var rows = list.map(function (s, i) {
        var row = node("div", "tf-row");
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", K.digits(s.text, ctx)); // the two buttons are read with their sentence
        row.appendChild(node("p", "tf-text", s.text));
        var pick = node("div", "tf-pick");
        var yes = node("button", "tf-btn tf-yes", tx.yes);
        var no = node("button", "tf-btn tf-no", tx.no);
        [yes, no].forEach(function (b, k) {
          b.type = "button";
          b.setAttribute("aria-pressed", "false");
          b.addEventListener("click", function () { choose(i, k === 0); });
          pick.appendChild(b);
        });
        row.appendChild(pick);
        var input = null;
        if (v.rewrite) {
          input = node("input", "tf-input");
          input.type = "text";
          input.setAttribute("dir", "auto");
          input.setAttribute("autocomplete", "off");
          input.setAttribute("placeholder", K.digits(tx.write, ctx));
          input.setAttribute("aria-label", K.digits(tx.write, ctx));
          input.hidden = true;
          row.appendChild(input);
        }
        box.appendChild(row);
        return { row: row, yes: yes, no: no, input: input };
      });

      var check = node("button", "tf-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function choose(i, value) {
        if (done) return;
        said[i] = value;
        paint();
        if (!value && rows[i].input && !rows[i].input.value) {
          try { rows[i].input.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
        }
      }

      function paint() {
        rows.forEach(function (r, i) {
          r.yes.classList.toggle("tf-on", said[i] === true);
          r.no.classList.toggle("tf-on", said[i] === false);
          r.yes.setAttribute("aria-pressed", said[i] === true ? "true" : "false");
          r.no.setAttribute("aria-pressed", said[i] === false ? "true" : "false");
          if (r.input) r.input.hidden = said[i] !== false;
        });
        check.disabled = done || said.indexOf(null) >= 0;
      }

      function finish() {
        if (done || said.indexOf(null) >= 0) return;
        done = true;
        var score = 0, answers = [];
        list.forEach(function (s, i) {
          var r = rows[i], ok = said[i] === s.answer;
          if (ok) score++;
          var a = { text: s.text, said: said[i], right: ok };
          if (r.input && said[i] === false && r.input.value.trim()) a.wrote = r.input.value.trim();
          answers.push(a);
          r.yes.disabled = true;
          r.no.disabled = true;
          r.row.classList.add(ok ? "tf-ok" : "tf-bad");
          (s.answer ? r.yes : r.no).classList.add("tf-right");
          var mark = node("span", "tf-mark", ok ? "✓" : "✗");
          mark.setAttribute("aria-label", ok ? "✓" : "✗ → " + (s.answer ? tx.yes : tx.no));
          r.row.insertBefore(mark, r.row.firstChild);
          if (r.input) {
            r.input.readOnly = true;
            if (!r.input.value.trim()) r.input.hidden = true;
          }
          if (!s.answer && s.fix) {
            var f = node("p", "tf-fix");
            f.appendChild(node("span", "tf-fixl", tx.fixed));
            f.appendChild(doc.createTextNode(" "));
            f.appendChild(node("span", null, s.fix));
            r.row.appendChild(f);
          }
        });
        box.classList.add("tf-done");
        check.hidden = true;
        paint();
        rows.forEach(function (r, i) { if (r.input) r.input.hidden = !(said[i] === false && r.input.value.trim()); });
        report({ correct: score === n, score: score, max: n, response: "selected", detail: { answers: answers } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
