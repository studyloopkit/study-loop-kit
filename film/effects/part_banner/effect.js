/* part_banner — the part's ribbon with the book's page (film/README.md; the owner's banner(): nq.py, evalprep2.py).
 * A teal pill with the part's name and a golden chip «ص 12» (« p. 12 ») slide in from the reading-start edge with a
 * springy overshoot into the top row, in the place of the film's own ribbon (effect.json "top": the scene leaves
 * the row to it on this beat, contract §8.23). Name: params.text, else the skill of the beat's first item (ctx.label), else nothing
 * but the page. Page: params.page, else the first pages of that skill (ctx.pages, "8-11, 16-18" -> 8-11); digits only
 * -> «ص 12», else written as given. At p = 1 the banner rests.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var PAGE = { ar: "ص ", fr: "p. ", en: "p. " };
  var EAST = "٠١٢٣٤٥٦٧٨٩";

  SLK.filmfx.part_banner = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    if (p <= 0) return {};
    var text = String(P.text || ctx.label || "").replace(/\s+/g, " ").trim();
    var page = String(P.page || String(ctx.pages || "").split(/[,،]/)[0]).replace(/\s+/g, " ").trim().slice(0, 14);
    if (/^[0-9٠-٩]+( ?[-–←] ?[0-9٠-٩]+)?$/.test(page)) page = X.pick(ctx, PAGE) + page;
    if (ctx.digits === "eastern") page = page.replace(/[0-9]/g, function (d) { return EAST.charAt(+d); });
    if (!text && !page) return {};
    var a = X.clamp((p - 0.05) / 0.75), s = X.settle(a, 0.5, 0.55, 0.8), b = X.settle(X.clamp((p - 0.3) / 0.6), 0.4, 0.45, 0.6);
    var st = a >= 1 ? "" : " style=\"transform:translateX(" + n((rtl ? 1 : -1) * 260 * (1 - s), 1) + "px)" + (a < 0.4 ? ";opacity:" + n(a / 0.4) : "") + "\"";
    var pg = page ? "<span class=\"fx-part_banner-pg\"" + (b >= 1 ? "" : " style=\"transform:scale(" + n(Math.max(0, b), 3) + ")\"") + ">" + X.esc(page) + "</span>" : "";
    var html = "<div class=\"fx-part_banner fx-part_banner-" + (rtl ? "r" : "l") + "\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\"" + st + ">" +
      (text ? "<span class=\"fx-part_banner-rib\">" + X.esc(text) + "</span>" : "") + pg + "</div>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
