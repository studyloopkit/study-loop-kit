/* classify — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant has the item's shape, with "groups" cut to the drawn members, plus "order": the drawn cards in the
 * order the child sees them. Every group gets one card first (while `show` allows), then the rest is drawn from
 * all remaining members. A member written in two groups is one card that is right in both.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.classify = SLK.components.classify || {};

  function names(item) {
    return item && item.groups && typeof item.groups === "object" ? Object.keys(item.groups) : [];
  }

  C.sample = function (item, rng) {
    var groupNames = names(item);
    var show = typeof item.show === "number" && item.show >= 1 ? Math.floor(item.show) : 6;
    var seen = Object.create(null), pools = [];
    groupNames.forEach(function (g, gi) {
      var list = Array.isArray(item.groups[g]) ? item.groups[g] : [];
      pools.push([]);
      list.forEach(function (m) {
        if (typeof m !== "string" || m === "") return;
        if (!seen[m]) { seen[m] = []; pools[gi].push(m); }
        if (seen[m].indexOf(g) < 0) seen[m].push(g);
      });
    });
    var total = pools.reduce(function (n, p) { return n + p.length; }, 0);
    var want = Math.min(show, total);
    var picked = Object.create(null), order = [];

    // pass 1: one card per group, groups in a random order, while slots remain
    rng.shuffle(groupNames.map(function (_, i) { return i; })).forEach(function (gi) {
      if (order.length >= want || !pools[gi].length) return;
      var m = rng.pick(pools[gi]);
      picked[m] = true;
      order.push(m);
    });
    // pass 2: the rest from every member not drawn yet
    var rest = [];
    pools.forEach(function (p) { p.forEach(function (m) { if (!picked[m]) rest.push(m); }); });
    rng.sample(rest, want - order.length).forEach(function (m) { picked[m] = true; order.push(m); });
    order = rng.shuffle(order);

    var v = {};
    Object.keys(item).forEach(function (k) { if (k !== "groups") v[k] = item[k]; });
    v.groups = {};
    groupNames.forEach(function (g, gi) {
      v.groups[g] = pools[gi].filter(function (m) { return picked[m]; });
      // a shared member is listed under each group that holds it
      Object.keys(picked).forEach(function (m) {
        if (seen[m].indexOf(g) >= 0 && v.groups[g].indexOf(m) < 0) v.groups[g].push(m);
      });
    });
    v.order = order;
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  // Helpers shared by paper.js and play.js (same folder): the cards in play order, and the groups of a card.
  C.cards = function (v) {
    if (Array.isArray(v.order)) return v.order.slice();
    var out = [];
    names(v).forEach(function (g) {
      (v.groups[g] || []).forEach(function (m) { if (out.indexOf(m) < 0) out.push(m); });
    });
    // no sample was made (the item itself): mix the cards so the groups are not given away, deterministically
    return SLK.rng(String(v.id || "classify")).shuffle(out);
  };

  C.groupsOf = function (v, card) {
    return names(v).filter(function (g) { return (v.groups[g] || []).indexOf(card) >= 0; });
  };

  C.groupNames = names;
})(typeof globalThis !== "undefined" ? globalThis : this);
