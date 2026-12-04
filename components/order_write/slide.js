/* order_write — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure: the same HTML for the same
 * t, every lesson text escaped, dir and lang on the root. The events arrive mixed (0.08-0.3), then slide into their
 * right places and get their numbers (0.35-0.65); then the paragraph card: the model paragraph, else the instruction
 * (0.7-0.92). At t = 1 everything is in place and still.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.order_write = SLK.components.order_write || {};

  C.slide = {
    css: [
      ".sow-in{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:34px;align-items:center}",
      ".sow-col{position:relative}",
      ".sow-ev{position:absolute;inset-inline:0;display:flex;align-items:center;gap:14px}",
      ".sow-ev .sl-card{flex:1;line-height:1.25;padding:8px 18px}",
      ".sow-ev .sl-badge{flex:none}",
      ".sow-para{line-height:1.5;font-size:28px;padding:18px 26px}",
      ".sow-para b{display:block;color:#0b6e60;font-size:.85em;margin-bottom:6px}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var steps = C.events(v), cards = C.cards(v), n = Math.max(1, steps.length);
      var head = F.ease(F.phase(t, 0, 0.1)), arrive = F.steps(t, cards.length, 0.08, 0.3);
      var move = F.ease(F.phase(t, 0.35, 0.65)), para = F.ease(F.phase(t, 0.7, 0.92));
      var rowH = Math.min(96, Math.floor(520 / n)), fs = F.size(n, [[4, 30], [6, 26], [8, 22]], 20);
      var evs = cards.map(function (s, i) {
        var k = steps.indexOf(s), y = (i + (k - i) * move) * rowH;
        var op = arrive[i] >= 1 ? "" : "opacity:" + F.n3(arrive[i]) + ";";
        return "<div class=\"sow-ev\" style=\"" + op + "top:" + F.n3(y) + "px;height:" + (rowH - 10) + "px\">" +
          "<span class=\"sl-badge\" style=\"opacity:" + F.n3(move) + "\">" + K.show(String(k + 1), ctx) + "</span>" +
          "<div class=\"sl-card\">" + K.show(s, ctx) + "</div></div>";
      }).join("");
      var card = v.model ? "<b>" + K.esc(tx.model) + "</b>" + K.show(v.model, ctx) : K.show(v.write || "", ctx);
      return "<div class=\"sl sl-order_write\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || tx.prompt, ctx) + "</div>" +
        "<div class=\"sow-in\"><div class=\"sow-col\" style=\"height:" + (rowH * n) + "px;font-size:" + fs + "px\">" + evs + "</div>" +
        "<div class=\"sl-card sow-para\" dir=\"auto\"" + F.enter(para, 16) + ">" + card + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
