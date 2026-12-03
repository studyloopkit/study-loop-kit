/* cloze — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the instruction, the word box when the item has a bank, then the text
 * with a dotted line to write on for each hidden blank (long enough for the longest answer). Blanks that are not
 * hidden this time are printed filled in. The key: the text with the answers in bold.
 * Fading (fade.js): the sheet prints the stage of the screen: the word box holds only the words still given, and
 * the blanks to write alone are the same dotted lines (the instruction says some words are not in the box).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.cloze = SLK.components.cloze || {};

  // accepted answers that differ only by vowel marks or hamza forms are listed once in the key
  function distinct(alts, v) {
    var seen = Object.create(null);
    return alts.filter(function (a) {
      var k = C.norm(a, v.accents);
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    });
  }

  function blank(p, v, ctx, key) {
    var K = SLK.kit;
    if (!p.hide) return "<span class=\"cz-given\">" + K.show(p.blank[0], ctx) + "</span>";
    if (key) return "<b class=\"cz-ans\">" + distinct(p.blank, v).map(function (a) { return K.show(a, ctx); }).join(" / ") + "</b>";
    return "<span class=\"cz-line cz-w" + C.width(p.blank) + "\"></span>";
  }

  function pieces(v, ctx, key) {
    var K = SLK.kit;
    return C.glued(v).map(function (g) {
      if (!g.part.blank) return { text: g.part.text, html: K.show(g.part.text, ctx) };
      var b = blank(g.part, v, ctx, key);
      return { hidden: !!g.part.hide, html: g.before || g.after ? "<span class=\"cz-nb\">" + K.show(g.before, ctx) + b + K.show(g.after, ctx) + "</span>" : b };
    });
  }

  // a list of short pairs ("شَجَرَةٌ ← {شَجَراتٌ} · مُمَرِّضَةٌ ← {…} · …"): on paper each pair stays on one line, and
  // the pair printed filled in comes first as the worked example («مِثال:»), as a teacher writes it
  function segments(ps, ctx) {
    var K = SLK.kit, segs = [[]];
    ps.forEach(function (p) {
      if (p.text === undefined || p.text.indexOf("·") < 0) { segs[segs.length - 1].push(p); return; }
      p.text.split("·").forEach(function (bit, i) {
        if (i > 0) segs.push([]);
        if (bit.trim()) segs[segs.length - 1].push({ text: bit, html: K.show(bit.replace(/^\s+|\s+$/g, ""), ctx) });
      });
    });
    return segs.filter(function (sg) { return sg.length; });
  }

  function body(v, ctx, key) {
    var ps = pieces(v, ctx, key), segs = segments(ps, ctx);
    if (segs.length < 3 || /\n/.test(String(v.text || ""))) return ps.map(function (p) { return p.html; }).join("");
    var given = -1;
    segs.forEach(function (sg, i) { if (given < 0 && sg.some(function (p) { return p.hidden === false; }) && !sg.some(function (p) { return p.hidden; })) given = i; });
    var order = segs.map(function (sg, i) { return i; });
    if (given > 0) { order.splice(given, 1); order.unshift(given); }
    return order.map(function (i) {
      var lab = i === given ? "<b class=\"cz-ex\">" + SLK.kit.esc(C.text(ctx).example) + "</b> " : "";
      return "<span class=\"cz-seg" + (i === given ? " cz-seg-ex" : "") + "\">" + lab + segs[i].map(function (p) { return p.html; }).join(" ") + "</span>";
    }).join(" "); // the pairs are spaced by their own margin: no separator to start or end a line
  }

  // the word box on paper: the hidden blanks' words, the item's own extra words; when the item gives none
  // ("bank": true), up to 2 answers of the blanks printed filled in join them, so the last word is never free by
  // elimination; the box is then in alphabetical order (no hint in the order)
  function paperTiles(v) {
    var tiles = Array.isArray(v.tiles) ? v.tiles.slice() : [];
    if (v.bank !== true || !tiles.length) return tiles;
    var have = Object.create(null);
    tiles.forEach(function (w) { have[C.norm(w, v.accents)] = true; });
    var added = 0;
    (v.parts || []).forEach(function (p) {
      if (added >= 2 || !p.blank || p.hide) return;
      var k = C.norm(p.blank[0], v.accents);
      if (have[k]) return;
      have[k] = true; tiles.push(p.blank[0]); added++;
    });
    return added ? tiles.sort(function (a, b) { return C.norm(a, v.accents) < C.norm(b, v.accents) ? -1 : 1; }) : tiles;
  }

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var tiles = paperTiles(v);
      var bank = tiles.length ?
        "<div class=\"cz-bank\"><span class=\"cz-bank-h\">" + K.esc(tx.bank) + "</span> " +
          tiles.map(function (w) { return "<span class=\"cz-bw\" dir=\"auto\">" + K.show(w, ctx) + "</span>"; }).join("") + "</div>" : "";
      return "<div class=\"c-cloze\">" +
        "<p class=\"cz-q\" dir=\"auto\">" + K.show(v.prompt || C.promptOf(v, tx), ctx) + "</p>" +
        bank +
        "<p class=\"cz-text\" dir=\"auto\">" + body(v, ctx, false) + "</p>" +
        "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit;
      v = C.view(v);
      if (v.problem) return "<div class=\"c-cloze cz-key\"><p class=\"cz-warn\">" + K.esc(C.text(ctx).broken) + "</p></div>";
      return "<div class=\"c-cloze cz-key\"><p class=\"cz-text\" dir=\"auto\">" + body(v, ctx, true) + "</p></div>";
    },

    // one point per hidden blank
    points: function (v) {
      return Math.max(1, C.hidden(C.view(v)).length);
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
