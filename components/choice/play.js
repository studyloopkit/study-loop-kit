/* choice — play.mount(el, variant, ctx, report) (contract §4).
 * Tap an option (several when several are right; tap again to take it back), then "Check". Check reports once:
 * {correct, score, max, response: "selected", detail}. One right option: 1 point. Several: one point per right
 * option found, minus one per wrong option ticked (never below 0), so ticking everything earns nothing.
 * Then every option shows right / wrong / missed and nothing can change. Lesson text is set with textContent only.
 * A broken item (see sample.js) throws: the shell skips it and records nothing.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.choice = SLK.components.choice || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("choice " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var chosen = v.options.map(function () { return false; });
      var done = false;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }

      var box = node("div", "c-choice ch-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "ch-q", v.question)).setAttribute("dir", "auto");
      box.appendChild(node("p", "ch-how", v.multi ? tx.tapN : tx.tap1));

      var pics = v.options.some(function (o) { return !!C.imageUrl(o, ctx); });
      var list = node("div", "ch-list" + (pics ? " ch-pics" : C.short(v) ? " ch-short" : ""));
      list.setAttribute("role", v.multi ? "group" : "radiogroup");
      list.setAttribute("aria-label", K.digits(v.question, ctx));
      box.appendChild(list);

      var btns = v.options.map(function (o, i) {
        var b = node("button", "ch-opt");
        b.type = "button";
        b.setAttribute("role", v.multi ? "checkbox" : "radio");
        b.setAttribute("aria-checked", "false");
        var url = C.imageUrl(o, ctx);
        if (url) {
          var img = doc.createElement("img");
          img.className = "ch-img";
          img.alt = K.digits(o.alt || o.text, ctx);
          img.src = url;
          b.appendChild(img);
        }
        b.appendChild(node("span", "ch-t", o.text)).setAttribute("dir", "auto");
        b.addEventListener("click", function () { tap(i); });
        list.appendChild(b);
        return b;
      });

      var check = node("button", "ch-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function tap(i) {
        if (done) return;
        if (v.multi) chosen[i] = !chosen[i];
        else chosen = chosen.map(function (_, k) { return k === i ? !chosen[i] : false; });
        paint();
      }

      function paint() {
        btns.forEach(function (b, i) {
          b.setAttribute("aria-checked", chosen[i] ? "true" : "false");
          b.classList.toggle("ch-sel", chosen[i]);
        });
        check.disabled = done || !chosen.some(Boolean);
      }

      function finish() {
        if (done || !chosen.some(Boolean)) return;
        done = true;
        var hits = 0, wrong = 0, max = v.answer.length;
        v.options.forEach(function (o, i) {
          var b = btns[i];
          b.disabled = true;
          if (chosen[i] && o.right) { hits++; b.classList.add("ch-ok"); }
          else if (chosen[i]) { wrong++; b.classList.add("ch-bad"); }
          else if (o.right) {
            b.classList.add("ch-miss");
            b.setAttribute("aria-label", K.digits(o.text, ctx) + " — " + tx.was);
          }
        });
        var score = v.multi ? Math.max(0, hits - wrong) : (hits ? 1 : 0);
        if (!v.multi) max = 1;
        box.classList.add("ch-done");
        check.hidden = true;
        paint();
        report({
          correct: hits === v.answer.length && wrong === 0, score: score, max: max, response: "selected",
          detail: {
            chosen: v.options.filter(function (_, i) { return chosen[i]; }).map(function (o) { return o.text; }),
            right: v.answer.slice()
          }
        });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
