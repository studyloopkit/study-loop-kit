/* label_image — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the instruction, the picture with a numbered circle on each spot
 * (positions are numbers from the schema, clamped to 0-100), the word box (unless bank is false), then one numbered
 * line per spot: an asked one is a dotted line to write on, the others are printed filled in.
 * No picture address (ctx.assetUrl gives none): paper.missing says so, and the paper shell leaves the item out of
 * the sheet and its points (render alone still draws a dashed frame with the description, so nothing breaks).
 * The key: number -> name, the asked ones in bold.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.label_image = SLK.components.label_image || {};

  function pos(s) {
    return "left:" + C.num(s.x) + "%;top:" + C.num(s.y) + "%";
  }

  C.picture = function (v, ctx, cls) {
    var K = SLK.kit, tx = C.text(ctx), url = C.url(v, ctx);
    if (!url) {
      return "<div class=\"lbl-nopic\"><p class=\"lbl-miss\">" + K.esc(tx.missing) + "</p>" +
        (v.alt ? "<p class=\"lbl-alt\"><b>" + K.esc(tx.picture) + "</b> <span dir=\"auto\">" + K.show(v.alt, ctx) + "</span></p>" : "") +
        "</div>";
    }
    return "<figure class=\"lbl-fig " + cls + "\"><div class=\"lbl-pic\" dir=\"ltr\">" +
      "<img src=\"" + K.esc(url) + "\" alt=\"" + K.show(v.alt || "", ctx) + "\">" +
      v.spots.map(function (s) {
        return "<span class=\"lbl-mk" + (s.ask ? "" : " lbl-mk-given") + "\" style=\"" + pos(s) + "\">" +
          K.esc(K.digits(String(s.n), ctx)) + "</span>";
      }).join("") + "</div></figure>";
  };

  C.paper = {
    // a sheet cannot ask to name the parts of a picture it cannot print: the shell leaves the item out (and out of
    // the points) and tells the parent which file is missing
    missing: function (v, ctx) {
      v = C.view(v);
      if (v.problem) return null;
      return C.url(v, ctx) ? null : C.text(ctx).missingFile.replace("{f}", String(v.image));
    },

    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var bank = v.bank !== false && v.tiles.length ?
        "<div class=\"lbl-bank\"><span class=\"lbl-bank-h\">" + K.esc(tx.bank) + "</span> " +
          v.tiles.map(function (w) { return "<span class=\"lbl-bw\" dir=\"auto\">" + K.show(w, ctx) + "</span>"; }).join("") + "</div>" : "";
      var lines = v.spots.map(function (s) {
        return "<li><b class=\"lbl-n\">" + K.esc(K.digits(String(s.n), ctx)) + "</b>" +
          (s.ask ? "<span class=\"lbl-line\"></span>" : "<span class=\"lbl-given\" dir=\"auto\">" + K.show(s.text, ctx) + "</span>") + "</li>";
      }).join("");
      return "<div class=\"c-label_image lbl-paper\">" +
        "<p class=\"lbl-q\" dir=\"auto\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>" +
        "<p class=\"lbl-how\">" + K.esc(v.bank === false ? tx.howFree : tx.howBank) + "</p>" +
        C.picture(v, ctx, "lbl-fig-paper") + bank +
        "<ol class=\"lbl-lines\">" + lines + "</ol></div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var warn = v.problem ? "<p class=\"lbl-warn\">" + K.esc(tx.fix) + "</p>" : "";
      return "<div class=\"c-label_image lbl-key\">" + warn + "<ul>" + v.spots.map(function (s) {
        var name = K.show(s.text, ctx);
        return "<li><b class=\"lbl-n\">" + K.esc(K.digits(String(s.n), ctx)) + "</b> " +
          (s.ask ? "<b>" + name + "</b>" : "<span class=\"lbl-kgiven\">" + name + "</span>") + "</li>";
      }).join("") + "</ul></div>";
    },

    // one point per asked name
    points: function (v) { return Math.max(1, C.asked(C.view(v)).length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
