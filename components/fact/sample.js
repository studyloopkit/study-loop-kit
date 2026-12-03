/* fact — sample(item, rng) -> variant (contract §4). Pure and deterministic.
 * A fact card has nothing to draw: the variant is a clean copy of the item (front, back, optional example),
 * named "<item id>#<seed>". Freshness comes from the other formats of the same skill, not from the card.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.fact = SLK.components.fact || {};

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    if (rng && rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
