/* diagram — the drawing, done once by code from the item's data (no image), for every place that shows it: the
 * summary's figure (summary.js) and the lesson map at the top of every summary (summary.top), the app's card
 * (play.js), the film's slide (slide.js) and the sheet's view (paper.js: goldens and the film's fallback).
 *
 * SLK.components.diagram.view(item) -> {kind, title, centre, branches: [{name, details}], steps, arrow, cycle,
 *   spots: [{x, y, text}], media, problem?}   the item read once (texts trimmed, empty ones dropped)
 * SLK.components.diagram.map(m, ctx, o) -> html    a CONCEPT MAP: m = {centre, branches: [{name, details: [text],
 *   cls?, n?}]} (2-8 branches): the centre in the middle column, the branches in the two side columns (the reading
 *   side first, top to bottom), joined to the centre by curved lines (an SVG under the boxes, in % of the figure, so
 *   it needs no measuring). A CSS grid of equal rows keeps every box centred on its line's end at any width; under
 *   560 px the boxes stack (the centre first) and the lines hide. o = {p: [0..1 for the centre, then each branch]}
 *   (the film's reveal; absent = all shown), cls (extra classes on the root).
 * SLK.components.diagram.flow(f, ctx, o) -> html   an ARROW FLOW: f = {steps, arrow?, cycle?}: numbered boxes with an
 *   arrow (and its word) between them in the reading direction, wrapping on small screens; a cycle ends with an arrow
 *   back to the first step. o.p = [each step] (the arrow before a step comes with it).
 * SLK.components.diagram.picture(w, ctx, o) -> html  CALLOUTS ON A BOOK PICTURE: SLK.kit.callouts (the shared
 *   drawing: dots, leader lines, labels beside the picture) on the item's media; o = {maxH, width, color, shown: n
 *   labels written so far (the film)}; "" when the picture is not on this device.
 * SLK.components.diagram.pictureScreen(w, ctx, o)    the same for a screen that may be a phone: the labels beside the
 *   picture, and (shown under 560 px) numbers beside it with the labels in a numbered list under it
 * SLK.components.diagram.labels(w, ctx) -> html     the picture's labels as a numbered list (no picture on the device)
 * SLK.components.diagram.draw(item, ctx, o) -> html  the item's own drawing (map, flow or picture; o.screen, o.stage)
 * SLK.components.diagram.speech(w, ctx) -> [text]    what the device voice reads
 * Every lesson text escaped (SLK.kit.show); no style attribute except the film's reveal and the picture's own box
 * (SLK.kit.callouts). Classes .dg-*; the skill's colours var(--c) / var(--cs) with fallbacks.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.diagram = SLK.components.diagram || {};

  var MAX_BRANCHES = 8, MAX_DETAILS = 4, MAX_STEPS = 8, MAX_SPOTS = 8;

  function str(v) { return typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : ""; }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function n3(x) { var v = Math.round(x * 100) / 100; return String(v === 0 ? 0 : v); }
  function clamp(x) { x = +x; return isFinite(x) ? Math.max(0, Math.min(100, x)) : 0; }
  // the film's reveal of one part: "" once shown (so t = 1 is plain HTML)
  function enter(o, k, dy) {
    if (!o || !Array.isArray(o.p) || typeof o.p[k] !== "number" || o.p[k] >= 1) return "";
    var p = Math.max(0, o.p[k]);
    return p <= 0 ? " style=\"opacity:0\"" : " style=\"opacity:" + n3(p) + ";transform:translateY(" + n3((dy || 12) * (1 - p)) + "px)\"";
  }
  function alpha(o, k) {
    if (!o || !Array.isArray(o.p) || typeof o.p[k] !== "number" || o.p[k] >= 1) return "";
    return " opacity=\"" + n3(Math.max(0, o.p[k])) + "\"";
  }

  C.view = function (item) {
    var it = isObj(item) ? item : {};
    var w = { kind: it.kind === "flow" || it.kind === "picture" ? it.kind : "map", title: str(it.title), centre: str(it.centre),
      branches: [], steps: [], arrow: str(it.arrow), cycle: it.cycle === true, spots: [], media: isObj(it.media) ? it.media : null };
    if (isObj(it.branches)) Object.keys(it.branches).forEach(function (name) {
      var d = Array.isArray(it.branches[name]) ? it.branches[name].map(str).filter(Boolean).slice(0, MAX_DETAILS) : [];
      if (str(name)) w.branches.push({ name: str(name), details: d });
    });
    if (Array.isArray(it.steps)) w.steps = it.steps.map(str).filter(Boolean).slice(0, MAX_STEPS);
    if (isObj(it.spots)) Object.keys(it.spots).forEach(function (text) {
      var p = it.spots[text];
      if (str(text) && Array.isArray(p) && p.length === 2) w.spots.push({ x: clamp(p[0]), y: clamp(p[1]), text: str(text) });
    });
    w.spots = w.spots.slice(0, MAX_SPOTS);
    if (w.kind === "map" && (!w.centre || w.branches.length < 2)) w.problem = "a map diagram needs \"centre\" and 2-8 \"branches\"";
    else if (w.kind === "map" && w.branches.length > MAX_BRANCHES) w.problem = "a map diagram has at most 8 branches";
    else if (w.kind === "flow" && w.steps.length < 2) w.problem = "a flow diagram needs 2-8 \"steps\"";
    else if (w.kind === "picture" && (!w.media || typeof w.media.image !== "string")) w.problem = "a picture diagram needs the item's \"media\" (the book picture and its crop)";
    else if (w.kind === "picture" && w.spots.length < 2) w.problem = "a picture diagram needs 2-8 \"spots\" {\"label\": [x, y]}";
    return w;
  };

  // ------------------------------------------------------------------ the concept map

  C.map = function (m, ctx, o) {
    o = o || {};
    var K = SLK.kit, rtl = ctx.dir === "rtl", list = (m.branches || []).slice(0, MAX_BRANCHES), n = list.length;
    if (!n) return "";
    var R = Math.max(1, Math.ceil(n / 2)), H = 2 * R, s = R, e = n - s;
    var lines = [], boxes = [];
    list.forEach(function (b, i) {
      var start = i < s, j = start ? i : i - s;
      var a = start || e === s ? 2 * j + 1 : 2 * j + 2; // the half-row it starts on (1-based): odd end columns sit between
      var x = (start ? !rtl : rtl) ? 17 : 83, y = a / H * 100, mx = (50 + x) / 2;
      lines.push("<path d=\"M50 50C" + n3(mx) + " 50 " + n3(mx) + " " + n3(y) + " " + n3(x) + " " + n3(y) + "\"" + alpha(o, i + 1) + "/>");
      var det = (b.details || []).filter(Boolean);
      boxes.push("<div class=\"dg-br " + (start ? "dg-cs" : "dg-ce") + " dg-a" + a + (b.cls ? " " + K.esc(b.cls) : "") + "\"" + enter(o, i + 1) + ">" +
        (b.n ? "<span class=\"dg-n\">" + K.show(String(b.n), ctx) + "</span>" : "") +
        "<span class=\"dg-bn\" dir=\"auto\">" + K.show(b.name, ctx) + "</span>" +
        (det.length ? "<span class=\"dg-bd\">" + det.map(function (d) { return "<span dir=\"auto\">" + K.show(d, ctx) + "</span>"; }).join("") + "</span>" : "") +
        "</div>");
    });
    return "<div class=\"dg dg-map" + (o.cls ? " " + K.esc(o.cls) : "") + "\" dir=\"" + (rtl ? "rtl" : "ltr") + "\">" +
      "<div class=\"dg-g dg-h" + H + "\">" +
      "<svg class=\"dg-lines\" viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\" aria-hidden=\"true\" focusable=\"false\">" + lines.join("") + "</svg>" +
      "<div class=\"dg-centre\" dir=\"auto\"" + enter(o, 0) + ">" + K.show(m.centre || "", ctx) + "</div>" + boxes.join("") + "</div></div>";
  };

  // ------------------------------------------------------------------ the arrow flow

  var ARROW = "<svg class=\"dg-arw\" viewBox=\"0 0 34 14\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M2 7h28M23 1.5 30.5 7 23 12.5\"/></svg>";
  var LOOP = "<svg class=\"dg-loop\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M19 12a7 7 0 1 1-2.05-4.95M19.5 3.5v4.4h-4.4\"/></svg>";

  C.flow = function (f, ctx, o) {
    o = o || {};
    var K = SLK.kit, steps = (f.steps || []).slice(0, MAX_STEPS), num = function (k) { return K.show(String(k), ctx); };
    if (!steps.length) return "";
    var arrow = function () {
      return "<span class=\"dg-link\" aria-hidden=\"true\">" + (f.arrow ? "<small dir=\"auto\">" + K.show(f.arrow, ctx) + "</small>" : "") + ARROW + "</span>";
    };
    var out = steps.map(function (s, k) {
      return "<span class=\"dg-pair\"" + enter(o, k) + ">" + (k ? arrow() : "") + "<span class=\"dg-step\"><b class=\"dg-sn\">" + num(k + 1) + "</b>" +
        "<span dir=\"auto\">" + K.show(s, ctx) + "</span></span></span>";
    });
    if (f.cycle) out.push("<span class=\"dg-pair\"" + enter(o, steps.length) + ">" + arrow() + "<span class=\"dg-step dg-back\">" + LOOP +
      "<b class=\"dg-sn\">" + num(1) + "</b><span dir=\"auto\">" + K.show(steps[0], ctx) + "</span></span></span>");
    return "<div class=\"dg dg-flow" + (f.cycle ? " dg-cycle" : "") + (o.cls ? " " + K.esc(o.cls) : "") + "\" dir=\"" + (ctx.dir === "rtl" ? "rtl" : "ltr") + "\">" +
      "<div class=\"dg-row\">" + out.join("") + "</div></div>";
  };

  // ------------------------------------------------------------------ callouts on a book picture

  C.picture = function (w, ctx, o) {
    o = o || {};
    var url = w.media && ctx.assetUrl ? ctx.assetUrl(w.media.image) : null;
    if (!url || !SLK.kit.callouts) return "";
    var shown = typeof o.shown === "number" ? o.shown : w.spots.length;
    // labels not written yet keep their place (a blank), so nothing moves when they come
    var spots = w.spots.map(function (s, k) { return { x: s.x, y: s.y, text: k < shown ? s.text : " " }; });
    return SLK.kit.callouts(w.media, url, spots, { ctx: ctx, width: o.width || "52%", maxH: o.maxH || "62mm", color: o.color, cls: "dg-pic" });
  };

  // on a screen that may be a phone: the picture with its labels beside it (.dg-wide), and the same picture with
  // numbers beside it and the labels in a numbered list under it (.dg-narrow, shown under 560 px by summary.css)
  C.pictureScreen = function (w, ctx, o) {
    var K = SLK.kit, wide = C.picture(w, ctx, o);
    if (!wide) return "";
    var nums = { media: w.media, spots: w.spots.map(function (s, k) { return { x: s.x, y: s.y, text: String(k + 1) }; }) };
    return "<div class=\"dg-wide\">" + wide + "</div><div class=\"dg-narrow\">" + C.picture(nums, ctx, { maxH: o && o.maxH, width: "62%", color: o && o.color }) +
      "<ol class=\"dg-legend\">" + w.spots.map(function (s) { return "<li dir=\"auto\">" + K.show(s.text, ctx) + "</li>"; }).join("") + "</ol></div>";
  };

  C.labels = function (w, ctx) {
    var K = SLK.kit, alt = w.media && str(w.media.alt);
    return "<div class=\"dg dg-nopic\">" + (alt ? "<p class=\"dg-alt\" dir=\"auto\">" + K.show(alt, ctx) + "</p>" : "") +
      "<ol class=\"dg-labels\">" + w.spots.map(function (s) { return "<li dir=\"auto\">" + K.show(s.text, ctx) + "</li>"; }).join("") + "</ol></div>";
  };

  C.draw = function (item, ctx, o) {
    o = o || {};
    var w = C.view(item);
    if (w.problem) return "";
    if (w.kind === "flow") return C.flow(w, ctx, o);
    if (w.kind === "picture") return C.picture(w, ctx, o) || C.labels(w, ctx);
    return C.map({ centre: w.centre, branches: w.branches }, ctx, o);
  };

  C.speech = function (w, ctx) {
    var sep = /^ar/.test(String(ctx && ctx.lang || "ar")) ? "، " : ", ";
    if (w.kind === "flow") return [w.steps.join(sep)];
    if (w.kind === "picture") return [w.spots.map(function (s) { return s.text; }).join(sep)];
    return [w.centre].concat(w.branches.map(function (b) { return b.name + (b.details.length ? ": " + b.details.join(sep) : ""); }));
  };

  // the item draws its own media (a picture diagram): said once, in component.json "own_media" (contract §4), read by
  // SLK.kit.ownMedia (the play shell, the film, the summary) and slk_lesson.own_media (film-check)
  C.ownMedia = function (item) { return !!(SLK.kit && SLK.kit.ownMedia && SLK.kit.ownMedia(item)); };
})(typeof globalThis !== "undefined" ? globalThis : this);
