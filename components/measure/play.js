/* measure — play.mount(el, variant, ctx, report) (contract §4). One card per question.
 * read: the ruler (a pencil from 0), the dial scale or the jug, then a number box per unit asked ("[ ] cm [ ] mm").
 * convert: "3 m 25 cm = [ ] cm", in the page's direction (an Arabic page reads it right to left, as the book does).
 * "Check" (once every box has a number) reports once: {correct, score, max: questions, response: "produced",
 * detail: {blanks: [{given, expected, result}]}}; a question is right when every box is right.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.measure = SLK.components.measure || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("measure " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var qs = v.qs || [], done = false, cards = [], all = [];

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }

      var box = node("div", "c-measure ms-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "ms-q", C.prompt(v, ctx)));
      var list = node("div", "ms-list");
      box.appendChild(list);

      qs.forEach(function (q, i) {
        var card = node("div", "ms-card"), c = { el: card, inputs: [] };
        if (q.task === "read") {
          card.appendChild(node("p", "ms-ask", tx.read[q.qty]));
          var pic = node("div", "ms-picbox ms-" + q.pic.kind);
          pic.setAttribute("dir", "ltr");
          pic.appendChild(C.svgDom(C.pic(q.pic, ctx), doc));
          card.appendChild(pic);
        } else card.appendChild(node("p", "ms-ask", tx.convert));
        // the measures run left to right, as the book writes them (18 mm = … cm), also on an Arabic page
        var line = node("div", "ms-line");
        line.setAttribute("dir", "ltr");
        if (q.task === "convert") {
          line.appendChild(node("span", "ms-given", C.given(q, ctx)));
          line.appendChild(node("span", "ms-eq", "="));
        }
        q.ask.forEach(function (u) {
          var inp = doc.createElement("input");
          inp.type = "text";
          inp.className = "ms-in";
          inp.setAttribute("inputmode", "numeric");
          inp.setAttribute("autocomplete", "off");
          inp.setAttribute("dir", "ltr");
          inp.maxLength = 5;
          inp.setAttribute("aria-label", K.digits(tx.value + " (" + C.unit(u, ctx) + ")", ctx));
          inp.addEventListener("input", paint);
          var at = all.length;
          inp.addEventListener("keydown", function (e) {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (all[at + 1]) all[at + 1].focus(); else if (!check.disabled) finish();
          });
          var wrap = node("span", "ms-field");
          wrap.appendChild(inp);
          wrap.appendChild(node("span", "ms-unit", C.unit(u, ctx)));
          line.appendChild(wrap);
          c.inputs.push(inp);
          all.push(inp);
        });
        card.appendChild(line);
        cards.push(c);
        list.appendChild(card);
      });

      var check = node("button", "ms-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function val(inp) { return SLK.digits.toWestern(inp.value || "").replace(/[\s.,٬ ]/g, "").replace(/^0+(?=\d)/, ""); }
      function paint() { check.disabled = done || all.some(function (inp) { return val(inp) === ""; }); }

      function finish() {
        if (done || check.disabled) return;
        done = true;
        var score = 0, blanks = [];
        qs.forEach(function (q, i) {
          var c = cards[i], got = c.inputs.map(val), want = q.answer.map(String);
          var ok = got.join(" ") === want.join(" ");
          if (ok) score++;
          c.el.classList.add(ok ? "ms-ok" : "ms-bad");
          c.inputs.forEach(function (inp, j) { inp.readOnly = true; inp.classList.add(got[j] === want[j] ? "ms-iok" : "ms-ibad"); });
          if (!ok) c.el.appendChild(node("p", "ms-fix", (ctx.dir === "rtl" ? "← " : "→ ") + q.ask.map(function (u, j) { return q.answer[j] + " " + C.unit(u, ctx); }).join(" ")));
          blanks.push({ given: got.map(function (g, j) { return g + " " + q.ask[j]; }).join(" "),
            expected: [want.map(function (w, j) { return w + " " + q.ask[j]; }).join(" ")], result: ok ? "exact" : "wrong" });
        });
        box.classList.add("ms-done");
        check.hidden = true;
        paint();
        report({ correct: score === qs.length, score: score, max: qs.length, response: "produced", detail: { blanks: blanks } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
