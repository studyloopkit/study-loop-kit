/* quran — play.mount(el, variant, ctx, report) (contract §4). The device never reads a verse aloud (component.json
 * "listen": false). Text is set with textContent only, exactly as bundled.
 *   recite    the surah's name and verses' numbers; the verses stay hidden until the adult shows them; the adult
 *             judges: one report {score 1|0, max 1, response "produced", support "oral_only", by "parent_tap"}
 *   complete  the verses with a box for each hidden word; Check compares the letters (vowel marks, alef and hamza
 *             forms, the Uthmani spelling ignored): {score = right words, max = hidden words}
 *   write     the verses to copy in the notebook, then the adult judges (by "parent_tap")
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.quran = SLK.components.quran || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("quran " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx), done = false;
      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = text;
        return n;
      }
      function button(cls, text) { var b = node("button", "qr-btn " + cls, text); b.type = "button"; return b; }
      function send(r) { if (done) return; done = true; report(r); }

      var box = node("div", "c-quran qr-play");
      box.setAttribute("dir", ctx.dir);
      box.appendChild(node("p", "qr-q", K.digits(v.prompt || tx[v.task] || tx.recite, ctx)));
      var head = node("div", "qr-head");
      var nm = node("b", "qr-name", v.name);
      nm.setAttribute("lang", "ar");
      nm.setAttribute("dir", "rtl");
      head.appendChild(nm);
      var a = v.from || 1, b = v.to || a;
      head.appendChild(node("span", "qr-range", K.digits(b > a ? tx.verses + " " + a + "-" + b : tx.verse + " " + a, ctx)));
      box.appendChild(head);

      var inputs = [];
      function versesNode(withInputs) {
        var t = node("div", "qr-text");
        t.setAttribute("lang", "ar");
        t.setAttribute("dir", "rtl");
        if (v.basmala) t.appendChild(node("p", "qr-bas", v.basmala));
        v.verses.forEach(function (x, i) {
          var p = node("p", "qr-v");
          (v.words[i] || []).forEach(function (w, j) {
            if (j) p.appendChild(doc.createTextNode(" "));
            if (w.blank && withInputs) {
              var inp = node("input", "qr-in");
              inp.type = "text";
              inp.setAttribute("dir", "rtl");
              inp.setAttribute("autocomplete", "off");
              inp.setAttribute("aria-label", tx.complete);
              inputs.push({ el: inp, word: w.w });
              p.appendChild(inp);
            } else p.appendChild(doc.createTextNode(w.w));
          });
          p.appendChild(doc.createTextNode(" "));
          var n = node("span", "qr-n", K.digits(String(x.n), ctx));
          n.setAttribute("dir", "ltr");
          p.appendChild(n);
          t.appendChild(p);
        });
        return t;
      }

      function judge(extra) {
        var j = node("div", "qr-judge");
        j.appendChild(node("p", "qr-how", tx.ask));
        var row = node("div", "qr-row"), yes = button("", tx.right), no = button("", tx.notyet);
        row.appendChild(yes);
        row.appendChild(no);
        j.appendChild(row);
        function pick(ok) {
          yes.disabled = no.disabled = true;
          send({ correct: ok, score: ok ? 1 : 0, max: 1, response: "produced", by: "parent_tap",
            support: extra.support, detail: { task: v.task, surah: v.surah, from: a, to: b } });
        }
        yes.addEventListener("click", function () { pick(true); });
        no.addEventListener("click", function () { pick(false); });
        return j;
      }

      if (v.task === "complete") {
        box.appendChild(versesNode(true));
        var chk = button("qr-main", ctx.t("check"));
        chk.addEventListener("click", function () {
          var right = 0;
          inputs.forEach(function (x) {
            var ok = C.same(x.el.value, x.word);
            if (ok) right++;
            x.el.className = "qr-in " + (ok ? "qr-ok" : "qr-bad");
            x.el.disabled = true;
          });
          chk.disabled = true;
          box.appendChild(versesNode(false));
          send({ correct: right === inputs.length, score: right, max: inputs.length, response: "produced",
            detail: { typed: inputs.map(function (x) { return x.el.value; }) } });
        });
        box.appendChild(chk);
      } else if (v.task === "write") {
        box.appendChild(versesNode(false));
        box.appendChild(node("p", "qr-how", tx.notebook));
        box.appendChild(judge({ support: "unknown" }));
      } else {
        var shown = null, tog = button("", tx.show);
        tog.addEventListener("click", function () {
          if (shown) { box.removeChild(shown); shown = null; tog.textContent = tx.show; return; }
          shown = versesNode(false);
          box.insertBefore(shown, tog.nextSibling);
          tog.textContent = tx.hide;
        });
        box.appendChild(node("p", "qr-how", tx.give));
        box.appendChild(tog);
        box.appendChild(judge({ support: "oral_only" }));
      }
      el.appendChild(box);
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
