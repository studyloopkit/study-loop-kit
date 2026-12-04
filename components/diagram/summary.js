/* diagram — the summary (contract §4 "summary view", §8.9).
 * summary.render(item, ctx): the item's drawing, wide (size "l"), right under its skill's name (place "start"), with
 *   its title as caption; always shown (up to 2 per skill: display items are written for the summary). A picture
 *   diagram draws its own book picture (media: true); without the picture on the device: no view.
 * summary.top(d, ctx) ("summary_top": true): THE LESSON MAP under the summary's title, generated from the lesson with
 *   no new writing: the title in the centre, each skill a branch (its number and colour, as in the summary below),
 *   with up to 3 key words (keyWords below: fact terms, definitions, map branches, picture names, group names, pairs,
 *   short answers; never the title or the skill's name again). Drawn by the same map as a "map" diagram. No map for a
 *   lesson with fewer than 2 skills.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.diagram = SLK.components.diagram || {};

  var KEY_MAX = 24, KEYS = 3;
  var WORD = { ar: "خَريطَةُ الدَّرْس", fr: "La leçon en un coup d’œil", en: "The lesson at a glance" };

  function str(v) { return typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : ""; }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function lang2(ctx) { var l = String(ctx.lang || "ar").slice(0, 2).toLowerCase(); return WORD[l] ? l : "en"; }

  // a group named by what it is NOT («لَيْسَتْ آثارًا», "pas un animal") is no key word
  var NOT = /(^|\s)(ليس|ليست|لا|غير|ne|n’|n'|pas|non|not|no)(\s|$)/i;
  function bare(t) { return t.replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/\s+/g, " ").toLowerCase(); }

  // up to 3 short key words of a skill (≤ 24 letters), from what the lesson already says, in this order: its fact
  // terms (a question is not a key word), a definition's title, a map's branches, the names on a picture, its group
  // names (not one named by what it is not), the left side of its pairs, then the short right answers of its
  // questions; never the lesson's title or the skill's own name again
  function keyWords(s, ctx, title) {
    var out = [], seen = [bare(str(title)), bare(str(s.name))];
    function add(t) {
      t = str(t).replace(/[.:：،,]\s*$/, "");
      var b = bare(t);
      if (out.length < KEYS && t && Array.from(b).length <= KEY_MAX && !/[?؟{}]/.test(t) && !ctx.gap(t) && !NOT.test(b) && seen.indexOf(b) < 0) {
        out.push(t);
        seen.push(b);
      }
    }
    var items = Array.isArray(s.items) ? s.items : (s.views || []).map(function (v) { return v && v.src; });
    items = items.filter(isObj);
    function each(fn) { items.forEach(function (it) { if (out.length < KEYS) fn(it); }); }
    (s.facts || []).forEach(function (f) { add(f.term); });
    each(function (it) { if (it.type === "callout" && it.kind === "definition") add(it.title); });
    each(function (it) { if (it.type === "diagram" && isObj(it.branches)) Object.keys(it.branches).forEach(add); });
    each(function (it) { if (isObj(it.spots)) Object.keys(it.spots).forEach(add); else if (it.type === "label_image" && isObj(it.labels)) Object.keys(it.labels).forEach(add); });
    each(function (it) { if (isObj(it.groups)) Object.keys(it.groups).forEach(add); });
    each(function (it) { if (Array.isArray(it.pairs)) it.pairs.forEach(function (p) { if (Array.isArray(p)) add(p[0]); }); });
    each(function (it) { if (typeof it.answer === "string" && Array.isArray(it.options)) add(it.answer); });
    return out;
  }

  C.summary = {
    always: true,
    max: 2,
    render: function (item, ctx) {
      var w = C.view(item);
      if (w.problem) return null;
      var o = ctx.screen ? { maxH: "300px", width: "46%" } : { maxH: "62mm", width: "52%" };
      // the summary shows each book picture once (ctx.shown): an earlier drawing of this one leaves its labels as a list
      var again = w.kind === "picture" && typeof ctx.shown === "function" && ctx.shown(w.media);
      var html = w.kind !== "picture" ? C.draw(item, ctx, o) : again ? C.labels(w, ctx) : ctx.screen ? C.pictureScreen(w, ctx, o) : C.picture(w, ctx, o);
      if (!html) return null;
      var r = { html: html, cls: "dg-sm dg-sm-" + w.kind, size: again ? "m" : "l", place: "start", speech: C.speech(w, ctx) };
      if (w.title) r.caption = w.title;
      if (w.kind === "picture" && !again) r.media = true;
      return r;
    },
    top: function (d, ctx) {
      var skills = (d && Array.isArray(d.skills) ? d.skills : []).filter(function (s) { return s && str(s.name); }).slice(0, 8);
      if (skills.length < 2) return null;
      var branches = skills.map(function (s, k) {
        return { name: str(s.name), details: keyWords(s, ctx, d.title), n: k + 1, cls: "sm-c" + (typeof s.color === "number" ? s.color : k % 6) };
      });
      return { html: "<p class=\"dg-kicker\">" + SLK.kit.esc(WORD[lang2(ctx)]) + "</p>" +
        C.map({ centre: str(d.title) || str(d.id), branches: branches }, ctx, { cls: "dg-lesson" }) };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
