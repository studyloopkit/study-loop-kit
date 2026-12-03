/* label_image — play.mount(el, variant, ctx, report) (contract §4).
 * The picture with a numbered button (44 px) on each asked spot, the names to place below it, then one row per
 * number. Tap a name, then its number on the picture or its row; or drag the name onto a number (pointer events:
 * touch and mouse). Tap a placed name (in the box or on a row) to pick it up again. Spots that are not asked show
 * their name already. "Check" reports once: {correct, score, max (asked spots), response: "selected",
 * detail: {placed: [{card, group: "<number>", right}]}}. Then each row shows ✓ or the right name.
 * No picture address (ctx.assetUrl gives none) -> throws: the shell skips the item and lists it; a picture that
 * fails to open says so plainly in its place. Lesson text is only ever set with textContent. Nothing global.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.label_image = SLK.components.label_image || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("label_image " + (v.id || "") + ": " + v.problem);
      var url = C.url(v, ctx);
      if (!url) throw new Error("label_image " + (v.id || "") + ": the picture " + String(v.image || "") + " is not on this device");
      var doc = el.ownerDocument, win = doc.defaultView || root, K = SLK.kit, tx = C.text(ctx);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var tiles = v.tiles.slice(), spots = v.spots;
      var place = spots.map(function () { return -1; }); // spot -> tile index
      var sel = -1, done = false, swallow = false;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      function button(cls, text) { var b = node("button", cls, text); b.type = "button"; return b; }
      function label(k) { return K.digits(tx.spot.replace("{n}", spots[k].n), ctx); }

      var box = node("div", "c-label_image lbl-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "lbl-q", v.prompt || tx.prompt)).setAttribute("dir", "auto");
      var how = node("p", "lbl-how", tx.tap);
      box.appendChild(how);

      // ---- the picture and its numbers (positions are % of the picture box, from the left: dir ltr)
      var fig = node("figure", "lbl-fig lbl-fig-play");
      var pic = node("div", "lbl-pic");
      pic.setAttribute("dir", "ltr");
      var img = doc.createElement("img");
      img.src = url; // an address from the app (data: picture or the lesson folder), never lesson HTML
      img.alt = K.digits(v.alt || "", ctx);
      img.draggable = false;
      pic.appendChild(img);
      var marks = spots.map(function (s, k) {
        var m;
        if (s.ask) {
          m = button("lbl-mk");
          m.setAttribute("aria-label", label(k));
          m.setAttribute("data-spot", String(k));
          m.addEventListener("click", function () { target(k); });
        } else {
          m = node("span", "lbl-mk lbl-mk-given");
          m.setAttribute("aria-hidden", "true");
        }
        m.appendChild(node("span", "lbl-dot", String(s.n)));
        // the 44 px button stays inside the picture, even for a spot on its edge (no sideways scroll at 360 px)
        m.style.left = "clamp(22px, " + C.num(s.x) + "%, calc(100% - 22px))";
        m.style.top = "clamp(22px, " + C.num(s.y) + "%, calc(100% - 22px))";
        pic.appendChild(m);
        return m;
      });
      fig.appendChild(pic);
      box.appendChild(fig);
      img.addEventListener("error", function () {
        // the address was given but the file does not open: say it plainly; the rows still work
        fig.textContent = "";
        fig.className = "lbl-nopic";
        fig.appendChild(node("p", "lbl-miss", tx.broken));
        if (v.alt) fig.appendChild(node("p", "lbl-alt", v.alt)).setAttribute("dir", "auto");
      });

      // ---- the names to place
      var bank = node("div", "lbl-bank");
      bank.setAttribute("role", "group");
      bank.setAttribute("aria-label", K.digits(tx.bank, ctx));
      var tileBtns = tiles.map(function (w, i) {
        var b = button("lbl-tile", w);
        b.setAttribute("dir", "auto");
        b.addEventListener("click", function () {
          if (swallow) { swallow = false; return; }
          pick(i);
        });
        b.addEventListener("pointerdown", function (e) { dragStart(e, i, b); });
        bank.appendChild(b);
        return b;
      });
      box.appendChild(bank);

      // ---- one row per number
      var list = node("ol", "lbl-rows");
      var rows = spots.map(function (s, k) {
        var li = node("li", "lbl-li");
        var r = s.ask ? button("lbl-row") : node("div", "lbl-row lbl-row-given");
        r.appendChild(node("b", "lbl-n", String(s.n)));
        var word = node("span", "lbl-word", s.ask ? "" : s.text);
        word.setAttribute("dir", "auto");
        r.appendChild(word);
        if (s.ask) {
          r.setAttribute("aria-label", label(k));
          r.setAttribute("data-spot", String(k));
          r.addEventListener("click", function () { target(k); });
        }
        li.appendChild(r);
        list.appendChild(li);
        return { li: li, btn: r, word: word };
      });
      box.appendChild(list);

      var check = button("lbl-check", t("check"));
      check.addEventListener("click", finish);
      box.appendChild(check);

      function spotOf(i) { return place.indexOf(i); }

      function nudge() {
        how.classList.remove("lbl-nudge");
        void how.offsetWidth; // restart the animation
        how.classList.add("lbl-nudge");
      }

      function pick(i) {
        if (done) return;
        var k = spotOf(i);
        if (k >= 0) { place[k] = -1; sel = i; } // a placed name is picked up again
        else sel = sel === i ? -1 : i;
        paint();
      }

      function target(k) {
        if (done || !spots[k].ask) return;
        if (sel >= 0) {
          var from = spotOf(sel);
          if (from >= 0) place[from] = -1;
          place[k] = sel; // a name already there goes back to the box
          sel = -1;
        } else if (place[k] >= 0) {
          sel = place[k];
          place[k] = -1;
        } else {
          nudge();
          return;
        }
        paint();
      }

      // ---- drag a name onto a number (touch and mouse); a short move is a tap
      var drag = null;
      function dragStart(e, i, b) {
        if (done || (e.button !== undefined && e.button !== 0)) return;
        drag = { i: i, b: b, x: e.clientX, y: e.clientY, on: false, ghost: null, id: e.pointerId };
        try { b.setPointerCapture(e.pointerId); } catch (x) { /* old browsers */ }
      }
      function dragMove(e) {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.on) {
          if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 10) return;
          drag.on = true;
          drag.ghost = node("span", "lbl-ghost", tiles[drag.i]);
          box.appendChild(drag.ghost);
          sel = drag.i;
          paint();
        }
        e.preventDefault();
        drag.ghost.style.left = e.clientX + "px";
        drag.ghost.style.top = e.clientY + "px";
        hover(e);
      }
      function hover(e) {
        var hit = at(e);
        marks.concat(rows.map(function (r) { return r.btn; })).forEach(function (m) { m.classList.toggle("lbl-over", m === hit || (hit && m.getAttribute("data-spot") === hit.getAttribute("data-spot"))); });
      }
      function at(e) {
        var n = doc.elementFromPoint ? doc.elementFromPoint(e.clientX, e.clientY) : null;
        while (n && n !== box && !(n.getAttribute && n.getAttribute("data-spot") !== null)) n = n.parentNode;
        return n && n !== box && n.getAttribute ? n : null;
      }
      function dragEnd(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var d = drag;
        drag = null;
        if (!d.on) return; // a tap: the click does the work
        swallow = true;
        win.setTimeout(function () { swallow = false; }, 400);
        if (d.ghost && d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
        var hit = e.type === "pointerup" ? at(e) : null;
        marks.concat(rows.map(function (r) { return r.btn; })).forEach(function (m) { m.classList.remove("lbl-over"); });
        if (hit) target(Number(hit.getAttribute("data-spot")));
        else { sel = -1; paint(); }
      }
      box.addEventListener("pointermove", dragMove);
      box.addEventListener("pointerup", dragEnd);
      box.addEventListener("pointercancel", dragEnd);

      function paint() {
        tileBtns.forEach(function (b, i) {
          var used = spotOf(i) >= 0;
          b.classList.toggle("lbl-used", used);
          b.classList.toggle("lbl-sel", sel === i);
          b.setAttribute("aria-pressed", sel === i ? "true" : "false");
          b.disabled = done;
        });
        spots.forEach(function (s, k) {
          if (!s.ask) return;
          var filled = place[k] >= 0;
          rows[k].word.textContent = filled ? K.digits(tiles[place[k]], ctx) : "";
          rows[k].btn.classList.toggle("lbl-filled", filled);
          marks[k].classList.toggle("lbl-filled", filled);
          rows[k].btn.disabled = done;
          marks[k].disabled = done;
        });
        box.classList.toggle("lbl-picking", sel >= 0);
        check.disabled = done || spots.some(function (s, k) { return s.ask && place[k] < 0; });
      }

      function finish() {
        if (done || check.disabled) return;
        done = true;
        sel = -1;
        var score = 0, max = 0, placed = [];
        spots.forEach(function (s, k) {
          if (!s.ask) return;
          max++;
          var given = place[k] >= 0 ? tiles[place[k]] : "", right = given === s.text;
          if (right) score++;
          placed.push({ card: given, group: String(s.n), right: right });
          rows[k].btn.classList.add(right ? "lbl-ok" : "lbl-bad");
          marks[k].classList.add(right ? "lbl-ok" : "lbl-bad");
          if (!right) {
            var fix = node("span", "lbl-fix", s.text);
            fix.setAttribute("dir", "auto");
            rows[k].btn.appendChild(fix);
          }
        });
        box.classList.add("lbl-done");
        bank.hidden = true; // every name is on a row now
        check.hidden = true;
        paint();
        report({ correct: score === max, score: score, max: max, response: "selected", detail: { placed: placed } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { drag = null; if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
