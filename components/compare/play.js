/* compare — play.mount(el, variant, ctx, report) (contract §4).
 * The table in the lesson's direction: two columns (thing 1 | thing 2); each attribute is a line across both
 * columns above its two cells, so a phone's 360 px give each cell half the width.
 * With tiles (default): one cell is coloured; tapping a word puts it there and colours the next empty cell; tapping
 *   a filled cell takes its word back (that cell becomes the coloured one); tapping an empty cell colours it.
 *   Response "selected".
 * Typed (`typed: true`): a box in each cell, compared with SLK.compare.match; "near" boxes on the first check get
 *   one more try, nothing reported until the final check. Response "produced".
 * "Check" (every cell filled for tiles; at least one written for typed) reports once:
 *   {correct, score (right cells), max (cells), response, detail}. Then each cell shows ✓ or the right word.
 * Lesson text only through textContent. An item with a problem (see sample.js) throws.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.compare = SLK.components.compare || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("compare " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx), th = C.things(v);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var tiles = Array.isArray(v.tiles) ? v.tiles : null;
      var done = false, tries = 0, active = 0;

      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }

      var box = node("div", "c-compare cmp-play" + (tiles ? " cmp-tap" : " cmp-typed"));
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "cmp-q", C.prompt(v, ctx))).setAttribute("dir", "auto");
      box.appendChild(node("p", "cmp-how", tiles ? tx.tap : tx.type));

      var tbl = node("table", "cmp-grid");
      var thead = node("thead"), hr = node("tr");
      th.forEach(function (x) { var h = node("th", null, x); h.setAttribute("dir", "auto"); hr.appendChild(h); });
      thead.appendChild(hr);
      tbl.appendChild(thead);
      var tbody = node("tbody");
      tbl.appendChild(tbody);

      var cells = []; // {alts, el, td, value, tile, label}
      v.table.forEach(function (r) {
        // on a phone the attribute is a line of its own above its two cells: two wide columns, words never cut
        var ar = node("tr", "cmp-attr-row");
        var a = node("th", "cmp-attr", r.attr);
        a.setAttribute("colspan", "2");
        a.setAttribute("scope", "colgroup");
        a.setAttribute("dir", "auto");
        ar.appendChild(a);
        tbody.appendChild(ar);
        var tr = node("tr");
        r.cells.forEach(function (alts, ci) {
          var td = node("td");
          var c = { alts: alts, td: td, value: "", tile: -1,
            label: K.digits(C.fill(tx.cell, { row: r.attr, thing: th[ci] }), ctx) };
          if (tiles) {
            c.el = node("button", "cmp-slot");
            c.el.type = "button";
            c.el.addEventListener("click", function () { slot(cells.indexOf(c)); });
          } else {
            c.el = doc.createElement("input");
            c.el.type = "text";
            c.el.className = "cmp-in";
            c.el.setAttribute("dir", "auto");
            c.el.setAttribute("autocomplete", "off");
            c.el.setAttribute("autocapitalize", "off");
            c.el.setAttribute("autocorrect", "off");
            c.el.spellcheck = false;
            c.el.addEventListener("input", function () { c.value = c.el.value; c.el.classList.remove("cmp-near"); paint(); });
            c.el.addEventListener("keydown", function (e) {
              if (e.key !== "Enter") return;
              e.preventDefault();
              var k = cells.indexOf(c);
              if (k + 1 < cells.length) cells[k + 1].el.focus();
              else if (!check.disabled) finish();
            });
          }
          c.el.setAttribute("aria-label", c.label);
          td.appendChild(c.el);
          tr.appendChild(td);
          cells.push(c);
        });
        tbody.appendChild(tr);
      });
      var scroll = node("div", "cmp-scroll");
      scroll.appendChild(tbl);
      box.appendChild(scroll);

      var tileBtns = [], bank = null;
      if (tiles) {
        bank = node("div", "cmp-bank");
        bank.setAttribute("role", "group");
        bank.setAttribute("aria-label", K.digits(tx.bank, ctx));
        tileBtns = tiles.map(function (w, i) {
          var b = node("button", "cmp-tile", w);
          b.type = "button";
          b.setAttribute("dir", "auto");
          b.addEventListener("click", function () { put(i); });
          bank.appendChild(b);
          return b;
        });
        box.appendChild(bank);
      }

      var msg = node("p", "cmp-msg");
      msg.setAttribute("aria-live", "polite");
      msg.hidden = true;
      box.appendChild(msg);

      var check = node("button", "cmp-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function firstEmpty(from) {
        for (var k = 0; k < cells.length; k++) {
          var j = (from + k) % cells.length;
          if (cells[j].tile < 0) return j;
        }
        return -1;
      }

      function put(i) {
        if (done) return;
        var target = cells[active] && cells[active].tile < 0 ? active : firstEmpty(active);
        if (target < 0) return;
        cells[target].tile = i;
        cells[target].value = tiles[i];
        var next = firstEmpty(target + 1);
        active = next < 0 ? target : next;
        paint();
      }

      function slot(k) {
        if (done || k < 0) return;
        if (cells[k].tile >= 0) { cells[k].tile = -1; cells[k].value = ""; }
        active = k;
        paint();
      }

      function paint() {
        if (tiles) {
          var used = cells.map(function (c) { return c.tile; });
          tileBtns.forEach(function (b, i) {
            var u = used.indexOf(i) >= 0;
            b.disabled = done || u;
            b.classList.toggle("cmp-used", u);
          });
          cells.forEach(function (c, k) {
            c.el.textContent = c.tile >= 0 ? K.digits(tiles[c.tile], ctx) : "";
            c.el.classList.toggle("cmp-filled", c.tile >= 0);
            c.el.classList.toggle("cmp-active", !done && k === active && c.tile < 0);
          });
          check.disabled = done || cells.some(function (c) { return c.tile < 0; });
          bank.classList.toggle("cmp-all-used", used.every(function (u) { return u >= 0; }));
        } else {
          check.disabled = done || !cells.some(function (c) { return c.value.trim() !== ""; });
        }
      }

      function finish() {
        if (done || check.disabled) return;
        tries++;
        var res = cells.map(function (c) {
          if (tiles) return C.norm(c.value) && c.alts.some(function (a) { return C.norm(a) === C.norm(c.value); }) ? "exact" : "wrong";
          return C.match(c.value, c.alts, ctx);
        });
        if (!tiles && tries === 1 && res.indexOf("near") >= 0) {
          cells.forEach(function (c, k) { c.el.classList.toggle("cmp-near", res[k] === "near"); });
          msg.textContent = tx.near;
          msg.hidden = false;
          try { cells[res.indexOf("near")].el.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
          return;
        }
        done = true;
        msg.hidden = true;
        var score = 0;
        cells.forEach(function (c, k) {
          var ok = res[k] === "exact";
          if (ok) score++;
          c.el.classList.remove("cmp-near", "cmp-active");
          c.el.classList.add(ok ? "cmp-ok" : "cmp-bad");
          if (tiles) c.el.disabled = true; else c.el.readOnly = true;
          if (!ok) {
            var fix = node("span", "cmp-fix", c.alts[0]);
            fix.setAttribute("dir", "auto");
            c.td.appendChild(fix);
          }
        });
        box.classList.add("cmp-done");
        check.hidden = true;
        paint();
        report({
          correct: score === cells.length, score: score, max: cells.length,
          response: tiles ? "selected" : "produced",
          detail: { tries: tries, cells: cells.map(function (c, k) { return { cell: c.label, given: c.value, expected: c.alts.slice(), result: res[k] }; }) }
        });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
