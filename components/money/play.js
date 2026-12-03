/* money — play.mount(el, variant, ctx, report) (contract §4).
 * count: one card per group of coins and notes, with a number box for the total. Response "produced".
 * make:  numbered tabs for the amounts; the currency's coins and notes are buttons: a tap puts one in the box of
 *        the amount on screen, a tap on a piece in the box takes it back. No running total is shown (adding up is
 *        the exercise). Any set of pieces that makes the amount is right. Response "action".
 * "Check" (once every amount is answered) reports once: {correct, score, max: amounts, response,
 * detail: {blanks: [{given, expected, result}]}}; then ✓ / ✗ and, when wrong, the total or one right way.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.money = SLK.components.money || {};
  var STEP = {
    ar: { step: "المَبْلَغُ {n} مِنْ {m}", next: "المَبْلَغُ التّالي" },
    fr: { step: "Somme {n} sur {m}", next: "Somme suivante" },
    en: { step: "Amount {n} of {m}", next: "Next amount" }
  };

  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("money " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var qs = v.qs || [], done = false, make = v.task === "make", cur = 0, results = [];
      var trays = qs.map(function () { return []; }), inputs = [];

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) { var b = node("button", cls, text); b.type = "button"; return b; }
      function sum(list) { return list.reduce(function (s, p) { return s + p.v; }, 0); }

      var box = node("div", "c-money mo-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "mo-q", v.prompt || tx.prompt));
      box.appendChild(node("p", "mo-how", make ? tx.make : tx.count));
      var zone = node("div", "mo-zone");
      box.appendChild(zone);
      var tabBtns = [], stage = null, bankBtns = [];
      var SW = STEP[String(ctx.lang || "ar").slice(0, 2)] || STEP.en, many = make && qs.length > 1;
      var stepLine = node("p", "mo-step");

      if (make) {
        var tabs = node("div", "mo-tabs");
        tabs.setAttribute("dir", "ltr");
        tabBtns = qs.map(function (q, i) {
          var b = button("mo-tab", String(i + 1));
          b.setAttribute("aria-label", K.digits(tx.q.replace("{n}", i + 1), ctx));
          b.addEventListener("click", function () { cur = i; paint(); });
          tabs.appendChild(b);
          return b;
        });
        if (qs.length > 1) zone.appendChild(tabs);
        // several amounts: say which one is on screen; the main button leads to the next one, then checks
        if (many) zone.appendChild(stepLine);
        stage = node("div", "mo-stage");
        zone.appendChild(stage);
        zone.appendChild(node("p", "mo-hint", tx.bank));
        var bank = node("div", "mo-bank");
        bank.setAttribute("dir", "ltr");
        bank.setAttribute("role", "group");
        bank.setAttribute("aria-label", tx.wallet);
        bankBtns = v.bank.map(function (p) {
          var b = button("mo-pbtn");
          b.setAttribute("aria-label", K.digits(tx.add.replace("{x}", C.amount(p.v, v, ctx)), ctx));
          b.appendChild(C.svgDom(C.piece(p, v, ctx), doc));
          b.addEventListener("click", function () { if (!done && trays[cur].length < 30) { trays[cur].push(p); paint(); } });
          bank.appendChild(b);
          return b;
        });
        zone.appendChild(bank);
      } else {
        qs.forEach(function (q, i) {
          var card = node("div", "mo-card");
          var row = node("div", "mo-pieces");
          row.setAttribute("dir", "ltr");
          q.pieces.forEach(function (p) { row.appendChild(C.svgDom(C.piece(p, v, ctx), doc)); });
          card.appendChild(row);
          var line = node("label", "mo-line");
          line.appendChild(node("span", null, "="));
          var inp = doc.createElement("input");
          inp.type = "text";
          inp.className = "mo-in";
          inp.setAttribute("inputmode", "numeric");
          inp.setAttribute("autocomplete", "off");
          inp.setAttribute("dir", "ltr");
          inp.setAttribute("aria-label", K.digits(tx.q.replace("{n}", i + 1), ctx));
          inp.addEventListener("input", paint);
          inp.addEventListener("keydown", function (e) {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (inputs[i + 1]) inputs[i + 1].focus(); else if (!check.disabled) finish();
          });
          inputs.push(inp);
          line.appendChild(inp);
          line.appendChild(node("span", "mo-sym", C.sym(v, ctx)));
          card.appendChild(line);
          zone.appendChild(card);
        });
      }

      var check = button("mo-check", t("check"));
      check.addEventListener("click", function () {
        var nxt = nextOpen();
        if (!done && many && nxt >= 0 && answered(cur)) { cur = nxt; paint(); return; }
        finish();
      });
      function nextOpen() { // the next amount still empty, after the one on screen (then from the start)
        for (var i = 1; i < qs.length; i++) { var k = (cur + i) % qs.length; if (!answered(k)) return k; }
        return -1;
      }
      box.appendChild(check);

      function drawStage() {
        if (!stage) return;
        while (stage.firstChild) stage.removeChild(stage.firstChild);
        var q = qs[cur];
        stage.appendChild(node("p", "mo-amt", C.amount(q.total, v, ctx)));
        var tray = node("div", "mo-tray");
        tray.setAttribute("dir", "ltr");
        tray.setAttribute("aria-label", tx.tray);
        if (!trays[cur].length) tray.appendChild(node("span", "mo-empty", tx.empty));
        trays[cur].forEach(function (p, j) {
          var b = button("mo-pbtn mo-in-tray");
          b.setAttribute("aria-label", K.digits(tx.take.replace("{x}", C.amount(p.v, v, ctx)), ctx));
          b.appendChild(C.svgDom(C.piece(p, v, ctx), doc));
          b.disabled = done;
          b.addEventListener("click", function () { if (!done) { trays[cur].splice(j, 1); paint(); } });
          tray.appendChild(b);
        });
        stage.appendChild(tray);
        if (done) {
          stage.classList.toggle("mo-ok", results[cur]);
          stage.classList.toggle("mo-bad", !results[cur]);
          if (!results[cur]) {
            var fix = node("p", "mo-fix", "→ " + q.fewest.map(function (p) { return p.v; }).join(" + ") + " = " + q.total);
            fix.setAttribute("dir", "ltr");
            stage.appendChild(fix);
          }
        }
      }

      function val(i) { return SLK.digits.toWestern(inputs[i].value || "").replace(/[\s.,٬ ]/g, "").replace(/^0+(?=\d)/, ""); }
      function answered(i) { return make ? trays[i].length > 0 : val(i) !== ""; }
      function right(i) { return make ? sum(trays[i]) === qs[i].total : val(i) === String(qs[i].total); }

      function paint() {
        drawStage();
        tabBtns.forEach(function (b, i) {
          b.classList.toggle("mo-cur", i === cur);
          b.setAttribute("aria-current", i === cur ? "true" : "false");
          b.classList.toggle("mo-has", !done && trays[i].length > 0);
          if (done) { b.classList.toggle("mo-tok", results[i]); b.classList.toggle("mo-tbad", !results[i]); }
        });
        bankBtns.forEach(function (b) { b.disabled = done; });
        var allIn = qs.every(function (_, i) { return answered(i); });
        if (many && !allIn) { check.textContent = SW.next; check.disabled = done || !answered(cur); }
        else { check.textContent = t("check"); check.disabled = done || !allIn; }
        stepLine.textContent = K.digits(SW.step.replace("{n}", cur + 1).replace("{m}", qs.length), ctx);
        stepLine.hidden = done;
        check.hidden = done;
      }

      function finish() {
        if (done || check.disabled) return;
        done = true;
        var score = 0, blanks = [];
        qs.forEach(function (q, i) {
          var ok = right(i);
          results.push(ok);
          if (ok) score++;
          var given = make ? trays[i].map(function (p) { return p.v; }).join(" + ") + " = " + sum(trays[i]) : val(i);
          blanks.push({ given: given, expected: [String(q.total)], result: ok ? "exact" : "wrong" });
          if (!make) {
            inputs[i].readOnly = true;
            inputs[i].classList.add(ok ? "mo-ok" : "mo-bad");
            if (!ok) inputs[i].parentNode.appendChild(node("span", "mo-fixtext", (ctx.dir === "rtl" ? "← " : "→ ") + q.total));
          }
        });
        if (make) { var bad = results.indexOf(false); if (bad >= 0) cur = bad; }
        box.classList.add("mo-done");
        paint();
        report({ correct: score === qs.length, score: score, max: qs.length, response: make ? "action" : "produced", detail: { blanks: blanks } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
