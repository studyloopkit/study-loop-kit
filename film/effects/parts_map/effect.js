/* parts_map — the lesson's map, then "part n / N" (film/README.md; the owner's ch_map station pills and intro card:
 * evalprep2.py, hist1build.py). Labels: params.labels, else the lesson's skills (ctx.skills), else 1, 2, 3. Heading: params.title (a review film: «خَريطَةُ المُراجَعَة»), else «the lesson's map».
 *   part 0  a cream panel covers the board; a heading chip, then one pill per part pops in (scale 0.6, from 80 px on
 *           the reading-end side, a springy settle), 0.08 apart, in reading order (in Arabic the first pill is on the
 *           right): a coloured number disc and the part's name. At p = 1 the map rests.
 *   part n  a big card pops in over a veil (a turn of -6° that straightens): «الجُزْءُ n / N», a large number disc and
 *           the part's name; it holds, then shrinks away so the beat's board shows. At p = 1 nothing is left.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var COLORS = ["#14a08c", "#ff7a3d", "#e2456c", "#3ba3e8", "#8a5cd6", "#4db04a", "#ffb627", "#0d7a6b"];
  var HEAD = { ar: "خَريطَةُ الدَّرْس", fr: "Le plan de la leçon", en: "The lesson's map" };
  var PART = { ar: "الجُزْءُ", fr: "Partie", en: "Part" };
  var EAST = "٠١٢٣٤٥٦٧٨٩";

  function digits(s, ctx) { return ctx.digits === "eastern" ? String(s).replace(/[0-9]/g, function (d) { return EAST.charAt(+d); }) : String(s); }

  SLK.filmfx.parts_map = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    var given = Array.isArray(P.labels) && P.labels.length ? P.labels : Array.isArray(ctx.skills) && ctx.skills.length ? ctx.skills : ["1", "2", "3"];
    var labels = given.map(function (s) { return String(s).replace(/\s+/g, " ").trim(); }).filter(Boolean).slice(0, 8), N = labels.length;
    var part = Math.max(0, Math.min(8, Math.floor(+P.part || 0)));
    if (!N || p <= 0) return {};
    if (part === 0) {
      var cols = N > 4 ? 2 : 1, rows = Math.ceil(N / cols), pw = cols === 2 ? 520 : 760, ph = 74, gap = 16;
      var y0 = 190 + Math.max(0, (4 - rows)) * 30, step = Math.min(0.08, 0.5 / N), panel = X.ease(X.clamp(p / 0.2));
      var html = "<div class=\"fx-parts_map-panel\"" + (panel < 1 ? " style=\"opacity:" + n(panel) + "\"" : "") + "></div>";
      var hs = X.settle(X.clamp(p / 0.3), 0.45, 0.5, 0.5);
      html += "<div class=\"fx-parts_map-head\" dir=\"" + X.esc(ctx.dir) + "\"" + (hs >= 1 ? "" : " style=\"transform:translate(-50%,0) scale(" + n(0.5 + 0.5 * hs, 3) + ")" + (hs < 0.5 ? ";opacity:" + n(hs * 2) : "") + "\"") + ">" + X.esc(String(P.title || "").replace(/\s+/g, " ").trim() || X.pick(ctx, HEAD)) + "</div>";
      for (var i = 0; i < N; i++) {
        var c = Math.floor(i / rows), r = i % rows;
        var total = cols * pw + (cols - 1) * 40, x0 = (1280 - total) / 2;
        var left = rtl ? x0 + total - (c + 1) * pw - c * 40 : x0 + c * (pw + 40);
        var a = X.clamp((p - 0.18 - i * step) / 0.3), s = X.settle(a, 0.42, 0.5, 0.6);
        var st = "left:" + n(left, 1) + "px;top:" + (y0 + r * (ph + gap)) + "px;width:" + pw + "px" +
          (a >= 1 ? "" : ";transform:translateX(" + n((rtl ? -1 : 1) * 80 * (1 - s), 1) + "px) scale(" + n(0.6 + 0.4 * s, 3) + ")" + (a < 0.35 ? ";opacity:" + n(a / 0.35) : ""));
        if (a <= 0) st = "left:" + n(left, 1) + "px;top:" + (y0 + r * (ph + gap)) + "px;width:" + pw + "px;opacity:0";
        html += "<div class=\"fx-parts_map-pill\" dir=\"" + X.esc(ctx.dir) + "\" style=\"" + st + "\"><b style=\"background:" + COLORS[i % 8] + "\">" + X.esc(digits(i + 1, ctx)) + "</b><span>" + X.esc(labels[i]) + "</span></div>";
      }
      return { html: html };
    }
    if (p >= 1) return {};
    var k = Math.min(part, N), name = labels[k - 1];
    var inn = X.clamp(p / 0.3), s2 = X.settle(inn, 0.5, 0.5, 0.7), out = X.easeIn(X.clamp((p - 0.8) / 0.2));
    var veil = X.ease(X.clamp(p / 0.15)) * (1 - out);
    var cs = "transform:translate(-50%,-50%) rotate(" + n(-6 * (1 - X.ease(inn)), 2) + "deg) scale(" + n((0.5 + 0.5 * s2) * (1 - 0.3 * out), 4) + ")" +
      (inn < 0.3 || out > 0 ? ";opacity:" + n(Math.min(1, inn / 0.3) * (1 - out)) : "");
    var html2 = "<div class=\"fx-parts_map-veil\" style=\"opacity:" + n(veil) + "\"></div>" +
      "<div class=\"fx-parts_map-card\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\" style=\"" + cs + "\">" +
      "<div class=\"fx-parts_map-of\"><span>" + X.esc(X.pick(ctx, PART)) + "</span> <span dir=\"ltr\">" + X.esc(digits(k + " / " + N, ctx)) + "</span></div>" +
      "<b class=\"fx-parts_map-big\" style=\"background:" + COLORS[(k - 1) % 8] + "\">" + X.esc(digits(k, ctx)) + "</b>" +
      "<div class=\"fx-parts_map-name\" style=\"color:" + COLORS[(k - 1) % 8] + "\">" + X.esc(name) + "</div></div>";
    return { html: html2 };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
