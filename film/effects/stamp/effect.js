/* stamp — a rubber stamp slams onto the board (film/README.md). Pure function of p: it drops from above (larger,
 * blurred, turning), hits at p = 0.3 (the board jolts, a ring of air, ink specks), squashes a little and settles.
 * At p = 1 it rests, turned -8°, with its specks. Text: params.text, else "Right" in the lesson's language.
 * On the recap (ctx.recap: its rows run the board's whole width) it never lands on a row: a little smaller, on the
 * heading's line at its free end (the heading is short and sits at the reading start), its specks kept above the rows.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var WORD = { ar: "صَحيح", fr: "Juste", en: "Right" };
  var HIT = 0.3;

  SLK.filmfx.stamp = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    var text = String(P.text || "").replace(/\s+/g, " ").trim() || X.pick(ctx, WORD);
    var center = P.at === "center", x = center ? 640 : ((P.at === "start") === rtl ? 1036 : 244), y = center ? 360 : 205;
    // the recap: on the heading's line, at the end where the reading line ends (never over the rows' words)
    var recap = !!ctx.recap && !center, zk = recap ? 0.7 : 1;
    if (recap) { x = rtl ? 230 : 1050; y = 92; }
    var color = P.color === "blue" || P.color === "green" ? P.color : "red";
    if (p <= 0) return {};
    var style = "", ring = "", specks = "", board = "";
    if (p < HIT) {
      var q = p / HIT, e = q * q;
      style = "left:" + x + "px;top:" + y + "px;opacity:" + n(Math.min(1, q * 2.5)) +
        ";transform:translate(-50%,-50%) rotate(" + n(-22 + 14 * e, 2) + "deg) scale(" + n(zk * (2.6 - 1.6 * e)) + ")" +
        ";filter:blur(" + n(8 * (1 - e), 2) + "px)";
    } else {
      var d = p - HIT, rest = p >= 1;
      var squash = rest ? 0 : 0.075 * Math.exp(-d * 16) * Math.cos(d * 52);
      style = "left:" + x + "px;top:" + y + "px;transform:translate(-50%,-50%) rotate(-8deg)" + (squash ? " scale(" + n(zk * (1 - squash), 4) + "," + n(zk * (1 + squash * 0.6), 4) + ")" : zk < 1 ? " scale(" + zk + ")" : "");
      if (!rest) {
        var jy = 7 * Math.exp(-d * 20) * Math.sin(d * 64), jx = 3 * Math.exp(-d * 20) * Math.sin(d * 47 + 1);
        if (Math.abs(jy) > 0.05 || Math.abs(jx) > 0.05) board = "transform:translate(" + n(jx, 2) + "px," + n(jy, 2) + "px)";
        var r = X.clamp(d / 0.3);
        if (r < 1) ring = "<i class=\"fx-stamp-ring\" aria-hidden=\"true\" style=\"opacity:" + n(0.6 * (1 - r)) + ";transform:scale(" + n(1 + 0.55 * X.ease(r)) + ")\"></i>";
      }
      var rng = ctx.rng, k = X.clamp(d / 0.08);
      for (var i = 0; i < 9; i++) {
        var a = rng() * Math.PI * 2, rr = (150 + rng() * 70) * zk, s = 3 + rng() * 6;
        var sx = x + Math.cos(a) * rr, sy = y + Math.sin(a) * rr * (recap ? 0.25 : 0.5);
        specks += "<i class=\"fx-stamp-speck fx-stamp-" + color + "\" style=\"left:" + n(sx, 1) + "px;top:" + n(sy, 1) + "px;width:" + n(s, 1) + "px;height:" + n(s, 1) + "px" +
          (k < 1 ? ";opacity:" + n(0.8 * k) : "") + "\"></i>";
      }
    }
    var html = "<div class=\"fx-stamp fx-stamp-" + color + "\" style=\"" + style + "\">" + ring + "<div class=\"fx-stamp-in\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\">" +
      "<span class=\"fx-stamp-tick\" aria-hidden=\"true\">✓</span><span class=\"fx-stamp-t\">" + X.esc(text) + "</span></div></div>" + specks;
    return { html: html, style: board };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
