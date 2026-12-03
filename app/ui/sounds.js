/* Study Loop Kit — the app's own sounds (SLK.sounds). Classic script, no files: every sound is made by the browser
 * (Web Audio), so nothing is downloaded and nothing is sent anywhere.
 *   SLK.sounds.on() -> bool          on by default; the parent turns them off in Settings ("off" kept on this device)
 *   SLK.sounds.set(bool)             saves the choice (localStorage slk.ui.sounds; a screen preference, not in backups)
 *   SLK.sounds.play(name)            "tap" · "right" · "part" · "wrong" · "done"; silent when off, when the page has no
 *                                    Web Audio, or before the first touch (browsers allow sound only after one)
 * Calm on purpose: short, soft, never a buzzer. A wrong answer gets a gentle low "not yet", the same as on screen.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var KEY = "slk.ui.sounds";
  var ctx = null, last = 0;

  function store() { try { return root.localStorage || null; } catch (e) { return null; } }
  function on() { var s = store(); try { return !s || s.getItem(KEY) !== "off"; } catch (e) { return true; } }
  function set(v) { var s = store(); try { if (s) { if (v) s.removeItem(KEY); else s.setItem(KEY, "off"); } } catch (e) { /* private mode */ } }

  function audio() {
    if (ctx) return ctx;
    var A = root.AudioContext || root.webkitAudioContext;
    if (!A) return null;
    try { ctx = new A(); } catch (e) { ctx = null; }
    return ctx;
  }

  // one soft note: frequency (Hz), start offset and length (s), peak volume, wave
  function note(ac, f, at, len, vol, wave) {
    var t0 = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = wave || "sine";
    o.frequency.setValueAtTime(f, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t0);
    o.stop(t0 + len + 0.02);
  }

  var SOUNDS = {
    tap: function (ac) { note(ac, 880, 0, 0.05, 0.035, "sine"); },
    right: function (ac) { note(ac, 784, 0, 0.18, 0.12, "triangle"); note(ac, 1175, 0.11, 0.32, 0.12, "triangle"); },
    part: function (ac) { note(ac, 659, 0, 0.16, 0.09, "triangle"); note(ac, 784, 0.1, 0.22, 0.09, "triangle"); },
    wrong: function (ac) { note(ac, 392, 0, 0.2, 0.07, "sine"); note(ac, 330, 0.13, 0.3, 0.07, "sine"); },
    done: function (ac) {
      [523, 659, 784, 1047].forEach(function (f, i) { note(ac, f, i * 0.12, i === 3 ? 0.55 : 0.2, 0.1, "triangle"); });
    }
  };

  function play(name) {
    if (!on() || !SOUNDS[name]) return false;
    var ac = audio();
    if (!ac) return false;
    var nowMs = Date.now();
    if (name === "tap" && nowMs - last < 60) return false; // a double event is one tap
    last = nowMs;
    try {
      if (ac.state === "suspended" && typeof ac.resume === "function") ac.resume();
      SOUNDS[name](ac);
      return true;
    } catch (e) { return false; }
  }

  SLK.sounds = { on: on, set: set, play: play, names: Object.keys(SOUNDS) };
})(typeof globalThis !== "undefined" ? globalThis : this);
