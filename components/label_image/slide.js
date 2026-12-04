/* label_image — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every lesson text escaped. The picture (through ctx.assetUrl; without an address, a frame with the
 * picture's description) carries a numbered circle on each spot; the labels that are not asked stand at their spots,
 * the asked ones wait in the word box beside the picture, under the instruction (the picture keeps the board's
 * height). In the spots' order (top to bottom), each asked label flies from the box to its spot, its word staying
 * faded in the box. Positions are % of the picture, so the labels land where the numbers are. At t = 1 every
 * label is at its spot.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.label_image = SLK.components.label_image || {};

  function n3(x) { return String(Math.round(x * 1000) / 1000); }
  function num(x) { return typeof C.num === "function" ? C.num(x) : Math.max(0, Math.min(100, +x || 0)); }

  // the letters a reader sees (Arabic vowel marks take no room on the line)
  function vis(s) { return String(s || "").replace(/[\u064b-\u065f\u0670]/g, "").length; }

  var GAP = 30, PITCH = 60;

  C.slide = {
    css: [
      /* the picture takes the board's height; the instruction and the word box stand in a column beside it */
      ".sl-label_image{justify-content:center}",
      ".slb-row{display:flex;align-items:flex-start;justify-content:center;gap:30px}",
      ".slb-side{flex:none}.slb-side .sl-head{text-align:center}",
      ".slb-side .slb-q38{font-size:38px}.slb-side .slb-q32{font-size:32px}.slb-side .slb-q28{font-size:28px}",
      ".slb-pic{position:relative;flex:none;display:inline-block;direction:ltr;margin-top:4px}",
      ".slb-pic img{display:block;max-height:var(--slb-h,400px);max-width:var(--slb-w,780px);border-radius:18px;box-shadow:0 20px 34px -18px rgba(110,60,10,.5),0 0 0 6px #fff,0 0 0 8px #eadfcb}",
      ".slb-blank{width:min(560px,var(--slb-w,560px));height:min(400px,var(--slb-h,400px));border-radius:22px;background:rgba(236,228,214,.55);box-shadow:inset 0 2px 10px rgba(60,40,10,.12);display:flex;align-items:flex-end;justify-content:flex-start;",
      "padding:16px 24px;color:var(--fs-muted,#6b6257);font-size:24px;line-height:1.4}",
      ".slb-mk{position:absolute;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;",
      "background:#0b6e60;color:#fff;font-weight:700;font-size:26px;box-shadow:0 0 0 4px rgba(255,255,255,.85),0 8px 14px -6px rgba(0,60,50,.6)}",
      ".slb-mk.given{background:#6b6257}",
      ".slb-lab{position:absolute;transform:translateX(-50%);white-space:nowrap;padding:4px 16px 6px;border-radius:16px;font-size:30px;font-weight:700;line-height:1.3;z-index:2}",
      ".slb-lab.asked{border-color:#0b6e60;border-width:3px}",
      ".slb-lab.fly{box-shadow:0 12px 24px rgba(60,40,10,.25)}",
      ".slb-ghost{z-index:1}",
      ".slk-light .slb-pic img{box-shadow:0 0 0 2px #eadfcb}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // no answer shows up to the slide's own t = 0.19 (the picture, its numbers, the word box): the stage holds it there
    ask: 0.19,

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = typeof C.view === "function" ? C.view(v) : v, spots = Array.isArray(w.spots) ? w.spots : [];
      if (w.problem || !spots.length) return F.paperSlide(v, ctx, t);
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      var asked = spots.filter(function (s) { return s.ask; }), ps = F.steps(t, asked.length, 0.2, 0.95);
      var tiles = Array.isArray(w.tiles) ? w.tiles : asked.map(function (s) { return s.text; });
      var bank = w.bank !== false, slot = {};
      tiles.forEach(function (x, j) { if (slot[x] === undefined) slot[x] = j; });
      // the board's plan (1152 x 482 px): a side column (the instruction, then the word box: one word per line, two
      // columns from seven words) and the picture; a label hangs 26 px under its number, so a low spot keeps the
      // picture a little shorter
      var prompt = w.prompt || tx.prompt, arabic = /[\u0600-\u06ff]/.test(prompt), pl = vis(prompt) * (arabic ? 0.5 : 0.56);
      var longest = tiles.reduce(function (m, x) { return Math.max(m, vis(x) * (/[\u0600-\u06ff]/.test(x) ? 0.56 : 0.62) * 30 + 40); }, 0);
      var two = bank && tiles.length > 6, sideW = Math.round(Math.max(300, Math.min(440, two ? longest * 2 + 16 : longest + 20, 440)));
      if (pl * 38 * 1.08 > sideW * 3) sideW = 440; // a long instruction: a wider column
      var qfs = pl * 44 * 1.08 <= sideW * 2 ? 44 : pl * 38 * 1.08 <= sideW * 3 ? 38 : pl * 32 * 1.08 <= sideW * 4 ? 32 : 28;
      var qh = Math.round(Math.max(1, Math.ceil(pl * qfs * 1.08 / sideW)) * qfs * 1.3);
      var low = spots.reduce(function (m, s) { return Math.max(m, num(s.y)); }, 40);
      var picH = Math.floor(Math.min(470, (482 - 4 - 76) / (low / 100))), picW = 1152 - sideW - GAP - 12;
      var url = typeof C.url === "function" ? C.url(w, ctx) : null;
      var pic = url ? "<img src=\"" + K.esc(url) + "\" alt=\"" + K.show(w.alt || "", ctx) + "\">" :
        "<div class=\"slb-blank\" dir=\"auto\">" + K.show(w.alt || tx.picture || "", ctx) + "</div>";
      // a word's place in the box, from the picture's corner on the side column's side: [% of the picture, px, px down]
      var rtl = ctx.dir === "rtl", rowsN = two ? Math.ceil(tiles.length / 2) : tiles.length;
      var place = function (j) {
        var col = two ? (j >= rowsN ? 1 : 0) : 0, row = two ? j % rowsN : j, off = two ? (col ? 0.75 : 0.25) : 0.5;
        var dx = GAP + sideW * (rtl ? 1 - off : off);
        return [rtl ? 100 : 0, rtl ? dx : -(GAP + sideW) + sideW * off, qh + 14 + row * PITCH - 4];
      };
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
        if (!bank) { // no word box: the label appears at its spot
          style = "left:" + n3(x) + "%;top:calc(" + n3(y) + "% + 26px)" + (p >= 1 ? "" : ";opacity:" + n3(p) + ";transform:translateX(-50%) scale(" + n3(0.4 + 0.6 * A.back(p)) + ")");
        } else if (p >= 1) {
          style = "left:" + n3(x) + "%;top:calc(" + n3(y) + "% + 26px)";
        } else {
          var e = A.settle(p, 0.2), from = place(j), lift = 30 * Math.sin(Math.PI * p);
          style = "left:calc(" + n3(from[0] + (x - from[0]) * e) + "% + " + n3(from[1] * (1 - e)) + "px);top:calc(" + n3(y * e) + "% + " + n3(from[2] * (1 - e) + 26 * e - lift) + "px)" +
            (posed >= 1 ? "" : ";opacity:" + n3(posed));
          if (p > 0) cls += " fly";
        }
        return "<span class=\"" + cls + " asked\"" + (p > 0 ? " data-ans=\"1\"" : "") + " dir=\"auto\" style=\"" + style + "\">" + K.show(s.text, ctx) + "</span>";
      }).join("");
      // the word box keeps each word, faded, once its label has left (a word no label takes stays plain)
      var taken = {};
      asked.forEach(function (s) { taken[s.text] = true; });
      var ghosts = bank ? tiles.map(function (x, j) {
        var from = place(j);
        return "<span class=\"sl-card slb-lab slb-ghost" + (taken[x] && slot[x] === j ? " sl-dim" : "") + "\" aria-hidden=\"true\" dir=\"auto\" style=\"left:calc(" + from[0] + "% + " + n3(from[1]) + "px);top:" + n3(from[2]) + "px" +
          (posed >= 1 ? "" : ";opacity:" + n3(posed)) + "\">" + K.show(x, ctx) + "</span>";
      }).join("") : "";
      var side = "<div class=\"slb-side\" style=\"width:" + sideW + "px;min-height:" + (qh + 14 + (bank ? rowsN * PITCH : 0)) + "px\"><div class=\"sl-head" + (qfs < 44 ? " slb-q" + qfs : "") + "\"" + F.enter(head, 12) + ">" + K.show(prompt, ctx) + "</div></div>";
      return "<div class=\"sl sl-label_image\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\"><div class=\"slb-row\">" + side +
        "<div class=\"slb-pic\" style=\"--slb-h:" + picH + "px;--slb-w:" + picW + "px" + (posed >= 1 ? "" : posed <= 0 ? ";opacity:0" : ";opacity:" + n3(posed) + ";transform:translateY(" + n3(10 * (1 - posed)) + "px)") + "\">" +
        pic + marks + ghosts + labels + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
