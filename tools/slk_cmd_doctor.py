"""slk.py doctor - is Study Loop ready on this computer? (contract section 10). Python 3.9, standard library only.

    python3 slk.py doctor            one line per check, then "ALL OK" or each problem with a one-line `fix`
    python3 slk.py doctor --json     the same as JSON: {"ok": bool, "problems": n, "checks": [...]}
    python3 slk.py doctor --home DIR use DIR in place of the home folder (tests, the agent eval)

SETUP.md ends with "DONE WHEN `python3 slk.py doctor` says ALL OK". Checks:

    computer  the parent's own computer, not a cloud or remote one (a note: `slk.py setup` stops there)
    python    Python 3.9 or newer (needed)
    kit       the kit's own files: slk.py, SETUP.md, AGENTS.md, CLAUDE.md, app/, components/, skills/, fonts (needed)
    writable  the kit folder and subjects/ can be written (needed: lessons, films and PDFs go there)
    skills    every skill of this kit is installed where each assistant reads it (~/.claude/skills,
              ~/.agents/skills, ~/.gemini/config/skills) and points to THIS kit; a copy is current; no duplicate in
              ~/.cursor/skills; no second kit in ~/StudyLoop (needed)
    app       the app answers: a server started for a moment on 127.0.0.1 (any free port) serves /app/ and
              /app/api.json (needed)
    chromium  a Chrome / Edge / Chromium / Brave for real PDF files and film frames, tried on a tiny page
              (optional: without it, or when it cannot print, the printables are pages that print)
    node      Node.js for the app's own item checks in `slk.py check` (optional)
    pdf       how book PDFs become pictures for `slk.py digest` and `make --pages` (a note, never a problem):
              macOS PDFKit (built in), PyMuPDF or pdftoppm when present, else scanned pages only (their own JPEG)
    voice     a Gemini key in KIT/.env (the shell's environment does not count): films get a recorded voice (optional: else the device
              voice). Only whether it is set is said, never the key; without one, the note points at the app's Voice
              page (the parent pastes the key there, the kit's server writes KIT/.env: tools/slk_voicekey.py).

Status of a check: "ok", "problem" (blocks ALL OK; has a `fix`) or "note" (optional, never blocks). Exit 0 when
there is no problem, 1 otherwise. Nothing is installed or changed (the writable check makes and removes one empty
file).
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import threading
import urllib.request
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

KIT_FILES = ("slk.py", "SETUP.md", "AGENTS.md", "CLAUDE.md", os.path.join("app", "index.html"),
             os.path.join("app", "components.js"), os.path.join("skills", "study-loop", "SKILL.md"))


def _check(cid: str, status: str, what: str, note: str, fix: Optional[str] = None) -> Dict[str, Any]:
    out: Dict[str, Any] = {"id": cid, "status": status, "what": what, "note": note}
    if fix:
        out["fix"] = fix
    return out


def check_python() -> Dict[str, Any]:
    v = sys.version_info
    if v >= (3, 9):
        return _check("python", "ok", "Python", "%d.%d.%d" % (v[0], v[1], v[2]))
    return _check("python", "problem", "Python", "%d.%d is too old" % (v[0], v[1]),
                  "install Python 3.9 or newer (SETUP.md step 2), then run doctor with it")


def check_kit(root: str = ROOT) -> Dict[str, Any]:
    missing = [f for f in KIT_FILES if not os.path.isfile(os.path.join(root, f))]
    comp = os.path.join(root, "components")
    if not os.path.isdir(comp) or not any(os.path.isfile(os.path.join(comp, d, "component.json"))
                                          for d in os.listdir(comp)):
        missing.append("components/*/component.json")
    fonts = os.path.join(root, "assets", "fonts")
    try:
        nfonts = len([f for f in os.listdir(fonts) if f.endswith((".woff2", ".ttf"))])
    except OSError:
        nfonts = 0
    if nfonts < 10:
        missing.append("assets/fonts (%d font files)" % nfonts)
    if missing:
        return _check("kit", "problem", "Kit files", "missing: " + ", ".join(missing),
                      "the download is incomplete: get the kit again (SETUP.md step 1, or step 6 to update)")
    return _check("kit", "ok", "Kit files", root)


def check_writable(root: str = ROOT) -> Dict[str, Any]:
    subjects = os.path.join(root, "subjects")
    try:
        os.makedirs(subjects, exist_ok=True)
        fd, path = tempfile.mkstemp(prefix=".doctor-", dir=subjects)
        os.close(fd)
        os.unlink(path)
    except OSError as exc:
        return _check("writable", "problem", "Kit folder", "cannot write in %s (%s)" % (subjects, exc.strerror or exc),
                      "the kit folder must be the parent's own folder (e.g. ~/StudyLoop); if your tool refused the "
                      "write, say so to the parent in one sentence and stop")
    return _check("writable", "ok", "Kit folder", "subjects/ can be written")


def check_skills(home: str, root: str = ROOT) -> List[Dict[str, Any]]:
    import slk_cmd_install as I
    src_root = os.path.join(root, "skills")
    names = I.skills(src_root)
    out: List[Dict[str, Any]] = []
    missing: List[str] = []
    foreign: List[str] = []
    other_kit: List[str] = []
    stale: List[str] = []
    for key, sub, _proj, who, default, _links in I.TARGETS:
        if not default:
            continue
        folder = os.path.join(home, sub)
        for name in names:
            src = os.path.join(src_root, name)
            dst = os.path.join(folder, name)
            state = I.ownership(dst, src, name)
            if state == "absent":
                missing.append(dst)
            elif state == "stale-link":
                stale.append(dst)
            elif state == "copy":
                mark = I._marker(dst) or {}
                same_kit = mark.get("source") and os.path.normcase(os.path.abspath(str(mark["source"]))) == \
                    os.path.normcase(os.path.abspath(src))
                if not same_kit:
                    other_kit.append(dst)
                elif _read(os.path.join(dst, "SKILL.md")) != _read(os.path.join(src, "SKILL.md")):
                    stale.append(dst)
            elif state == "foreign":
                # a link or copy of ANOTHER Study Loop kit, or someone else's folder with the same name
                tgt = I._link_target(dst) if os.path.islink(dst) else None
                if (tgt and os.path.basename(os.path.dirname(tgt)) == "skills") or _is_study_loop(dst):
                    other_kit.append(dst)
                else:
                    foreign.append(dst)
    fix_install = "python3 %s install" % os.path.join(root, "slk.py")
    if other_kit:
        out.append(_check("skills", "problem", "Skills", "point to another copy of the kit: " + _short(other_kit, home),
                          "two kits: keep ONE (SETUP.md step 1, never a second copy); from the kit you keep, run "
                          "python3 slk.py install --uninstall in the other one, then python3 slk.py install"))
    if foreign:
        out.append(_check("skills", "problem", "Skills", "a folder that is not from this kit has the same name: "
                          + _short(foreign, home),
                          "leave it; tell the parent its name in one sentence (another tool's skill) and use "
                          "AGENTS.md from the kit folder"))
    if missing or stale:
        out.append(_check("skills", "problem", "Skills", "not installed or out of date: " + _short(missing + stale, home),
                          fix_install))
    cursor = os.path.join(home, ".cursor", "skills")
    dup = [os.path.join(cursor, n) for n in names
           if I.ownership(os.path.join(cursor, n), os.path.join(src_root, n), n) in ("link", "stale-link", "copy")]
    if dup:
        out.append(_check("skills", "problem", "Skills", "listed twice by Cursor: " + _short(dup, home),
                          "python3 slk.py install --uninstall --only cursor"))
    second = os.path.join(home, "StudyLoop")
    if os.path.isfile(os.path.join(second, "slk.py")) and not _same_dir(second, root):
        out.append(_check("skills", "problem", "Kit copies", "a second kit in %s (this one is %s)" % (second, root),
                          "keep ONE kit: work in ~/StudyLoop and remove this copy after moving subjects/ there"))
    if not out:
        out.append(_check("skills", "ok", "Skills", "%d skills for Claude Code, Codex/Cursor and Antigravity" % len(names)))
    return out


def _read(path: str) -> Optional[bytes]:
    try:
        with open(path, "rb") as fh:
            return fh.read()
    except OSError:
        return None


def _is_study_loop(path: str) -> bool:
    text = _read(os.path.join(path, "SKILL.md")) or b""
    return b"Study Loop" in text[:2000]


def _same_dir(a: str, b: str) -> bool:
    try:
        return os.path.samefile(a, b)
    except OSError:
        return False


def _short(paths: List[str], home: str) -> str:
    shown = [("~" + p[len(home):]) if p.startswith(home + os.sep) else p for p in paths[:3]]
    more = len(paths) - len(shown)
    return ", ".join(shown) + (" and %d more" % more if more > 0 else "")


def check_app(root: str = ROOT) -> Dict[str, Any]:
    """Start the real server for a moment on a free port, fetch the app page and the API hello."""
    import slk_cmd_serve as S
    fix = ("SETUP.md step 5: if your tool cannot keep a server running, open app/index.html in the browser and "
           "say: press \"I received a lesson\"")
    try:
        with tempfile.TemporaryDirectory(prefix="slk-doctor-") as tmp:
            srv = S.make_server(tmp, 0)
            t = threading.Thread(target=srv.serve_forever, daemon=True)
            t.start()
            try:
                port = srv.server_address[1]
                base = "http://127.0.0.1:%d" % port
                with urllib.request.urlopen(base + "/app/api.json", timeout=10) as r:
                    hello = json.loads(r.read().decode("utf-8"))
                with urllib.request.urlopen(base + "/app/", timeout=10) as r:
                    page = r.read(4096)
            finally:
                srv.shutdown()
                srv.server_close()
    except Exception as exc:  # any failure here is the answer
        return _check("app", "problem", "App", "the app server could not start or answer (%s)" % exc, fix)
    if not (isinstance(hello, dict) and hello.get("ok")) or b"<" not in page:
        return _check("app", "problem", "App", "the app server answered, but not with the app", fix)
    return _check("app", "ok", "App", "serves on 127.0.0.1 (python3 slk.py serve subjects/<subject>)")


def check_computer() -> Dict[str, Any]:
    import slk_cmd_setup as SU
    signs = SU.remote_signs()
    if signs:
        return _check("computer", "note", "Computer", "looks like a cloud or remote computer (%s): the parent's browser "
                      "cannot reach the app here" % "; ".join(signs),
                      "if the parent is not at this computer: say in one sentence to send the same message in the "
                      "assistant's app on their own computer, and stop")
    return _check("computer", "ok", "Computer", "the parent's own computer")


def probe_chromium(browser: str, root: str = ROOT) -> Dict[str, Any]:
    """Print a tiny page to PDF for real: finding the program is not enough (a sandbox, a broken install). The page is
    inside the kit folder, where the lesson pages live (a sandbox may let the browser read only there)."""
    import slk_chromium as C
    base = os.path.join(root, "subjects")
    try:
        os.makedirs(base, exist_ok=True)
    except OSError:
        base = None
    with tempfile.TemporaryDirectory(prefix=".slk-doctor-pdf-", dir=base) as tmp:
        page = os.path.join(tmp, "probe.html")
        with open(page, "w", encoding="utf-8") as fh:
            fh.write("<!doctype html><meta charset=utf-8><p>Study Loop</p>")
        return C.pdf(page, os.path.join(tmp, "probe.pdf"), browser=browser, budget_ms=2000)


def check_chromium(probe: bool = True, root: str = ROOT) -> Dict[str, Any]:
    found = None
    try:
        import slk_chromium  # the finder `make` uses ($SLK_CHROME first)
        found = slk_chromium.find()
    except Exception:
        try:
            import common
            found = common.find_chrome()
        except Exception:
            found = None
    if found and probe:
        r = probe_chromium(found, root)
        if not r["ok"]:
            return _check("chromium", "note", "Chromium", "%s is there but could not print a test page (%s): the "
                          "summary and test sheets will be pages that print; nothing to install" % (found, r["note"]))
    if found:
        return _check("chromium", "ok", "Chromium", "%s: real PDF files and film frames%s" % (
            found, "" if probe else " (not tried)"))
    return _check("chromium", "note", "Chromium", "no Chrome, Edge, Chromium or Brave: the summary and test sheets "
                  "are pages that print (Print, then Save as PDF); nothing to install")


def check_node() -> Dict[str, Any]:
    try:
        import common
        found = common.find_node()
    except Exception:
        found = None
    if found:
        return _check("node", "ok", "Node.js", found)
    return _check("node", "note", "Node.js", "not found: `slk.py check` skips the app's own item checks (the app "
                  "still checks each lesson when it opens it)")


def check_voice(root: str = ROOT) -> Dict[str, Any]:
    # the same reader as the film (slk_cmd_film.has_key): any GEMINI_API_KEY / GEMINI_API_KEY_<n> line of KIT/.env,
    # `export KEY=…` too; the shell's environment does not count (a key set for another project is never spent)
    import slk_voicekey as VK
    if VK.has_key(root):
        return _check("voice", "ok", "Voice", "a Gemini key is in KIT/.env: films get a recorded voice")
    return _check("voice", "note", "Voice", "no voice key yet: films and questions use the device's voice. The parent "
                  "adds a free Google AI Studio key on the app's Voice page (Settings, then Voice): tell them once how (`slk.py "
                  "card voice-key`), never wait for it, never ask again")


def check_pdf() -> Dict[str, Any]:
    try:
        import slk_pdf
        name, note = slk_pdf.pdf_backend()
    except Exception as exc:  # the PDF reader never blocks the setup
        name, note = "none", "the PDF reader could not load (%s)" % exc
    return _check("pdf", "ok" if name in ("pdfkit", "fitz", "pdftoppm") else "note", "PDF books", note)


def run_checks(home: str, root: str = ROOT, app: bool = True) -> Dict[str, Any]:
    checks = [check_computer(), check_python(), check_kit(root), check_writable(root)]
    checks += check_skills(home, root)
    if app:
        checks.append(check_app(root))
    checks += [check_chromium(probe=app, root=root), check_node(), check_pdf(), check_voice(root)]
    problems = sum(1 for c in checks if c["status"] == "problem")
    return {"ok": problems == 0, "problems": problems, "kit": root, "home": home, "checks": checks}


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--json", action="store_true", help="print the result as JSON")
    p.add_argument("--home", metavar="DIR", help="use DIR in place of the home folder")
    p.add_argument("--no-app", action="store_true", help=argparse.SUPPRESS)  # tests: no server start, no browser print
    p.add_argument("--kit", metavar="DIR", help=argparse.SUPPRESS)  # the eval's grader: check another kit folder


def run(args: argparse.Namespace) -> int:
    home = os.path.abspath(os.path.expanduser(args.home)) if args.home else os.path.expanduser("~")
    root = os.path.abspath(os.path.expanduser(args.kit)) if getattr(args, "kit", None) else ROOT
    res = run_checks(home, root, app=not args.no_app)
    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if res["ok"] else 1
    print("Study Loop doctor - kit: %s" % root)
    for c in res["checks"]:
        tag = {"ok": "OK", "problem": "PROBLEM", "note": "note"}[c["status"]]
        print("  [%-7s] %-10s %s" % (tag, c["what"], c["note"]))
        if c.get("fix"):
            print("            fix: %s" % c["fix"])
    print("")
    if res["ok"]:
        print("ALL OK")
    else:
        print("NOT OK: %d problem(s). Do each `fix` line, then run `python3 slk.py doctor` again." % res["problems"])
    return 0 if res["ok"] else 1


COMMAND = {"name": "doctor",
           "help": "is Study Loop ready here? Python, kit files, skills where each assistant reads them, the app, "
                   "Chromium for PDFs, voice key: ALL OK or each problem with its fix",
           "args": _add_args, "run": run}
