"""The subject's papers (contract section 8.17): the mock exam, the writing sheet, the one-page subject summary.
Python 3.9 stdlib only. Each is ONE static page that prints to PDF (the app's own scripts inlined, like the summary
page: no install, no network), laid out by app/ui/papers.js with the paper shell; --pdf prints it with a Chromium
browser already on the computer.

    exam(subject)       slk.py exam <subject>: a mock exam in the real exam's format, assembled from the subject's
                        lessons' own items (+ the optional small exam file subjects/<subject>/exam.json the assistant
                        writes: a document «السند» with questions, put in order then write, a read-aloud with oral
                        questions); the plan's subject "exam" {formats, minutes, points, exercises, level} (or its
                        "exam_formats") choose the kinds; a time limit, marks per exercise summing to the total, a key
    writing(lesson)     slk.py writing <lesson.json>: the tracing and writing sheet of a lesson the teacher wants
                        WRITTEN («مكتوبة»): Qur'an verses as quran items (task write: the verified text, never typed),
                        the lesson's texts to copy, else its key definitions, as trace_write items
    subject(subject)    slk.py summary --subject <subject>: the subject's lessons' summaries on one dense page
"""
from __future__ import annotations

import json
import os
import random
import re
import sys
import time
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_film as F  # noqa: E402
import slk_cmd_summary as SUM  # noqa: E402

PAGE_SCRIPTS = [s for s in SUM.PAGE_SCRIPTS if s != "app/ui/summary.js"] + ["app/ui/papers.js"]
WRITTEN = re.compile(r"(مكتوب|مَكْتوب|كتابي|كِتابِي|كتابة|كِتابَة|écrit|ecrit|rédig|redig|written|in writing)", re.I)
EXAM_FILE = "exam.json"
# question kinds an exam takes from a lesson when the plan gives no formats (3 = often on the real exams)
DEFAULT_WEIGHTS = {"match": 3, "classify": 3, "truefalse": 3, "cloze": 3, "sequence": 2, "choice": 2, "passage": 2,
                   "label_image": 2, "quran": 2, "word_order": 2, "transform": 2, "column_arithmetic": 3,
                   "number_line": 2, "compare": 2, "place_value": 2, "measure": 2, "money": 2, "clock": 2,
                   "times_table": 1, "chain": 2, "do_the_verb": 2, "order_write": 2, "source_doc": 2, "fact": 0.5}
NOT_FROM_LESSONS = {"read_aloud", "copy_text", "trace_write"}  # oral reading and copying: the exam file brings them
WORDS = {"ar": {"mock": "اِخْتِبارٌ تَجْريبِيّ", "writing": "وَرَقَةُ الكِتابَة", "summary": "مُلَخَّصُ المادَّة"},
         "fr": {"mock": "Examen blanc", "writing": "Fiche d'écriture", "summary": "Résumé de la matière"},
         "en": {"mock": "Mock exam", "writing": "Writing sheet", "summary": "Subject summary"}}


EXAM_CARD = """EXAM FILE (KIT/subjects/<subject>/exam.json; optional, small): what the mock exam adds to the lessons' items.
`python3 slk.py exam <subject> --pdf` builds the exam by itself from the subject's ready lessons, with the kinds of
the plan's subject "exam": {"formats": {"match": 3, "cloze": 2}, "minutes": 45, "points": 10, "exercises": 5,
"level": "السَّنَةُ الثّالِثَة"} (else its "exam_formats"; defaults: 45 minutes, 10 points).
Write exam.json ONLY for the real exams' parts the lessons do not hold (LOOK at the exams): 1-3 items, no new lesson.
{"title": "اِخْتِبارُ الفَصْلِ الأَوَّل", "minutes": 45, "items": [
 {"type": "source_doc", "title": "السَّنَد", "text": "<≤ 120 words, the book's style>", "questions": [{"type": "truefalse", …}]},
 {"type": "order_write", "events": ["<first>", "<then>", "…"], "write": "أَكْتُبُ فِقْرَةً …", "timeline": true},
 {"type": "read_aloud", "text": "<30-150 words>", "questions": {"<oral question>": "<expected answer>"}}]}
Each item: a kind of the kit (python3 slk.py card <kind>); "id" and "skill" optional. Qur'an only as quran items.
No real name in a document (a made-up first name, or التلميذ(ة)). Then run exam again: fix each line until EXAM OK."""


def _esc(s: Any) -> str:
    return SUM._esc(s)


def _json(path: str) -> Any:
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError, UnicodeDecodeError):
        return None


def _seed(seed: Optional[str], prefix: str) -> str:
    return seed or prefix + "-" + "".join(random.SystemRandom().choice("0123456789abcdefghijklmnopqrstuvwxyz") for _ in range(4))


def page(kind: str, data: Dict[str, Any], title: str, lang: str, direction: str, used: List[str]) -> str:
    """The static page: fonts, app.css, the app's scripts (only the components `used`) and the data."""
    used = sorted(set(used) | set(F.summary_top_components()) | {"callout"})
    texts = [(rel, F.components_js(used) if rel == "app/components.js" else F._read(rel)) for rel in PAGE_SCRIPTS]
    scripts = "\n".join("<script>/* %s */\n%s</script>" % (rel, F._safe_script(src)) for rel, src in texts)
    data = dict(data, kind=kind)
    return """<!doctype html>
<html lang="%s" dir="%s">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Study Loop Kit (python3 slk.py %s)">
<meta name="color-scheme" content="light">
<title>%s</title>
<style>%s
%s
.smu-page{background:#8f8a82;margin:0;min-height:100vh}.smu-page .paper-bar .btn{min-height:44px}</style>
</head>
<body class="smu-page" data-view="paper">
<main id="view-paper" class="view">
  <div class="paper-bar">
    <button type="button" class="btn btn-small btn-primary" id="btn-paper-print">Print</button>
    <p class="hint" id="print-hint"></p>
    <p class="error" id="paper-problems" role="status" hidden></p>
  </div>
  <div id="paper-pages" class="paper-pages"></div>
</main>
<noscript><p style="padding:16px">JavaScript is needed to lay out the pages. · يَحْتاجُ المِلَفُّ إِلى JavaScript.</p></noscript>
<script>window.SLK_PAPERS_PAGE = %s;</script>
%s
</body>
</html>
""" % (_esc(lang), _esc(direction), {"exam": "exam", "writing": "writing"}.get(kind, "summary --subject"), _esc(title),
       SUM._font_css(), SUM._app_css(), F.script_json(data), scripts)


def _write(path: str, html: str) -> Optional[str]:
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(html)
        os.replace(tmp, path)
        return None
    except OSError as exc:
        return "cannot write %s: %s" % (path, exc)


def _pdfs(html: str, two: bool) -> Dict[str, Any]:
    stem = os.path.splitext(html)[0]
    outs = [(stem + ".pdf", "part=sheet"), (stem + "-key.pdf", "part=key")] if two else [(stem + ".pdf", "")]
    return SUM.to_pdf(html, outs)


def _lang(lesson: Dict[str, Any]) -> Tuple[str, str]:
    lang = lesson.get("lang") if lesson.get("lang") in ("ar", "fr", "en") else "ar"
    d = lesson.get("dir") if lesson.get("dir") in ("rtl", "ltr") else ("rtl" if lang == "ar" else "ltr")
    return lang, d


# ------------------------------------------------------------------ the subject's lessons and the plan

def plan_subject(subject: str, kit: str = ROOT) -> Dict[str, Any]:
    try:
        import slk_library as LB
        plan = LB.read_plan(kit)
    except Exception:  # the plan never stops a paper
        return {}
    for s in (plan.get("subjects") if isinstance(plan, dict) and isinstance(plan.get("subjects"), list) else []):
        if isinstance(s, dict) and s.get("id") == subject:
            return s
    return {}


def subject_lessons(subject: str, kit: str = ROOT, exam_only: bool = True) -> List[Tuple[str, Dict[str, Any]]]:
    """[(lesson.json path, loaded lesson)] of KIT/subjects/<subject>/: the plan's order (its lessons not on the exam
    left out when exam_only), then any other unit folder by name."""
    base = os.path.join(kit, "subjects", subject)
    order: List[str] = []
    skip = set()
    ps = plan_subject(subject, kit)
    for l in ps.get("lessons") or []:
        if isinstance(l, dict) and isinstance(l.get("unit"), str):
            if exam_only and l.get("on_exam") is False:
                skip.add(l["unit"])
            else:
                order.append(l["unit"])
    try:
        names = sorted(d for d in os.listdir(base) if os.path.isfile(os.path.join(base, d, "lesson.json")))
    except OSError:
        names = []
    if not ps.get("lessons"):
        order = names
    else:
        order = [u for u in order if u in names] + [u for u in names if u not in order and u not in skip]
    out = []
    for u in order:
        p = os.path.join(base, u, "lesson.json")
        got = F.load_lesson(p)
        if got["lesson"] and got["lesson"].get("items"):
            out.append((p, got["lesson"]))
    return out


def exam_settings(subject: str, kit: str = ROOT) -> Dict[str, Any]:
    """The plan's subject "exam" object (optional; the planning step writes it from the real exams), else its
    "exam_formats", else defaults: {formats, minutes 45, points 10, exercises None, level None}."""
    ps = plan_subject(subject, kit)
    ex = ps.get("exam") if isinstance(ps.get("exam"), dict) else {}
    formats = ex.get("formats") if isinstance(ex.get("formats"), dict) else ps.get("exam_formats")
    formats = {k: float(v) for k, v in (formats or {}).items()
               if isinstance(k, str) and isinstance(v, (int, float)) and not isinstance(v, bool) and v >= 0}
    num = lambda v, lo, hi, d: v if isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi else d  # noqa: E731
    return {"formats": formats, "minutes": int(num(ex.get("minutes"), 5, 240, 45)),
            "points": float(num(ex.get("points"), 1, 100, 10)), "exercises": num(ex.get("exercises"), 1, 12, None),
            "level": ex.get("level") if isinstance(ex.get("level"), str) and ex["level"].strip() else None}


def _weight(typ: str, formats: Dict[str, float], spec: Optional[Dict[str, Any]]) -> float:
    import slk_lesson
    if spec is None or slk_lesson.is_display(spec):
        return 0.0
    if formats:
        return formats.get(typ, 0.0)
    if typ in NOT_FROM_LESSONS:
        return 0.0
    return DEFAULT_WEIGHTS.get(typ, 1.0)


def pick(lessons: List[Dict[str, Any]], formats: Dict[str, float], n: int, seed: str) -> List[Tuple[int, Dict[str, Any]]]:
    """n exercises from the lessons' own items: every lesson in turn (the exam covers them all), the kind with the
    highest weight that the exam has used the least (variety, as on the real exams); a 0-weight kind only for a lesson
    with nothing else. Deterministic for a seed. -> [(lesson index, item)] in lesson order."""
    reg = F.registry()
    rng = random.Random(seed)
    cands: List[List[Tuple[float, float, Dict[str, Any]]]] = []
    for L in lessons:
        cs = []
        for it in L.get("items") or []:
            if not isinstance(it, dict) or not isinstance(it.get("type"), str):
                continue
            spec = reg.get(it["type"])
            w = _weight(it["type"], formats, spec)
            if spec is not None and not (spec.get("answer") == "none") and it["type"] not in NOT_FROM_LESSONS:
                cs.append((w, rng.random(), it))
        if cs and all(c[0] <= 0 for c in cs):
            cs = [(0.1, r, it) for _, r, it in cs]
        cands.append([c for c in cs if c[0] > 0])
    used: Dict[str, int] = {}
    chosen: List[Tuple[int, Dict[str, Any]]] = []
    taken = set()
    rounds = 0
    while len(chosen) < n and any(cands) and rounds < 50:
        rounds += 1
        for k, cs in enumerate(cands):
            if len(chosen) >= n:
                break
            left = [c for c in cs if id(c[2]) not in taken]
            if not left:
                continue
            best = max(left, key=lambda c: (c[0] * (0.45 ** used.get(c[2]["type"], 0)), c[1]))
            taken.add(id(best[2]))
            used[best[2]["type"]] = used.get(best[2]["type"], 0) + 1
            chosen.append((k, best[2]))
        if all(not [c for c in cs if id(c[2]) not in taken] for cs in cands):
            break
    order = {id(it): i for i, (_, it) in enumerate(chosen)}
    return sorted(chosen, key=lambda x: (x[0], order[id(x[1])]))


def read_exam_file(subject: str, kit: str = ROOT) -> Dict[str, Any]:
    """subjects/<subject>/exam.json (optional, small, written by the assistant): {"title"?, "minutes"?, "items": [items
    of the kit's kinds, "skill" optional]}. Checked like a lesson (schemas, the app's own checks, the Qur'an rule).
    -> {"exists", "items", "title", "minutes", "problems": [text]}"""
    path = os.path.join(kit, "subjects", subject, EXAM_FILE)
    out: Dict[str, Any] = {"exists": os.path.isfile(path), "items": [], "title": None, "minutes": None, "problems": [],
                           "path": path}
    if not out["exists"]:
        return out
    raw = _json(path)
    if not isinstance(raw, dict) or not isinstance(raw.get("items"), list):
        out["problems"].append("%s: expected {\"items\": [...]} (python3 slk.py card exam)" % EXAM_FILE)
        return out
    out["title"] = raw.get("title") if isinstance(raw.get("title"), str) and raw["title"].strip() else None
    m = raw.get("minutes")
    out["minutes"] = m if isinstance(m, int) and not isinstance(m, bool) and 5 <= m <= 240 else None
    items = []
    for k, it in enumerate(raw["items"]):
        if isinstance(it, dict):
            it = dict(it)
            it.setdefault("id", "x%d" % (k + 1))
            it.setdefault("skill", "EX")
            items.append(it)
    lang = raw.get("lang") if raw.get("lang") in ("ar", "fr", "en") else "ar"
    lesson = {"slk": 1, "kind": "lesson", "id": "xx/exam/%s/mock" % re.sub(r"[^a-z0-9-]", "-", subject.lower()),
              "version": "1.0.0", "title": "exam", "lang": lang, "dir": "rtl" if lang == "ar" else "ltr",
              "skills": [{"id": "EX", "name": "exam"}], "items": items}
    text = json.dumps(lesson, ensure_ascii=False)
    import slk_lesson
    r = slk_lesson.load(text, F.registry())
    try:
        sys.path.insert(0, ROOT)
        import slk as S  # the same checks as `slk.py check` (the app's own, the Qur'an rule)
        S._app_checks(text, r, None)
    except Exception as exc:  # pragma: no cover - the checks never stop the exam
        out["problems"].append("the app's checks did not run: %s" % exc)
    for rej in r.get("rejected") or []:
        for e in rej.get("errors") or []:
            out["problems"].append("%s item %s: %s (fix: %s)" % (EXAM_FILE, rej.get("id"), e.get("got"), e.get("fix")))
    ok = set(r.get("accepted") or [])
    out["items"] = [it for it in ((r.get("lesson") or {}).get("items") or []) if it.get("id") in ok]
    return out


def _prefix_media(it: Dict[str, Any], pre: str) -> Dict[str, Any]:
    it = json.loads(json.dumps(it))
    if isinstance(it.get("media"), dict) and isinstance(it["media"].get("image"), str):
        it["media"]["image"] = pre + it["media"]["image"]
    if isinstance(it.get("image"), str):
        it["image"] = pre + it["image"]
    return it


def exam(subject: str, kit: str = ROOT, seed: Optional[str] = None, out: Optional[str] = None, pdf: bool = False,
         say=print) -> Dict[str, Any]:
    """-> {"ok", "html", "pdf", "key_pdf", "seed", "exercises", "minutes", "note", "problems"}"""
    res: Dict[str, Any] = {"ok": False, "html": None, "pdf": None, "key_pdf": None, "seed": None, "exercises": 0,
                           "note": "", "problems": []}
    lessons = subject_lessons(subject, kit)
    xf = read_exam_file(subject, kit)
    res["problems"] = list(xf["problems"])
    if not lessons and not xf["items"]:
        res["note"] = ("no lesson of %s is ready (subjects/%s/<unit>/lesson.json): make the lessons first" % (subject, subject))
        return res
    cfg = exam_settings(subject, kit)
    seed = _seed(seed, "exam")
    if not re.match(r"^[A-Za-z0-9._-]{1,40}$", seed):
        res["note"] = "--seed: letters, digits, . _ - only (at most 40)"
        return res
    n = cfg["exercises"] or min(6, max(3, len(lessons) + 1))
    n = min(6, max(len(lessons), int(n) - len(xf["items"])))  # every lesson once at least, the exam file's items besides
    chosen = pick([L for _, L in lessons], cfg["formats"], n, seed)
    assets: Dict[str, str] = {}
    page_lessons = []
    for k, (path, L) in enumerate(lessons):
        pre = "L%d/" % k
        for rel, url in SUM.pictures(L, os.path.dirname(path)).items():
            assets[pre + rel] = url
        page_lessons.append(dict(L, items=[_prefix_media(it, pre) for it in L.get("items") or []]))
    exercises = []
    for i, (k, it) in enumerate(chosen):
        exercises.append({"lesson": k, "item": _prefix_media(it, "L%d/" % k), "seed": "%s-%d" % (seed, i + 1)})
    for j, it in enumerate(xf["items"]):
        exercises.append({"lesson": None, "item": it, "seed": "%s-x%d" % (seed, j + 1), "oral": it.get("type") == "read_aloud"})
    # the exam's own pictures sit next to exam.json
    assets.update(SUM.pictures({"items": xf["items"]}, os.path.join(kit, "subjects", subject)))
    first = lessons[0][1] if lessons else {"lang": "ar"}
    lang, direction = _lang(first)
    import slk_library as LB
    name = (LB.SUBJECTS.get(subject) or {}).get(lang) or subject
    data = {"lang": lang, "dir": direction, "digits": first.get("digits") or "western", "subject": name,
            "level": cfg["level"], "title": xf["title"], "minutes": xf["minutes"] or cfg["minutes"], "total": cfg["points"],
            "seed": seed, "code": "%s · %s · #%s" % (name, WORDS.get(lang, WORDS["en"])["mock"], seed.replace("exam-", "")),
            "exercises": exercises, "lessons": page_lessons, "assets": assets}
    used = F.used_types([e["item"] for e in exercises] + [it for L in page_lessons for it in L.get("items") or []])
    title = "%s — %s" % (name, xf["title"] or WORDS.get(lang, WORDS["en"])["mock"])
    path = out or os.path.join(kit, "subjects", subject, "exam.html")
    err = _write(path, page("exam", data, title, lang, direction, used))
    if err:
        res["note"] = err
        return res
    res.update({"ok": True, "html": path, "seed": seed, "exercises": len(exercises), "minutes": data["minutes"],
                "kinds": [e["item"].get("type") for e in exercises], "formats": cfg["formats"] or None})
    if pdf:
        r = _pdfs(path, True)
        stem = os.path.splitext(path)[0]
        res["pdf"] = stem + ".pdf" if stem + ".pdf" in r["files"] else None
        res["key_pdf"] = stem + "-key.pdf" if stem + "-key.pdf" in r["files"] else None
        res["note"] = r["note"]
        res["ok"] = r["ok"] or r["note"].startswith("no Chromium")
    return res


# ------------------------------------------------------------------ the writing sheet

def _wrap(text: str, width: int = 40) -> List[str]:
    """A text cut into lines of about `width` letters at spaces (the words are never changed)."""
    lines: List[str] = []
    for para in str(text).split("\n"):
        cur = ""
        for w in para.split():
            plain = re.sub("[ؐ-ًؚ-ٰٟۖ-ۭ]", "", cur + " " + w).strip()
            if cur and len(plain) > width:
                lines.append(cur)
                cur = w
            else:
                cur = (cur + " " + w).strip()
        if cur:
            lines.append(cur)
    return lines


def _trace_items(text: str, title: Optional[str], base: str) -> List[Dict[str, Any]]:
    lines = _wrap(text)
    out = []
    for i in range(0, len(lines), 6):
        it: Dict[str, Any] = {"id": "%s-%d" % (base, i // 6 + 1), "skill": "W", "type": "trace_write", "text": "\n".join(lines[i:i + 6])}
        if title and i == 0:
            it["title"] = title[:80]
        out.append(it)
    return out


def writing_items(lesson: Dict[str, Any]) -> List[Dict[str, Any]]:
    """The writing sheet's items: each quran item as task write (10 verses at most a sheet item: the verified text),
    a copy_text holding Qur'an text found in the bundled text the same way (never its typed letters), other texts to
    copy and trace_write items as they are; with none of these, the lesson's key definitions (fact: front, back) and,
    last, its skills' summaries."""
    import slk_quran as Q
    out: List[Dict[str, Any]] = []
    items = [it for it in lesson.get("items") or [] if isinstance(it, dict)]

    def quran(su: int, a: int, b: int, base: str) -> None:
        for k, x in enumerate(range(a, b + 1, 10)):
            out.append({"id": "%s-q%d" % (base, k + 1), "skill": "W", "type": "quran", "surah": su, "from": x,
                        "to": min(b, x + 9), "task": "write"})
    for it in items:
        t = it.get("type")
        if t == "quran" and isinstance(it.get("surah"), int):
            vs = Q.verses(it["surah"])
            if vs:
                quran(it["surah"], it.get("from") or 1, it.get("to") or len(vs), str(it.get("id")))
        elif t == "copy_text" and isinstance(it.get("text"), str):
            runs = Q.find(it["text"])
            if runs:
                for su, a, b in runs:
                    quran(su, a, b, str(it.get("id")))
            elif it.get("quran") is not True:
                out.extend(_trace_items(it["text"], it.get("title"), str(it.get("id"))))
        elif t == "trace_write":
            out.append(dict(it, skill="W"))
    if not out:
        facts = [it for it in items if it.get("type") == "fact" and isinstance(it.get("back"), str)]
        for it in facts[:4]:
            out.extend(_trace_items(it["back"], it.get("front") if isinstance(it.get("front"), str) else None, str(it.get("id"))))
    if not out:
        for s in lesson.get("skills") or []:
            if isinstance(s, dict) and isinstance(s.get("summary"), str) and s["summary"].strip():
                out.extend(_trace_items(s["summary"], s.get("name"), "s-" + str(s.get("id"))))
    return out[:6]


def wants_writing(lesson_path: str, kit: Optional[str] = None) -> bool:
    """The plan says this lesson is written («مكتوبة», « écrit », "written") in its requirements, or the lesson's
    skills say so in the teacher's words."""
    unit = os.path.dirname(os.path.abspath(lesson_path))
    subj = os.path.dirname(unit)
    kit = kit or os.path.dirname(os.path.dirname(subj))
    if os.path.basename(os.path.dirname(subj)) == "subjects":
        for l in plan_subject(os.path.basename(subj), kit).get("lessons") or []:
            if isinstance(l, dict) and l.get("unit") == os.path.basename(unit):
                if any(isinstance(r, str) and WRITTEN.search(r) for r in l.get("requirements") or []):
                    return True
    les = _json(lesson_path)
    for s in (les or {}).get("skills") or [] if isinstance(les, dict) else []:
        if isinstance(s, dict) and isinstance(s.get("teacher_wording"), str) and WRITTEN.search(s["teacher_wording"]):
            return True
    return False


def writing(lesson_path: str, seed: Optional[str] = None, out: Optional[str] = None, pdf: bool = False) -> Dict[str, Any]:
    """-> {"ok", "html", "pdf", "items", "note"}"""
    res: Dict[str, Any] = {"ok": False, "html": None, "pdf": None, "items": 0, "note": ""}
    got = F.load_lesson(lesson_path)
    L = got["lesson"]
    if not L:
        res["note"] = got["error"]
        return res
    items = writing_items(L)
    if not items:
        res["note"] = "nothing to write in this lesson (no Qur'an item, text to copy, definition or skill summary)"
        return res
    lang, direction = _lang(L)
    word = WORDS.get(lang, WORDS["en"])["writing"]
    sheet = {"slk": 1, "kind": "lesson", "id": L.get("id") or "xx/1/x/x", "version": L.get("version") or "1.0.0",
             "title": "%s — %s" % (L.get("title") or "", word), "lang": lang, "dir": direction,
             "digits": L.get("digits") or "western", "skills": [{"id": "W", "name": word}], "items": items}
    seed = _seed(seed, "w")
    data = {"lesson": sheet, "seed": seed, "lang": lang, "dir": direction, "code": "%s · %s" % (L.get("id") or "", word)}
    path = out or os.path.join(os.path.dirname(os.path.abspath(lesson_path)), "writing.html")
    err = _write(path, page("writing", data, sheet["title"], lang, direction, F.used_types(items)))
    if err:
        res["note"] = err
        return res
    res.update({"ok": True, "html": path, "items": len(items), "kinds": sorted(set(i["type"] for i in items))})
    if pdf:
        r = _pdfs(path, False)
        res["pdf"] = r["files"][0] if r["files"] else None
        res["note"] = r["note"]
        res["ok"] = r["ok"] or r["note"].startswith("no Chromium")
    return res


# ------------------------------------------------------------------ the subject summary

def subject(subject_id: str, kit: str = ROOT, out: Optional[str] = None, pdf: bool = False) -> Dict[str, Any]:
    """-> {"ok", "html", "pdf", "lessons", "note"}"""
    res: Dict[str, Any] = {"ok": False, "html": None, "pdf": None, "lessons": 0, "note": ""}
    lessons = subject_lessons(subject_id, kit, exam_only=False)
    if not lessons:
        res["note"] = "no lesson of %s is ready (subjects/%s/<unit>/lesson.json)" % (subject_id, subject_id)
        return res
    first = lessons[0][1]
    lang, direction = _lang(first)
    import slk_library as LB
    name = (LB.SUBJECTS.get(subject_id) or {}).get(lang) or subject_id
    data = {"lang": lang, "dir": direction, "digits": first.get("digits") or "western", "subject": name,
            "lessons": [L for _, L in lessons], "code": "%s · %s" % (subject_id, WORDS.get(lang, WORDS["en"])["summary"])}
    used = F.used_types([it for _, L in lessons for it in L.get("items") or []])
    path = out or os.path.join(kit, "subjects", subject_id, "subject-summary.html")
    err = _write(path, page("subject", data, "%s — %s" % (name, WORDS.get(lang, WORDS["en"])["summary"]), lang, direction, used))
    if err:
        res["note"] = err
        return res
    res.update({"ok": True, "html": path, "lessons": len(lessons)})
    if pdf:
        r = _pdfs(path, False)
        res["pdf"] = r["files"][0] if r["files"] else None
        res["note"] = r["note"]
        res["ok"] = r["ok"] or r["note"].startswith("no Chromium")
    return res


def subject_files(subject_id: str, kit: str = ROOT) -> Dict[str, str]:
    """The subject's papers that exist, as paths from KIT/library/ (the revision page links them)."""
    base = os.path.join(kit, "subjects", subject_id)
    out = {}
    for key, names in (("review", ("review/film.html",)), ("exam", ("exam.pdf", "exam.html")),
                       ("exam_key", ("exam-key.pdf", "exam.html?part=key")),
                       ("subject_summary", ("subject-summary.pdf", "subject-summary.html"))):
        for n in names:
            if os.path.isfile(os.path.join(base, n.split("?")[0])):
                out[key] = "../subjects/%s/%s" % (subject_id, n)
                break
    return out
