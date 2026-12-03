/* fact — play.mount(el, variant, ctx, report) (contract §4). "Recall, then reveal."
 * The child sees the front and says the answer aloud. "I turn the card" shows the back (and the example).
 * Then the adult taps "Right" or "Not yet": one report {correct, score 1|0, max 1, response: "produced",
 * by: "parent_tap", support: "oral_only", detail: {judged: "right" | "not_yet"}}. The answer is spoken, so the
 * adult judges it, and a spoken answer is not a written one (contract §5 support "oral_only"; the shell decides).
 * Taps on Right / Not yet in the first 350 ms after the turn are ignored (a double tap must not judge the card).
 * Lesson text is only ever set with textContent. Nothing global is touched.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.fact = SLK.components.fact || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx);
      var done = false, turnedAt = 0;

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

      var box = node("div", "c-fact fc-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "fc-how", tx.play));

      var card = node("div", "fc-card");
      card.appendChild(node("p", "fc-front", v.front));
      var back = node("div", "fc-backside");
      back.hidden = true;
      back.appendChild(node("p", "fc-back", v.back));
      if (v.example) {
        var ex = node("p", "fc-ex");
        ex.appendChild(node("b", null, tx.example + " "));
        ex.appendChild(doc.createTextNode(K.digits(v.example, ctx)));
        back.appendChild(ex);
      }
      card.appendChild(back);
      box.appendChild(card);

      var turn = button("fc-turn", tx.turn);
      box.appendChild(turn);

      var judge = node("div", "fc-judge");
      judge.hidden = true;
      judge.appendChild(node("p", "fc-ask", tx.ask));
      var row = node("div", "fc-row");
      var yes = button("fc-yes", tx.right), no = button("fc-no", tx.notyet);
      row.appendChild(yes);
      row.appendChild(no);
      judge.appendChild(row);
      box.appendChild(judge);

      turn.addEventListener("click", function () {
        if (done) return;
        back.hidden = false;
        card.classList.add("fc-turned");
        turn.hidden = true;
        judge.hidden = false;
        turnedAt = Date.now();
        try { yes.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
      });

      // a double tap (or a held Enter key) on "I turn the card" must not also judge the card
      function mark(right) {
        if (done || Date.now() - turnedAt < 350) return;
        done = true;
        yes.disabled = true;
        no.disabled = true;
        (right ? yes : no).classList.add("fc-picked");
        box.classList.add("fc-done");
        report({ correct: right, score: right ? 1 : 0, max: 1, response: "produced", by: "parent_tap", support: "oral_only",
          detail: { judged: right ? "right" : "not_yet" } });
      }
      yes.addEventListener("click", function () { mark(true); });
      no.addEventListener("click", function () { mark(false); });

      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
