/* source_doc — summary.render(item, ctx): the REVISION view of a document is its text (a short source the child
 * revises from), in a compact box with its title and credit; null when it has no text (a picture alone: the summary
 * shows book pictures itself) or when the text has a gap (a question, not a fact). The questions are not shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.source_doc = SLK.components.source_doc || {};

  C.summary = {
    render: function (item, ctx) {
      if (typeof item.text !== "string" || !item.text.trim() || ctx.gap(item.text)) return null;
      return { html: C.doc({ text: item.text, credit: item.credit }, ctx, { cls: "smsd-doc" }), caption: item.title || undefined,
        size: "m", speech: [item.text] };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
