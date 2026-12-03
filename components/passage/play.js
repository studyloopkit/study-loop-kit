/* passage — play.mount(el, variant, ctx, report) (contract §4).
 * The text, then the sub-questions: buttons for a choice and for true / false, a text field for a short answer,
 * the text's words as buttons for "find" (a tap underlines a word, a second tap removes the line).
 * "Check": if a question has no answer yet, it is shown and a second "Check" finishes anyway. A short answer one
 * letter away (SLK.compare "near") gets "almost" and one more try; nothing is reported before the final check.
 * Then one report for the whole passage: {correct, score, max, response, detail: {parts}} with one point per
 * sub-question. response is "produced" only when every sub-question is a typed answer, else "selected".
 * A passage with no sub-question left (see sample.js "problem") throws, like choice and cloze: the shell skips it
 * and records nothing, instead of a wrong answer the child could not give.
 * Lesson text is only ever set with textContent. Nothing global is touched.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.passage = SLK.components.passage || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var qs = C.qs(v), paras = C.paragraphs(v.text);
      if (!qs.length) throw new Error("passage " + (v.id || "") + ": " + (v.problem || "no question is left to ask"));
      var done = false, warned = false, retry = false;
      var parts = [];

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) {
        var b = node("button", cls, text);
        b.type = "button";
        return b;
      }

      var box = node("div", "c-passage ps-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "ps-q", v.prompt || tx.prompt));

      var textBox = node("div", "ps-text");
      if (v.title) textBox.appendChild(node("p", "ps-title", v.title));
      paras.forEach(function (p) { textBox.appendChild(node("p", null, p.map(function (w) { return w.w; }).join(" "))); });
      box.appendChild(textBox);

      var list = node("ol", "ps-subs");
      box.appendChild(list);

      qs.forEach(function (q, qi) {
        var li = node("li", "ps-sub ps-" + q.kind);
        li.appendChild(node("span", "ps-n", String(qi + 1)));
        var sb = node("div", "ps-sb");
        li.appendChild(sb);
        sb.appendChild(node("p", "ps-ask", q.ask));
        var part = { q: q, li: li, value: null, buttons: [] };

        if (q.kind === "choice" || q.kind === "tf") {
          var opts = q.kind === "tf" ? [true, false] : q.options;
          var row = node("div", "ps-opts" + (q.kind === "tf" ? " ps-tf" : ""));
          opts.forEach(function (o) {
            var b = button("ps-opt", q.kind === "tf" ? (o ? tx.yes : tx.no) : o);
            b.setAttribute("aria-pressed", "false");
            b.addEventListener("click", function () {
              if (done || part.locked) return;
              part.value = o;
              paint();
            });
            b._value = o;
            part.buttons.push(b);
            row.appendChild(b);
          });
          sb.appendChild(row);
        } else if (q.kind === "short") {
          var inp = node("input", "ps-in");
          inp.type = "text";
          inp.setAttribute("dir", "auto");
          inp.setAttribute("autocomplete", "off");
          inp.setAttribute("autocapitalize", "off");
          inp.setAttribute("spellcheck", "false");
          inp.setAttribute("enterkeyhint", "done");
          inp.setAttribute("aria-label", K.digits(q.ask, ctx));
          inp.placeholder = tx.type;
          inp.addEventListener("input", function () { part.value = inp.value; li.classList.remove("ps-empty"); });
          inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } });
          part.input = inp;
          sb.appendChild(inp);
        } else if (q.kind === "find") {
          part.value = [];
          part.targets = C.targets(v, q);
          sb.appendChild(node("p", "ps-how", tx.find_play));
          var words = node("div", "ps-words");
          paras.forEach(function (p) {
            var line = node("p", "ps-wline");
            p.forEach(function (w, k) {
              var b = button("ps-w", w.w);
              b.setAttribute("aria-pressed", "false");
              b.addEventListener("click", function () {
                if (done || part.locked) return;
                var at = part.value.indexOf(w.i);
                if (at < 0) part.value.push(w.i); else part.value.splice(at, 1);
                paint();
              });
              b._value = w.i;
              part.buttons.push(b);
              line.appendChild(b);
              if (k < p.length - 1) line.appendChild(doc.createTextNode(" "));
            });
            words.appendChild(line);
          });
          sb.appendChild(words);
        }
        part.fix = node("p", "ps-fix");
        part.fix.hidden = true;
        sb.appendChild(part.fix);
        parts.push(part);
        list.appendChild(li);
      });

      var note = node("p", "ps-note");
      note.setAttribute("aria-live", "polite");
      box.appendChild(note);
      var check = button("ps-check", t("check"));
      check.addEventListener("click", finish);
      box.appendChild(check);

      function answered(p) {
        if (p.q.kind === "short") return String(p.value || "").trim() !== "";
        if (p.q.kind === "find") return p.value.length > 0;
        return p.value !== null;
      }

      function paint() {
        parts.forEach(function (p) {
          if (answered(p)) p.li.classList.remove("ps-empty");
          p.buttons.forEach(function (b) {
            var on = p.q.kind === "find" ? p.value.indexOf(b._value) >= 0 : p.value === b._value;
            b.setAttribute("aria-pressed", on ? "true" : "false");
            b.classList.toggle("ps-on", on);
          });
        });
      }

      function grade(p) {
        var q = p.q;
        if (q.kind === "short") return SLK.compare.match(p.value || "", q.answer, ctx.lang);
        if (q.kind === "find") {
          var a = p.value.slice().sort(function (x, y) { return x - y; });
          return a.length === p.targets.length && a.every(function (x, i) { return x === p.targets[i]; }) ? "exact" : "wrong";
        }
        return p.value === (q.kind === "tf" ? q.answer : q.right) ? "exact" : "wrong";
      }

      function lock(p) {
        p.locked = true;
        p.buttons.forEach(function (b) { b.disabled = true; });
        if (p.input) {
          p.input.readOnly = true;
          // an empty field must not show "I write my answer here" struck through, as if it were the child's answer
          if (done && String(p.input.value).trim() === "") { p.input.placeholder = "—"; p.input.value = ""; }
        }
      }

      function finish() {
        if (done) return;
        var empty = parts.filter(function (p) { return !answered(p); });
        if (empty.length && !warned) {
          warned = true;
          empty.forEach(function (p) { p.li.classList.add("ps-empty"); });
          note.textContent = tx.empty;
          note.className = "ps-note ps-warn";
          return;
        }
        // one more try for answers one letter away, once; the other answers stay as they are
        if (!retry) {
          var near = parts.filter(function (p) { return p.q.kind === "short" && grade(p) === "near"; });
          if (near.length) {
            retry = true;
            parts.forEach(function (p) { if (near.indexOf(p) < 0) lock(p); });
            near.forEach(function (p) { p.li.classList.add("ps-almost"); });
            note.textContent = tx.almost;
            note.className = "ps-note ps-warn";
            try { near[0].input.focus({ preventScroll: false }); } catch (e) { /* old browsers */ }
            return;
          }
        }
        done = true;
        var score = 0, detail = [];
        parts.forEach(function (p, i) {
          var right = grade(p) === "exact", q = p.q;
          if (right) score++;
          lock(p);
          p.li.classList.remove("ps-almost", "ps-empty");
          p.li.classList.add(right ? "ps-ok" : "ps-bad");
          var given = q.kind === "find" ? p.value.map(function (k) { return words(k); }) : p.value;
          detail.push({ n: i + 1, kind: q.kind, right: right, given: given === undefined ? null : given });
          if (q.kind === "find") {
            p.buttons.forEach(function (b) {
              var tgt = p.targets.indexOf(b._value) >= 0, on = p.value.indexOf(b._value) >= 0;
              if (tgt && on) b.classList.add("ps-hit");
              else if (tgt) b.classList.add("ps-miss");
              else if (on) b.classList.add("ps-extra");
            });
          } else if (q.kind !== "short") {
            p.buttons.forEach(function (b) {
              if (b._value === (q.kind === "tf" ? q.answer : q.right)) b.classList.add("ps-right");
              else if (b._value === p.value) b.classList.add("ps-wrong");
            });
          }
          if (!right && q.kind === "short") {
            p.fix.textContent = K.digits(C.accepted(q.answer)[0], ctx);
            p.fix.hidden = false;
          }
        });
        note.textContent = "";
        note.className = "ps-note";
        check.hidden = true;
        box.classList.add("ps-done");
        paint();
        var produced = qs.every(function (q) { return q.kind === "short"; });
        report({ correct: qs.length > 0 && score === qs.length, score: score, max: qs.length || 1,
          response: produced ? "produced" : "selected", detail: { parts: detail } });
      }

      function words(i) {
        for (var a = 0; a < paras.length; a++) for (var b = 0; b < paras[a].length; b++) if (paras[a][b].i === i) return paras[a][b].w;
        return "";
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
