/* order_write — play.mount(el, variant, ctx, report) (contract §4). Two steps, at 360 px, RTL and LTR:
 *   1. the mixed events in a tray; tapping one puts it in the next numbered place (tapping a placed one sends it
 *      back); "Check" marks each place ✓ / ✗ and shows the right order when it is wrong;
 *   2. the paragraph instruction: the child writes it in the notebook, taps "I've finished", hands the phone over;
 *      the adult presses and holds (C.HOLD_MS) to see the model paragraph and Right / Not yet.
 * One report at the end: {correct, score = order (0|1) + paragraph (0|1), max 2, response "produced",
 * by "parent_tap", detail {given, right, paragraph}}. Lesson text only through textContent; nothing global.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.order_write = SLK.components.order_write || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("order_write " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, win = doc.defaultView || root, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var steps = C.events(v), cards = C.cards(v), n = cards.length;
      var slot = steps.map(function () { return -1; });
      var checked = false, orderOk = false, unlocked = false, done = false;
      var first = C.firstWord(v, ctx);

      function node(tag, cls, text) {
        var x = doc.createElement(tag);
        if (cls) x.className = cls;
        if (text !== undefined) x.textContent = K.digits(text, ctx);
        return x;
      }
      function button(cls, text) { var b = node("button", cls, text); b.type = "button"; return b; }

      var box = node("div", "c-order_write ow-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      var q = box.appendChild(node("p", "ow-q", v.prompt || tx.prompt));
      q.setAttribute("dir", "auto");
      var how = box.appendChild(node("p", "ow-how", C.fill(tx.tap, { first: first })));
      var tray = box.appendChild(node("div", "ow-tray"));
      tray.setAttribute("role", "group");
      var btns = cards.map(function (s, i) {
        var b = button("ow-card", s);
        b.setAttribute("dir", "auto");
        b.addEventListener("click", function () { tap(i); });
        tray.appendChild(b);
        return b;
      });
      var list = box.appendChild(node("ol", "ow-slots"));
      var places = steps.map(function (_, k) {
        var li = node("li", "ow-place");
        li.appendChild(node("span", "ow-num", String(k + 1)));
        var hold = node("div", "ow-hold");
        li.appendChild(hold);
        list.appendChild(li);
        return { li: li, hold: hold };
      });
      var check = box.appendChild(button("ow-check", t("check")));
      var verdict = box.appendChild(node("p", "ow-msg"));
      verdict.setAttribute("aria-live", "polite");

      // step 2: the paragraph
      var part2 = node("div", "ow-part2");
      part2.hidden = true;
      part2.appendChild(node("p", "ow-then", tx.then));
      var w = part2.appendChild(node("p", "ow-w", v.write || ""));
      w.setAttribute("dir", "auto");
      part2.appendChild(node("p", "ow-how", tx.notebook));
      var finished = part2.appendChild(button("ow-done-btn", tx.finished));
      var judge = node("div", "ow-judge");
      judge.hidden = true;
      var give = judge.appendChild(node("p", "ow-give", tx.give));
      var gate = judge.appendChild(button("ow-gate", tx.hold));
      var ask = judge.appendChild(node("p", "ow-ask", tx.ask));
      ask.hidden = true;
      var model = node("div", "ow-modelbox");
      model.hidden = true;
      if (v.model) {
        model.appendChild(node("p", "ow-kh", tx.model));
        model.appendChild(node("p", "ow-model", v.model)).setAttribute("dir", "auto");
      } else model.appendChild(node("p", "ow-kh", tx.hint));
      judge.appendChild(model);
      var row = node("div", "ow-row");
      row.hidden = true;
      var yes = row.appendChild(button("ow-yes", tx.right)), no = row.appendChild(button("ow-no", tx.notyet));
      judge.appendChild(row);
      part2.appendChild(judge);
      box.appendChild(part2);

      function where(i) { return slot.indexOf(i); }
      function tap(i) {
        if (checked) return;
        var k = where(i);
        if (k >= 0) slot[k] = -1;
        else { var free = slot.indexOf(-1); if (free < 0) return; slot[free] = i; }
        paint();
      }
      function paint() {
        cards.forEach(function (s, i) {
          var k = where(i), home = k < 0 ? tray : places[k].hold;
          if (btns[i].parentNode !== home) home.appendChild(btns[i]);
          btns[i].classList.toggle("ow-placed", k >= 0);
        });
        var next = slot.indexOf(-1);
        places.forEach(function (p, k) { p.li.classList.toggle("ow-next", !checked && k === next); });
        var left = slot.filter(function (x) { return x < 0; }).length;
        tray.classList.toggle("ow-empty", left === 0);
        if (!checked) how.textContent = K.digits(left === 0 ? tx.back : C.fill(tx.tap, { first: first }), ctx);
        check.disabled = checked || left > 0;
      }
      var given = [], right = [];
      check.addEventListener("click", function () {
        if (checked || slot.indexOf(-1) >= 0) return;
        checked = true;
        var score = 0;
        slot.forEach(function (i, k) {
          var s = cards[i], ok = steps[k] === s;
          if (ok) score++;
          given.push(s);
          right.push(ok);
          btns[i].disabled = true;
          btns[i].classList.add(ok ? "ow-ok" : "ow-bad");
          if (!ok) places[k].hold.appendChild(node("span", "ow-fix", steps[k]));
        });
        orderOk = score === n;
        verdict.textContent = K.digits(orderOk ? tx.orderOk : tx.orderBad, ctx);
        verdict.classList.add(orderOk ? "ow-good" : "ow-wrong");
        check.hidden = true;
        part2.hidden = false;
        paint();
        try { finished.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
      });

      finished.addEventListener("click", function () {
        if (done || !judge.hidden) return;
        finished.hidden = true;
        judge.hidden = false;
        try { gate.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
      });
      var held = 0, holdTimer = null;
      function unlock() {
        if (unlocked || done) return;
        unlocked = true;
        held = 0;
        gate.hidden = true;
        give.hidden = true;
        ask.hidden = false;
        model.hidden = false;
        row.hidden = false;
      }
      function hold(on) {
        if (unlocked || done || judge.hidden) return;
        if (on) {
          held = Date.now();
          gate.classList.add("ow-holding");
          if (win.setTimeout) holdTimer = win.setTimeout(function () { if (held) unlock(); }, C.HOLD_MS);
        } else {
          var long = held && Date.now() - held >= C.HOLD_MS;
          held = 0;
          gate.classList.remove("ow-holding");
          if (holdTimer && win.clearTimeout) win.clearTimeout(holdTimer);
          holdTimer = null;
          if (long) unlock();
        }
      }
      gate.addEventListener("pointerdown", function (e) { if (e && e.preventDefault) e.preventDefault(); hold(true); });
      ["pointerup", "pointerleave", "pointercancel"].forEach(function (x) { gate.addEventListener(x, function () { hold(false); }); });
      gate.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && !held) hold(true); });
      gate.addEventListener("keyup", function (e) { if (e.key === "Enter" || e.key === " ") hold(false); });
      gate.addEventListener("contextmenu", function (e) { if (e && e.preventDefault) e.preventDefault(); });

      function mark(ok) {
        if (done || !unlocked) return;
        done = true;
        yes.disabled = true;
        no.disabled = true;
        (ok ? yes : no).classList.add("ow-picked");
        box.classList.add("ow-done");
        var score = (orderOk ? 1 : 0) + (ok ? 1 : 0);
        report({ correct: score === 2, score: score, max: 2, response: "produced", by: "parent_tap",
          detail: { given: given, right: right, paragraph: ok ? "right" : "not_yet" } });
      }
      yes.addEventListener("click", function () { mark(true); });
      no.addEventListener("click", function () { mark(false); });

      paint();
      el.appendChild(box);
      return { destroy: function () { done = true; if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
