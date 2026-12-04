/* place_value — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every text escaped. Each number (written, drawn as blocks, or said in words) stands with its table of
 * places (written left to right, … hundreds, tens, units, each head in its colour). Then one number after the other
 * is broken up as the book teaches: the units first, then the tens, then the hundreds; the digit (or the blocks) of
 * the place being written is lit while its digit drops into its column. At most 6 numbers are drawn. At t = 1 every
 * table is filled.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.place_value = SLK.components.place_value || {};

  var MAX = 6;
  var HUE = ["#c0392b", "#176638", "#a04000", "#5b3fd6", "#1d4f91"]; // the book's place colours (chips with white text)

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  function one(q, places, P, ctx) {
    var F = SLK.film, K = SLK.kit, tx = C.text(ctx), s = String(q.x), len = s.length, lit = -1, i;
    var ps = [];
    for (i = 0; i < len; i++) {
      ps.push(F.ease(F.phase(P, i / len, (i + 0.8) / len)));
      if (ps[i] > 0 && ps[i] < 1) lit = i;
    }
    var src;
    if (q.task === "blocks" && typeof C.blocks === "function") {
      src = "<div class=\"spv-blocks" + (lit >= 0 ? " spv-on" + lit : "") + "\">" + C.svgHtml(C.blocks(q.x)) + "</div>";
    } else if (q.task === "number" && typeof C.words === "function") {
      src = "<div class=\"spv-words\">" + K.show(C.words(q, ctx), ctx) + "</div>";
    } else {
      var num = "";
      for (var j = 0; j < len; j++) {
        var pl = len - 1 - j;
        num += "<span class=\"spv-d" + (pl === lit ? " spv-lit" : "") + "\" style=\"border-color:" + HUE[pl % 5] + "\">" + K.show(s.charAt(j), ctx) + "</span>";
      }
      src = "<div class=\"spv-x\" dir=\"ltr\">" + num + "</div>";
    }
    var head = "", row = "";
    for (i = places - 1; i >= 0; i--) {
      var d = i < len ? String(q.digits[i]) : "";
      head += "<th><span class=\"spv-h\" style=\"background:" + HUE[i % 5] + "\">" + K.esc(tx.places[i] || "") + "</span></th>";
      row += "<td class=\"" + (i === lit ? "spv-lit" : "") + "\" style=\"border-top-color:" + HUE[i % 5] + "\"><span" +
        (d === "" ? "" : SLK.act.land(i < len ? ps[i] : 0, 44)) + ">" + K.show(d, ctx) + "</span></td>";
    }
    return "<div class=\"spv-src\">" + src + "</div><div class=\"spv-eq\">=</div>" +
      "<table class=\"spv-t\" dir=\"ltr\"><tr>" + head + "</tr><tr>" + row + "</tr></table>";
  }

  C.slide = {
    css: [
      ".spv-list{flex:1;min-height:0;display:grid;gap:16px 24px;align-content:center}",
      ".spv-q{display:flex;align-items:center;justify-content:center;gap:.4em;padding:10px 18px;min-width:0}",
      ".spv-src{display:flex;justify-content:center;align-items:center;min-width:0;flex:0 1 auto}",
      ".spv-x{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:1.5em;line-height:1.1;display:flex;gap:.06em}",
      ".spv-d{border-bottom:.09em solid;padding:0 .04em;border-radius:.12em .12em 0 0}",
      ".spv-words{font-size:.72em;line-height:1.35;max-width:11em;font-weight:600}",
      ".spv-blocks svg{display:block;max-height:3.4em;max-width:7em;width:auto;height:auto}",
      ".spv-blocks.spv-on0 .pv-u,.spv-blocks.spv-on1 .pv-t,.spv-blocks.spv-on2 .pv-h{filter:drop-shadow(0 0 .12em #b45309)}",
      ".spv-blocks.spv-on0 .pv-h,.spv-blocks.spv-on0 .pv-t,.spv-blocks.spv-on1 .pv-h,.spv-blocks.spv-on1 .pv-u,.spv-blocks.spv-on2 .pv-t,.spv-blocks.spv-on2 .pv-u{opacity:.35}",
      ".spv-eq{font-weight:700;color:#6b6257}",
      ".spv-t{border-collapse:separate;border-spacing:.12em 0}",
      ".spv-t th{padding:0 0 .12em;vertical-align:bottom}",
      ".spv-h{display:block;color:#fff;font-size:.42em;font-weight:700;line-height:1.2;border-radius:.6em;padding:.15em .5em;white-space:nowrap}",
      ".spv-t td{width:1.3em;height:1.35em;text-align:center;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;",
      "border:2px solid #d8cdb9;border-top-width:.12em;border-radius:.16em;color:#0b6e60}",
      ".spv-t td span{display:inline-block}",
      ".spv-lit{background:rgba(183,121,31,.2)}",
      ".spv-how{font-size:27px;font-weight:600;color:var(--fs-muted,#6b6257);margin-top:-10px}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs.slice(0, MAX), n = qs.length, places = Math.max(2, v.places || 2);
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      var cols = n <= 3 ? 1 : 2, fs = n <= 2 ? 54 : n <= 3 ? 44 : 38;
      if (places >= 5) fs = Math.round(fs * (cols === 2 ? 0.8 : 0.9));
      var a = 0.18, b = 0.96, slot = (b - a) / n;
      var list = qs.map(function (q, k) {
        var P = clamp01((t - a - slot * k) / (slot * 0.94));
        return "<div class=\"sl-card spv-q\"" + F.enter(posed, 12) + ">" + one(q, places, P, ctx) + "</div>";
      }).join("");
      var how = tx.how ? "<div class=\"spv-how\"" + F.enter(posed, 8) + ">" + K.esc(tx.how) + "</div>" : "";
      return "<div class=\"sl sl-place_value\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || tx.prompt, ctx) + "</div>" + how +
        "<div class=\"spv-list\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0,1fr));font-size:" + fs + "px\">" + list + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
