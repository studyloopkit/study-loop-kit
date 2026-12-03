/* match — play.mount(el, variant, ctx, report) (contract §4).
 * Two columns of buttons (the first at the start of the reading direction: on the right in Arabic). The child taps a
 * text in one column, then its partner in the other (either column first). A link shows the same number and colour on
 * both texts; tapping a linked text undoes its link. "Check" reports once: {correct, score, max, response: "selected",
 * detail}, score = right links. Then each first text shows ✓ or ✗ with its right partner. Lesson text is only ever
 * set with textContent. Nothing global is touched.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.match = SLK.components.match || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx), heads = C.heads(v);
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      var b = C.board(v), n = b.first.length;
      var link = b.first.map(function () { return -1; }); // first i -> second j
      var sel = null, done = false;

      function node(tag, cls, text) {
        var x = doc.createElement(tag);
        if (cls) x.className = cls;
        if (text !== undefined) x.textContent = K.digits(text, ctx);
        return x;
      }

      var box = node("div", "c-match mt-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "mt-q", v.prompt || tx.prompt));
      var how = node("p", "mt-how", tx.tap);
      box.appendChild(how);

      var grid = node("div", "mt-cols");
      box.appendChild(grid);
      var colA = node("div", "mt-col mt-cola"), colB = node("div", "mt-col mt-colb");
      colA.setAttribute("role", "group");
      colB.setAttribute("role", "group");
      if (heads) {
        colA.appendChild(node("p", "mt-head", heads[0]));
        colB.appendChild(node("p", "mt-head", heads[1]));
      }
      grid.appendChild(colA);
      grid.appendChild(colB);

      function button(col, text, side, i) {
        var x = node("button", "mt-item");
        x.type = "button";
        x.setAttribute("aria-pressed", "false");
        var badge = node("span", "mt-badge");
        badge.setAttribute("aria-hidden", "true");
        x.appendChild(badge);
        x.appendChild(node("span", "mt-text", text));
        x.addEventListener("click", function () { if (side === "a") tapA(i); else tapB(i); });
        col.appendChild(x);
        return { btn: x, badge: badge };
      }
      var A = b.first.map(function (s, i) { return button(colA, s, "a", i); });
      var B = b.second.map(function (s, j) { return button(colB, s, "b", j); });

      var check = node("button", "mt-check", t("check"));
      check.type = "button";
      check.addEventListener("click", finish);
      box.appendChild(check);

      function owner(j) { return link.indexOf(j); }

      function join(i, j) {
        var old = owner(j);
        if (old >= 0) link[old] = -1;
        link[i] = j;
        sel = null;
      }

      function tapA(i) {
        if (done) return;
        if (sel && sel.side === "b") join(i, sel.i);
        else if (link[i] >= 0) { link[i] = -1; sel = { side: "a", i: i }; }
        else sel = sel && sel.side === "a" && sel.i === i ? null : { side: "a", i: i };
        paint();
      }

      function tapB(j) {
        if (done) return;
        if (sel && sel.side === "a") join(sel.i, j);
        else if (owner(j) >= 0) { link[owner(j)] = -1; sel = { side: "b", i: j }; }
        else sel = sel && sel.side === "b" && sel.i === j ? null : { side: "b", i: j };
        paint();
      }

      function color(x, i) {
        for (var c = 0; c < 8; c++) x.classList.remove("mt-c" + c);
        if (i >= 0) x.classList.add("mt-c" + (i % 8));
      }

      function paint() {
        A.forEach(function (a, i) {
          var on = sel && sel.side === "a" && sel.i === i;
          a.badge.textContent = K.digits(String(i + 1), ctx);
          a.btn.classList.toggle("mt-sel", !!on);
          a.btn.classList.toggle("mt-linked", link[i] >= 0);
          a.btn.setAttribute("aria-pressed", on ? "true" : "false");
          // the badge is hidden from screen readers: the link number is said with the text
          if (!done) a.btn.setAttribute("aria-label", K.digits(b.first[i], ctx) + (link[i] >= 0 ? " (" + K.digits(String(i + 1), ctx) + ")" : ""));
          color(a.btn, link[i] >= 0 ? i : -1);
        });
        B.forEach(function (x, j) {
          var on = sel && sel.side === "b" && sel.i === j, i = owner(j);
          x.badge.textContent = i >= 0 ? K.digits(String(i + 1), ctx) : "";
          x.btn.classList.toggle("mt-sel", !!on);
          x.btn.classList.toggle("mt-linked", i >= 0);
          x.btn.setAttribute("aria-pressed", on ? "true" : "false");
          x.btn.setAttribute("aria-label", K.digits(b.second[j], ctx) + (i >= 0 ? " (" + K.digits(String(i + 1), ctx) + ")" : ""));
          color(x.btn, i);
        });
        box.classList.toggle("mt-picking", !!sel);
        var left = link.filter(function (j) { return j < 0; }).length;
        if (!done) how.textContent = K.digits(left === 0 ? tx.undo : tx.tap, ctx);
        check.disabled = done || left > 0;
      }

      function finish() {
        if (done || link.indexOf(-1) >= 0) return;
        done = true;
        sel = null;
        var score = 0, links = [];
        A.forEach(function (a, i) {
          var j = link[i], ok = j === b.partner[i];
          if (ok) score++;
          links.push({ first: b.first[i], second: b.second[j], right: ok });
          a.btn.disabled = true;
          a.btn.classList.add(ok ? "mt-ok" : "mt-bad");
          a.btn.setAttribute("aria-label", K.digits(b.first[i], ctx) + (ok ? " ✓" : " ✗ → " + K.digits(b.second[b.partner[i]], ctx)));
          if (!ok) a.btn.appendChild(node("span", "mt-fix", b.second[b.partner[i]]));
        });
        B.forEach(function (x) { x.btn.disabled = true; });
        box.classList.add("mt-done");
        check.hidden = true;
        how.textContent = K.digits(tx.tap, ctx);
        paint();
        report({ correct: score === n, score: score, max: n, response: "selected", detail: { links: links } });
      }

      paint();
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
