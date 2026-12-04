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

  // ---- sizes (estimates from the texts: no DOM here) -----------------------------------------------------------
  function plain(x) { return Array.from(String(x === undefined || x === null ? "" : x).replace(/[\u064b-\u065f\u0670\u0640]/g, "")).length; }
  function em(x) { return /[\u0600-\u06ff]/.test(String(x)) ? 0.5 : 0.56; }
  function lines(x, fs, w) { return Math.max(1, Math.ceil(plain(x) * em(x) * fs * 1.05 / w)); }
  // the heading: 44 px, smaller (down to 36 px) when a long prompt would not fit one line of w px; h = its height
  function heading(text, w) {
    var len = plain(text) * (em(text) - 0.04), fs = len * 44 <= w ? 44 : len * 40 <= w ? 40 : 36;
    return { h: Math.ceil(len * fs / w) * fs * 1.3, style: fs === 44 ? "" : "font-size:" + fs + "px" };
  }
  function styled(css, enter) { return !css ? enter : enter ? enter.replace(" style=\"", " style=\"" + css + ";") : " style=\"" + css + "\""; }

  C.slide = {
    css: [
      /* two halves of the board: the events as large numbered rows, the paragraph card as tall as they are */
      ".sl-order_write{gap:16px}",
      ".sow-in{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px;align-items:center}",
      ".sow-col{position:relative}",
      ".sow-ev{position:absolute;inset-inline:0;display:flex;align-items:center;gap:14px}",
      ".sow-ev .sl-card{flex:1;min-width:0;align-self:stretch;display:flex;align-items:center;line-height:1.25;padding:var(--sow-p,4px) .7em calc(var(--sow-p,4px) + 2px)}",
      ".sow-ev .sl-badge{flex:none}",
      ".sow-para{line-height:1.5;padding:20px 28px 22px;border-radius:26px;display:flex;flex-direction:column;justify-content:center}",
      ".sow-para b{display:block;color:#0b6e60;font-size:.8em;margin-bottom:4px}"
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var steps = C.events(v), cards = C.cards(v), n = Math.max(1, steps.length);
      var head = F.ease(F.phase(t, 0, 0.1)), arrive = F.steps(t, cards.length, 0.08, 0.3);
      var move = F.ease(F.phase(t, 0.35, 0.65)), para = F.ease(F.phase(t, 0.7, 0.92));
      // the board's area: about 1136 x 476 px, the heading in it; each half about 554 px wide. The events share the
      // height (a row up to 132 px), written at the largest size at which the longest one fits its row; the
      // paragraph at the largest size at which it fits its card
      var prompt = v.prompt || tx.prompt, hd = heading(prompt, 1136), H = 476 - 16 - hd.h;
      // (many events: rows closer, cards tighter)
      var dense = n >= 7, apart = dense ? 6 : 10, pad = dense ? 8 : 14;
      var rowH = Math.min(132, Math.floor((H + apart) / n)), fs = 20, pfs = 20;
      for (var f = 46; f >= 20; f -= 2) {
        if (steps.every(function (s) { return lines(s, f, 554 - 14 - f * 2.9) * f * 1.25 + pad <= rowH - apart; })) { fs = f; break; }
      }
      var text = v.model || v.write || "";
      for (var g = 46; g >= 20; g -= 2) {
        if (lines(text, g, 554 - 60) * g * 1.5 + (v.model ? g * 1.3 : 0) + 46 <= H) { pfs = g; break; }
      }
      var evs = cards.map(function (s, i) {
        var k = steps.indexOf(s), y = (i + (k - i) * move) * rowH;
        var op = arrive[i] >= 1 ? "" : "opacity:" + F.n3(arrive[i]) + ";";
        return "<div class=\"sow-ev\" style=\"" + op + "top:" + F.n3(y) + "px;height:" + (rowH - apart) + "px\">" +
          "<span class=\"sl-badge\" style=\"opacity:" + F.n3(move) + "\">" + K.show(String(k + 1), ctx) + "</span>" +
          "<div class=\"sl-card\"><span>" + K.show(s, ctx) + "</span></div></div>";
      }).join("");
      var card = "<div>" + (v.model ? "<b>" + K.esc(tx.model) + "</b>" + K.show(v.model, ctx) : K.show(v.write || "", ctx)) + "</div>";
      return "<div class=\"sl sl-order_write\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"sow-in\"><div class=\"sow-col\" style=\"height:" + (rowH * n - apart) + "px;font-size:" + fs + "px" + (dense ? ";--sow-p:1px" : "") + "\">" + evs + "</div>" +
        "<div class=\"sl-card sow-para\" dir=\"auto\" style=\"font-size:" + pfs + "px;min-height:" + Math.min(H, rowH * n - apart) + "px" + (para >= 1 ? "" : para <= 0 ? ";opacity:0" : ";opacity:" + F.n3(para) + ";transform:translateY(" + F.n3(16 * (1 - para)) + "px)") + "\">" + card + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
