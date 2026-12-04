/* sequence — play.mount(el, variant, ctx, report) (contract §4).
 * The mixed cards sit in a tray; numbered places run below (one column on a phone, one row in the reading direction
 * on a wide screen: in Arabic the first place is on the right). Tapping a card puts it in the first empty place;
 * tapping a placed card sends it back. "Check" reports once: {correct, score, max, response: "selected", detail},
 * score = cards in their right place. Then each place shows ✓ or ✗ with the right card. Lesson text is only ever
 * set with textContent. Nothing global is touched.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.sequence = SLK.components.sequence || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx), e = C.ends(v, ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var steps = C.steps(v), cards = C.cards(v), n = cards.length;
      var slot = steps.map(function () { return -1; }); // slot -> card index
      var done = false;

      function node(tag, cls, text) {
        var x = doc.createElement(tag);
        if (cls) x.className = cls;
        if (text !== undefined) x.textContent = K.digits(text, ctx);
        return x;
      }

      var box = node("div", "c-sequence sq-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "sq-q", v.prompt || tx.prompt));
      var how = node("p", "sq-how", C.fill(tx.tap, { first: e.first, last: e.last, n: n }));
      box.appendChild(how);

      var tray = node("div", "sq-tray");
      tray.setAttribute("role", "group");
      box.appendChild(tray);

      var btns = cards.map(function (s, i) {
        var b = node("button", "sq-card", s);
        b.type = "button";
        b.addEventListener("click", function () { tap(i); });
        tray.appendChild(b);
        return b;
      });

      var list = node("ol", "sq-slots");
      // a time line runs the way the country draws it (SLK.conventions: dz oldest on the right), else the reading way
      var tdir = v.timeline && SLK.conventions ? SLK.conventions.timelineDir(ctx) : ctx.dir;
      if (tdir && tdir !== (ctx.dir || "rtl")) list.setAttribute("dir", tdir);
      box.appendChild(list);
      var places = steps.map(function (_, k) {
        var li = node("li", "sq-place");
        var num = node("span", "sq-num", String(k + 1));
        li.appendChild(num);
        var hold = node("div", "sq-hold");
        li.appendChild(hold);
        if (k === 0 || k === n - 1) {
          var tag = node("span", "sq-endtag" + (k === 0 ? "" : " sq-last"), k === 0 ? e.first : e.last);
          li.appendChild(tag);
        }
        list.appendChild(li);
        return { li: li, hold: hold };
      });

      var check = node("button", "sq-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function where(i) { return slot.indexOf(i); }

      function tap(i) {
        if (done) return;
        // moving a focused button in the page drops its focus: give it back, so a keyboard user can go on
        var had = doc.activeElement === btns[i];
        var k = where(i);
        if (k >= 0) slot[k] = -1; // a placed card goes back to the tray
        else {
          var free = slot.indexOf(-1);
          if (free < 0) return;
          slot[free] = i;
        }
        paint();
        if (!had) return;
        // placed: go on with the next card in the tray (or "Check"); sent back: stay on it
        var to = k >= 0 ? btns[i] : (tray.querySelector(".sq-card") || (check.disabled ? btns[i] : check));
        try { to.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
      }

      function paint() {
        cards.forEach(function (s, i) {
          var k = where(i), home = k < 0 ? tray : places[k].hold;
          if (btns[i].parentNode !== home) home.appendChild(btns[i]);
          btns[i].classList.toggle("sq-placed", k >= 0);
          btns[i].setAttribute("aria-label", K.digits(s, ctx) + (k >= 0 ? " (" + K.digits(String(k + 1), ctx) + ")" : ""));
        });
        var next = slot.indexOf(-1);
        places.forEach(function (p, k) { p.li.classList.toggle("sq-next", !done && k === next); });
        var left = slot.filter(function (x) { return x < 0; }).length;
        tray.classList.toggle("sq-empty", left === 0);
        how.textContent = K.digits(left === 0 && !done ? tx.back : C.fill(tx.tap, { first: e.first, last: e.last, n: n }), ctx);
        check.disabled = done || left > 0;
      }

      function finish() {
        if (done || slot.indexOf(-1) >= 0) return;
        done = true;
        var score = 0, given = [], right = [];
        slot.forEach(function (i, k) {
          var s = cards[i], ok = steps[k] === s;
          if (ok) score++;
          given.push(s);
          right.push(ok);
          var b = btns[i];
          b.disabled = true;
          b.classList.add(ok ? "sq-ok" : "sq-bad");
          b.setAttribute("aria-label", K.digits(s, ctx) + (ok ? " ✓" : " ✗ → " + K.digits(steps[k], ctx)));
          if (!ok) places[k].hold.appendChild(node("span", "sq-fix", steps[k]));
          places[k].li.classList.add(ok ? "sq-pok" : "sq-pbad");
        });
        box.classList.add("sq-done");
        check.hidden = true;
        how.textContent = K.digits(C.fill(tx.tap, { first: e.first, last: e.last, n: n }), ctx);
        paint();
        report({ correct: score === n, score: score, max: n, response: "selected",
          detail: { given: given, right: right } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
