/* trace_write — play.mount(el, variant, ctx, report) (contract §4). The model lines (textContent, the lesson's
 * digits), the notebook instruction, the checklist the child ticks, then the adult judges: one report {correct,
 * score 1|0, max 1, response "produced", by "parent_tap", support "unknown" (the model was in sight), detail: {ticked}}.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.trace_write = SLK.components.trace_write || {};

  C.play = {
    mount: function (el, v, ctx, report) {
      v = C.view(v);
      if (v.problem) throw new Error("trace_write " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx), done = false;
      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      var box = node("div", "c-trace_write tw-play");
      box.setAttribute("dir", ctx.dir);
      box.appendChild(node("p", "tw-q", v.prompt || tx.prompt));
      if (v.title) box.appendChild(node("p", "tw-title", v.title));
      v.lines.forEach(function (l) { var p = node("p", "tw-model", l); p.setAttribute("dir", "auto"); box.appendChild(p); });
      box.appendChild(node("p", "tw-how", tx.notebook));
      var list = node("ul", "tw-checks"), boxes = [];
      C.checks(v, ctx).forEach(function (c) {
        var li = node("li"), lab = node("label"), inp = node("input");
        inp.type = "checkbox";
        boxes.push(inp);
        lab.appendChild(inp);
        lab.appendChild(node("span", "", c));
        li.appendChild(lab);
        list.appendChild(li);
      });
      box.appendChild(list);
      var j = node("div", "tw-judge"), row = node("div", "tw-row2");
      j.appendChild(node("p", "tw-how", tx.ask));
      var yes = node("button", "tw-btn", tx.right), no = node("button", "tw-btn", tx.notyet);
      yes.type = no.type = "button";
      row.appendChild(yes);
      row.appendChild(no);
      j.appendChild(row);
      box.appendChild(j);
      function pick(ok) {
        if (done) return;
        done = true;
        yes.disabled = no.disabled = true;
        report({ correct: ok, score: ok ? 1 : 0, max: 1, response: "produced", by: "parent_tap", support: "unknown",
          detail: { ticked: boxes.filter(function (b) { return b.checked; }).length } });
      }
      yes.addEventListener("click", function () { pick(true); });
      no.addEventListener("click", function () { pick(false); });
      el.appendChild(box);
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
