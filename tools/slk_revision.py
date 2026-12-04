"""The revision page (KIT/library/index.html): the parent's one place for a whole revision (contract section 8.15).
Python 3.9 stdlib only.

Written from the plan (library/plan.json) and each unit's state.json: subjects -> lessons in the plan's order ->
ready / being made / to do -> film · summary · test · answers · writing sheet · the lesson's page, the teacher's
notes, the exam date; under each subject's name its papers when made (the mock exam, its key, the one-page summary:
tools/slk_papers.py). `slk.py plan check` writes it when the plan is OK, `slk.py plan page` writes and opens it, and `slk.py make`
refreshes it after each lesson of the plan and opens it in place of the unit's page. A static page (no script):
it opens from the file system and works offline; every text is escaped. The studyloopkit.org mark at the foot
(slk_registry.brand, twin of SLK.kit.brand) like the other pages.
"""
from __future__ import annotations

import datetime
import html as H
import json
import os
import re
import sys
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_library as LB  # noqa: E402

PAGE = "index.html"

WORDS: Dict[str, Dict[str, str]] = {
    "ar": {"kicker": "مراجعة طفلكم", "title": "صفحة المراجعة", "ready": "جاهز", "making": "قيد الإعداد",
           "todo": "لم يبدأ بعد", "new": "جديد", "film": "الفيلم", "summary": "الملخّص", "check": "الاختبار",
           "key": "الحلّ", "page": "صفحة الدرس", "teacher": "ما طلبه المعلّم", "exam": "الاختبار يوم %s",
           "days": "بعد %d يومًا", "today": "اليوم", "past": "مضى", "count": "%d من %d دروس جاهزة",
           "not_exam": "ليس في الاختبار", "next": "الدرس التالي: %s", "done": "كلّ دروس المراجعة جاهزة.",
           "continue": "لمتابعة المراجعة قولوا لمساعدكم: «تابع المراجعة».",
           "how": "لكلّ درس جاهز: شاهدوا الفيلم مع طفلكم، واطبعوا الملخّص والاختبار. يجيب طفلكم وحده، ثمّ أرسلوا صور "
                  "الورقة إلى مساعدكم.",
           "app": "افتح التطبيق", "app_sub": "كلّ الدروس الجاهزة للتدرّب",
           "app_dead": "إن لم ينفتح: قولوا لمساعدكم «افتح حلقة المراجعة».", "html": "(صفحة تُطبع)",
           "requirement": "مطلوب", "writing": "ورقة الكتابة", "mock": "اختبار تجريبي", "mock_key": "حلّ الاختبار التجريبي", "review": "فيلم المراجعة",
           "subject_summary": "ملخّص المادّة (صفحة واحدة)", "status": "الحالة", "then": "ثمّ: %s", "more": "دروس أخرى لم تبدأ بعد: %d",
           "ask": "دروس قائمة المعلّم جاهزة. سيسألكم مساعدكم هل يُكمل الدروس الأخرى (%d).",
           "done_list": "كلّ دروس قائمة المعلّم جاهزة.",
           "no_date": "تاريخ الاختبار غير معروف: أخبروا مساعدكم به (مثلًا «الاختبار يوم 14 ديسمبر») ليظهر هنا."},
    "fr": {"kicker": "La révision de votre enfant", "title": "La révision", "ready": "prête", "making": "en cours",
           "todo": "à faire", "new": "nouveau", "film": "Film", "summary": "Résumé", "check": "Test",
           "key": "Corrigé", "page": "Page de la leçon", "teacher": "Ce que l'enseignant a demandé",
           "exam": "Examen le %s", "days": "dans %d jours", "today": "aujourd'hui", "past": "passé",
           "count": "%d leçons prêtes sur %d", "not_exam": "pas à l'examen", "next": "Leçon suivante : %s",
           "done": "Toutes les leçons de la révision sont prêtes.",
           "continue": "Pour continuer, dites à votre assistant : « continue la révision ».",
           "how": "Pour chaque leçon prête : regardez le film avec votre enfant, imprimez le résumé et le test. "
                  "L'enfant répond seul, puis envoyez les photos de la feuille à votre assistant.",
           "app": "Ouvrir l'application", "app_sub": "toutes les leçons prêtes, pour s'entraîner",
           "app_dead": "Si elle ne s'ouvre pas : dites à votre assistant « ouvre Study Loop ».",
           "html": "(page à imprimer)", "requirement": "demandé", "writing": "Fiche d'écriture", "mock": "Examen blanc", "review": "Film de révision",
           "mock_key": "Corrigé de l'examen blanc", "subject_summary": "Résumé de la matière (une page)", "status": "état", "then": "Ensuite : %s",
           "more": "%d autres leçons à faire",
           "ask": "Les leçons de la liste de l'enseignant sont prêtes. Votre assistant vous demande s'il continue avec les %d autres.",
           "done_list": "Toutes les leçons de la liste de l'enseignant sont prêtes.",
           "no_date": "Date de l'examen inconnue : dites-la à votre assistant (« l'examen est le 14 décembre »)."},
    "en": {"kicker": "Your child's revision", "title": "The revision", "ready": "ready", "making": "being made",
           "todo": "to do", "new": "new", "film": "Film", "summary": "Summary", "check": "Test", "key": "Answers",
           "page": "Lesson page", "teacher": "What the teacher asked for", "exam": "Exam on %s",
           "days": "in %d days", "today": "today", "past": "past", "count": "%d of %d lessons ready",
           "not_exam": "not on the exam", "next": "Next lesson: %s", "done": "Every lesson of the revision is ready.",
           "continue": "To go on, tell your assistant: \"continue the revision\".",
           "how": "For each ready lesson: watch the film with your child, print the summary and the test. The child "
                  "answers alone, then send photos of the sheet to your assistant.",
           "app": "Open the app", "app_sub": "every ready lesson, to practise",
           "app_dead": "If it does not open, tell your assistant: \"open Study Loop\".", "html": "(page to print)",
           "requirement": "asked", "writing": "Writing sheet", "mock": "Mock exam", "mock_key": "Mock exam answers", "review": "Review film",
           "subject_summary": "Subject summary (one page)", "status": "status", "then": "Then: %s", "more": "%d more lessons to do",
           "ask": "The lessons on the teacher's list are ready. Your assistant asks you whether to go on with the other %d.",
           "done_list": "Every lesson on the teacher's list is ready.",
           "no_date": "Exam date not known: tell your assistant (\"the exam is on 14 December\") and it shows here."},
}

ICON = {"ready": "✓", "making": "◐", "todo": "○"}


def _json(path: str) -> Any:
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError, UnicodeDecodeError):
        return None


def page_path(kit: str = ROOT) -> str:
    return os.path.join(LB.lib_dir(kit), PAGE)


def lesson_rows(plan: Any, kit: str = ROOT) -> List[Dict[str, Any]]:
    """The plan's lessons in order, each with its status, its ready files (paths from library/) and its state."""
    rows = []
    for l in LB.lessons_in_order(plan):
        row = dict(l)
        row["status"] = LB.lesson_status(kit, l["subject"], l["unit"])
        unit = os.path.join(kit, "subjects", l["subject"], l["unit"])
        st = _json(os.path.join(unit, "state.json"))
        st = st if isinstance(st, dict) else {}
        files = st.get("files") if row["status"] == "ready" and isinstance(st.get("files"), dict) else {}
        base = "../subjects/%s/%s/" % (l["subject"], l["unit"])
        row["links"] = {k: base + v for k, v in files.items() if isinstance(v, str) and v and ".." not in v
                        and not v.startswith("/")}
        if row["status"] == "ready" and os.path.isfile(os.path.join(unit, "index.html")):
            row["links"]["page"] = base + "index.html"
        row["app"] = st.get("app") if isinstance(st.get("app"), str) and st["app"].startswith("http://127.0.0.1:") else None
        try:
            row["mtime"] = os.path.getmtime(os.path.join(unit, "state.json"))
        except OSError:
            row["mtime"] = 0.0
        rows.append(row)
    return rows


def next_lesson(rows: List[Dict[str, Any]], plan: Any = None) -> Optional[Dict[str, Any]]:
    """The lesson to make next: one already being made first (a new conversation finishes it), then the exam's
    lessons in order, then the rest. With the plan: its "scope" (plan_step); None while the parent is to be asked."""
    if plan is not None:
        return plan_step(rows, plan)["next"]
    for test in (lambda x: x["status"] == "making", lambda x: x["status"] == "todo" and x["on_exam"] is True,
                 lambda x: x["status"] != "ready"):
        for x in rows:
            if test(x):
                return x
    return None


def plan_step(rows: List[Dict[str, Any]], plan: Any) -> Dict[str, Any]:
    """list-first: the lessons of the teacher's list (on_exam true) first; after that batch, ONE question to the parent
    before the rest, unless the plan's "scope" holds the parent's own word:
      (none)  the list, then ask        "all"   everything, no question
      "list"  the teacher's list only    ["history", "arabic/plurals"]  only those subjects or lessons, no question
    No lesson on the list (no teacher's list): everything, no question.
    -> {"next": row or None, "ask": bool, "rest": [rows left after the list], "done": bool}"""
    scope = plan.get("scope") if isinstance(plan, dict) else None
    if isinstance(scope, list):
        want = {x for x in scope if isinstance(x, str)}
        mine = [x for x in rows if x["subject"] in want or "%s/%s" % (x["subject"], x["unit"]) in want]
    else:
        mine = list(rows)
    out: Dict[str, Any] = {"next": None, "ask": False, "rest": [], "done": False}
    making = [x for x in rows if x["status"] == "making"]  # a lesson begun is finished, whatever the scope
    listed = [x for x in mine if x["status"] == "todo" and x["on_exam"] is True]
    if making or listed:
        out["next"] = (making or listed)[0]
        return out
    rest = [x for x in mine if x["status"] != "ready"]
    out["rest"] = rest
    if not rest or scope == "list":
        out["done"] = True
    elif scope is None and any(x["on_exam"] is True for x in rows):
        out["ask"] = True
    else:
        out["next"] = rest[0]
    return out


def text_dir(text: str) -> str:
    """"rtl" when most letters are Arabic, else "ltr". A note that only STARTS with an Arabic word («مكتوبة» (written):
    the lesson …) stays left to right: a plain <bdi> takes its first letter's direction and turns the English around."""
    ar = sum(1 for ch in text if "\u0600" <= ch <= "\u06ff" or "\u0750" <= ch <= "\u077f" or "\ufb50" <= ch <= "\ufeff")
    lat = sum(1 for ch in text if ch.isalpha() and ch < "\u0250")
    return "rtl" if ar > lat else "ltr"


_QUOTED = re.compile(r"«[^«»]*»")


def note_html(text: str) -> str:
    """One teacher's note, escaped, in its own direction; a «quoted» word in the other script gets its own <bdi>, or a
    left-to-right note shows its closing » mirrored (guillemets mirror, and the browser pairs them with nothing)."""
    d, out, at = text_dir(text), [], 0
    for m in _QUOTED.finditer(text):
        out.append(H.escape(text[at:m.start()]))
        q = H.escape(m.group(0))
        out.append(q if text_dir(m.group(0)) == d else '<bdi dir="%s">%s</bdi>' % (text_dir(m.group(0)), q))
        at = m.end()
    out.append(H.escape(text[at:]))
    return '<bdi dir="%s">%s</bdi>' % (d, "".join(out))


def _subject_name(sid: str, lang: str, man: Optional[Dict[str, Any]]) -> str:
    if sid in LB.SUBJECTS:
        return LB.SUBJECTS[sid].get(lang) or LB.SUBJECTS[sid]["en"]
    s = ((man or {}).get("subjects") or {}).get(sid) or {}
    return str(s.get("name") or sid)


def _days(n: int, lang: str, w: Dict[str, str]) -> str:
    if lang == "ar":  # Arabic counts: يومين, 3-10 أيام, 11+ يومًا
        return {1: "غدًا", 2: "بعد يومين"}.get(n) or ("بعد %d أيام" % n if n <= 10 else "بعد %d يومًا" % n)
    if n == 1:
        return {"fr": "demain", "en": "tomorrow"}.get(lang, "tomorrow")
    return w["days"] % n


def _exam_line(date: Any, w: Dict[str, str], today: datetime.date, lang: str = "en") -> str:
    """HTML: the exam date (kept left to right inside Arabic text) and how far it is."""
    if not isinstance(date, str):
        return ""
    try:
        d = datetime.date(*[int(x) for x in date.split("-")])
    except (ValueError, TypeError):
        return ""
    n = (d - today).days
    when = w["today"] if n == 0 else w["past"] if n < 0 else _days(n, lang, w)
    return "%s · %s" % (H.escape(w["exam"]).replace("%s", '<bdi dir="ltr">%s</bdi>' % H.escape(date)), H.escape(when))


def page_html(plan: Dict[str, Any], rows: List[Dict[str, Any]], man: Optional[Dict[str, Any]] = None,
              just: Optional[Tuple[str, str]] = None, today: Optional[datetime.date] = None, kit: str = ROOT) -> str:
    lang = plan.get("lang") if isinstance(plan.get("lang"), str) and plan["lang"] in WORDS else "en"
    w = WORDS[lang]
    direction = "rtl" if lang == "ar" else "ltr"
    today = today or datetime.date.today()
    e = H.escape
    ready = sum(1 for r in rows if r["status"] == "ready")
    total = len(rows)
    out: List[str] = []
    exam = _exam_line(plan.get("exam_date"), w, today, lang)
    pct = int(round(100.0 * ready / total)) if total else 0
    out.append('<p class="count"><b>%s</b>%s</p>' % (e(w["count"] % (ready, total)),
                                                     (' <span class="exam">%s</span>' % exam) if exam else ""))
    out.append('<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="%d" aria-valuenow="%d">'
               '<i style="width:%d%%"></i></div>' % (total, ready, pct))
    if not exam and total and ready < total:
        out.append('<p class="note">%s</p>' % e(w["no_date"]))
    step = plan_step(rows, plan)
    nxt = step["next"]
    q = (lambda t: "«%s»" % t) if lang != "en" else (lambda t: "“%s”" % t)
    if step["ask"]:
        out.append('<p class="next">%s</p>' % e(w["ask"] % len(step["rest"])))
    elif step["done"] and step["rest"]:
        out.append('<p class="next">%s</p>' % e(w["done_list"]))
    elif nxt:
        out.append('<p class="next">%s</p>' % e(w["next"] % q(nxt["title"])))
        # the work order goes from subject to subject: the two lessons after the next one, as the assistant will make them
        later = [r for r in rows if r["status"] != "ready" and r is not nxt][:2]
        if later:
            out.append('<p class="note">%s</p>' % e(w["then"] % "، ".join(q(r["title"]) for r in later)
                                                     if lang == "ar" else w["then"] % ", ".join(q(r["title"]) for r in later)))
    else:
        out.append('<p class="next">%s</p>' % e(w["done"]))
    apps = sorted((r for r in rows if r["app"]), key=lambda r: -r["mtime"])
    if apps:
        out.append('<a class="card app" href="%s"><span class="ic" aria-hidden="true">▶</span><span class="tx"><b>%s</b>'
                   '<small>%s</small></span></a><p class="note">%s</p>' % (e(apps[0]["app"]), e(w["app"]), e(w["app_sub"]),
                                                                           e(w["app_dead"])))
    teacher = plan.get("teacher") if isinstance(plan.get("teacher"), dict) else {}
    notes = [n for n in LB._list(teacher.get("notes")) if isinstance(n, str) and n.strip()]
    if notes:
        # the bullet stays on the page's side; a note in another language keeps its own direction inside <bdi>
        out.append('<section class="teacher"><h2>%s</h2><ul>%s</ul></section>' % (
            e(w["teacher"]), "".join('<li>%s</li>' % note_html(n) for n in notes)))
    # subjects in the plan's order, each with its lessons in the plan's order
    order: List[str] = []
    for s in LB._list(plan.get("subjects")):
        if isinstance(s, dict) and isinstance(s.get("id"), str) and s["id"] not in order:
            order.append(s["id"])
    for r in rows:
        if r["subject"] not in order:
            order.append(r["subject"])
    labels = (("film", w["film"]), ("summary", w["summary"]), ("check", w["check"]), ("check_key", w["key"]),
              ("writing", w["writing"]), ("page", w["page"]))
    for sid in order:
        mine = [r for r in rows if r["subject"] == sid]
        if not mine:
            continue
        done = sum(1 for r in mine if r["status"] == "ready")
        items, folded = [], []
        shown_todo = 0
        for r in mine:
            is_new = just is not None and (r["subject"], r["unit"]) == tuple(just) and r["status"] == "ready"
            links = []
            for key, label in labels:
                href = r["links"].get(key)
                if href:
                    links.append('<a href="%s"%s>%s</a>' % (e(href), ' title="%s"' % e(w["html"]) if href.split("?")[0].endswith(".html")
                                                             and key in ("summary", "check", "check_key", "writing") else "", e(label)))
            req = "".join('<span class="req" title="%s">%s</span>' % (e(w["requirement"]), e(x)) for x in r["requirements"])
            # lessons not started yet fold away after the first one of the subject (or the next lesson): a short page
            fold = r["status"] == "todo" and r is not nxt and shown_todo >= 1
            shown_todo += 1 if r["status"] == "todo" else 0
            (folded if fold else items).append(
                '<li class="lesson %s%s" id="%s"><span class="st" title="%s">%s</span><div class="body">'
                '<div class="ttl"><b dir="auto">%s</b>%s%s%s</div><div class="sub">%s</div>'
                '%s</div></li>' % (
                    r["status"], " new" if is_new else "", e("%s-%s" % (r["subject"], r["unit"])), e(w["status"]),
                    ICON[r["status"]], e(r["title"]),
                    ('<span class="badge">%s</span>' % e(w["new"])) if is_new else "", req,
                    '<span class="off">%s</span>' % e(w["not_exam"]) if r["on_exam"] is False else "",
                    e(w[r["status"]]),
                    ('<nav class="links">%s</nav>' % " ".join(links)) if links else ""))
        more = ('<details><summary>%s</summary><ol>%s</ol></details>' % (e(w["more"] % len(folded)), "".join(folded))
                if folded else "")
        # the subject's review film (slk.py review) and papers (slk.py exam, summary --subject: tools/slk_papers.py)
        import slk_papers as PP
        sf = PP.subject_files(sid, kit)
        papers = " ".join('<a href="%s">%s</a>' % (e(sf[k]), e(("🎬 " if k == "review" else "") + w[label])) for k, label in (
            ("review", "review"), ("exam", "mock"), ("exam_key", "mock_key"), ("subject_summary", "subject_summary")) if sf.get(k))
        out.append('<section class="subject"><h2><span dir="auto">%s</span> <small><bdi dir="ltr">%d/%d</bdi></small></h2>%s<ol>%s</ol>%s</section>' % (
            e(_subject_name(sid, lang, man)), done, len(mine),
            ('<nav class="links papers">%s</nav>' % papers) if papers else "", "".join(items), more))
    out.append('<p class="note">%s</p>' % e(w["how"]))
    if nxt or step["ask"]:
        out.append('<p class="note">%s</p>' % e(w["continue"]))
    import slk_registry as R
    host = R.brand()
    foot = ('<footer class="brand"><a href="%s" dir="ltr" target="_blank" rel="noopener">%s</a></footer>'
            % (e(R.brand_url()), e(host))) if host else ""
    return """<!doctype html>
<html lang="%s" dir="%s">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Study Loop Kit (python3 slk.py plan page)">
<title>%s</title>
<style>
:root{--bg:#faf6ef;--ink:#2b2620;--muted:#6b6257;--card:#fff;--line:#e4dccd;--accent:#0b6e60;--soft:#e3f1ed;--warn:#8a4b08;--warnbg:#fbecd6}
@media (prefers-color-scheme:dark){:root{--bg:#1d1a16;--ink:#f1ebe1;--muted:#b5ab9c;--card:#2a2620;--line:#3d372e;--accent:#5cc2ae;--soft:#1f3a34;--warn:#f3c37f;--warnbg:#3b2c17}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 system-ui,-apple-system,"Segoe UI","Geeza Pro","Noto Sans Arabic",Tahoma,sans-serif}
main{max-width:720px;margin:0 auto;padding:28px 16px 48px}
.kicker{margin:0;color:var(--muted);font-size:15px}
h1{margin:4px 0 14px;font-size:28px;line-height:1.3;color:var(--accent)}
h2{font-size:20px;margin:0 0 10px}h2 small{color:var(--muted);font-weight:400;font-size:15px}
.count{margin:0 0 8px}.exam{color:var(--warn);background:var(--warnbg);border-radius:8px;padding:2px 8px;margin-inline-start:8px;white-space:nowrap}
.bar{height:10px;background:var(--line);border-radius:6px;overflow:hidden;margin:0 0 12px}.bar i{display:block;height:100%%;background:var(--accent)}
.next{font-weight:600;margin:0 0 16px}
.card{display:flex;gap:14px;align-items:center;padding:14px 16px;margin:0 0 6px;background:var(--card);border:2px solid var(--line);border-radius:16px;color:inherit;text-decoration:none}
.card:hover,.card:focus-visible{border-color:var(--accent);outline:none}
.ic{font-size:24px;width:36px;text-align:center;flex:none}.tx{display:flex;flex-direction:column}.tx b{font-size:19px}.tx small{color:var(--muted);font-size:15px}
.teacher,.subject{background:var(--card);border:2px solid var(--line);border-radius:16px;padding:16px;margin:16px 0}
.teacher{border-color:var(--warn)}.teacher ul{margin:0;padding-inline-start:22px}
ol{list-style:none;margin:0;padding:0}
.lesson{display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--line)}.lesson:first-child{border-top:0;padding-top:0}
.st{flex:none;width:30px;height:30px;border-radius:50%%;display:grid;place-items:center;font-weight:700;background:var(--line);color:var(--muted)}
.ready .st{background:var(--accent);color:var(--card)}.making .st{background:var(--warnbg);color:var(--warn)}
.new{background:var(--soft);border-radius:12px;padding:12px 10px;margin:0 -10px}
.body{flex:1;min-width:0}.ttl b{font-size:18px}.sub{color:var(--muted);font-size:14px}
.badge,.req,.off{display:inline-block;font-size:13px;border-radius:8px;padding:0 8px;margin-inline-start:6px;vertical-align:2px}
.badge{background:var(--accent);color:var(--card)}.req{background:var(--warnbg);color:var(--warn)}.off{border:1px solid var(--line);color:var(--muted)}
.links{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.links a{color:var(--accent);border:1px solid var(--line);border-radius:10px;padding:6px 12px;text-decoration:none;font-size:15px;min-height:36px;display:inline-flex;align-items:center}
.links a:hover,.links a:focus-visible{border-color:var(--accent);outline:none}
.papers{margin:-4px 0 10px}.papers a{background:var(--soft);font-weight:600}
.note{color:var(--muted);font-size:15px;margin:6px 4px}
details{border-top:1px solid var(--line);padding-top:8px;margin-top:8px}summary{cursor:pointer;color:var(--muted);font-size:15px;min-height:32px}
details[open] summary{margin-bottom:8px}
.brand{margin:28px 0 0;text-align:center;font-size:13px}
.brand a{color:var(--muted);text-decoration:none;letter-spacing:.03em;display:inline-block;padding:12px 8px}
.brand a:hover,.brand a:focus-visible{text-decoration:underline}
@media print{.links,.app,.bar{display:none}}
</style>
</head>
<body>
<main>
<p class="kicker">%s</p>
<h1>%s</h1>
%s
%s
</main>
</body>
</html>
""" % (lang, direction, e(w["title"]), e(w["kicker"]), e(w["title"]), "\n".join(out), foot)


def build(kit: str = ROOT, just: Optional[Tuple[str, str]] = None, today: Optional[datetime.date] = None) -> Dict[str, Any]:
    """Write KIT/library/index.html from the plan. -> {"ok", "path", "ready", "total", "next", "note"}"""
    plan = LB.read_plan(kit)
    out: Dict[str, Any] = {"ok": False, "path": None, "ready": 0, "total": 0, "next": None, "note": ""}
    if not isinstance(plan, dict) or plan.get("__error__"):
        out["note"] = "no readable plan (library/plan.json)"
        return out
    rows = lesson_rows(plan, kit)
    path = page_path(kit)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(page_html(plan, rows, LB.read_manifest(kit), just, today, kit))
    os.replace(tmp, path)
    step = plan_step(rows, plan)
    nxt = step["next"]
    out.update({"ok": True, "path": path, "ready": sum(1 for r in rows if r["status"] == "ready"), "total": len(rows),
                "next": {k: nxt[k] for k in ("path", "title", "pages", "status", "requirements")} if nxt else None,
                "ask": len(step["rest"]) if step["ask"] else 0})
    return out


def progress_line(r: Dict[str, Any]) -> str:
    """One line for the assistant after a lesson: the plan's count and what comes next."""
    if not r.get("ok"):
        return ""
    if r["next"]:
        return "PLAN %d/%d ready; NEXT %s «%s» (go on by yourself: make it the same way)" % (
            r["ready"], r["total"], r["next"]["path"], r["next"]["title"])
    if r.get("ask"):
        return ("PLAN %d/%d ready: the teacher's list is done; ASK the parent ONE short question before the other %d "
                "lesson(s) (python3 %s plan next says how)" % (r["ready"], r["total"], r["ask"], os.path.join(ROOT, "slk.py")))
    return "PLAN DONE %d/%d ready: every lesson of the plan has its pack" % (r["ready"], r["total"])
