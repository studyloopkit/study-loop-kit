/* place_value — paper.render / paper.key (contract §4). Pure strings, no DOM.
 * table / blocks: the number (or the drawn blocks) and a table with one column per place, written left to right as
 * the digits are (… hundreds, tens, units), each head in its colour; number: the words, then boxes for the digits.
 * The key fills the table or the boxes. One point per number.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.place_value = SLK.components.place_value || {};

  function table(q, places, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx), head = "", row = "", len = String(q.x).length;
    for (var i = places - 1; i >= 0; i--) {
      head += "<th class=\"pv-p" + i + "\">" + K.esc(tx.places[i]) + "</th>";
      row += "<td>" + (fill && i < len ? K.show(String(q.digits[i]), ctx) : "") + "</td>";
    }
    return "<table class=\"pv-table\" dir=\"ltr\"><tr>" + head + "</tr><tr>" + row + "</tr></table>";
  }

  function boxes(q, places, ctx, fill) {
    // each box under the name of its place, in its colour, as in the book's table
    var K = SLK.kit, tx = C.text(ctx), s = String(q.x), out = "";
    for (var i = 0; i < places; i++) {
      var j = i - (places - s.length), p = places - 1 - i;
      out += "<span class=\"pv-bc\"><span class=\"pv-bh pv-p" + p + "\">" + K.esc(tx.places[p]) + "</span><span class=\"pv-box\">" +
        (fill && j >= 0 ? K.show(s.charAt(j), ctx) : "") + "</span></span>";
    }
    return "<span class=\"pv-boxes\" dir=\"ltr\">" + out + "</span>";
  }

  function one(q, i, v, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx), body;
    if (q.task === "number") {
      body = "<p class=\"pv-words\">" + K.show(C.words(q, ctx), ctx) + " <span class=\"pv-eq\">=</span> " + boxes(q, v.places, ctx, fill) + "</p>";
    } else {
      var src = q.task === "blocks" ? C.svgHtml(C.blocks(q.x)) : "<span class=\"pv-x\" dir=\"ltr\">" + K.show(String(q.x), ctx) + "</span>";
      body = "<div class=\"pv-src\">" + src + "</div>" + table(q, v.places, ctx, fill);
    }
    return "<div class=\"pv-q\"><p class=\"pv-ask\"><b>" + K.show(String(i + 1), ctx) + ".</b> " + K.esc(tx[q.task]) + "</p>" + body + "</div>";
  }

  function sheet(v, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx);
    return "<div class=\"c-place_value" + (fill ? " pv-key" : "") + "\">" +
      (fill ? "" : "<p class=\"pv-prompt\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>") +
      (v.problem ? "<p class=\"pv-problem\">" + K.esc(v.problem) + "</p>" : "") +
      "<div class=\"pv-list\">" + (v.qs || []).map(function (q, i) { return one(q, i, v, ctx, fill); }).join("") + "</div></div>";
  }

  C.paper = {
    render: function (v, ctx) { return sheet(v, ctx, false); },
    key: function (v, ctx) { return sheet(v, ctx, true); },
    points: function (v) { return Math.max(1, (v.qs || []).length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
