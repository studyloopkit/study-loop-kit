/* chain — play.mount(el, variant, ctx, report) (contract §4).
 * The cards (mixed, with any wrong ones) sit in a tray; the chain runs down the screen as boxes joined by arrows
 * (the arrow word on each). The first box is given unless `first` is false. Tapping a card puts it in the coloured
 * box (the first empty one); tapping a filled box takes its card back and colours that box; tapping an empty box
 * colours it. "Check" reports once: {correct, score, max (links), response: "selected", detail: {links: [{first,
 * second, right}]}}: each arrow is right when its two boxes hold two steps that follow each other in the chain, so
 * a chain shifted by one box still earns the links it got right. Then every arrow shows ✓ or ✗ and every wrong box
 * its right card. Lesson text is only ever set with textContent. Nothing global is touched.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.chain = SLK.components.chain || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("chain " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var steps = v.steps, cards = v.cards, first = v.first !== false;
      var fill = steps.map(function (s, k) { return k === 0 && first ? -2 : -1; }); // -2 given, -1 empty, else card index
      var active = first ? 1 : 0, done = false;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) { var b = node("button", cls, text); b.type = "button"; return b; }

      var box = node("div", "c-chain chn-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "chn-q", v.prompt || tx.prompt)).setAttribute("dir", "auto");
      box.appendChild(node("p", "chn-how", tx.tap));

      var tray = node("div", "chn-tray");
      tray.setAttribute("role", "group");
      tray.setAttribute("aria-label", K.digits(tx.cards, ctx));
      var cardBtns = cards.map(function (s, i) {
        var b = button("chn-card", s);
        b.setAttribute("dir", "auto");
        b.addEventListener("click", function () { put(i); });
        tray.appendChild(b);
        return b;
      });
      box.appendChild(tray);

      var col = node("ol", "chn-col");
      var arrows = [], slots = steps.map(function (s, k) {
        if (k) {
          var a = node("li", "chn-link");
          a.setAttribute("aria-hidden", "true");
          if (v.arrow) a.appendChild(node("span", "chn-aw", v.arrow)).setAttribute("dir", "auto");
          a.appendChild(node("b", "chn-ah", "↓"));
          col.appendChild(a);
          arrows.push(a);
        }
        var li = node("li", "chn-li");
        var b;
        if (fill[k] === -2) {
          b = node("div", "chn-slot chn-given");
          b.appendChild(node("span", "chn-tag", tx.start));
          b.appendChild(node("span", "chn-txt", s)).setAttribute("dir", "auto");
        } else {
          b = button("chn-slot");
          b.setAttribute("aria-label", K.digits(tx.box.replace("{n}", k + 1), ctx));
          b.appendChild(node("span", "chn-txt")).setAttribute("dir", "auto");
          b.addEventListener("click", function () { slot(k); });
        }
        li.appendChild(b);
        col.appendChild(li);
        return b;
      });
      box.appendChild(col);

      var check = button("chn-check", t("check"));
      check.addEventListener("click", finish);
      box.appendChild(check);

      function firstEmpty(from) {
        for (var j = 0; j < steps.length; j++) {
          var k = (from + j) % steps.length;
          if (fill[k] === -1) return k;
        }
        return -1;
      }

      function put(i) {
        if (done || fill.indexOf(i) >= 0) return;
        var k = fill[active] === -1 ? active : firstEmpty(active);
        if (k < 0) return;
        fill[k] = i;
        var next = firstEmpty(k + 1);
        active = next < 0 ? k : next;
        paint();
      }

      function slot(k) {
        if (done || fill[k] === -2) return;
        if (fill[k] >= 0) fill[k] = -1;
        active = k;
        paint();
      }

      function textAt(k) { return fill[k] === -2 ? steps[0] : fill[k] >= 0 ? cards[fill[k]] : ""; }

      function paint() {
        cardBtns.forEach(function (b, i) {
          var used = fill.indexOf(i) >= 0;
          b.disabled = done || used;
          b.classList.toggle("chn-used", used);
        });
        slots.forEach(function (b, k) {
          if (fill[k] === -2) return;
          b.firstChild.textContent = fill[k] >= 0 ? K.digits(cards[fill[k]], ctx) : "";
          b.classList.toggle("chn-filled", fill[k] >= 0);
          b.classList.toggle("chn-active", !done && k === active && fill[k] === -1);
          b.disabled = done;
        });
        check.disabled = done || fill.indexOf(-1) >= 0;
      }

      function finish() {
        if (done || check.disabled) return;
        done = true;
        var score = 0, links = [];
        for (var k = 0; k + 1 < steps.length; k++) {
          var a = textAt(k), b = textAt(k + 1), right = C.isLink(v, a, b);
          if (right) score++;
          links.push({ first: a, second: b, right: right });
          arrows[k].classList.add(right ? "chn-ok" : "chn-bad");
        }
        slots.forEach(function (b, k) {
          if (fill[k] === -2) return;
          var right = textAt(k) === steps[k];
          b.classList.add(right ? "chn-sok" : "chn-sbad");
          if (!right) b.appendChild(node("span", "chn-fix", steps[k])).setAttribute("dir", "auto");
        });
        box.classList.add("chn-done");
        check.hidden = true;
        paint();
        report({ correct: score === links.length, score: score, max: links.length, response: "selected", detail: { links: links } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
