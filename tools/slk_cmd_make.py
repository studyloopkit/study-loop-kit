"""slk.py make - the whole pack of one unit, after the assistant wrote the lesson and the film script (contract
section 8.13). Python 3.9 stdlib only. The assistant writes the content; this command does the mechanical rest.

    python3 slk.py make <subjects/<subject>/<unit>> [--photos FILE|DIR ...] [--pages SOURCE:PAGES ...] [--no-voice]
                        [--no-pdf] [--no-frames] [--no-serve] [--no-open] [--port N] [--json]

--pages takes the book's pages from the library (`slk.py digest`, section 8.14): history-book:21-24 makes those pages'
pictures in sources/ as history-book-p021.jpg … (a scanned page is its own JPEG; another page is drawn by PDFKit,
PyMuPDF or pdftoppm). Without --pages or photos, a unit listed in library/plan.json gets the plan's pages. The
diagnostic test (check.pdf) asks the subject's exam formats first (the plan's exam_formats).

--photos copies the parent's book photos into <unit>/sources/ (jpg, png, webp, gif; .heic turned into .jpg with
`sips` on macOS) and prints each one's name and size. Without lesson.json yet, that is all (stage "sources"): write
lesson.json and film-script.json in the unit folder, then run make again. With lesson.json, in this order (a lesson
problem stops at once; a film problem never costs the rest: the printables, the index and the app are still made and
the last line names the film step to fix; a browser that cannot print gives the .html pages that print):

    1 check       the lesson, as `slk.py check`
    2 sizes       each book picture's size in px written into its "media" (the crop box needs the proportions)
    3 film        film-script.json -> film.json + film.html (`slk.py film`; recorded voice when a key is in KIT/.env)
    4 film-check  no empty beat, every picture there; stills in frames/ (with a Chromium browser) to LOOK at;
                  focus-script.json (after a test: a film for the child) -> focus.json + focus.html, checked the same
    5 printables  summary.pdf (summary + practice sheet + key), check.pdf + check-key.pdf (the diagnostic test, one
                  question per skill); without a Chromium browser the .html pages, which print from any browser
    6 index       index.html, "the kit of this lesson" (open the app, watch the film, print), and state.json
    7 serve       the app for subjects/<subject> (started in the background when nothing serves it yet)
    8 open        index.html in the browser; for a unit of the revision plan, the revision page
                  (library/index.html, refreshed after every lesson: section 8.15) with a PLAN n/m … NEXT line

With a recorded voice, a REMAKE line names the units still made with the device voice (state.json "voice": a key
was added since): `make` each again. Last line: PACK OK <unit>/index.html, or PACK NOT OK: <step>. Exit 0 = the pack is complete, 1 = a step failed.
"""
from __future__ import annotations

import argparse
import html as H
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
from typing import Any, Callable, Dict, List, Optional
from urllib.request import urlopen

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_media as M  # noqa: E402

PHOTO_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
HEIC_EXT = {".heic", ".heif"}
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")


# ------------------------------------------------------------------ the unit folder

def unit_folder(arg: str) -> Dict[str, Any]:
    """The unit's absolute folder, always subjects/<subject>/<unit> (git-ignored, listed by the app, found by the skill's
    router). -> {"ok", "path", "note", "fix"}. "subjects/<s>/<u>" and "<s>/<u>" are read from the kit folder (wherever
    make runs); an absolute path must end in subjects/<s>/<u>; anything else is refused before a photo is copied."""
    raw = (arg or "").strip()
    if not raw:
        return {"ok": False, "path": None, "note": "no unit folder", "fix": "python3 slk.py make subjects/<subject>/<unit>"}
    norm = os.path.normpath(os.path.expanduser(raw))
    if os.path.isabs(norm):
        parent = os.path.dirname(norm)
        if os.path.basename(os.path.dirname(parent)) == "subjects" and os.path.basename(parent) and os.path.basename(norm):
            return {"ok": True, "path": norm, "note": "", "fix": ""}
        return {"ok": False, "path": None, "note": "%s is not a subjects/<subject>/<unit> folder" % raw,
                "fix": "python3 slk.py make subjects/<subject>/%s (e.g. subjects/history/t2-u1)" % (os.path.basename(norm) or "<unit>")}
    parts = [x for x in norm.replace("\\", "/").split("/") if x not in ("", ".")]
    if ".." in parts:
        return {"ok": False, "path": None, "note": "%s leaves the kit folder" % raw,
                "fix": "python3 slk.py make subjects/<subject>/<unit> (e.g. subjects/history/t2-u1)"}
    if len(parts) == 3 and parts[0] == "subjects":
        return {"ok": True, "path": os.path.join(ROOT, *parts), "note": "", "fix": ""}
    if len(parts) == 2 and parts[0] != "subjects":
        return {"ok": True, "path": os.path.join(ROOT, "subjects", *parts),
                "note": "read as subjects/%s/%s" % (parts[0], parts[1]), "fix": ""}
    guess = parts[-1] if parts else "<unit>"
    return {"ok": False, "path": None, "note": "%s is not a unit folder: every unit lives in subjects/<subject>/<unit>" % raw,
            "fix": "python3 slk.py make subjects/<subject>/%s%s (e.g. subjects/history/t2-u1)" % (
                guess, " --photos …" if guess else "")}


def safe_name(name: str) -> str:
    stem, ext = os.path.splitext(os.path.basename(name))
    stem = re.sub(r"[^a-z0-9_-]+", "-", stem.lower()).strip("-") or "photo"
    return stem + ext.lower().replace(".jpeg", ".jpg")


def same_file(a: str, b: str) -> bool:
    try:
        if os.path.getsize(a) != os.path.getsize(b):
            return False
        with open(a, "rb") as fa, open(b, "rb") as fb:
            return fa.read() == fb.read()
    except OSError:
        return False


def copy_photos(srcs: List[str], unit: str) -> Dict[str, Any]:
    """-> {"copied": [name], "skipped": [name], "problems": [line]} into unit/sources/"""
    dest = os.path.join(unit, "sources")
    out: Dict[str, Any] = {"copied": [], "skipped": [], "problems": []}
    files: List[str] = []
    for s in srcs:
        s = os.path.expanduser(s)
        if os.path.isdir(s):
            files += [os.path.join(s, n) for n in sorted(os.listdir(s))
                      if os.path.splitext(n)[1].lower() in PHOTO_EXT | HEIC_EXT and not n.startswith(".")]
        elif os.path.isfile(s):
            files.append(s)
        else:
            out["problems"].append("  - %s: not found. fix: give the photo's full path (or its folder)." % s)
    if files:
        os.makedirs(dest, exist_ok=True)
    for f in files:
        ext = os.path.splitext(f)[1].lower()
        if ext not in PHOTO_EXT | HEIC_EXT:
            out["problems"].append("  - %s: not a photo (jpg, png, webp, gif, heic)." % f)
            continue
        name = safe_name(f)
        if ext in HEIC_EXT:
            name = os.path.splitext(name)[0] + ".jpg"
        target = os.path.join(dest, name)
        if ext in HEIC_EXT:
            if os.path.isfile(target):
                out["skipped"].append(name)
                continue
            sips = shutil.which("sips")
            if not sips:
                out["problems"].append("  - %s: a HEIC photo this computer cannot turn into JPEG. fix: send it as JPEG "
                                       "(iPhone: Settings > Camera > Formats > Most Compatible)." % f)
                continue
            r = subprocess.run([sips, "-s", "format", "jpeg", f, "--out", target], capture_output=True, text=True)
            if r.returncode != 0 or not os.path.isfile(target):
                out["problems"].append("  - %s: could not be turned into JPEG (%s)." % (f, (r.stderr or "").strip()[:120]))
                continue
            out["copied"].append(name)
            continue
        if os.path.abspath(f) == os.path.abspath(target) or (os.path.isfile(target) and same_file(f, target)):
            out["skipped"].append(name)
            continue
        k = 2
        while os.path.exists(target):
            target = os.path.join(dest, "%s-%d%s" % (os.path.splitext(name)[0], k, os.path.splitext(name)[1]))
            k += 1
        shutil.copyfile(f, target)
        out["copied"].append(os.path.basename(target))
    return out


def photo_lines(unit: str) -> List[str]:
    src = os.path.join(unit, "sources")
    lines = []
    for n in sorted(os.listdir(src)) if os.path.isdir(src) else []:
        if os.path.splitext(n)[1].lower() in PHOTO_EXT:
            z = M.size(os.path.join(src, n))
            lines.append("  sources/%s  %s" % (n, ("%d x %d px" % z) if z else "size unknown"))
    return lines


# ------------------------------------------------------------------ state, index

def read_state(unit: str) -> Dict[str, Any]:
    try:
        with open(os.path.join(unit, "state.json"), encoding="utf-8") as fh:
            v = json.load(fh)
        return v if isinstance(v, dict) else {}
    except (OSError, ValueError):
        return {}


def write_state(unit: str, st: Dict[str, Any]) -> None:
    st = dict(st)
    st.update({"slk": 1, "kind": "unit", "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())})
    tmp = os.path.join(unit, ".state.json.tmp")
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(st, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    os.replace(tmp, os.path.join(unit, "state.json"))


WORDS = {
    "ar": {"kicker": "عُدَّةُ هذا الدَّرْس", "app": "اِفْتَحِ التَّطْبيق", "app_sub": "يَتَدَرَّبُ الطِّفْلُ عَلى الدَّرْس",
           "film": "شاهِدِ الفيلْم", "film_sub": "الدَّرْسُ بِصُوَرِ الكِتاب",
           "focus": "فيلْمٌ لِطِفْلِكَ", "focus_sub": "بَعْدَ الاِخْتِبار: ما يُصَحِّحُهُ", "summary": "اِطْبَعِ المُلَخَّص",
           "summary_sub": "المُلَخَّصُ + وَرَقَةُ تَدْريب + الحَلّ", "check": "اِطْبَعِ الاِخْتِبار",
           "check_sub": "سُؤالٌ لِكُلِّ مَهارَة: يُجيبُ الطِّفْلُ وَحْدَهُ", "key": "حَلُّ الاِخْتِبارِ (لِلْوَلِيّ)",
           "writing": "اِطْبَعْ وَرَقَةَ الكِتابَة", "writing_sub": "حُروفٌ رَمادِيَّةٌ يَخُطُّ فَوْقَها، ثُمَّ يَنْقُلُ عَلى السُّطور",
           "html": "(صَفْحَةٌ تُطْبَع)", "next": "بَعْدَ الاِخْتِبار: صَوِّرِ الوَرَقَةَ وَأَرْسِلْها إِلى مُساعِدِك.",
           "app_off": "التَّطْبيقُ غَيْرُ مَفْتوحٍ الآن: قُلْ لِمُساعِدِك «اِفْتَحْ حَلْقَةَ المُراجَعَة».",
           "app_dead": "إِنْ لَمْ يَنْفَتِحْ: قُلْ لِمُساعِدِك «اِفْتَحْ حَلْقَةَ المُراجَعَة»."},
    "fr": {"kicker": "Le kit de cette leçon", "app": "Ouvrir l'application", "app_sub": "l'enfant s'entraîne sur la leçon",
           "film": "Regarder le film", "film_sub": "la leçon avec les images du livre",
           "focus": "Le film pour votre enfant", "focus_sub": "après le test : ce qu'il faut corriger", "summary": "Imprimer le résumé",
           "summary_sub": "résumé + fiche d'entraînement + corrigé", "check": "Imprimer le test",
           "check_sub": "une question par compétence, l'enfant répond seul", "key": "Corrigé du test (parent)",
           "writing": "Imprimer la fiche d'écriture", "writing_sub": "des lettres grises à repasser, puis à recopier",
           "html": "(page à imprimer)", "next": "Après le test : photographiez la feuille et envoyez-la à votre assistant.",
           "app_off": "L'application n'est pas ouverte : dites à votre assistant « ouvre Study Loop ».",
           "app_dead": "Si elle ne s'ouvre pas : dites à votre assistant « ouvre Study Loop »."},
    "en": {"kicker": "The kit of this lesson", "app": "Open the app", "app_sub": "the child practises the lesson",
           "film": "Watch the film", "film_sub": "the lesson with the book's pictures",
           "focus": "The film for your child", "focus_sub": "after the test: what to fix", "summary": "Print the summary",
           "summary_sub": "summary + practice sheet + answers", "check": "Print the test",
           "check_sub": "one question per skill, the child answers alone", "key": "Test answers (for you)",
           "writing": "Print the writing sheet", "writing_sub": "grey letters to trace, then to copy on the lines",
           "html": "(page to print)", "next": "After the test: take a photo of the sheet and send it to your assistant.",
           "app_off": "The app is not open now: tell your assistant \"open Study Loop\".",
           "app_dead": "If it does not open, tell your assistant: \"open Study Loop\"."},
}


def index_html(lesson: Dict[str, Any], files: Dict[str, Optional[str]], app_url: Optional[str], unit: str) -> str:
    lang = lesson.get("lang") if lesson.get("lang") in WORDS else "en"
    if lang not in WORDS:
        lang = "en"
    w = WORDS[lang]
    direction = "rtl" if lang == "ar" else "ltr"
    rows = []

    def row(icon: str, label: str, sub: str, href: Optional[str], extra: str = "") -> None:
        if not href:
            return
        rows.append('<a class="card" href="%s"><span class="ic" aria-hidden="true">%s</span><span class="tx"><b>%s</b>'
                    '<small>%s%s</small></span></a>' % (H.escape(href), icon, H.escape(label), H.escape(sub),
                                                         (" " + H.escape(extra)) if extra else ""))

    row("▶", w["app"], w["app_sub"], app_url)
    if app_url:
        rows.append('<p class="note">%s</p>' % H.escape(w["app_dead"]))
    row("🎯", w["focus"], w["focus_sub"], files.get("focus"))
    row("🎬", w["film"], w["film_sub"], files.get("film"))
    for key, label, sub in (("summary", w["summary"], w["summary_sub"]), ("check", w["check"], w["check_sub"]),
                            ("check_key", w["key"], ""), ("writing", w["writing"], w["writing_sub"])):
        href = files.get(key)
        row("🖨" if key != "check_key" else "🔑", label, sub, href, w["html"] if href and href.endswith(".html") else "")
    off = "" if app_url else '<p class="note">%s</p>' % H.escape(w["app_off"])
    title = lesson.get("title") or lesson.get("id") or ""
    # the kit's site, small, at the foot (the host of app/config.js "pages"; nothing when it is "": twin of SLK.kit.brand)
    import slk_registry as R
    host = R.brand()
    foot = ('<footer class="brand"><a href="%s" dir="ltr" target="_blank" rel="noopener">%s</a></footer>'
            % (H.escape(R.brand_url()), H.escape(host))) if host else ""
    return """<!doctype html>
<html lang="%s" dir="%s">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Study Loop Kit (python3 slk.py make)">
<title>%s — %s</title>
<style>
:root{--bg:#faf6ef;--ink:#2b2620;--muted:#6b6257;--card:#fff;--line:#e4dccd;--accent:#0b6e60}
@media (prefers-color-scheme:dark){:root{--bg:#1d1a16;--ink:#f1ebe1;--muted:#b5ab9c;--card:#2a2620;--line:#3d372e;--accent:#5cc2ae}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.5 system-ui,-apple-system,"Segoe UI","Geeza Pro","Noto Sans Arabic",Tahoma,sans-serif}
main{max-width:640px;margin:0 auto;padding:28px 16px 48px}
.kicker{margin:0;color:var(--muted);font-size:15px}
h1{margin:4px 0 22px;font-size:28px;line-height:1.3;color:var(--accent)}
.card{display:flex;gap:14px;align-items:center;padding:16px 18px;margin:0 0 12px;background:var(--card);border:2px solid var(--line);
border-radius:16px;color:inherit;text-decoration:none}
.card:hover,.card:focus-visible{border-color:var(--accent);outline:none}
.ic{font-size:28px;width:40px;text-align:center;flex:none}
.tx{display:flex;flex-direction:column}.tx b{font-size:20px}.tx small{color:var(--muted);font-size:15px}
.note{color:var(--muted);font-size:15px;margin:6px 4px}
.brand{margin:28px 0 0;text-align:center;font-size:13px}
.brand a{color:var(--muted);text-decoration:none;letter-spacing:.03em;display:inline-block;padding:12px 8px}
.brand a:hover,.brand a:focus-visible{text-decoration:underline}
</style>
</head>
<body>
<main>
<p class="kicker">%s</p>
<h1 dir="auto">%s</h1>
%s
%s
<p class="note">%s</p>
%s
</main>
</body>
</html>
""" % (lang, direction, H.escape(title), H.escape(w["kicker"]), H.escape(w["kicker"]), H.escape(title),
       "\n".join(rows), off, H.escape(w["next"]), foot)


# ------------------------------------------------------------------ the app server

def _get_json(url: str, timeout: float = 2.0) -> Any:
    try:
        with urlopen(url, timeout=timeout) as r:  # noqa: S310 - 127.0.0.1 only
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        return None


def lists(port: int, rel: str, subject: str = "", folder: Optional[str] = None) -> bool:
    """Does the app on this port list the lesson? (served for the subject folder: "<unit>/lesson.json"; served for
    subjects/ itself: "<subject>/<unit>/lesson.json"). With folder: only a server of that folder (or of the
    subjects/ folder above it) counts, never another kit's with the same names."""
    j = _get_json("http://127.0.0.1:%d/api/lessons" % port)
    if not isinstance(j, dict):
        return False
    if folder and j.get("root_id"):
        import slk_cmd_serve as SV
        if j["root_id"] not in (SV.root_id(folder), SV.root_id(os.path.dirname(os.path.abspath(folder)))):
            return False
    want = {rel} | ({subject + "/" + rel} if subject else set())
    return any(isinstance(l, dict) and l.get("path") in want for l in j.get("lessons") or [])


def port_taken(port: int) -> bool:
    """Something listens on 127.0.0.1:port (any program, not only the app)."""
    if not port:
        return False
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(0.5)
    try:
        return s.connect_ex(("127.0.0.1", port)) == 0
    except OSError:
        return False
    finally:
        s.close()


def _start(subject_dir: str, port: int, log: str) -> Optional[str]:
    """Start `slk.py serve` in the background; None, or why it could not start."""
    cmd = [sys.executable, os.path.join(ROOT, "slk.py"), "serve", subject_dir, "--port", str(port)]
    try:
        with open(log, "w", encoding="utf-8") as fh:
            kw: Dict[str, Any] = {"stdout": fh, "stderr": subprocess.STDOUT, "stdin": subprocess.DEVNULL, "cwd": ROOT}
            if os.name == "nt":
                kw["creationflags"] = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
            else:
                kw["start_new_session"] = True
            subprocess.Popen(cmd, **kw)  # noqa: S603 - the kit's own server, 127.0.0.1 only
        return None
    except OSError as exc:
        return str(exc)


def _wait(log: str, lesson_rel: str, subject: str, folder: Optional[str] = None) -> Dict[str, Any]:
    """-> {"port": n | None, "busy": the server said it cannot listen}"""
    for _ in range(60):
        time.sleep(0.1)
        try:
            with open(log, encoding="utf-8") as lf:
                text = lf.read()
        except OSError:
            text = ""
        if "cannot listen" in text:
            return {"port": None, "busy": True}
        m = re.search(r"http://127\.0\.0\.1:(\d+)/app/", text)
        if m and lists(int(m.group(1)), lesson_rel, subject, folder):
            return {"port": int(m.group(1)), "busy": False}
    return {"port": None, "busy": False}


def sibling_ports(subject_dir: str) -> List[int]:
    """The app ports earlier makes of this subject's units recorded (state.json "app_port"), newest first: the app
    serves the whole subject folder, so a new unit reuses its server instead of starting one more."""
    found: List[Any] = []
    try:
        names = os.listdir(subject_dir)
    except OSError:
        return []
    for n in names:
        f = os.path.join(subject_dir, n, "state.json")
        if os.path.isfile(f):
            p = read_state(os.path.join(subject_dir, n)).get("app_port")
            if isinstance(p, int) and p > 0:
                found.append((os.path.getmtime(f), p))
    out: List[int] = []
    for _, p in sorted(found, reverse=True):
        if p not in out:
            out.append(p)
    return out[:4]


def ensure_server(subject_dir: str, lesson_rel: str, port: int, last_port: Any = None) -> Dict[str, Any]:
    """The app served for subject_dir: reuse one that already lists the lesson (the port an earlier make started
    first, then the ports of the subject's other units, then the default), else start one in the background (a port
    another program holds: any free port). -> {"ok", "url", "note", "started", "port"}"""
    subject = os.path.basename(os.path.normpath(subject_dir))
    tried = []
    for p in ([last_port] if isinstance(last_port, int) and last_port > 0 else []) + sibling_ports(subject_dir) + [port]:
        if p in tried:
            continue
        tried.append(p)
        if lists(p, lesson_rel, subject, subject_dir):
            return {"ok": True, "url": "http://127.0.0.1:%d/app/" % p, "note": "already running", "started": False, "port": p}
    log = os.path.join(subject_dir, ".serve.log")
    use = 0 if port_taken(port) else port
    why = _start(subject_dir, use, log)
    if why:
        return {"ok": False, "url": None, "note": "the app could not start (%s)" % why, "started": False, "port": None}
    w = _wait(log, lesson_rel, subject, subject_dir)
    if w["busy"] and use != 0:  # taken between the probe and the start: any free port
        why = _start(subject_dir, 0, log)
        w = _wait(log, lesson_rel, subject, subject_dir) if not why else {"port": None, "busy": False}
    if not w["port"]:
        return {"ok": False, "url": None, "started": True, "port": None,
                "note": "the app did not answer (see %s); run python3 slk.py serve %s in the background" % (log, subject_dir)}
    return {"ok": True, "url": "http://127.0.0.1:%d/app/" % w["port"], "started": True, "port": w["port"],
            "note": "started in the background (it runs until the computer restarts)"}


def open_in_browser(path_or_url: str) -> bool:
    target = path_or_url
    try:
        if sys.platform == "darwin" and shutil.which("open"):
            return subprocess.run(["open", target], capture_output=True, timeout=20).returncode == 0
        if os.name == "nt":
            os.startfile(target)  # type: ignore[attr-defined]  # noqa: S606
            return True
        opener = shutil.which("xdg-open")
        if opener:
            return subprocess.run([opener, target], capture_output=True, timeout=20).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False
    return False


# ------------------------------------------------------------------ make

def revision_page(unit: str) -> Optional[Dict[str, Any]]:
    """The revision page (library/index.html, section 8.15) of the unit's kit (<kit>/subjects/<subject>/<unit>)
    refreshed when that kit's plan lists this unit, else None."""
    import slk_library as LB
    import slk_revision as RV
    unit = os.path.abspath(unit)
    subject_dir = os.path.dirname(unit)
    subject, unit_name = os.path.basename(subject_dir), os.path.basename(unit)
    kit = os.path.dirname(os.path.dirname(subject_dir))
    try:
        plan = LB.read_plan(kit)
        if not isinstance(plan, dict) or not any(l["subject"] == subject and l["unit"] == unit_name
                                                 for l in LB.lessons_in_order(plan)):
            return None
        r = RV.build(kit, just=(subject, unit_name))
    except Exception:  # a plan the assistant is still writing never stops a pack (plan check names its problems)
        return None
    return r if r.get("ok") else None


def show(path: Optional[str]) -> str:
    if not path:
        return ""
    rel = os.path.relpath(path)
    return path if rel.startswith("..") else rel


def make(args: argparse.Namespace, say: Callable[[str], None] = print) -> Dict[str, Any]:
    uf = unit_folder(args.unit)
    unit = uf["path"]
    res: Dict[str, Any] = {"ok": False, "unit": unit, "stage": "sources", "steps": [], "files": {}, "app": None,
                           "voice": None, "browser": None}
    steps: List[Dict[str, Any]] = res["steps"]

    def step(name: str, ok: bool, note: str = "", fix: str = "") -> bool:
        steps.append({"step": name, "ok": ok, "note": note, "fix": fix})
        return ok

    if not uf["ok"]:
        # never copy the parent's photos outside subjects/ (not git-ignored, not listed by the app)
        say("  - %s\n    fix: %s" % (uf["note"], uf["fix"]))
        step("unit", False, uf["note"], uf["fix"])
        res["stage"] = None
        say("PACK NOT OK: unit (nothing was copied; run make again with the full unit folder)")
        return res
    if uf["note"]:
        say("note: %s" % uf["note"])
    os.makedirs(unit, exist_ok=True)
    subject_dir = os.path.dirname(unit)
    subject, unit_name = os.path.basename(subject_dir), os.path.basename(unit)
    if not NAME_RE.match(unit_name) or not NAME_RE.match(subject):
        say("note: short ASCII names read best: subjects/<subject>/<unit> (a-z, 0-9, -); this one is %s/%s" % (subject, unit_name))
    st = read_state(unit)
    before = dict(st)
    st.update({"subject": subject, "unit": unit_name})
    photo_fix = ""
    if args.photos:
        cp = copy_photos(args.photos, unit)
        if cp["problems"]:
            say("\n".join(cp["problems"]))
            photo_fix = "copy the photos named above again (full path), or go on without them: python3 slk.py make %s" % show(unit)
        step("photos", not cp["problems"], "%d copied, %d already there" % (len(cp["copied"]), len(cp["skipped"])), photo_fix)
    # --pages: the book's pages from the library (slk.py digest), no photos needed; without --pages and without any
    # picture in sources/ yet, the unit's pages in the revision plan (library/plan.json) when it lists this unit
    pages = list(getattr(args, "pages", None) or [])
    if not pages and not args.photos and not photo_lines(unit):
        import slk_library as LB
        mine = [l for l in LB.lessons_in_order(LB.read_plan(ROOT)) if l["subject"] == subject and l["unit"] == unit_name]
        if mine and mine[0]["pages"]:
            pages = mine[0]["pages"]
            say("note: the pages of the plan for this unit: %s" % " ".join(pages))
    if pages and not photo_fix:
        import slk_library as LB
        cp = LB.copy_pages(pages, unit, ROOT)
        if cp["problems"]:
            say("\n".join(cp["problems"]))
            photo_fix = "correct --pages (the numbers on the contact sheets), or give photos: python3 slk.py make %s " \
                        "--pages <source>:<pages>" % show(unit)
        step("pages", not cp["problems"], "%d page picture(s) made, %d already there" % (len(cp["copied"]), len(cp["skipped"])),
             photo_fix)
        st["pages"] = sorted(set(st.get("pages") or []) | set(pages))
    pl = photo_lines(unit)
    lesson_path = os.path.join(unit, "lesson.json")
    if photo_fix:
        # a photo was not copied: never "PACK OK" over it (the router would read the unit as done)
        if pl:
            say("Book photos in %s:" % show(os.path.join(unit, "sources")))
            say("\n".join(pl))
        st.update({"stage": "incomplete" if os.path.isfile(lesson_path) else "sources", "lesson": "lesson.json"})
        write_state(unit, st)
        res["stage"] = st["stage"]
        say("PACK NOT OK: %s (fix: %s)" % ("pages" if any(x["step"] == "pages" and not x["ok"] for x in steps) else "photos", photo_fix))
        return res
    if not os.path.isfile(lesson_path):
        if pl:
            say("Book photos in %s:" % show(os.path.join(unit, "sources")))
            say("\n".join(pl))
        st.update({"stage": "sources", "lesson": "lesson.json"})
        write_state(unit, st)
        revision_page(unit)
        slk = os.path.join(ROOT, "slk.py")
        say("NEXT: write lesson.json and film-script.json in %s (cards first: python3 %s card --lesson, then python3 %s "
            "card script; skill \"pages\" = the numbers printed on the book's pages; pictures: \"media\": {\"image\": "
            "\"sources/<name>\", \"crop\": [x, y, w, h]} in percent; a match or order exercise of the book (اربط، رتّب) "
            "prints its parts mixed up on purpose: never a mistake to report), then run: python3 %s make %s" % (
                unit, slk, slk, slk, unit))
        if st.get("pages"):
            import slk_library as LB
            for line in LB.aims_lines(LB.lesson_aims(LB.read_plan(os.path.dirname(os.path.dirname(subject_dir))),
                                                     subject, unit_name)):
                say(line)
            say("  the pages above are the book's own (from the library): write the lesson FROM them (each skill's "
                "\"pages\" = their printed numbers; never general knowledge) and never ask the parent for photos of them")
        res["ok"] = True
        return res
    res["stage"] = "incomplete"
    parts = {"lesson": "missing", "film": "missing", "pdf": "missing", "index": "missing"}
    st.update({"stage": "incomplete", "lesson": "lesson.json", "parts": parts})

    def stop(name: str) -> Dict[str, Any]:
        write_state(unit, st)
        say("PACK NOT OK: %s (fix the lines above, then run python3 slk.py make %s again)" % (name, show(unit)))
        return res

    # 1 check
    r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "check", lesson_path], capture_output=True,
                       text=True, cwd=ROOT)
    out = (r.stdout or "") + (r.stderr or "")
    if r.returncode != 0 or not re.search(r"(^|\n)OK\b", out):
        say(out.strip())
        step("check", False, "the lesson has problems", "fix each line, python3 slk.py check %s" % show(lesson_path))
        parts["lesson"] = "fail"
        return stop("check")
    # from-the-book: a lesson made from the library's book pages names them on every skill (auto mode: a stop)
    try:
        import slk_lesson as L0
        import slk_library as LB
        with open(lesson_path, encoding="utf-8") as fh:
            refs = LB.page_refs(L0.parse(fh.read()).get("value"), unit, os.path.dirname(os.path.dirname(subject_dir)))
    except (OSError, UnicodeDecodeError):
        refs = []
    if refs:
        say("\n".join("  - %s: %s.\n    fix: %s" % (x["path"], x["note"], x["fix"]) for x in refs))
        step("check", False, "skills without book pages", "write each skill's \"pages\" from the book")
        parts["lesson"] = "fail"
        return stop("book pages")
    parts["lesson"] = "ok"
    step("check", True, "lesson OK")
    try:
        import slk_film as F
        lesson = F.load_lesson(lesson_path)["lesson"] or {}
    except Exception:
        lesson = {}
    st["lesson_id"] = lesson.get("id")

    # 2 sizes (lesson; the script's are written by the film step). The same forgiving reader as `slk.py check` (a BOM,
    # trailing commas, a fenced block): the lesson is written back only when a size was added
    try:
        import slk_lesson as L
        with open(lesson_path, encoding="utf-8") as fh:
            pr = L.parse(fh.read())
        if not pr.get("ok") or not isinstance(pr.get("value"), dict):
            raise ValueError("lesson.json is not one JSON object")
        raw = pr["value"]
        n = M.fill_sizes(raw, unit)
        if n:
            with open(lesson_path, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(M.dumps(raw))
    except (OSError, ValueError, UnicodeDecodeError) as exc:
        fix = "write lesson.json as one JSON object, then python3 slk.py check %s" % show(lesson_path)
        say("  - the lesson could not be read for its picture sizes (%s)\n    fix: %s" % (str(exc)[:160], fix))
        step("sizes", False, str(exc)[:160], fix)
        parts["lesson"] = "fail"
        return stop("sizes")
    missing = [p for p in M.pictures(raw) if not os.path.isfile(os.path.join(unit, p))]
    if missing:
        say("  - the lesson names pictures that are not in %s: %s\n    fix: copy them (python3 slk.py make %s --photos "
            "<files>) or correct the paths." % (show(unit), ", ".join(missing), show(unit)))
        step("sizes", False, "missing pictures: " + ", ".join(missing), "python3 slk.py make %s --photos <files>" % show(unit))
        return stop("pictures")
    step("sizes", True, "%d picture size(s) written" % n)

    # 3 film. A film problem never costs the parent the rest: the printables, the unit's page and the app are made
    # anyway, and the last line names the film step to fix (PACK NOT OK: film / film-check)
    import slk_cmd_film as CF
    import slk_cmd_film_check as FC
    script = os.path.join(unit, "film-script.json")
    film_ok = False
    res["files"]["frames"] = []
    if os.path.isfile(script):
        fr = CF.build(script, lesson_path, unit, voice=not args.no_voice, say=say)
        res["voice"] = fr["voice"]
        st["voice"] = fr["voice"]
        if not fr["film_json"] or fr["code"] == 2 or (fr["code"] == 1 and not fr["film_html"]):
            step("film", False, "the film script has problems", "fix the lines above (python3 slk.py card script)")
        elif fr["code"] == 1:
            step("film", False, "some beats have problems", "fix the lines above (python3 slk.py card script)")
        else:
            film_ok = step("film", True, "%d beats, %d book picture(s), voice: %s" % (fr["beats"], fr["pictures"],
                                                                                      fr["voice"]))
    elif os.path.isfile(os.path.join(unit, "film.json")) and os.path.isfile(os.path.join(unit, "film.html")):
        film_ok = step("film", True, "film.json already there (no film-script.json)")
    else:
        say("  - no film-script.json in %s.\n    fix: write the film script there (python3 slk.py card script): the "
            "outline and the narration together, with the book's pictures." % show(unit))
        step("film", False, "no film-script.json", "python3 slk.py card script")
    parts["film"] = "fail"

    # 4 film-check
    if film_ok:
        chk = FC.run_check(os.path.join(unit, "film.json"), lesson_path, os.path.join(unit, "frames"),
                           not args.no_frames, strict=True)
        for f in chk["findings"]:
            say("  %s %s%s: %s\n    fix: %s" % ("FAIL" if f["level"] == "fail" else "warning", f["rule"],
                                                (" (" + f["beat"] + ")") if f["beat"] else "", f["note"], f["fix"]))
        res["files"]["frames"] = chk["frames"]
        if not chk["ok"]:
            film_ok = step("film-check", False, "the film is not ready", "fix the FAIL lines in film-script.json")
        else:
            parts["film"] = "ok"
            res["files"]["film"] = os.path.join(unit, "film.html")
            res["files"]["film_json"] = os.path.join(unit, "film.json")
            step("film-check", True, "OK, %d beats, %d book picture(s)%s" % (
                chk["beats"], chk["pictures"], ", stills in frames/" if chk["frames"] else ", no stills"))
            if chk["frames"]:
                say("Film OK. LOOK at %s before telling the parent the film is ready (open a still beside it only to "
                    "check a picture or a doubt)." % show(chk["frames"][0]))
            else:
                say("Film OK (no stills: %s)." % (chk.get("frames_note") or "--no-frames"))

    # 4b the film made for the child after a test (focus-script.json -> focus.json + focus.html), when there is one
    focus = next((os.path.join(unit, n) for n in ("focus-script.json", "film-child.json")
                  if os.path.isfile(os.path.join(unit, n))), None)
    if focus:
        ff = CF.build(focus, lesson_path, unit, voice=not args.no_voice, say=say)
        fchk = FC.run_check(os.path.join(unit, "focus.json"), lesson_path, os.path.join(unit, "frames", "focus"),
                            not args.no_frames, strict=True) if ff["film_json"] else {"ok": False, "findings": [], "frames": []}
        for f in fchk["findings"]:
            if f["rule"] == "no_picture":
                continue  # a short film on the skills to fix may show no picture
            say("  %s %s%s: %s\n    fix: %s" % ("FAIL" if f["level"] == "fail" else "warning", f["rule"],
                                                (" (" + f["beat"] + ")") if f["beat"] else "", f["note"], f["fix"]))
        bad = [f for f in fchk["findings"] if f["level"] == "fail" and f["rule"] != "no_picture"]
        if ff["code"] or bad or not ff["film_json"]:
            step("focus-film", False, "the film for the child has problems", "fix the lines above in " + os.path.basename(focus))
        else:
            res["files"]["focus"] = os.path.join(unit, "focus.html")
            res["files"]["frames"] = res["files"]["frames"] + fchk["frames"]
            step("focus-film", True, "%d beats" % ff["beats"])

    if not focus:
        FC.clean_stills(os.path.join(unit, "frames", "focus"))  # stills of a film for the child that is gone

    # 5 printables
    import slk_cmd_summary as SUM
    import slk_cmd_sheet as SH
    import slk_chromium as C
    browser = C.find() if not args.no_pdf else None
    res["browser"] = browser
    ws = SUM.write_page(lesson_path, os.path.join(unit, "summary.html"))
    if not ws["ok"]:
        say("  - summary: %s" % ws["error"])
        step("printables", False, ws["error"])
        return stop("printables")
    res["files"]["summary_html"] = ws["html"]
    sh = SH.make(lesson_path, "check", None, os.path.join(unit, "check.html"), pdf=bool(browser))
    res["files"]["check_html"] = sh["html"]
    st["check_seed"] = sh["seed"]
    pdf_note = ""
    if browser:
        sp = SUM.to_pdf(ws["html"], [(os.path.join(unit, "summary.pdf"), "")])
        if sp["files"]:
            res["files"]["summary_pdf"] = sp["files"][0]
        res["files"]["check_pdf"] = sh["pdf"]
        res["files"]["check_key_pdf"] = sh["key_pdf"]
        if not (sp["ok"] and sh["pdf"] and sh["key_pdf"]):
            # the browser could not print here: the pages that print are the printables (never a dead end)
            pdf_note = "; ".join(x for x in (sp["note"], sh["note"]) if x) or "no PDF written"
            say("  - the PDF files could not be made (%s): summary.html and check.html print from any browser "
                "(Print, then Save as PDF)." % pdf_note)
            for k in ("summary_pdf", "check_pdf", "check_key_pdf"):
                res["files"].pop(k, None)
            browser = None
            parts["pdf"] = "html-only"
            step("printables", True, "the .html pages that print (the browser could not print: %s)" % pdf_note)
        else:
            parts["pdf"] = "ok"
            step("printables", True, "summary.pdf, check.pdf, check-key.pdf%s" % (
                (" (the test asks the exam's formats first: %s)" % ", ".join(
                    k for k, _ in sorted(sh["weights"].items(), key=lambda kv: -kv[1]))) if sh.get("weights") else ""))
    else:
        parts["pdf"] = "html-only"
        why = "--no-pdf" if args.no_pdf else "no Chromium browser (Chrome, Edge, Chromium, Brave) on this computer"
        step("printables", True, "the .html pages that print (%s)" % why)
        say("No PDF files (%s): summary.html and check.html print from any browser (Print, then Save as PDF)." % why)

    # 5b the writing sheet, when the plan (or the teacher's words) says the lesson is written («مكتوبة»)
    writing_file = None
    try:
        import slk_papers as PP
        if PP.wants_writing(lesson_path):
            wr = PP.writing(lesson_path, out=os.path.join(unit, "writing.html"), pdf=bool(browser))
            if wr["html"]:
                writing_file = "writing.pdf" if wr.get("pdf") else "writing.html"
                res["files"]["writing"] = wr.get("pdf") or wr["html"]
                step("writing", True, "%s (the teacher wants it written: %d part(s) to trace and copy)" % (writing_file, wr["items"]))
            else:
                say("  - writing sheet: %s" % wr["note"])
    except Exception as exc:  # the writing sheet never stops the pack
        say("  - writing sheet: %s" % exc)

    # 6 serve (before the index, so the index links the app's address)
    app_url = None
    if not args.no_serve:
        rel = os.path.relpath(lesson_path, subject_dir).replace(os.sep, "/")
        sv = ensure_server(subject_dir, rel, args.port, before.get("app_port"))
        if sv["ok"]:
            app_url = sv["url"]
            st["app_port"] = sv.get("port")
            step("serve", True, "%s (%s)" % (sv["url"], sv["note"]))
        else:
            step("serve", False, sv["note"], "python3 slk.py serve %s (in the background)" % show(subject_dir))
            say("  - the app: %s" % sv["note"])
    res["app"] = app_url
    st["app"] = app_url

    # 7 index + state
    files = {"film": "film.html" if film_ok else None, "focus": "focus.html" if res["files"].get("focus") else None,
             "summary": "summary.pdf" if res["files"].get("summary_pdf") else "summary.html",
             "check": "check.pdf" if res["files"].get("check_pdf") else "check.html",
             "check_key": "check-key.pdf" if res["files"].get("check_key_pdf") else ("check.html?part=key" if not browser else None),
             "writing": writing_file}
    idx = os.path.join(unit, "index.html")
    with open(idx, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(index_html(lesson, files, app_url, unit))
    res["files"]["index"] = idx
    res["files"]["lesson"] = lesson_path
    parts["index"] = "ok"
    step("index", True, show(idx))
    res["ok"] = all(s["ok"] for s in steps if s["step"] not in ("serve", "open"))
    if not res["ok"]:
        bad = next(s for s in steps if not s["ok"] and s["step"] not in ("serve", "open"))
        say("READY (the rest of the pack): %s" % ", ".join(
            show(res["files"][k]) for k in ("summary_pdf", "check_pdf", "check_key_pdf", "index") if res["files"].get(k))
            if res["files"].get("summary_pdf") else "READY (the rest of the pack): %s, %s, %s" % (
                show(ws["html"]), show(sh["html"]), show(idx)))
        if app_url:
            say("READY app: %s" % app_url)
        say("  - %s: %s%s" % (bad["step"], bad["note"], ("\n    fix: " + bad["fix"]) if bad["fix"] else ""))
        return stop(bad["step"])
    new_files = {k: v for k, v in files.items() if v}
    st.update({"stage": "pack", "files": new_files, "parts": parts})
    res["stage"] = "pack"

    # the revision page of the plan (library/index.html) when the plan lists this unit: it is what opens (read from
    # the units' state.json: this one's "pack" is written first)
    write_state(unit, st)
    rv = revision_page(unit)
    res["revision"] = rv["path"] if rv else None
    target = rv["path"] if rv else idx

    # 8 open: once per pack (a run again after a fix does not open a new tab each time); --open opens it again
    again = before.get("stage") == "pack" and before.get("opened") and before.get("files") == new_files
    if not args.no_open and (getattr(args, "open", False) or not again):
        ok_open = open_in_browser(target)
        step("open", ok_open, show(target))
        st["opened"] = bool(ok_open) or bool(before.get("opened"))
    elif not args.no_open:
        say("The kit page is already open from an earlier run (python3 slk.py make %s --open opens it again)." % show(unit))
        st["opened"] = True
    write_state(unit, st)
    say("READY lesson: %s" % show(lesson_path))
    say("READY film: %s (%s voice)" % (show(res["files"]["film"]), res["voice"] or "device"))
    if res["files"].get("summary_pdf"):
        say("READY printables: %s, %s, %s" % (show(res["files"]["summary_pdf"]), show(res["files"]["check_pdf"]),
                                              show(res["files"]["check_key_pdf"])))
    else:
        say("READY printables (pages that print): %s, %s" % (show(ws["html"]), show(sh["html"])))
    if app_url:
        say("READY app: %s" % app_url)
        import slk_voicekey as VK
        if not VK.has_key(ROOT):
            say("READY voice page (no voice key yet; the link to give with the voice note): %s" % VK.voice_url(app_url))
    if rv:
        say("READY revision page: %s (every lesson of the plan, this one marked new)" % show(rv["path"]))
    if st.get("opened") and not args.no_open:
        say("READY opened in the browser: %s (the parent sees it now)" % show(target))
    if rv:
        import slk_revision as RV
        # the end of a subject (every planned lesson of it ready): its mock exam, its one-page summary and its review
        # film, made now in this order with no question (contract section 8.20), then the next lesson
        import slk_review as RVW
        for line in RVW.due_lines(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(unit))))):
            say(line)
        say(RV.progress_line(rv))
    if res["voice"] == "recorded":
        # a key is here now (pasted on the app's Voice page, or saved by `slk.py voice-key`): the lessons made before
        # it keep the device voice until they are made again
        import slk_voicekey as VK
        here = os.path.realpath(unit)
        older = [u for u in VK.device_units(ROOT) if os.path.realpath(os.path.join(ROOT, u)) != here]
        if older:
            say("REMAKE (the voice key works now; these lessons were made with the device voice): %s. Run make for "
                "each, one by one, and tell the parent in one line that their films get the recorded voice."
                % ", ".join(older))
    import slk_cmd_child as CH
    yr = CH.grade_info(ROOT)
    try:
        with open(lesson_path, encoding="utf-8") as fh:
            lg = json.load(fh).get("grade")
    except (OSError, ValueError, AttributeError):
        lg = None
    if yr["known"] and lg and lg != yr["grade"]:
        say("NOTE: lesson.json says \"grade\": \"%s\" but the child's year is %s (subjects/child.json): set it to \"%s\" "
            "and make again, unless the parent said this book is from another year." % (lg, yr["grade"], yr["grade"]))
    elif not yr["known"]:
        say("NOTE: the child's year is not known (python3 %s child): \"grade\": \"%s\" is a guess; say so in one line "
            "of your message; the parent's answer: python3 %s child --grade <id>." % (
                os.path.join(ROOT, "slk.py"), lg, os.path.join(ROOT, "slk.py")))
    say("TELL THE PARENT: ONE short message (at most 120 words, no paths, no list of files): what is ready, the next "
        "step; a doubt only when the book's pages show it (one line; a match or order exercise is mixed up on purpose, "
        "never a mistake in the book). Already said it in this conversation: say it is "
        "done in 2 lines.")
    say("PACK OK %s" % show(idx))
    return res


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("unit", help="the unit's folder: subjects/<subject>/<unit> (created when missing)")
    p.add_argument("--photos", nargs="+", metavar="FILE|DIR", default=None, help="the parent's book photos to copy into sources/")
    p.add_argument("--pages", nargs="+", metavar="SOURCE:PAGES", default=None,
                   help="book pages from the library (slk.py digest), e.g. history-book:21-24: their pictures into sources/")
    p.add_argument("--no-voice", action="store_true", help="never record the narration (the device voice reads it)")
    p.add_argument("--no-pdf", action="store_true", help="the .html pages only, no PDF files")
    p.add_argument("--no-frames", action="store_true", help="no film stills")
    p.add_argument("--no-serve", action="store_true", help="do not start the app")
    p.add_argument("--no-open", action="store_true", help="do not open index.html in the browser")
    p.add_argument("--open", action="store_true", help="open index.html even when an earlier run opened it")
    p.add_argument("--port", type=int, default=8765, help="the app's port (default 8765; a busy one: any free port)")
    p.add_argument("--json", action="store_true", help="print one JSON object at the end")


def run(args: argparse.Namespace) -> int:
    if args.json:
        lines: List[str] = []
        res = make(args, say=lines.append)
        res["log"] = lines
        print(json.dumps(res, ensure_ascii=False, indent=1))
    else:
        res = make(args)
    return 0 if res["ok"] else 1


COMMAND = {"name": "make", "help": "the whole pack of a unit (lesson check, film, PDFs, index, app) after the assistant wrote it",
           "args": _add_args, "run": run}
