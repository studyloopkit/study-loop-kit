/* source_doc — play.mount(el, variant, ctx, report) (contract §4). The document card on top, then each question
 * mounted in its own box by its OWN component's play.mount (each shows its own check button). The first report of
 * each question is kept; when every question has reported, ONE report: correct = all correct, score and max = the
 * questions' scores scaled to their points, response "produced", detail.parts = [{n, type, correct, score, max}].
 * Lesson text only through textContent (the document) or the questions' own components. A problem throws.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.source_doc = SLK.components.source_doc || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("source_doc " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx), sent = false;
      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) { n.textContent = K.digits(text, ctx); n.setAttribute("dir", "auto"); }
        return n;
      }
      var box = node("div", "c-source_doc sd-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "sd-prompt", v.prompt || tx.prompt));
      var paras = typeof v.text === "string" ? v.text.split(/\n+/).filter(function (p) { return p.trim(); }) : [];
      if (paras.length || v.title || v.credit) {
        var d = node("div", "sd-doc");
        if (v.title) d.appendChild(node("p", "sd-title", v.title));
        paras.forEach(function (p) { d.appendChild(node("p", "sd-p", p)); });
        if (v.credit) d.appendChild(node("p", "sd-credit", v.credit));
        box.appendChild(d);
      }
      var got = [], left = v.parts.length;
      var status = node("p", "sd-status");
      status.setAttribute("aria-live", "polite");
      function done() {
        if (sent) return;
        sent = true;
        var score = 0, max = 0, all = true;
        got.forEach(function (r) { score += r.score; max += r.max; if (!r.correct) all = false; });
        report({ correct: all, score: Math.round(score * 100) / 100, max: max, response: "produced", detail: { parts: got } });
      }
      v.parts.forEach(function (p, i) {
        var q = node("div", "sd-q");
        q.setAttribute("data-n", C.num(p.n, ctx));
        var inner = doc.createElement("div");
        q.appendChild(inner);
        box.appendChild(q);
        var pts = C.partPoints(p), mine = false;
        try {
          SLK.components[p.type].play.mount(inner, p, C.sub(ctx, p.n), function (r) {
            if (mine || sent) return;
            mine = true;
            var m = r && typeof r.max === "number" && r.max > 0 ? r.max : 1;
            var s = r && typeof r.score === "number" ? Math.max(0, Math.min(m, r.score)) : (r && r.correct ? m : 0);
            got[i] = { n: p.n, type: p.type, correct: !!(r && r.correct), score: pts * s / m, max: pts };
            left--;
            status.textContent = K.digits(tx.done.replace("{n}", String(v.parts.length - left)).replace("{m}", String(v.parts.length)), ctx);
            if (left === 0) done();
          });
        } catch (e) {
          inner.appendChild(node("p", "sd-fail", tx.fail));
          got[i] = { n: p.n, type: p.type, correct: false, score: 0, max: pts };
          left--;
        }
      });
      box.appendChild(status);
      el.appendChild(box);
      if (left === 0 && v.parts.length) done();
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
