/* cloze — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML
 * string, no DOM; every lesson text through SLK.kit.show. The revision view: the text read whole, each missing word
 * written in (the first right answer of "{a|b}", by the component's own C.parts) and marked in the skill's colour,
 * so the words to learn stand out; its lines kept. Extra wrong words (`bank`) are never shown. A text whose other words hold a gap
 * (…, __), or with no blank: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.cloze = SLK.components.cloze || {};

  function squash(s) { return String(s).replace(/[^\S\n]+/g, " "); }
  // a gap in the text around the blanks (an escaped "\{" is a real brace, not a gap)
  var GAP = /…|\.\.\.|_{2,}/;

  C.summary = {
    spare: true,
    render: function (item, ctx) {
      var K = SLK.kit, parts = typeof C.parts === "function" ? C.parts(item.text) : [];
      var blanks = 0, bad = false, said = "";
      var html = parts.map(function (p) {
        if (p && Array.isArray(p.blank) && p.blank.length) {
          var w = squash(p.blank[0]).trim();
          if (!w || ctx.gap(w)) { bad = true; return ""; }
          blanks++;
          said += w;
          return "<b class=\"smcz-w\">" + K.show(w, ctx) + "</b>";
        }
        var t = p && typeof p.text === "string" ? squash(p.text) : "";
        if (GAP.test(t)) bad = true;
        said += t;
        return t.split("\n").map(function (x) { return K.show(x, ctx); }).join("<br>");
      }).join("");
      if (bad || !blanks) return null;
      return { html: "<p class=\"smcz-text\" dir=\"auto\">" + html + "</p>", cls: "smcz-box", speech: [said.replace(/\s+/g, " ").trim()] };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
