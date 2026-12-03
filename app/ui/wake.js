/* Study Loop Kit — keep the screen awake while a sheet is on screen (copybook mode, the paper view) and during a play
 * session (plan §6, §15.3 "screen kept awake while a sheet is displayed"). Screen Wake Lock API only; where it is
 * missing or refused (an old browser, battery saver, file://) nothing happens and nothing is said.
 *
 * SLK.wake.make(nav, doc) -> {want(on), held(), wanted()}   nav/doc default to the page's; tests pass stubs
 *   want(true)  asks for a lock once (again when the page becomes visible: the browser drops it when hidden)
 *   want(false) releases it
 * SLK.wake.want(on)   the page's own instance (app/ui/screens.js calls it on every view change: paper and play on);
 *   inside the Android app it asks SLK.native.keepAwake (a window flag) instead
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  function make(nav, doc) {
    var lock = null, wanted = false, asking = false;
    function supported() { return !!(nav && nav.wakeLock && typeof nav.wakeLock.request === "function"); }
    function visible() { return !doc || doc.visibilityState === undefined || doc.visibilityState === "visible"; }
    function acquire() {
      if (!wanted || lock || asking || !supported() || !visible()) return;
      asking = true;
      var p;
      try { p = nav.wakeLock.request("screen"); } catch (e) { asking = false; return; }
      Promise.resolve(p).then(function (l) {
        asking = false;
        if (!l) return;
        if (!wanted) { try { l.release(); } catch (e) { /* ignore */ } return; }
        lock = l;
        if (typeof l.addEventListener === "function") {
          l.addEventListener("release", function () { if (lock === l) lock = null; });
        }
      }, function () { asking = false; /* refused (battery saver, not visible): nothing to say */ });
    }
    function release() {
      var l = lock;
      lock = null;
      if (l && typeof l.release === "function") {
        try { var p = l.release(); if (p && typeof p.then === "function") p.then(null, function () {}); } catch (e) { /* ignore */ }
      }
    }
    if (doc && typeof doc.addEventListener === "function") {
      doc.addEventListener("visibilitychange", function () {
        if (visible()) acquire();
        else lock = null; // the browser released it; asked again when the page is back
      });
    }
    return {
      want: function (on) { wanted = !!on; if (wanted) acquire(); else release(); },
      held: function () { return !!lock; },
      wanted: function () { return wanted; },
      supported: supported
    };
  }

  var own = null, nativeOn = false;
  SLK.wake = {
    make: make,
    want: function (on) {
      // inside the Android app the window keeps the screen on (SLK.native.keepAwake: a window flag)
      if (SLK.native && typeof SLK.native.isNative === "function" && SLK.native.isNative()) {
        if (nativeOn !== !!on) { nativeOn = !!on; SLK.native.keepAwake(nativeOn).then(null, function () {}); }
        return;
      }
      if (!own) {
        if (!root.navigator || !root.document) return;
        own = make(root.navigator, root.document);
      }
      own.want(on);
    },
    held: function () { return !!own && own.held(); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
