/* parts_map — the lesson's map, then "part n / N" (film/README.md; the owner's ch_map station pills and intro card:
 * evalprep2.py, hist1build.py). It draws in its own room (effect.json "room": the board's subject; beside the title
 * or the beat's content it takes the larger part, alone it has the whole board). Labels: params.labels, else the
 * lesson's skills (ctx.skills), else 1, 2, 3. Heading: params.title (a review film: «خَريطَةُ المُراجَعَة»), else «the
 * lesson's map».
 *   part 0  a heading chip, then one pill per part in a column (two columns for 5 parts and more in a wide room,
 *           the first at the reading start), as tall as the room allows: a coloured number disc and the part's
 *           name. Each pill pops in (scale 0.6, from the reading-end side, a springy settle) when the voice names
 *           its part (ctx.cue), else one after the other, and all are there before the beat's last tenth. At p = 1
 *           the map rests.
 *   part n  the part's card pops in (a turn of -6° that straightens) and stays: «الجُزْءُ n / N», a large number disc
 *           and the part's name. At p = 1 the card rests.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var COLORS = ["#14a08c", "#ff7a3d", "#e2456c", "#3ba3e8", "#8a5cd6", "#4db04a", "#e79a12", "#0d7a6b"];
  var HEAD = { ar: "خَريطَةُ الدَّرْس", fr: "Le plan de la leçon", en: "The lesson's map" };
  var PART = { ar: "الجُزْءُ", fr: "Partie", en: "Part" };
  var EAST = "٠١٢٣٤٥٦٧٨٩";

  function digits(s, ctx) { return ctx.digits === "eastern" ? String(s).replace(/[0-9]/g, function (d) { return EAST.charAt(+d); }) : String(s); }

  // the room without the columns of the beat's illustrations (ctx.actors) that stand in it: a card never covers one
  function free(R, ctx) {
    var x0 = R.x, x1 = R.x + R.w;
    (Array.isArray(ctx.actors) ? ctx.actors : []).forEach(function (a) {
      if (!a || !(a.w > 0) || a.y >= R.y + R.h || a.y + a.h <= R.y || a.x >= x1 || a.x + a.w <= x0) return;
      if (a.x + a.w / 2 > R.x + R.w / 2) x1 = Math.min(x1, a.x - 12); else x0 = Math.max(x0, a.x + a.w + 12);
    });
    return x1 - x0 >= 420 ? { x: x0, y: R.y, w: x1 - x0, h: R.h } : R;
  }

  SLK.filmfx.parts_map = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl", R = free(X.room(ctx), ctx);
    var given = Array.isArray(P.labels) && P.labels.length ? P.labels : Array.isArray(ctx.skills) && ctx.skills.length ? ctx.skills : ["1", "2", "3"];
    var labels = given.map(function (s) { return String(s).replace(/\s+/g, " ").trim(); }).filter(Boolean).slice(0, 8), N = labels.length;
    var part = Math.max(0, Math.min(8, Math.floor(+P.part || 0)));
    if (!N || p <= 0) return {};
    var base = +ctx.base > 0 ? +ctx.base : 8, rest = p >= 1, still = rest || !!ctx.light;
    var box = "left:" + n(R.x, 1) + "px;top:" + n(R.y, 1) + "px;width:" + n(R.w, 1) + "px;height:" + n(R.h, 1) + "px";
    if (part === 0) {
      // the column: the heading chip, then the pills, as tall as the room allows (24 px letters at least)
      // one column, or two when that gives larger letters (5 parts and more): the letters as large as the pill's
      // height and the longest name allow
      var longest = 1;
      labels.forEach(function (l) { longest = Math.max(longest, X.clusters(l).length); });
      var plan = function (cols) {
        var rows = Math.ceil(N / cols), gap = rows > 6 ? 8 : rows > 4 ? 12 : 16, hh = rows > 6 ? 56 : 66;
        var ph = Math.floor(X.clamp((R.h - hh - 18 - (rows - 1) * gap) / rows, 40, 92)), pw = Math.round(cols === 2 ? Math.min((R.w - 16 - 28) / 2, 540) : Math.min(R.w - 16, 760));
        return { cols: cols, rows: rows, gap: gap, hh: hh, ph: ph, pw: pw, fs: Math.round(X.clamp(Math.min(ph * 0.42, pw / (longest * 0.57 + 3.7)), 24, 38)) };
      };
      var G = plan(1), G2 = N > 4 && R.w >= 760 ? plan(2) : null;
      if (G2 && G2.fs > G.fs) G = G2;
      var cols = G.cols, rows = G.rows, gap = G.gap, hh = G.hh, ph = G.ph, pw = G.pw, fs = G.fs;
      var hs = still ? 1 : X.settle(X.clamp(p * base / 0.6), 0.45, 0.5, 0.6);
      var html = "<div class=\"fx-parts_map-head\" style=\"height:" + hh + "px;line-height:" + (hh - 8) + "px;font-size:" + (rows > 6 ? 30 : 36) + "px" +
        (hs >= 1 ? "" : ";transform:scale(" + n(0.5 + 0.5 * hs, 3) + ")" + (hs < 0.5 ? ";opacity:" + n(hs * 2) : "")) + "\">" + X.esc(String(P.title || "").replace(/\s+/g, " ").trim() || X.pick(ctx, HEAD)) + "</div>";
      var step = Math.min(0.07, 0.5 / N), lastAt = 0.5 / base, pills = "";
      for (var i = 0; i < N; i++) {
        // when the voice names the part (its first word), never before the pill above it; else one after the other
        var w1 = X.words(labels[i]).filter(function (x) { return !x.s; })[0], c = w1 ? X.cue(ctx, labels[i], 1) : null;
        if (c === null && w1) c = X.cue(ctx, w1.w, 1);
        var at = c !== null && c > lastAt ? c : Math.max(lastAt + 0.25 / base, 0.1 + i * step);
        at = Math.min(at, 0.9 - 0.03 * (N - 1 - i)); // (a part the voice names late, or never: still before the end)
        lastAt = at;
        var a = still ? (rest || p >= at ? 1 : 0) : X.clamp((p - at) * base / 0.55), s = still ? a : X.settle(a, 0.42, 0.5, 0.55);
        var st = "font-size:" + fs + "px" +
          (a >= 1 ? "" : a <= 0 ? ";opacity:0" : ";transform:translateX(" + n((rtl ? -1 : 1) * 80 * (1 - s), 1) + "px) scale(" + n(0.6 + 0.4 * s, 3) + ")" + (a < 0.35 ? ";opacity:" + n(a / 0.35) : ""));
        pills += "<div class=\"fx-parts_map-pill\" style=\"" + st + "\"><b style=\"background:" + COLORS[i % 8] + "\">" + X.esc(digits(i + 1, ctx)) + "</b><span>" + X.esc(labels[i]) + "</span></div>";
      }
      html += "<div class=\"fx-parts_map-grid\" style=\"grid-template-columns:repeat(" + cols + "," + pw + "px);grid-template-rows:repeat(" + rows + "," + ph + "px);gap:" + gap + "px " + (cols === 2 ? 28 : 0) + "px\">" + pills + "</div>";
      return { html: "<div class=\"fx-parts_map fx-parts_map-col\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\" style=\"" + box + "\">" + html + "</div>" };
    }
    var k = Math.min(part, N), name = labels[k - 1], color = COLORS[(k - 1) % 8];
    var inn = still ? 1 : X.clamp(p * base / 0.8), s2 = still ? 1 : X.settle(inn, 0.5, 0.5, 0.8);
    var cw = Math.round(Math.min(R.w - 36, 760)), nl = X.clusters(name).length, nfs = Math.round(X.clamp((cw - 90) * 1.9 / (nl * 0.52), 40, 66));
    var cs = inn >= 1 ? "" : ";transform:rotate(" + n(-6 * (1 - X.ease(inn)), 2) + "deg) scale(" + n(0.5 + 0.5 * s2, 4) + ")" + (inn < 0.3 ? ";opacity:" + n(inn / 0.3) : "");
    return { html: "<div class=\"fx-parts_map fx-parts_map-one\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\" style=\"" + box + "\">" +
      "<div class=\"fx-parts_map-card\" style=\"width:" + cw + "px" + cs + "\">" +
      "<div class=\"fx-parts_map-of\"><span>" + X.esc(X.pick(ctx, PART)) + "</span> <span dir=\"ltr\">" + X.esc(digits(k + " / " + N, ctx)) + "</span></div>" +
      "<b class=\"fx-parts_map-big\" style=\"background:" + color + "\">" + X.esc(digits(k, ctx)) + "</b>" +
      "<div class=\"fx-parts_map-name\" style=\"color:" + color + ";font-size:" + nfs + "px\">" + X.esc(name) + "</div></div></div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
