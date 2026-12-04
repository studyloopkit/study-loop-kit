"""A Chromium browser already on the computer (Chrome, Edge, Chromium, Brave), used headless for two things only:
a page printed to PDF (`--print-to-pdf`) and a page photographed to PNG or JPEG (`--screenshot`). Nothing is installed and
nothing is downloaded; no browser -> callers fall back to the HTML page that prints. Python 3.9 stdlib only.

    find() -> path | None          $SLK_CHROME first, then the usual places on macOS, Windows and Linux, then PATH
    pdf(page, out) -> {"ok", "note"}          page: a local .html file; out: the .pdf to write (A4, as the page's CSS)
    shot(page, out, w, h, query="") -> {"ok", "note"}   one PNG (a JPEG when out ends in .jpg) of the page at w x h CSS px
    dom(page, query="") -> {"ok", "note", "html", "failed"}   the page's DOM once its scripts ran (--dump-dom);
                                   failed: the browser itself did not run (exit code, time-out), not the page

The browser runs with a throw-away profile folder (removed after), no first-run screens, no keychain wait, none of its
own background traffic and no name lookups (only the page's own files and 127.0.0.1), and a time budget so a page
that never settles cannot hang the command (the whole process group is stopped).
"""
from __future__ import annotations

import os
import shutil
import signal
import subprocess
import sys
import tempfile
from typing import Any, Dict, List, Optional
from urllib.request import pathname2url

MAC = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
       "/Applications/Chromium.app/Contents/MacOS/Chromium",
       "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
       "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
       "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary"]
WIN_REL = [r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe",
           r"Chromium\Application\chrome.exe", r"BraveSoftware\Brave-Browser\Application\brave.exe"]
NAMES = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge",
         "microsoft-edge-stable", "brave-browser", "chrome", "msedge"]
TIMEOUT = 90


def find() -> Optional[str]:
    """The path of a Chromium-family browser, or None."""
    env = os.environ.get("SLK_CHROME")
    if env:
        return env if os.path.isfile(env) else None
    cands: List[str] = []
    if sys.platform == "darwin":
        home = os.path.expanduser("~")
        cands += MAC + [os.path.join(home, p.lstrip("/")) for p in MAC]
    elif os.name == "nt":
        for var in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
            base = os.environ.get(var)
            if base:
                cands += [os.path.join(base, r) for r in WIN_REL]
    for c in cands:
        if os.path.isfile(c):
            return c
    for n in NAMES:
        p = shutil.which(n)
        if p:
            return p
    return None


def file_url(path: str, query: str = "") -> str:
    url = "file://" + pathname2url(os.path.abspath(path)) if os.name != "nt" else "file:" + pathname2url(os.path.abspath(path))
    return url + (("?" + query) if query else "")


# every run: a throw-away profile, no first-run screens, no keychain prompt or wait (macOS: a changed HOME made each
# start wait about 10 s on the keychain), and none of the browser's own network traffic (updates, hints, safe
# browsing, metrics): the pages are local files with their fonts and pictures inside or next to them
FLAGS = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
         "--disable-sync", "--hide-scrollbars", "--mute-audio", "--use-mock-keychain", "--password-store=basic",
         "--disable-background-networking", "--disable-component-update", "--disable-domain-reliability",
         "--no-pings", "--metrics-recording-only", "--disable-features=OptimizationHints,Translate",
         "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "--allow-file-access-from-files"]


def _call(cmd: List[str], timeout: int = TIMEOUT) -> Dict[str, Any]:
    """Run the browser in its own process group: on a time-out the whole group (its helper processes too) is killed,
    so nothing keeps the pipes open. -> {"rc", "out": bytes, "err": bytes, "timeout": bool}"""
    kw: Dict[str, Any] = {"stdout": subprocess.PIPE, "stderr": subprocess.PIPE, "stdin": subprocess.DEVNULL}
    if os.name == "nt":
        kw["creationflags"] = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
    else:
        kw["start_new_session"] = True
    p = subprocess.Popen(cmd, **kw)  # noqa: S603 - the browser on a local page
    try:
        out, err = p.communicate(timeout=timeout)
        return {"rc": p.returncode, "out": out, "err": err, "timeout": False}
    except subprocess.TimeoutExpired:
        try:
            if os.name == "nt":
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(p.pid)], capture_output=True)
            else:
                os.killpg(p.pid, signal.SIGKILL)
        except (OSError, subprocess.SubprocessError):
            p.kill()
        try:
            p.communicate(timeout=5)
        except (subprocess.TimeoutExpired, OSError, ValueError):
            pass
        return {"rc": None, "out": b"", "err": b"", "timeout": True}


def why(res: Dict[str, Any]) -> str:
    """The browser's own words: its exit code and the last line of what it printed on stderr."""
    tail = (res.get("err") or b"").decode("utf-8", "replace").strip().splitlines()[-1:]
    return "exit code %s%s" % (res.get("rc"), (": " + tail[0][:200]) if tail else "")


def _run(browser: str, args: List[str], out: str) -> Dict[str, Any]:
    prof = tempfile.mkdtemp(prefix="slk-chrome-")
    cmd = [browser] + FLAGS + ["--user-data-dir=" + prof] + args
    try:
        if os.path.exists(out):
            os.remove(out)
        res = _call(cmd)
        if res["timeout"]:
            return {"ok": False, "note": "the browser did not finish in %d s" % TIMEOUT}
        if os.path.isfile(out) and os.path.getsize(out) > 0:
            return {"ok": True, "note": ""}
        return {"ok": False, "note": "the browser wrote nothing (%s)" % why(res)}
    except OSError as exc:
        return {"ok": False, "note": "the browser could not start (%s)" % exc}
    finally:
        shutil.rmtree(prof, ignore_errors=True)


def pdf(page: str, out: str, browser: Optional[str] = None, budget_ms: int = 15000, query: str = "") -> Dict[str, Any]:
    """Print a local page to PDF (the page's own @page size; no header or footer)."""
    b = browser or find()
    if not b:
        return {"ok": False, "note": "no Chromium browser (Chrome, Edge, Chromium, Brave) on this computer"}
    os.makedirs(os.path.dirname(os.path.abspath(out)) or ".", exist_ok=True)
    return _run(b, ["--virtual-time-budget=%d" % budget_ms, "--no-pdf-header-footer", "--print-to-pdf-no-header",
                    "--print-to-pdf=" + os.path.abspath(out), file_url(page, query)], out)


def shot(page: str, out: str, w: int, h: int, query: str = "", browser: Optional[str] = None,
         budget_ms: int = 8000) -> Dict[str, Any]:
    """One PNG of a local page at w x h CSS pixels (a JPEG when out ends in .jpg / .jpeg: the browser picks the
    format by the name)."""
    b = browser or find()
    if not b:
        return {"ok": False, "note": "no Chromium browser (Chrome, Edge, Chromium, Brave) on this computer"}
    os.makedirs(os.path.dirname(os.path.abspath(out)) or ".", exist_ok=True)
    return _run(b, ["--virtual-time-budget=%d" % budget_ms, "--window-size=%d,%d" % (w, h),
                    "--screenshot=" + os.path.abspath(out), file_url(page, query)], out)


def dom(page: str, query: str = "", browser: Optional[str] = None, budget_ms: int = 8000) -> Dict[str, Any]:
    """The page's DOM after its scripts ran (and the time budget passed)."""
    b = browser or find()
    if not b:
        return {"ok": False, "note": "no Chromium browser (Chrome, Edge, Chromium, Brave) on this computer", "html": ""}
    prof = tempfile.mkdtemp(prefix="slk-chrome-")
    cmd = [b] + FLAGS + ["--user-data-dir=" + prof, "--window-size=1680,1200", "--virtual-time-budget=%d" % budget_ms,
                         "--dump-dom", file_url(page, query)]
    try:
        res = _call(cmd)
        if res["timeout"]:
            return {"ok": False, "note": "the browser did not finish in %d s" % TIMEOUT, "html": "", "failed": True}
        html = res["out"].decode("utf-8", "replace")
        if html.strip():
            return {"ok": True, "note": "", "html": html, "failed": False}
        # nothing printed: the browser itself failed (it exits 0 with the DOM even when the page's script fails)
        return {"ok": False, "note": "the browser printed nothing (%s)" % why(res), "html": "",
                "failed": res["rc"] != 0}
    except OSError as exc:
        return {"ok": False, "note": "the browser could not start (%s)" % exc, "html": "", "failed": True}
    finally:
        shutil.rmtree(prof, ignore_errors=True)
