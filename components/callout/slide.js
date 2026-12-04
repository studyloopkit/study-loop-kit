/* callout — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The box (draw.js, block layout) on the board, large: the card unfolds, the icon pops,
 * the heading is uncovered in the reading direction, then the text comes word by word, its key words marked as they
 * appear (SLK.act). At t = 1 all is shown, as the box is drawn everywhere, nothing moving. The item's media is the film's own picture slide just before
 * (SLK.film.parts), so it is not drawn here. The slide's css starts from summary.css (the same box everywhere).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.callout = SLK.components.callout || {};

  C.slide = {
    css: (typeof C.summaryCss === "string" ? C.summaryCss + "\n" : "") + [
      ".sl-callout{justify-content:center;align-items:center}",
      ".sl-callout .c-callout{width:1080px;max-width:100%;padding:30px 40px;gap:28px;border-width:3px;border-inline-start-width:16px;border-radius:26px;box-shadow:0 10px 28px rgba(60,40,10,.12)}",
      ".sl-callout .co-ic{width:72px;height:72px;margin-top:4px}",
      ".sl-callout .co-head{font-size:40px;line-height:1.3;margin:0 0 10px}",
      ".sl-callout .co-text{line-height:1.45;color:#2b2620}",
      ".sl-callout .slc-key{background-repeat:no-repeat;border-radius:.2em}",
      ".sl-callout .co-ic{transform-origin:50% 50%}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, A = SLK.act, text = typeof v.text === "string" ? v.text : "";
      var fs = F.size(text.length, [[60, 46], [120, 40], [200, 35]], 31);
      var box = C.box(v, ctx, { block: true });
      if (t < 1) box = act(box, v, ctx, t);
      return "<div class=\"sl sl-callout\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"slc-in\" style=\"font-size:" + fs + "px\"><div" + A.unfold(A.win(t, 0, 0.16), ctx.dir === "rtl" ? "100% 0" : "0 0") + ">" + box + "</div></div></div>";
    }
  };

  // The choreography (SLK.act), on the box's own drawing (no second drawing: attributes on its tags): the card unfolds,
  // the icon pops, the heading is uncovered in the reading direction, then the text comes word by word (a list: line
  // by line) and its key words get a marker stroke as they appear, which fades as the slide comes to rest.
  function act(box, v, ctx, t) {
    var K = SLK.kit, A = SLK.act, lines = C.lines(v);
    box = box.replace("<svg class=\"co-ic\"", "<svg class=\"co-ic\"" + A.move(A.win(t, 0.08, 0.26), { s: 0.2, r: -40, curve: "back", fade: 0.2 }));
    box = box.replace("<p class=\"co-head\" dir=\"auto\">", "<p class=\"co-head\" dir=\"auto\"" + A.wipe(A.win(t, 0.12, 0.28), ctx) + ">");
    if (lines.length > 1) {
      var ls = A.stagger(t, lines.length, 0.24, 0.8, 0.14), k = 0;
      return box.replace(/<li dir="auto">/g, function () { return "<li dir=\"auto\"" + A.slide(ls[k++] || 0, ctx, 40) + ">"; });
    }
    var text = lines.join(" "), from = "<p class=\"co-text\" dir=\"auto\">" + K.show(text, ctx) + "</p>";
    if (box.indexOf(from) < 0) return box;
    var parts = text.split(/(\s+)/), words = parts.filter(function (x, i) { return i % 2 === 0 && x; }).length;
    var key = keys(parts, C.head(v, ctx)), ws = A.stagger(t, Math.max(1, words), 0.24, 0.8, 0.1), fadeKey = 1 - A.smooth(A.win(t, 0.86, 1)), w = 0;
    var html = parts.map(function (x, i) {
      if (i % 2 || !x) return K.show(x, ctx);
      var p = ws[w++], shown = p >= 1 ? "" : "opacity:" + A.n(A.ease(p)) + ";";
      if (!key[i] || p <= 0) return shown ? "<span style=\"" + shown + "\">" + K.show(x, ctx) + "</span>" : K.show(x, ctx);
      var sw = A.n(100 * A.ease(A.win(p, 0.2, 1))), al = A.n(0.62 * fadeKey);
      return "<span class=\"slc-key\" style=\"" + shown + "background-size:" + sw + "% 100%;background-image:linear-gradient(rgba(253,214,90," + al +
        "),rgba(253,214,90," + al + "));background-position:" + (ctx.dir === "rtl" ? "100%" : "0") + " 0\">" + K.show(x, ctx) + "</span>";
    }).join("");
    return box.replace(from, "<p class=\"co-text\" dir=\"auto\">" + html + "</p>");
  }
  // the key words: the heading's words found in the text (a definition's term), else what stands before the first
  // "is" / ":" / "," (the thing the rule is about, up to 4 words), else the longest word
  var COPULA = /^(هي|هو|هما|هم|est|sont|is|are|means|signifie|veut)$/;
  function bare(x) { return String(x).replace(/^[a-zA-Z][’']/, "").replace(/[\u064b-\u0652\u0670\u0640]/g, "").replace(/[.,;:!?؟،؛«»"()\[\]’']/g, "").toLowerCase(); }
  function keys(parts, head) {
    var out = {}, hw = {}, found = false, idx = [];
    var norm = function (x) { return bare(x).replace(/^ال/, ""); };
    String(head || "").split(/\s+/).forEach(function (h) { h = norm(h); if (h.length >= 3) hw[h] = true; });
    parts.forEach(function (x, i) { if (i % 2 === 0 && x) idx.push(i); });
    idx.forEach(function (i) { if (hw[norm(parts[i])]) { out[i] = true; found = true; } });
    if (found) return out;
    for (var k = 0; k < idx.length && k <= 4; k++) {
      var raw = parts[idx[k]], stop = COPULA.test(bare(raw)) ? k : /[:،,]$/.test(raw) ? k + 1 : -1;
      if (stop > 0) { for (var j = 0; j < stop; j++) out[idx[j]] = true; return out; }
    }
    var best = -1, len = 0;
    idx.forEach(function (i) { var L = bare(parts[i]).length; if (L > len) { len = L; best = i; } });
    if (best >= 0) out[best] = true;
    return out;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
