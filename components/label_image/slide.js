/* label_image — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every lesson text escaped. The picture (through ctx.assetUrl; without an address, a frame with the
 * picture's description) carries a numbered circle on each spot; the labels that are not asked stand at their spots,
 * the asked ones wait in the word box under the picture. In the spots' order (top to bottom), each asked label flies
 * from the box to its spot. Positions are % of the picture, so the labels land where the numbers are. At t = 1 every
 * label is at its spot.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.label_image = SLK.components.label_image || {};

  function n3(x) { return String(Math.round(x * 1000) / 1000); }
  function num(x) { return typeof C.num === "function" ? C.num(x) : Math.max(0, Math.min(100, +x || 0)); }

  C.slide = {
    css: [
      ".slb-wrap{flex:1;min-height:0;display:flex;align-items:flex-start;justify-content:center;padding-top:6px}",
      ".slb-pic{position:relative;display:inline-block;margin-bottom:86px;direction:ltr}",
      ".slb-pic img{display:block;max-height:430px;max-width:900px;border-radius:16px}",
      ".slb-blank{width:860px;height:430px;border:3px dashed rgba(128,118,100,.5);border-radius:22px;display:flex;align-items:flex-start;justify-content:flex-start;",
      "padding:16px 24px;color:var(--fs-muted,#6b6257);font-size:24px;line-height:1.4}",
      ".slb-mk{position:absolute;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;",
      "background:#0b6e60;color:#fff;font-weight:700;font-size:26px;box-shadow:0 0 0 4px rgba(255,255,255,.85)}",
      ".slb-mk.given{background:#6b6257}",
      ".slb-lab{position:absolute;transform:translateX(-50%);white-space:nowrap;padding:4px 16px;font-size:30px;font-weight:600;line-height:1.3;z-index:2}",
      ".slb-lab.asked{border-color:#0b6e60}",
      ".slb-lab.fly{box-shadow:0 12px 24px rgba(60,40,10,.25)}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // no answer shows up to the slide's own t = 0.19 (the picture, its numbers, the word box): the stage holds it there
    ask: 0.19,

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = typeof C.view === "function" ? C.view(v) : v, spots = Array.isArray(w.spots) ? w.spots : [];
      if (w.problem || !spots.length) return F.paperSlide(v, ctx, t);
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      var asked = spots.filter(function (s) { return s.ask; }), ps = F.steps(t, asked.length, 0.2, 0.95);
      var tiles = Array.isArray(w.tiles) ? w.tiles : asked.map(function (s) { return s.text; });
      var bank = w.bank !== false, slot = {};
      tiles.forEach(function (x, j) { if (slot[x] === undefined) slot[x] = j; });
      var url = typeof C.url === "function" ? C.url(w, ctx) : null;
      var pic = url ? "<img src=\"" + K.esc(url) + "\" alt=\"" + K.show(w.alt || "", ctx) + "\">" :
        "<div class=\"slb-blank\" dir=\"auto\">" + K.show(w.alt || tx.picture || "", ctx) + "</div>";
      // SLK.act: a label flies from the word box in an arc and settles on its spot, whose number answers with a bump
      var A = SLK.act, kk = 0;
      var marks = spots.map(function (s) {
        var b = s.ask ? A.bump(A.win(ps[kk++], 0.72, 1)) : 0;
        return "<span class=\"slb-mk" + (s.ask ? "" : " given") + "\" style=\"left:" + n3(num(s.x)) + "%;top:" + n3(num(s.y)) + "%" +
          (b > 0 ? ";transform:translate(-50%,-50%) scale(" + n3(1 + 0.4 * b) + ")" : "") + "\">" +
          K.esc(K.digits(String(s.n), ctx)) + "</span>";
      }).join("");
      var k = 0;
      var labels = spots.map(function (s) {
        var x = num(s.x), y = num(s.y), style, cls = "sl-card slb-lab";
        if (!s.ask) {
          style = "left:" + n3(x) + "%;top:calc(" + n3(y) + "% + 26px)" + (posed >= 1 ? "" : ";opacity:" + n3(posed));
          return "<span class=\"" + cls + "\" dir=\"auto\" style=\"" + style + "\">" + K.show(s.text, ctx) + "</span>";
        }
        var p = ps[k++], j = slot[s.text] === undefined ? 0 : slot[s.text];
        var sx = (j + 0.5) / Math.max(1, tiles.length) * 100;
        if (!bank) { // no word box: the label appears at its spot
          style = "left:" + n3(x) + "%;top:calc(" + n3(y) + "% + 26px)" + (p >= 1 ? "" : ";opacity:" + n3(p) + ";transform:translateX(-50%) scale(" + n3(0.4 + 0.6 * A.back(p)) + ")");
        } else if (p >= 1) {
          style = "left:" + n3(x) + "%;top:calc(" + n3(y) + "% + 26px)";
        } else {
          var e = A.settle(p, 0.2), lx = sx + (x - sx) * e, ly = 100 * (1 - e) + y * e - 14 * Math.sin(Math.PI * p), px = 30 * (1 - e) + 26 * e;
          style = "left:" + n3(lx) + "%;top:calc(" + n3(ly) + "% + " + n3(px) + "px)" + (posed >= 1 ? "" : ";opacity:" + n3(posed));
          if (p > 0) cls += " fly";
        }
        return "<span class=\"" + cls + " asked\"" + (p > 0 ? " data-ans=\"1\"" : "") + " dir=\"auto\" style=\"" + style + "\">" + K.show(s.text, ctx) + "</span>";
      }).join("");
      return "<div class=\"sl sl-label_image\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.prompt || tx.prompt, ctx) + "</div>" +
        "<div class=\"slb-wrap\"><div class=\"slb-pic\"" + F.enter(posed, 10) + ">" + pic + marks + labels + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
