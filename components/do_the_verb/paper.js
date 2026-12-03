/* do_the_verb — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet looks like the school's: the instruction with its verb, then
 *   circle / underline / cross out: the words spaced out (room for a ring or a line), sentences one per line, or the
 *     sentence itself;
 *   connect: two columns with a dot beside each text and a band between them for the lines;
 *   number: the steps, mixed, each after an empty box for its number.
 * The key shows the answer with the verb's own mark: rings, lines under, lines through; links; steps in order.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.do_the_verb = SLK.components.do_the_verb || {};

  // the instruction, escaped; a classify group named in it is lesson text too
  C.promptHtml = function (v, ctx) {
    var K = SLK.kit, p = C.prompt(v, ctx);
    var parts = String(p.text).split("{g}");
    return parts.map(function (x) { return K.show(x, ctx); }).join(p.group ? "«" + K.show(p.group, ctx) + "»" : "");
  };

  function words(v, ctx, key) {
    var K = SLK.kit, mark = " dv-m-" + v.action;
    function w(x) {
      return "<span class=\"dv-w" + (key && x.target ? " dv-m" + mark : "") + "\" dir=\"auto\">" + K.show(x.t, ctx) + "</span>";
    }
    if (v.list === false) {
      return "<p class=\"dv-sent\" dir=\"" + C.dirOf(v.text, ctx) + "\">" + v.tokens.map(function (x) {
        return x.gap !== undefined ? K.show(x.gap, ctx) : w(x);
      }).join("") + "</p>";
    }
    if (v.lines) return "<ul class=\"dv-lines\">" + v.tokens.map(function (x) { return "<li>" + w(x) + "</li>"; }).join("") + "</ul>";
    return "<p class=\"dv-words\">" + v.tokens.map(w).join("") + "</p>";
  }

  function join(v, ctx) {
    var K = SLK.kit, rows = [], n = Math.max(v.left.length, v.right.length);
    for (var i = 0; i < n; i++) {
      var a = i < v.left.length, b = i < v.right.length;
      rows.push("<tr><td class=\"dv-a\" dir=\"auto\">" + (a ? K.show(v.left[i], ctx) : "") + "</td>" +
        "<td class=\"dv-dot\">" + (a ? "<i></i>" : "") + "</td><td class=\"dv-gap\"></td>" +
        "<td class=\"dv-dot\">" + (b ? "<i></i>" : "") + "</td>" +
        "<td class=\"dv-b\" dir=\"auto\">" + (b ? K.show(C.right(v, i, ctx), ctx) : "") + "</td></tr>");
    }
    return "<table class=\"dv-join\"><tbody>" + rows.join("") + "</tbody></table>";
  }

  function body(v, ctx) {
    var K = SLK.kit;
    if (v.mode === "join") return join(v, ctx);
    if (v.mode === "order") {
      return "<ul class=\"dv-steps\">" + v.steps.map(function (s) {
        return "<li><span class=\"dv-box\"></span><span dir=\"auto\">" + K.show(s.t, ctx) + "</span></li>";
      }).join("") + "</ul>";
    }
    // extract: lines under the words to write what was picked out
    var out = "";
    if (v.action === "extract") {
      var n = Math.max(1, Math.min(4, v.tokens.filter(function (x) { return x.target; }).length));
      out = "<p class=\"dv-outh\">" + K.esc(C.text(ctx).out) + "</p><div class=\"dv-outl\">" + new Array(n + 1).join("<span></span>") + "</div>";
    }
    return words(v, ctx, false) + out;
  }

  // the teacher's form of the verb, beside the app's: «صِلْ بِسَهْمٍ» = أَرْبِطُ
  C.sheetHtml = function (v, ctx) {
    if (!v.sheet) return "";
    var K = SLK.kit, tx = C.text(ctx);
    return "<p class=\"dv-sheet\">" + K.esc(tx.sheet) + " <b dir=\"auto\">«" + K.show(v.sheet, ctx) + "»</b> = " +
      K.esc(tx.verb[v.action]) + "</p>";
  };

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit;
      v = C.view(v);
      var q = v.question ? "<p class=\"dv-ctx\" dir=\"auto\">" + K.show(v.question, ctx) + "</p>" : "";
      if (v.problem && !(v.tokens || v.left || v.steps)) {
        // nothing to print but the instruction and the words written (an item to fix: the key says so)
        var raw = [].concat(Array.isArray(v.words) ? v.words : [], typeof v.text === "string" ? [v.text] : []);
        return "<div class=\"c-verb dv-paper\"><p class=\"dv-q\" dir=\"auto\">" + K.show(v.prompt || v.verb || "", ctx) + "</p>" +
          "<p class=\"dv-words\">" + raw.map(function (x) { return "<span class=\"dv-w\" dir=\"auto\">" + K.show(x, ctx) + "</span>"; }).join("") + "</p></div>";
      }
      return "<div class=\"c-verb dv-paper dv-" + K.esc(v.action) + "\">" +
        "<p class=\"dv-q\" dir=\"auto\">" + C.promptHtml(v, ctx) + "</p>" + C.sheetHtml(v, ctx) + q + body(v, ctx) + "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      if (v.problem) return "<div class=\"c-verb dv-key\"><p class=\"dv-warn\">" + K.esc(tx.broken) + "</p></div>";
      if (v.mode === "pick") return "<div class=\"c-verb dv-key\">" + words(v, ctx, true) + "</div>";
      var arrow = ctx.dir === "rtl" ? " ← " : " → ";
      if (v.mode === "join") {
        return "<div class=\"c-verb dv-key\"><ul>" + v.left.map(function (a, i) {
          return "<li><span dir=\"auto\">" + K.show(a, ctx) + "</span>" + arrow + "<b dir=\"auto\">" +
            K.show(C.right(v, v.partner[i], ctx), ctx) + "</b></li>";
        }).join("") + "</ul></div>";
      }
      var sorted = v.steps.slice().sort(function (x, y) { return x.n - y.n; });
      return "<div class=\"c-verb dv-key\"><ul class=\"dv-steps\">" + sorted.map(function (s) {
        return "<li><b class=\"dv-box dv-box-n\">" + K.esc(K.digits(String(s.n), ctx)) + "</b><span dir=\"auto\">" + K.show(s.t, ctx) + "</span></li>";
      }).join("") + "</ul></div>";
    },

    // one point per word to mark, link or step
    points: function (v) { return C.count(C.view(v)); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
