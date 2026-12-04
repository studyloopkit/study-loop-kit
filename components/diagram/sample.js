/* diagram — sample(item, rng) -> variant (contract §4). Pure and deterministic: nothing to draw at random (a diagram
 * is read, never asked); a clean copy of the item, with `problem` when its kind lacks its data (a map without centre
 * or branches, a flow without steps, a picture without media or spots), so both loaders refuse it with a sentence.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.diagram = SLK.components.diagram || {};

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    if (rng && rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    var w = C.view(item);
    if (w.problem) v.problem = w.problem;
    return v;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
