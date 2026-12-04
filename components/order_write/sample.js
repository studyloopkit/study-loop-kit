/* order_write — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant is the item with "order": the events in the order the child sees them (never already the right order).
 * problem: fewer than 2 different events, or an event written twice (two equal cards cannot be ordered).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.order_write = SLK.components.order_write || {};

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var ev = C.events(item), all = Array.isArray(item.events) ? item.events.filter(function (s) { return typeof s === "string" && s.trim(); }) : [];
    if (ev.length < 2) v.problem = "give at least 2 different events, in the right order";
    else if (ev.length < all.length) v.problem = "each event once: two equal events cannot be put in order";
    v.order = ev.length ? C.mix(ev, rng) : [];
    if (rng && rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
