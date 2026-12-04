/* number_line — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML
 * string, no DOM. The item holds no numbers to learn (the app draws them), so the revision view is the line itself,
 * drawn by the component's own C.line (the sheet's and the play screen's SVG): its range and step in one sentence,
 * a few unlabelled ticks read for the child (arrows with their numbers), and for add / sub one worked jump (an arc
 * from the start, an open dot, to where it lands, a full dot, "+ 30" on it; «340 + 30 = 370» under the line). Always left to right, smallest on the left (as the book draws
 * it, also on an Arabic page). Settings that cannot make a line: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.number_line = SLK.components.number_line || {};

  var SAY = {
    ar: "مِنْ {min} إِلى {max}، كُلُّ خُطْوَةٍ = {step}",
    fr: "De {min} à {max}, chaque pas = {step}",
    en: "From {min} to {max}, each step = {step}"
  };

  C.summary = {
    render: function (item, ctx) {
      if (typeof C.line !== "function" || typeof C.sample !== "function") return null;
      // the drawn line of the item (labels, ticks), from the component's own sample with a fixed seed
      var task = item.task === "add" || item.task === "sub" ? item.task : "read";
      var it = {};
      Object.keys(item).forEach(function (k) { it[k] = item[k]; });
      it.task = task; it.n = 1;
      var v = C.sample(it, SLK.rng("summary"));
      if (v.problem || !v.m) return null;
      var K = SLK.kit, marks = [], arc = "", worked = "";
      if (task === "read") {
        // up to 3 unlabelled ticks, spread along the line, read with their numbers
        var free = [];
        for (var k = 1; k < v.m; k++) if (v.labels.indexOf(k) < 0) free.push(k);
        var pick = free.length <= 3 ? free : [free[Math.floor(free.length / 6)], free[Math.floor(free.length / 2)], free[Math.floor(free.length * 5 / 6)]];
        pick.forEach(function (t) { marks.push({ k: t, text: String(v.min + t * v.step), cls: "smnl-read" }); });
      } else if (v.qs && v.qs[0]) {
        worked = v.qs[0].from + " " + v.qs[0].op + " " + v.qs[0].d + " = " + v.qs[0].x;
        var q = v.qs[0], a = C.X(v, (q.from - v.min) / v.step), b = C.X(v, q.k), mid = (a + b) / 2, top = 6;
        // the start (an open dot) and where it lands (a full dot): their numbers are in the worked line below, so
        // no number is printed over the tick labels
        arc = "<circle class=\"smnl-from\" cx=\"" + a + "\" cy=\"74\" r=\"6\" fill=\"#fff\" stroke-width=\"3\"/>" +
          "<circle class=\"smnl-dot\" cx=\"" + b + "\" cy=\"74\" r=\"7\"/>" + "<path class=\"smnl-arc\" d=\"M" + a + " 64 Q" + mid + " " + top + " " + b + " 62\" fill=\"none\" stroke-width=\"3\"/>" +
          "<text class=\"smnl-jump\" x=\"" + mid + "\" y=\"" + (top + 18) + "\" text-anchor=\"middle\" font-size=\"24\" font-weight=\"700\">" +
          K.esc(K.digits(q.op + " " + q.d, ctx)) + "</text>";
      }
      var svg = C.svgHtml(C.line(v, marks, ctx));
      if (arc) svg = svg.replace(/<\/svg>$/, arc + "</svg>");
      var say = (SAY[String(ctx.lang || "").slice(0, 2)] || SAY.en).replace(/\{(min|max|step)\}/g, function (_, w) { return String(v[w]); });
      var html = "<p class=\"smnl-say\" dir=\"auto\">" + K.show(say, ctx) + "</p><div class=\"smnl-line\" dir=\"ltr\">" + svg + "</div>" +
        (worked ? "<p class=\"smnl-worked\" dir=\"ltr\">" + K.show(worked, ctx) + "</p>" : "");
      var prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
      return { html: html, cls: "smnl-box", caption: prompt && !ctx.gap(prompt) ? prompt : "", speech: worked ? [say, worked] : [say] };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
