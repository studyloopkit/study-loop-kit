/* classify — play.mount(el, variant, ctx, report) (contract §4).
 * Tap a card, then tap its group (drag and drop also works with a mouse). Tap a placed card to move it again.
 * "Check" reports once: {correct, score, max, response: "selected", detail}. Then the cards show right/wrong
 * and nothing can be moved. Lesson text is only ever set with textContent. Nothing global is touched.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.classify = SLK.components.classify || {};

  var HOW = {
    ar: "أَلْمِسُ بِطاقَةً، ثُمَّ أَلْمِسُ مَجْموعَتَها.",
    fr: "Je touche une étiquette, puis son groupe.",
    en: "I tap a card, then its group."
  };

  C.play = {
    mount: function (el, v, ctx, report) {
      var doc = el.ownerDocument, K = SLK.kit;
      var lang = String(ctx.lang || "ar").slice(0, 2).toLowerCase();
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var groups = C.groupNames(v), cards = C.cards(v);
      var place = cards.map(function () { return -1; });
      var sel = -1, done = false;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }

      var box = node("div", "c-classify cl-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "cl-q", v.prompt || C.text(ctx).prompt));
      var how = node("p", "cl-how", HOW[lang] || HOW.en);
      box.appendChild(how);

      var tray = node("div", "cl-tray");
      tray.setAttribute("role", "group");
      box.appendChild(tray);

      var cardBtns = cards.map(function (m, i) {
        var b = node("button", "cl-card", m);
        b.type = "button";
        b.setAttribute("aria-pressed", "false");
        b.draggable = true;
        b.addEventListener("click", function (e) {
          e.stopPropagation();
          // another card is chosen and this one sits in a group: the tap means "put it in this group"
          if (sel >= 0 && sel !== i && place[i] >= 0) put(place[i]);
          else pick(i);
        });
        b.addEventListener("dragstart", function (e) {
          if (done) { e.preventDefault(); return; }
          sel = i; paint();
          try { e.dataTransfer.setData("text/plain", String(i)); e.dataTransfer.effectAllowed = "move"; } catch (x) { /* old browsers */ }
        });
        tray.appendChild(b);
        return b;
      });

      var zone = node("div", "cl-groups cl-n" + groups.length);
      box.appendChild(zone);
      var drops = groups.map(function (g, gi) {
        var gb = node("div", "cl-group");
        gb.setAttribute("role", "button");
        gb.tabIndex = 0;
        gb.setAttribute("aria-label", K.digits(g, ctx));
        gb.appendChild(node("span", "cl-gname", g));
        var drop = node("div", "cl-drop");
        gb.appendChild(drop);
        gb.addEventListener("click", function () { put(gi); });
        gb.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); put(gi); }
        });
        gb.addEventListener("dragover", function (e) { if (!done) e.preventDefault(); });
        gb.addEventListener("drop", function (e) { e.preventDefault(); put(gi); });
        zone.appendChild(gb);
        return { box: gb, drop: drop };
      });
      // tapping the tray with a placed card selected sends it back
      tray.addEventListener("click", function () { if (sel >= 0 && place[sel] >= 0) { place[sel] = -1; sel = -1; paint(); } });
      tray.addEventListener("dragover", function (e) { if (!done) e.preventDefault(); });
      tray.addEventListener("drop", function (e) { e.preventDefault(); if (sel >= 0) { place[sel] = -1; sel = -1; paint(); } });

      var check = node("button", "cl-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function pick(i) {
        if (done) return;
        sel = sel === i ? -1 : i;
        paint();
      }

      function put(gi) {
        if (done) return;
        if (sel < 0) {
          how.classList.remove("cl-nudge");
          void how.offsetWidth; // restart the nudge animation
          how.classList.add("cl-nudge");
          return;
        }
        place[sel] = gi;
        sel = -1;
        paint();
      }

      function paint() {
        cards.forEach(function (_, i) {
          var b = cardBtns[i], home = place[i] < 0 ? tray : drops[place[i]].drop;
          if (b.parentNode !== home) home.appendChild(b);
          b.setAttribute("aria-pressed", sel === i ? "true" : "false");
          b.classList.toggle("cl-sel", sel === i);
        });
        box.classList.toggle("cl-picking", sel >= 0);
        var left = place.filter(function (p) { return p < 0; }).length;
        check.disabled = done || left > 0;
        tray.classList.toggle("cl-empty", left === 0);
      }

      function finish() {
        if (done || place.some(function (p) { return p < 0; })) return;
        done = true;
        var score = 0, detail = [];
        cards.forEach(function (m, i) {
          var ok = C.groupsOf(v, m), g = groups[place[i]], right = ok.indexOf(g) >= 0;
          if (right) score++;
          detail.push({ card: m, group: g, right: right });
          var b = cardBtns[i];
          b.disabled = true;
          b.draggable = false;
          b.classList.add(right ? "cl-ok" : "cl-bad");
          b.setAttribute("aria-label", K.digits(m, ctx) + (right ? " ✓" : " ✗ → " + K.digits(ok.join(" / "), ctx)));
          if (!right) b.appendChild(node("span", "cl-fix", ok.join(" / ")));
        });
        drops.forEach(function (d) { d.box.tabIndex = -1; d.box.setAttribute("aria-disabled", "true"); });
        box.classList.add("cl-done");
        check.hidden = true;
        paint();
        report({ correct: score === cards.length, score: score, max: cards.length, response: "selected",
          detail: { placed: detail } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
