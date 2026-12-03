"""`python3 slk.py scene-check <outline.json | film.html | storyboard.html> [--frames DIR]`: run a creative film's
hand-made scenes the way the app does, before the parent sees them (contract section 8.11). Python 3.9 stdlib only.

`slk.py storyboard` and `slk.py video` only run the static checks (they never run a scene). This command runs the
page checks too, in a headless Chrome, Edge or Chromium already on the computer (nothing is downloaded; set
SLK_CHROME to its path if it is not found): each scene in its sandboxed frame, exactly as the app makes it
(SLK.creative.srcdoc), asked for the same checks (same t -> same picture, still from t = 1, words whole and large
enough, fast enough), plus two warnings only this command gives: words drawn over other words ("overlap") and words
cut by the frame's edge ("cut_off"). With --frames DIR it also saves each scene at t = 0, 0.5 and 1 (640 x 360 PNG)
so the assistant can look at them. Exit 1 when a scene fails (it would play its plain slide), 2 when no browser.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_creative as CR  # noqa: E402
import slk_film as F  # noqa: E402
import slk_lesson as L  # noqa: E402

# what each code means for the one who writes the scene (and how to fix it)
HELP = {
    "throws": "the scene throws an error",
    "no_scene": "no function scene(t, el, api) ran",
    "not_same": "the same t gave two different pictures: draw only from t (api.rng(seed) for chance)",
    "moves_after_1": "it still moves after t = 1: clamp every term that uses t (api.clamp(t)), no CSS animation",
    "hidden_at_1": "a word is half shown (faded or blurred) at t = 1",
    "small_text": "a word is under 22 px at 1280 x 720",
    "slow": "a frame takes over 150 ms (or the scene never answered)",
    "too_big": "too many elements",
    "overlap": "words drawn over other words",
    "cut_off": "words cut by the frame's edge",
}
# one Chrome process: the sandboxed frames share its process here, so a scene that never answers cannot outlive it
FLAGS = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
         "--disable-extensions", "--mute-audio", "--disable-site-isolation-trials",
         "--disable-features=IsolateSandboxedIframes,SitePerProcess"]


def find_browser() -> Optional[str]:
    env = os.environ.get("SLK_CHROME")
    if env and os.path.isfile(env):
        return env
    for p in ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
              "/Applications/Chromium.app/Contents/MacOS/Chromium",
              "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
              r"C:\Program Files\Google\Chrome\Application\chrome.exe",
              r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
              r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
              r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"]:
        if os.path.isfile(p):
            return p
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "msedge"):
        w = shutil.which(name)
        if w:
            return w
    return None


def load(path: str) -> Dict[str, Any]:
    """{"outline", "lang", "dir", "digits", "palette", "error"} from an outline file (its creative/*.html read in) or
    from a storyboard / film page made by slk.py (the scenes are inline there)."""
    try:
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
    except (OSError, UnicodeDecodeError) as exc:
        return {"error": "cannot read %s: %s" % (path, exc)}
    lesson = None
    if path.lower().endswith((".html", ".htm")):
        m = re.search(r"window\.SLK_FILM_PAGE = (\{.*?\});</script>", text, re.S)
        if not m:
            return {"error": "%s is not a storyboard or film page made by slk.py" % path}
        page = json.loads(m.group(1))
        o, lesson = page.get("outline") or {}, page.get("lesson")
    else:
        p = L.parse(text)
        if not p["ok"] or not isinstance(p["value"], dict):
            return {"error": "%s holds no outline" % path}
        o = CR.resolve(p["value"], os.path.dirname(os.path.abspath(path)))["outline"]
        lid = o.get("lesson")
        lp = F.find_lesson(lid, path) if isinstance(lid, str) else None
        lesson = F.load_lesson(lp)["lesson"] if lp else None
    lang = (lesson or {}).get("lang") or "ar"
    style = o.get("style") if isinstance(o.get("style"), str) else "clean"
    try:
        import slk_filmkit as FK
        pal = (FK.registry()["styles"].get(style) or {}).get("palette") or {}
    except Exception:  # a broken look folder: the default colours
        pal = {}
    return {"outline": o, "lang": lang, "dir": (lesson or {}).get("dir") or ("rtl" if lang in ("ar", "fa", "ur", "he") else "ltr"),
            "digits": (lesson or {}).get("digits") or "western", "palette": pal, "error": None}


def _core() -> str:
    return F._safe_script(F._read("app/core/creative.js"))


def _opts(d: Dict[str, Any], i: int) -> Dict[str, Any]:
    return {"nonce": "n%dscenecheck" % i, "key": "k%dscenecheck" % i, "lang": d["lang"], "dir": d["dir"],
            "digits": d["digits"], "palette": d["palette"]}


def _check_page(scenes: List[Dict[str, Any]], d: Dict[str, Any]) -> str:
    """One page that checks every scene in its own sandboxed frame and writes the answers into <pre id="out">."""
    jobs = [{"id": s["id"], "custom": s["custom"], "opts": _opts(d, i)} for i, s in enumerate(scenes)]
    return """<!doctype html><meta charset="utf-8"><body><pre id="out">pending</pre><script>%s</script><script>
(function () {
  var S = %s, res = {}, left = S.length;
  S.forEach(function (sc) {
    var f = document.createElement("iframe"), done = false;
    f.setAttribute("sandbox", SLK.creative.SANDBOX);
    f.style.cssText = "width:1280px;height:720px;border:0;display:block";
    f.srcdoc = SLK.creative.srcdoc(sc.custom, sc.opts);
    function fin(r) { if (done) return; done = true; res[sc.id] = r; if (--left === 0) document.getElementById("out").textContent = JSON.stringify(res); }
    window.addEventListener("message", function (e) { if (e.source !== f.contentWindow) return; var r = SLK.creative.reply(e.data, sc.opts.key); if (r) fin(r); });
    f.addEventListener("load", function () { f.contentWindow.postMessage({ slk: "scene", n: 1, check: 2 }, "*"); });
    document.body.appendChild(f);
  });
})();
</script>""" % (_core(), F.script_json(jobs))


def _frame_page(scene: Dict[str, Any], d: Dict[str, Any], t: float) -> str:
    bg = re.sub(r"[^#0-9A-Za-z(),. %]", "", str(d["palette"].get("bg") or "#faf6ef"))
    return """<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:%s;overflow:hidden}
iframe{border:0;width:1280px;height:720px;display:block}</style><body><script>%s</script><script>
var f = document.createElement("iframe");
f.setAttribute("sandbox", SLK.creative.SANDBOX);
f.srcdoc = SLK.creative.srcdoc(%s, %s);
f.addEventListener("load", function () { f.contentWindow.postMessage({ slk: "scene", n: 1, seek: %s }, "*"); });
document.body.appendChild(f);
</script>""" % (bg, _core(), F.script_json(scene["custom"]), F.script_json(_opts(d, 0)), json.dumps(t))


def _run(browser: str, args: List[str], timeout: int) -> subprocess.CompletedProcess:
    return subprocess.run([browser] + FLAGS + args, capture_output=True, text=True, timeout=timeout)


def check(path: str, frames: Optional[str] = None, browser: Optional[str] = None) -> Dict[str, Any]:
    """{"ok", "lines", "results": {beat id: reply}, "frames": [png], "error"}"""
    d = load(path)
    if d.get("error"):
        return {"ok": False, "lines": [], "results": {}, "frames": [], "error": d["error"]}
    o = d["outline"]
    scenes, lines, results = [], [], {}
    for b in o.get("beats") or []:
        if not isinstance(b, dict) or b.get("effect") != "custom":
            continue
        cu = b.get("custom") if isinstance(b.get("custom"), dict) else {}
        if not isinstance(cu.get("js"), str):
            lines.append("  %s: no scene yet (creative/%s.html): the beat plays its slide" % (b.get("id"), b.get("id")))
            continue
        r = CR.scan(cu)
        if not r["ok"]:
            p = r["problems"][0]
            results[b["id"]] = {"ok": False, "code": p["code"]}
            lines.append("  - %s: FAILS the static check: %s %s (%s line %d)" % (b["id"], p["code"], p["word"], p["where"], p["line"]))
            continue
        scenes.append({"id": b["id"], "custom": cu})
    if o.get("mode") != "creative":
        lines.append("  the outline has no \"mode\": \"creative\": every custom beat plays its slide")
    if not scenes:
        return {"ok": not results, "lines": lines or ["  no scene to run"], "results": results, "frames": [], "error": None}
    browser = browser or find_browser()
    if not browser:
        return {"ok": False, "lines": lines, "results": results, "frames": [], "error":
                "no Chrome, Edge or Chromium found (set SLK_CHROME to its path); the static checks above still hold"}
    tmp = tempfile.mkdtemp(prefix="slk-scene-")
    shots: List[str] = []
    try:
        page = os.path.join(tmp, "check.html")
        with open(page, "w", encoding="utf-8") as fh:
            fh.write(_check_page(scenes, d))
        prof = os.path.join(tmp, "profile")
        try:
            cp = _run(browser, ["--user-data-dir=" + prof, "--virtual-time-budget=15000", "--dump-dom",
                                "file://" + page.replace(os.sep, "/")], 90)
            m = re.search(r'<pre id="out">(.*?)</pre>', cp.stdout, re.S)
            got = json.loads(m.group(1).replace("&quot;", '"').replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")) \
                if m and m.group(1) != "pending" else {}
        except (subprocess.TimeoutExpired, ValueError):
            got = {}
        for s in scenes:
            r = got.get(s["id"]) or {"ok": False, "code": "slow"}
            results[s["id"]] = r
            if r.get("ok"):
                warn = "; ".join("%s «%s»" % (HELP.get(w["code"], w["code"]), w.get("word", "")) for w in r.get("warn") or [])
                lines.append("  %s: OK (%s ms a frame)%s" % (s["id"], r.get("ms", 0), (" - warning: " + warn) if warn else ""))
            else:
                lines.append("  - %s: FAILS, the beat would play its slide: %s (%s)" % (s["id"], r.get("code"), HELP.get(r.get("code"), "")))
        if frames:
            os.makedirs(frames, exist_ok=True)
            for s in scenes:
                for t in (0, 0.5, 1):
                    fp = os.path.join(tmp, "f.html")
                    with open(fp, "w", encoding="utf-8") as fh:
                        fh.write(_frame_page(s, d, t))
                    png = os.path.join(os.path.abspath(frames), "%s-t%03d.png" % (s["id"], int(t * 100)))
                    try:
                        _run(browser, ["--user-data-dir=" + prof, "--window-size=1280,720", "--force-device-scale-factor=0.5",
                                       "--virtual-time-budget=4000", "--screenshot=" + png, "file://" + fp.replace(os.sep, "/")], 60)
                    except subprocess.TimeoutExpired:
                        continue
                    if os.path.isfile(png):
                        shots.append(png)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    ok = all(r.get("ok") for r in results.values())
    return {"ok": ok, "lines": lines, "results": results, "frames": shots, "error": None}


def _short(p: str) -> str:
    rel = os.path.relpath(p)
    return p if rel.startswith("..") else rel


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("film", help="the outline (its creative/*.html next to it), or a storyboard / film page")
    p.add_argument("--frames", metavar="DIR", default=None, help="also save each scene at t = 0, 0.5, 1 (PNG) in DIR")


def run(args: argparse.Namespace) -> int:
    r = check(args.film, args.frames)
    print("Scene check: %s" % args.film)
    if r["lines"]:
        print("\n".join(r["lines"]))
    if r["error"]:
        sys.stderr.write(r["error"] + "\n")
        return 2 if "no Chrome" in r["error"] else 1
    if r["frames"]:
        print("Frames (t = 0, 0.5, 1; look at them): " + ", ".join(_short(f) for f in r["frames"]))
    print("All scenes pass." if r["ok"] else "Fix the scenes marked -, then run this again.")
    return 0 if r["ok"] else 1


COMMAND = {"name": "scene-check", "help": "run a creative film's scenes in headless Chrome: the page checks, overlap, frames",
           "args": _add_args, "run": run}
