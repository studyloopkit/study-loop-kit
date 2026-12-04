"""Study Loop Kit - one review film per subject, assembled from its lesson films (the owner's decision review-film;
contract section 8.20). Python 3.9 stdlib only. No new writing by a model: every word comes from the lesson films,
the lessons and a few fixed sentences per language (an intro or outro line may be given).

    build(subject, kit, intro=None, outro=None, voice=True, frames=True) -> result

The film, in the order of the owner's hand-made review films (arabic/lib/hist1build.py chapters()):
  open      the title with the map of the parts (parts_map: one numbered pill per lesson)
  part k    each ready lesson in the plan's order (the exam's lessons first): its explain beats (book picture, rule,
            trick) and at most 2 practice beats with their questions (countdown, answer, star), its first beat opening
            with «part k / N» (parts_map; part_banner past 8 parts); the lesson's own film, shortened
  exam      the subject's mock exam (subjects/<s>/exam.html, made by slk.py exam when missing): each exercise as the
            exam sheet prints it, with the thinking time and no answer (beat "quiz": "ask")
  pause     the pause card: the child answers on the paper
  key       each exercise again, its answer shown, «made a mistake? go back to part k» (a part_banner with its pages)
  recap     each part's key rule, one line per part, and a stamp
Written to subjects/<s>/review/: review-lesson.json (the lessons' items and one skill per part; not a lesson file
the app lists), review-script.json, film.json + film.html (tools/slk_cmd_film.build: the voice, the look, the page),
sources/ and assets/audio/ (the lessons' photos and recorded clips, hard-linked: the same text gets the same clip),
frames/ (film-check) and youtube-chapters.txt (m:ss title, a chapter at least 10 s).
"""
from __future__ import annotations

import json
import os
import re
import shutil
import sys
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_film as F  # noqa: E402

FOLDER = "review"
LESSON_FILE = "review-lesson.json"
SCRIPT_FILE = "review-script.json"
CHAPTERS_FILE = "youtube-chapters.txt"
MAX_PRACTICE = 2        # practice beats kept per lesson (the questions' flow: countdown, answer, star)
MAX_PART_BEATS = 6      # beats kept per lesson: about 1-2 minutes
MAP_PARTS = 8           # parts_map draws 8 parts at most; more: a part_banner per part
CHAPTER_MIN = 10.0      # YouTube's shortest chapter (seconds)
DROP_FX = ("parts_map", "part_banner", "wipe", "page_turn", "stamp")  # the lesson film's own frame, replaced here
LESSER_FX = ("ken_burns", "highlight", "push_in", "spotlight", "boxed", "typewriter", "chalk_write")

ORD_AR = ["الأَوَّل", "الثّاني", "الثّالِث", "الرّابِع", "الخامِس", "السّادِس", "السّابِع", "الثّامِن", "التّاسِع", "العاشِر"]
WORDS: Dict[str, Dict[str, str]] = {
    "ar": {"title": "مُراجَعَةُ %s", "intro": "نُراجِعُ اليَوْمَ دُروسَ %s قَبْلَ الاِخْتِبار، دَرْسًا دَرْسًا، ثُمَّ نَحُلُّ "
           "اِخْتِبارًا تَجْريبِيًّا وَنُصَحِّحُهُ بِأَنْفُسِنا.",
           "ch_intro": "المُقَدِّمَة", "ch_practice": "تَدَرُّب", "ch_exam": "اِخْتِبارٌ تَجْريبِيّ", "ch_pause": "أُوقِفُ الفيديو",
           "ch_key": "أُصَحِّحُ بِنَفْسي", "ch_recap": "ماذا تَذَكَّرْنا؟",
           "exam_first": "الآنَ اِخْتِبارٌ تَجْريبِيٌّ مِثْلَ يَوْمِ الاِخْتِبار، التَّمْرينُ %s.", "exercise": "التَّمْرينُ %s.",
           "pause": "أُوقِفُ الفيديو وَأُجيبُ عَلى وَرَقَةِ الاِخْتِبار، ثُمَّ نُصَحِّحُ مَعًا.",
           "pause_sub": "عَلى وَرَقَةِ الاِخْتِبارِ التَّجْريبِيّ ✏️",
           "key_first": "نُصَحِّحُ الآنَ بِأَنْفُسِنا، التَّمْرينُ %s: أُقارِنُ جَوابي بِالحَلّ، وَإِنْ أَخْطَأْتُ أَعودُ إِلى الجُزْءِ %d.",
           "key": "التَّمْرينُ %s: أُقارِنُ جَوابي بِالحَلّ، وَإِنْ أَخْطَأْتُ أَعودُ إِلى الجُزْءِ %d.",
           "key_x": "التَّمْرينُ %s: أُقارِنُ جَوابي بِالحَلّ.",
           "back": "أَخْطَأْتُ؟ أَعودُ إِلى الجُزْءِ %d", "exam_tag": "📝", "look": "أَنْظُرُ إِلى الصّورَةِ ثُمَّ أُجيب.",
           "recap": "هذِهِ قاعِدَةُ كُلِّ جُزْءٍ أَحْفَظُها.", "parts": "أَجْزاءُ المُراجَعَة: ", "map": "خَريطَةُ المُراجَعَة", "outro": "بِالتَّوْفيقِ في الاِخْتِبار!"},
    "fr": {"title": "Révision : %s", "intro": "Aujourd’hui, nous révisons les leçons de %s avant l’examen, une par une, "
           "puis un examen blanc que nous corrigeons nous-mêmes.",
           "ch_intro": "Introduction", "ch_practice": "Entraînement", "ch_exam": "Examen blanc", "ch_pause": "Pause",
           "ch_key": "Je corrige moi-même", "ch_recap": "Ce que je retiens",
           "exam_first": "Maintenant, un examen blanc comme le jour de l’examen, exercice %s.", "exercise": "Exercice %s.",
           "pause": "Je mets la vidéo en pause et je réponds sur la feuille, puis nous corrigeons ensemble.",
           "pause_sub": "sur la feuille de l’examen blanc ✏️",
           "key_first": "Nous corrigeons maintenant, exercice %s : je compare ma réponse ; en cas d’erreur, je reviens à la partie %d.",
           "key": "Exercice %s : je compare ma réponse ; en cas d’erreur, je reviens à la partie %d.",
           "key_x": "Exercice %s : je compare ma réponse.",
           "back": "Une erreur ? Je reviens à la partie %d", "exam_tag": "📝", "look": "Je regarde l’image, puis je réponds.",
           "recap": "Voici la règle de chaque partie, à retenir.", "parts": "Les parties : ", "map": "Le plan de la révision", "outro": "Bonne chance pour l’examen !"},
    "en": {"title": "Review: %s", "intro": "Today we review the %s lessons before the exam, one by one, then a mock exam "
           "that we mark ourselves.",
           "ch_intro": "Introduction", "ch_practice": "Practice", "ch_exam": "Mock exam", "ch_pause": "Pause the video",
           "ch_key": "I mark it myself", "ch_recap": "What I remember",
           "exam_first": "Now a mock exam, just like exam day, exercise %s.", "exercise": "Exercise %s.",
           "pause": "I pause the video and answer on the sheet, then we mark it together.",
           "pause_sub": "on the mock exam sheet ✏️",
           "key_first": "Now we mark it ourselves, exercise %s: I compare my answer; if it is wrong, I go back to part %d.",
           "key": "Exercise %s: I compare my answer; if it is wrong, I go back to part %d.",
           "key_x": "Exercise %s: I compare my answer.",
           "back": "A mistake? I go back to part %d", "exam_tag": "📝", "look": "I look at the picture, then I answer.",
           "recap": "Here is the rule of each part, to remember.", "parts": "The parts: ", "map": "The review's map", "outro": "Good luck in the exam!"},
}


def _json(path: str) -> Any:
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None


def _lang(lesson: Dict[str, Any]) -> str:
    l = str(lesson.get("lang") or "ar")[:2]
    return l if l in WORDS else "en"


def _ord(n: int, lang: str) -> str:
    return ORD_AR[n - 1] if lang == "ar" and 1 <= n <= len(ORD_AR) else str(n)


_SMALL = {"على", "علي", "في", "من", "الى", "إلى", "عن", "مع", "و", "ثم", "او", "أو", "de", "du", "des", "la", "le", "les",
          "et", "à", "au", "aux", "en", "of", "the", "and", "to", "in", "on", "a"}


def _bare(w: str) -> str:
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFKD", w) if not unicodedata.combining(c)).lower()


def _cut(text: str, n: int) -> str:
    """At most n letters, cut at a word, never ending on a small word (على، de, the…)."""
    t = re.sub(r"\s+", " ", str(text or "")).strip()
    if len(t) <= n:
        return t
    words = t[:n + 1].rsplit(" ", 1)[0].split(" ") if " " in t[:n + 1] else [t[:n]]
    while len(words) > 1 and _bare(words[-1].strip("،,:;-–")) in _SMALL:
        words.pop()
    return " ".join(words).rstrip("،,:;-–")


def _one_sentence(text: str) -> str:
    """A text the film's sentence splitter reads as ONE sentence (inner stops become commas)."""
    t = re.sub(r"\s+", " ", str(text or "")).strip()
    body, end = (t[:-1], t[-1]) if t and t[-1] in ".!?؟…" else (t, ".")
    return re.sub(r"[.!?؟…]+\s*", "، " if re.search(r"[؀-ۿ]", t) else ", ", body).strip() + end


def _pages(lesson: Dict[str, Any]) -> str:
    """The lesson's book pages as "a-b" (from its skills' printed pages), else ""."""
    nums: List[int] = []
    for s in lesson.get("skills") or []:
        if isinstance(s, dict):
            nums += [int(x) for x in re.findall(r"[0-9]+", str(s.get("pages") or ""))]
    if not nums:
        return ""
    a, b = min(nums), max(nums)
    return str(a) if a == b else "%d-%d" % (a, b)


# ------------------------------------------------------------------ which lessons

def ready_lessons(subject: str, kit: str = ROOT) -> Tuple[List[Dict[str, Any]], List[str]]:
    """The subject's ready lessons with a film, in the plan's order, the exam's lessons first (on_exam true, then
    unknown; a lesson known not to be on the exam is left out). -> ([{unit, path, dir, lesson, film}], notes)"""
    import slk_papers as P
    notes: List[str] = []
    ps = P.plan_subject(subject, kit)
    on_exam = {l["unit"]: l.get("on_exam", True) for l in ps.get("lessons") or []
               if isinstance(l, dict) and isinstance(l.get("unit"), str)}
    out = []
    for path, lesson in P.subject_lessons(subject, kit, exam_only=True):
        d = os.path.dirname(path)
        unit = os.path.basename(d)
        st = _json(os.path.join(d, "state.json"))
        if not (isinstance(st, dict) and st.get("stage") == "pack"):
            notes.append("%s is not ready yet (make it first): left out" % unit)
            continue
        film = _json(os.path.join(d, "film.json"))
        if not isinstance(film, dict) or not isinstance(film.get("outline"), dict) or not isinstance(film.get("narration"), dict):
            notes.append("%s has no film.json: left out (make it again: python3 slk.py make subjects/%s/%s)" % (unit, subject, unit))
            continue
        out.append({"unit": unit, "path": path, "dir": d, "lesson": lesson, "film": film,
                    "first": on_exam.get(unit, True) is True})
    out.sort(key=lambda x: 0 if x["first"] else 1)
    return out, notes


# ------------------------------------------------------------------ one part: a lesson film, shortened

def _film_beats(film: Dict[str, Any]) -> List[Dict[str, Any]]:
    said = {b.get("id"): b.get("text") for b in film["narration"].get("beats") or [] if isinstance(b, dict)}
    out = []
    for b in film["outline"].get("beats") or []:
        if isinstance(b, dict) and isinstance(said.get(b.get("id")), str):
            x = json.loads(json.dumps(b))
            x["text"] = said[b["id"]]
            out.append(x)
    return out


def part_beats(film: Dict[str, Any], lesson: Dict[str, Any], budget: int = MAX_PART_BEATS,
               practice: int = MAX_PRACTICE) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """(explain beats, practice beats) kept from a lesson film: the title and the recap dropped; every beat that
    teaches (a rule, trick, fact, diagram, the Qur'an text, a book picture alone) kept in order (at most budget minus
    the practice), then at most `practice` question beats, each on skills taught before it, one per skill first and
    the kinds with the question flow (choice, true / false, cloze) first."""
    import slk_filmauto as A
    reg = A._reg()
    items = F.lesson_items(lesson)
    beats = _film_beats(film)
    if beats and not beats[0].get("items") and not F.media_list(beats[0].get("media")):
        beats = beats[1:]
    if beats and not beats[-1].get("items") and not F.media_list(beats[-1].get("media")):
        beats = beats[:-1]
    explain: List[Tuple[int, Dict[str, Any]]] = []
    asks: List[Tuple[int, Dict[str, Any], List[str]]] = []
    taught_at: Dict[str, int] = {}
    for i, b in enumerate(beats):
        its = [items[x] for x in b.get("items") or [] if isinstance(items.get(x), dict)]
        teach = [x for x in its if A.is_teach(x, reg)]
        if teach or (not its and F.media_list(b.get("media"))):
            explain.append((i, b))
            for x in teach:
                if isinstance(x.get("skill"), str):
                    taught_at.setdefault(x["skill"], i)
        elif its:
            asks.append((i, b, sorted(set(x.get("skill") for x in its if isinstance(x.get("skill"), str)))))
    room = max(1, budget - min(practice, len(asks)))
    explain = explain[:room]
    kept_i = set(i for i, _ in explain)
    taught_at = {s: i for s, i in taught_at.items() if i in kept_i}
    ok = [(i, b, sk) for i, b, sk in asks if sk and all(s in taught_at and taught_at[s] < i for s in sk)]
    flow = lambda b: (F.quiz_plan([b], lesson)[0] is not None)  # noqa: E731
    chosen: List[Tuple[int, Dict[str, Any]]] = []
    seen: set = set()
    for want_flow in (True, False):
        for i, b, sk in ok:
            if len(chosen) >= practice:
                break
            if any(i == c[0] for c in chosen) or flow(b) != want_flow or set(sk) <= seen:
                continue
            chosen.append((i, b))
            seen |= set(sk)
    for i, b, sk in ok:
        if len(chosen) >= practice:
            break
        if not any(i == c[0] for c in chosen):
            chosen.append((i, b))
    chosen.sort(key=lambda c: c[0])
    return [b for _, b in explain], [b for _, b in chosen]


def key_rule(lesson: Dict[str, Any], explain: List[Dict[str, Any]]) -> str:
    """The part's rule for the recap: the first rule callout (remember / definition) its film shows, else the
    lesson's first skill summary or teacher's wording."""
    items = F.lesson_items(lesson)
    for b in explain:
        for x in b.get("items") or []:
            it = items.get(x)
            if isinstance(it, dict) and it.get("type") == "callout" and it.get("kind", "remember") in ("remember", "definition") \
                    and isinstance(it.get("text"), str):
                return it["text"]
    for s in lesson.get("skills") or []:
        if isinstance(s, dict):
            for k in ("summary", "teacher_wording", "name"):
                if isinstance(s.get(k), str) and s[k].strip():
                    return s[k]
    return ""


# ------------------------------------------------------------------ the mock exam

def exam_exercises(subject: str, kit: str, say=print) -> Tuple[List[Dict[str, Any]], str]:
    """The mock exam's exercises as [{lesson_id, item}] from subjects/<s>/exam.html (made by slk.py exam when
    missing, so the film and the paper hold the same exercises). -> (exercises, note)"""
    import slk_papers as P
    path = os.path.join(kit, "subjects", subject, "exam.html")
    if not os.path.isfile(path):
        r = P.exam(subject, kit=kit, say=say)
        if not r.get("html"):
            return [], "no mock exam: %s" % r.get("note")
        say("wrote %s (the mock exam the film asks; python3 slk.py exam %s --pdf prints it)" % (_show(path, kit), subject))
    try:
        with open(path, encoding="utf-8") as fh:
            html = fh.read()
    except OSError as exc:
        return [], "the mock exam cannot be read: %s" % exc
    m = re.search(r"window\.SLK_PAPERS_PAGE\s*=\s*", html)
    if not m:
        return [], "exam.html holds no exam data: make it again (python3 slk.py exam %s)" % subject
    try:
        data, _ = json.JSONDecoder().raw_decode(html, m.end())
    except ValueError:
        return [], "exam.html holds no readable exam data: make it again (python3 slk.py exam %s)" % subject
    lessons = data.get("lessons") if isinstance(data.get("lessons"), list) else []
    out = []
    for e in data.get("exercises") or []:
        if not isinstance(e, dict) or not isinstance(e.get("item"), dict) or not isinstance(e.get("lesson"), int):
            continue  # the exam file's own items (reading aloud, copying) stay on paper
        k = e["lesson"]
        lid = lessons[k].get("id") if 0 <= k < len(lessons) and isinstance(lessons[k], dict) else None
        if isinstance(lid, str) and isinstance(e["item"].get("id"), str):
            out.append({"lesson_id": lid, "item": e["item"]["id"]})
    return out, ""


# ------------------------------------------------------------------ assembling

def _show(path: str, kit: str) -> str:
    rel = os.path.relpath(path, kit)
    return path if rel.startswith("..") else rel


def _link(src: str, dst: str) -> bool:
    """dst as a hard link to src (no space), else a copy; an existing dst is kept."""
    if os.path.isfile(dst):
        return True
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    try:
        os.link(src, dst)
    except OSError:
        try:
            shutil.copyfile(src, dst)
        except OSError:
            return False
    return True


class _Parts:
    """The review lesson being put together: items renamed p<k>-<id>, skills one per part, pictures linked."""

    def __init__(self, out_dir: str):
        self.out = out_dir
        self.items: Dict[str, Dict[str, Any]] = {}
        self.links: Dict[str, str] = {}  # review path -> source file

    def picture(self, unit_dir: str, unit: str, m: Dict[str, Any]) -> Dict[str, Any]:
        m = dict(m)
        img = m.get("image")
        if isinstance(img, str) and img and not re.match(r"^[a-z]+:", img):
            new = "sources/%s-%s" % (unit, os.path.basename(img))
            self.links[new] = os.path.join(unit_dir, img)
            m["image"] = new
        return m

    def media(self, unit_dir: str, unit: str, v: Any) -> Any:
        if isinstance(v, list):
            return [self.picture(unit_dir, unit, x) if isinstance(x, dict) else x for x in v]
        return self.picture(unit_dir, unit, v) if isinstance(v, dict) else v

    def item(self, k: int, part: Dict[str, Any], iid: str) -> Optional[str]:
        new = "p%d-%s" % (k, iid)
        if new in self.items:
            return new
        it = F.lesson_items(part["lesson"]).get(iid)
        if not isinstance(it, dict):
            return None
        x = json.loads(json.dumps(it))
        x["id"] = new
        x["skill"] = "P%d" % k
        if "media" in x:
            x["media"] = self.media(part["dir"], part["unit"], x["media"])
        if isinstance(x.get("image"), str) and x["image"]:  # label_image draws its own picture
            x["image"] = self.picture(part["dir"], part["unit"], {"image": x["image"]})["image"]
        self.items[new] = x
        if isinstance(it.get("from"), str):  # do_the_verb draws from another item of its lesson
            x["from"] = self.item(k, part, it["from"]) or it["from"]
        return new

    def beat(self, k: int, part: Dict[str, Any], b: Dict[str, Any]) -> Dict[str, Any]:
        x = {"id": ("p%d-%s" % (k, b["id"]))[:24], "items": [self.item(k, part, i) for i in b.get("items") or []],
             "text": b["text"]}
        x["items"] = [i for i in x["items"] if i]
        if b.get("media"):
            x["media"] = self.media(part["dir"], part["unit"], b["media"])
        if b.get("effect") and b["effect"] not in DROP_FX:
            x["effect"] = b["effect"]
            if isinstance(b.get("params"), dict):
                x["params"] = b["params"]
        if "quiz" in b:
            x["quiz"] = b["quiz"]
        return x


def assemble(subject: str, kit: str = ROOT, intro: Optional[str] = None, outro: Optional[str] = None,
             say=print) -> Dict[str, Any]:
    """The review lesson and script (no file written). -> {ok, note, notes, lesson, script, parts, chapters, links,
    clips_from}"""
    res: Dict[str, Any] = {"ok": False, "note": "", "notes": [], "lesson": None, "script": None, "parts": [],
                           "chapters": [], "links": {}}
    parts, notes = ready_lessons(subject, kit)
    res["notes"] = notes
    if not parts:
        res["note"] = "no lesson of %s is ready with its film (subjects/%s/<unit>/film.json): make the lessons first" % (subject, subject)
        return res
    first = parts[0]["lesson"]
    lang = _lang(first)
    W = WORDS[lang]
    import slk_library as LB
    name = (LB.SUBJECTS.get(subject) or {}).get(lang) or subject
    out_dir = os.path.join(kit, "subjects", subject, FOLDER)
    P = _Parts(out_dir)
    exercises, enote = exam_exercises(subject, kit, say)
    if enote:
        res["notes"].append(enote)
    n_ex = min(len(exercises), 10)
    budget = max(2, min(MAX_PART_BEATS, (F.MAX_BEATS - 3 - 2 * n_ex) // max(1, len(parts))))
    beats: List[Dict[str, Any]] = []
    chapters: List[Dict[str, Any]] = []
    skills: List[Dict[str, Any]] = []
    kept_parts = []
    for p in parts:
        explain, practice = part_beats(p["film"], p["lesson"], budget, min(MAX_PRACTICE, max(1, budget - 1)))
        if not explain:
            res["notes"].append("%s: its film teaches nothing before it asks (no rule, trick or book picture): left out; "
                                "make its film again (python3 slk.py make subjects/%s/%s)" % (p["unit"], subject, p["unit"]))
            continue
        kept_parts.append((p, explain, practice))
    if not kept_parts:
        res["note"] = "no lesson film of %s teaches before it asks: make the lessons' films again" % subject
        return res
    labels = [_cut(p["lesson"].get("title") or p["unit"], 40) for p, _, _ in kept_parts]
    many = len(kept_parts) > MAP_PARTS
    intro_line = _one_sentence(intro) if isinstance(intro, str) and intro.strip() else W["intro"] % name
    # the map's pills pop in while the voice names the parts
    intro_line += " " + _one_sentence(W["parts"] + ("، " if lang == "ar" else ", ").join(
        _cut(p["lesson"].get("title") or p["unit"], 60) for p, _, _ in kept_parts))
    opening = {"id": "open", "items": [], "text": intro_line}
    if not many:
        opening.update({"effect": "parts_map", "params": {"part": 0, "labels": labels, "title": W["map"]}})
    beats.append(opening)
    chapters.append({"beat": "open", "title": W["ch_intro"], "major": True})
    part_of_lesson: Dict[str, int] = {}
    part_info = []
    for k, (p, explain, practice) in enumerate(kept_parts, 1):
        L = p["lesson"]
        part_of_lesson[str(L.get("id"))] = k
        pages = _pages(L)
        full = _cut(L.get("title") or p["unit"], 80)
        skills.append({"id": "P%d" % k, "name": full, "summary": _cut(key_rule(L, explain), 160),
                       **({"pages": pages} if pages else {})})
        # in the film's own order (an explain beat, its questions, the next explain beat…)
        at = {b["id"]: i for i, b in enumerate(_film_beats(p["film"]))}
        ordered = sorted(explain + practice, key=lambda b: at.get(b["id"], 0))
        mine = [P.beat(k, p, b) for b in ordered]
        # the part's ribbon (its number, its name, its book pages) over the board, which steps down: never a card
        # that hides the lesson's first picture
        mine[0]["effect"], mine[0]["params"] = "part_banner", {"text": "%d · %s" % (k, _cut(full, 34))}
        beats += mine
        chapters.append({"beat": mine[0]["id"], "title": "%d. %s" % (k, full), "major": True})
        if practice and ordered[:len(explain)] == explain:  # the practice after all the teaching: its own chapter
            pid = mine[len(explain)]["id"]
            chapters.append({"beat": pid, "title": "%d. %s: %s" % (k, W["ch_practice"], full), "major": False})
        part_info.append({"n": k, "unit": p["unit"], "title": L.get("title"), "lesson": L.get("id"),
                          "beats": [b["id"] for b in mine], "explain": len(explain), "practice": len(practice),
                          "pages": pages})
    # the mock exam: each exercise asked as on paper (no answer), then the pause card, then the key
    exam_items = []
    for e in exercises[:n_ex]:
        k = part_of_lesson.get(e["lesson_id"])
        if not k:
            continue
        p = kept_parts[k - 1][0]
        iid = P.item(k, p, e["item"])
        if iid:
            exam_items.append((k, iid))
    reg = F.registry()

    def two(iid: str) -> bool:
        return len(F.beat_parts({"id": "t", "items": [iid]}, P.items, reg)) > 1
    if exam_items:
        for n, (k, iid) in enumerate(exam_items, 1):
            text = (W["exam_first"] if n == 1 else W["exercise"]) % _ord(n, lang)
            if two(iid):  # the item's picture, then the item: one sentence each
                text += " " + W["look"]
            b = {"id": "x%d" % n, "items": [iid], "text": text, "quiz": "ask"}
            if n == 1:
                b["effect"], b["params"] = "part_banner", {"text": W["ch_exam"], "page": W["exam_tag"]}
            beats.append(b)
        chapters.append({"beat": "x1", "title": W["ch_exam"], "major": True})
        beats.append({"id": "pause", "items": [], "text": W["pause"], "effect": "pause_card",
                      "params": {"text": W["pause_sub"]}})
        chapters.append({"beat": "pause", "title": W["ch_pause"], "major": False})
        for n, (k, iid) in enumerate(exam_items, 1):
            text = ((W["key_first"] if n == 1 else W["key"]) % (_ord(n, lang), k))
            if two(iid):
                text = re.sub(r"\s*:\s*", ". ", text, count=1)
            b = {"id": "k%d" % n, "items": [iid], "text": text, "quiz": False, "effect": "part_banner",
                 "params": {"text": _cut(W["back"] % k, 40), **({"page": part_info[k - 1]["pages"]} if part_info[k - 1]["pages"] else {})}}
            beats.append(b)
        chapters.append({"beat": "k1", "title": W["ch_key"], "major": True})
    import slk_filmauto as A
    gender = A.child_gender(out_dir)
    stamp = A.STAMP.get(lang, "Bravo !")
    # the recap says each part's rule (the lesson's own words), as long as the beat stays under 40 s
    rules, said = [], len(W["recap"].split()) + 4
    for sk in skills:
        r = _one_sentence(_cut(sk.get("summary") or "", 90)) if sk.get("summary") else ""
        if r and said + len(r.split()) <= 70:
            rules.append(r)
            said += len(r.split())
    recap_text = " ".join([W["recap"]] + rules + [_one_sentence(outro) if isinstance(outro, str) and outro.strip() else W["outro"]])
    beats.append({"id": "recap", "items": [], "text": recap_text, "effect": "stamp",
                  "params": {"text": stamp[gender] if isinstance(stamp, dict) else stamp, "color": "green"}})
    chapters.append({"beat": "recap", "title": W["ch_recap"], "major": True})
    _calm(beats)
    lid = first.get("id") if isinstance(first.get("id"), str) else ""
    pre = lid.split("/")[:3] if re.match(r"^[a-z0-9-]+(/[a-z0-9-]+){3}$", lid) else ["xx", "review", re.sub(r"[^a-z0-9-]", "-", subject)]
    title = W["title"] % name
    lesson = {"slk": 1, "kind": "lesson", "id": "/".join(pre + ["review"]), "version": "1.0.0", "title": title,
              "lang": first.get("lang") or "ar", "dir": first.get("dir") or ("rtl" if lang == "ar" else "ltr"),
              "digits": first.get("digits") or "western", "subject": subject, "skills": skills,
              "items": list(P.items.values())}
    for k in ("curriculum", "grade", "license", "authors"):
        if k in first:
            lesson[k] = first[k]
    lesson["reviewed_by_teacher"] = False
    script = {"slk": 1, "kind": "script", "lesson": lesson["id"], "title": title, "beats": beats}
    res.update({"ok": True, "lesson": lesson, "script": script, "parts": part_info, "chapters": chapters,
                "links": P.links, "units": [p["dir"] for p, _, _ in kept_parts], "lang": lang})
    return res


def _calm(beats: List[Dict[str, Any]]) -> None:
    """Effects on half the beats at most (the outline's rule): the lessons' lesser effects go first, then their other
    ones; the review's own frame (map, parts, exam, pause, key, stamp) stays."""
    most = (len(beats) + 1) // 2
    for lesser in (True, False):
        for b in reversed(beats):
            if sum(1 for x in beats if x.get("effect")) <= most:
                return
            own = b["id"] in ("open", "pause", "recap") or b["id"][:1] in ("x", "k") or (b.get("params") or {}).get("labels") \
                or b.get("effect") in ("parts_map", "part_banner")
            if b.get("effect") and not own and (b["effect"] in LESSER_FX) == lesser:
                b.pop("effect", None)
                b.pop("params", None)


# ------------------------------------------------------------------ chapters

def chapter_times(chapters: List[Dict[str, Any]], beats: List[Dict[str, Any]], seconds: List[float]) -> List[Dict[str, Any]]:
    """[{beat, title, at (s)}]: each chapter where its beat starts; a chapter shorter than CHAPTER_MIN is merged
    (a minor one, practice or pause, into the one before it; a major one takes the minor one after it, else joins
    the one before), so YouTube reads every chapter."""
    starts, t = {}, 0.0
    for b, s in zip(beats, seconds):
        starts[b["id"]] = t
        t += s
    total = t
    cs = [dict(c, at=round(starts[c["beat"]], 2)) for c in chapters if c["beat"] in starts]
    cs.sort(key=lambda c: c["at"])

    def dur(i: int) -> float:
        return (cs[i + 1]["at"] if i + 1 < len(cs) else total) - cs[i]["at"]
    changed = True
    while changed and len(cs) > 1:
        changed = False
        for i in range(len(cs)):
            if dur(i) >= CHAPTER_MIN:
                continue
            if i > 0 and not cs[i].get("major"):
                del cs[i]
            elif i + 1 < len(cs) and not cs[i + 1].get("major"):
                del cs[i + 1]
            elif i == 0 and len(cs) == 1:
                break
            else:
                del cs[i]  # into the one before it; a short opening: the next chapter starts at 0:00
            changed = True
            break
    if cs:
        cs[0]["at"] = 0.0
    return [{"beat": c["beat"], "title": c["title"], "at": c["at"]} for c in cs]


def stamp(sec: float) -> str:
    s = int(sec)
    h, rest = divmod(s, 3600)
    m, s = divmod(rest, 60)
    return "%d:%02d:%02d" % (h, m, s) if h else "%d:%02d" % (m, s)


def chapters_text(chs: List[Dict[str, Any]]) -> str:
    return "".join("%s %s\n" % (stamp(c["at"]), re.sub(r"\s+", " ", c["title"]).strip()) for c in chs)


# ------------------------------------------------------------------ the voice: the same text, the same clip

def reuse_clips(beats: List[Dict[str, Any]], lang: str, units: List[str], adir: str) -> int:
    """Hard-link into adir every clip a lesson already recorded for a line the review says again. -> clips linked"""
    import slk_voice as V
    voices = list(dict.fromkeys(V.VOICES + [V.DEFAULT_VOICE]))
    n = 0
    for b in beats:
        spoken = V.spoken(b["text"], lang)
        for v in voices:
            key = V.clip_key(spoken, v, lang) + ".wav"
            if os.path.isfile(os.path.join(adir, key)):
                break
            src = next((os.path.join(u, "assets", "audio", key) for u in units
                        if os.path.isfile(os.path.join(u, "assets", "audio", key))), None)
            if src and _link(src, os.path.join(adir, key)):
                n += 1
                break
    return n


# ------------------------------------------------------------------ the command's work

def _write_json(path: str, value: Any) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(value, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    os.replace(tmp, path)


def build(subject: str, kit: str = ROOT, intro: Optional[str] = None, outro: Optional[str] = None, voice: bool = True,
          frames: bool = True, env: Optional[str] = None, say=print) -> Dict[str, Any]:
    """-> {ok, code, film_html, film_json, chapters_file, seconds, beats, parts, exercises, chapters, check, note}"""
    out: Dict[str, Any] = {"ok": False, "code": 1, "film_html": None, "film_json": None, "chapters_file": None,
                           "seconds": 0, "beats": 0, "parts": 0, "exercises": 0, "chapters": [], "check": None, "note": ""}
    a = assemble(subject, kit, intro, outro, say)
    for n in a["notes"]:
        say("  - note: " + n)
    if not a["ok"]:
        out["note"] = a["note"]
        return out
    d = os.path.join(kit, "subjects", subject, FOLDER)
    os.makedirs(d, exist_ok=True)
    # the pictures: this film's only (an earlier run's are removed), hard links to the lessons' own photos
    src_dir = os.path.join(d, "sources")
    if os.path.isdir(src_dir):
        for name in os.listdir(src_dir):
            if "sources/" + name not in a["links"]:
                try:
                    os.remove(os.path.join(src_dir, name))
                except OSError:
                    pass
    for rel, src in a["links"].items():
        if not _link(src, os.path.join(d, rel)):
            say("  - note: the picture %s could not be put in %s" % (src, src_dir))
    lpath = os.path.join(d, LESSON_FILE)
    spath = os.path.join(d, SCRIPT_FILE)
    _write_json(lpath, a["lesson"])
    _write_json(spath, a["script"])
    linked = reuse_clips(a["script"]["beats"], a["lang"], a["units"], os.path.join(d, "assets", "audio"))
    if linked:
        say("Voice: %d clip(s) of the lesson films reused (the same text, the same clip)." % linked)
    import slk_cmd_film as CF
    import slk_cmd_video as VID
    got: Dict[str, Any] = {}

    def extra(beats, clips, o, lesson):
        secs = VID.beat_seconds(beats, clips, F.quiz_plan(beats, lesson, on=o.get("quiz") is not False))
        chs = chapter_times(a["chapters"], beats, secs)
        got.update({"chapters": chs, "seconds": sum(secs)})
        return {"chapters": [{"beat": c["beat"], "title": c["title"]} for c in chs],
                "review": {"subject": subject, "parts": a["parts"]}}
    r = CF.build(spath, lpath, d, voice=voice, env=env, say=say, page_extra=extra)
    out.update({"film_html": r.get("film_html"), "film_json": r.get("film_json"), "beats": r.get("beats", 0),
                "parts": len(a["parts"]), "exercises": sum(1 for b in a["script"]["beats"] if b["id"].startswith("x")),
                "seconds": round(got.get("seconds") or r.get("seconds") or 0, 1)})
    if not r.get("film_json"):
        out["note"] = "the film could not be made (the lines above)"
        return out
    chs = got.get("chapters") or []
    cpath = os.path.join(d, CHAPTERS_FILE)
    with open(cpath, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(chapters_text(chs))
    out["chapters"] = chs
    out["chapters_file"] = cpath
    import slk_cmd_film_check as FC
    chk = FC.run_check(r["film_json"], lpath, None, frames, True)
    out["check"] = chk
    out["ok"] = bool(r.get("ok")) and chk["ok"]
    out["code"] = 0 if out["ok"] else 1
    return out


def due(kit: str = ROOT, plan: Any = None) -> List[Dict[str, Any]]:
    """The end-of-subject steps that are due (decision review-film; the lead's addition): a subject whose planned
    lessons are ready (every lesson on the teacher's list, else every lesson not known to be off the exam), with 1+
    ready lesson, gets its mock exam + key (slk.py exam <s> --pdf), its one-page summary (slk.py summary --subject <s>
    --pdf) and its review film (slk.py review <s>), each when missing or older than its newest lesson.
    -> [{subject, steps: [[name, command args]], ready}]"""
    import slk_library as LB
    plan = plan if plan is not None else LB.read_plan(kit)
    out = []
    if not isinstance(plan, dict):
        return out
    rows: Dict[str, List[Tuple[Any, str]]] = {}
    for l in LB.lessons_in_order(plan):
        rows.setdefault(l["subject"], []).append((l.get("on_exam"), LB.lesson_status(kit, l["subject"], l["unit"]),
                                                  l["unit"]))
    for sid, ls in rows.items():
        listed = [x for x in ls if x[0] is True]
        want = listed or [x for x in ls if x[0] is not False]
        if not want or any(x[1] != "ready" for x in want):
            continue
        base = os.path.join(kit, "subjects", sid)
        newest = 0.0
        for _, st, unit in ls:
            if st == "ready":
                try:
                    newest = max(newest, os.path.getmtime(os.path.join(base, unit, "state.json")))
                except OSError:
                    pass

        def stale(*names: str) -> bool:
            for n in names:
                p = os.path.join(base, n)
                if os.path.isfile(p):
                    return os.path.getmtime(p) < newest
            return True
        steps = []
        if stale("exam.pdf", "exam.html"):
            steps.append(["exam", "exam %s --pdf" % sid])
        if stale("subject-summary.pdf", "subject-summary.html"):
            steps.append(["summary", "summary --subject %s --pdf" % sid])
        if (steps and steps[0][0] == "exam") or stale(os.path.join(FOLDER, "film.html")) or (
                os.path.isfile(os.path.join(base, "exam.html")) and os.path.isfile(os.path.join(base, FOLDER, "film.html"))
                and os.path.getmtime(os.path.join(base, "exam.html")) > os.path.getmtime(os.path.join(base, FOLDER, "film.html"))):
            steps.append(["review", "review %s" % sid])  # the film asks the paper's exercises: after a new exam
        if steps:
            out.append({"subject": sid, "steps": steps, "ready": sum(1 for x in ls if x[1] == "ready")})
    return out


def due_lines(kit: str = ROOT, plan: Any = None) -> List[str]:
    """One line per due end-of-subject step, with its full command (plan next and make print them)."""
    slk = os.path.join(kit, "slk.py")
    lines = []
    for d in due(kit, plan):
        for name, cmd in d["steps"]:
            lines.append("END OF SUBJECT %s (%s): python3 %s %s" % (d["subject"], name, slk, cmd))
    return lines
