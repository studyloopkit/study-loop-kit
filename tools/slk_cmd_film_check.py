"""slk.py film-check - is the film ready to show? (contract section 8.13). Python 3.9 stdlib only.

    python3 slk.py film-check <film.json | unit folder> [--lesson FILE] [--json] [--frames DIR] [--no-frames] [--auto]

Reads film.json ({"kind":"film", outline, narration}) and its lesson (lesson.json beside it, review-lesson.json for a
review film, else --lesson) with the film readers, then fails (exit 1, FAIL) on what a parent would see as a broken film, each finding with a `fix`:

    empty            a beat that shows nothing: no item, no picture, and not the opening title or the closing recap
    item_missing     a beat names an item the lesson does not have (or the lesson refuses it)
    picture_missing  a picture that is not in the lesson's folder; picture_big: over 8 MB or 6000 px
    rejected         a beat the readers refuse (a bad crop, an unsafe path…: the line says why)
    no_text          a beat with nothing to say; caption_long: a beat over 40 s at the reading pace
    no_picture       the lesson's folder holds the book's photos (sources/) but the film shows none of them
    no_crop          a book photo (sources/) shown whole, with no crop box: a page of text and small pictures that
                     cannot be read on screen (a FAIL with --auto, as `slk.py make` runs it; else a warning)
    broken_picture   (with a browser) a picture that did not load in the page; blank: a still with nothing on it;
                     not_drawn: the film page drew no report at all (a script error, a page that never settled)
    ask_first        a skill asked (a question item) before the film taught it (a callout, fact or diagram of that
                     skill shown before): teach, then ask (contract section 8.19; a focus film: a warning)
    instructions     more than half of the narration only tells the child what to do (the screen shows the task)
    quran_picture    a book picture of Qur'an verses; quran_typed: verses typed into the narration; sacred_picture: a
                     picture or icon of the Prophet, a prophet or an angel (tools/slk_filmauto.py)
    cut_text         (with a browser) a crop edge that surely cuts through lines of text (the page's edgeCut)
    reads_cards      a beat's narration says its card word for word (85% of the card's words in order; a warning from
                     70%): the card is short, the voice says it another way (contract section 8.22)
    third_person     none of 3 or more explain beats speaks to the child (a warning when most do not): the host talks
                     TO the child (a question, something to do, "you", "we")
    long_line        a spoken line over 34 words or a beat over 24 s (a warning from 22 words or 14 s): one idea a beat
    no_hook          the film's first words (8 or more) neither ask, invite, nor speak to the child (a warning when
                     they speak to the child but ask and invite nothing)
                     (a review film, put together from the lessons' cards by slk.py review, is not judged on these four)
Warnings (never a FAIL): teach_parts (an explain beat without its book picture or trick), gender (a word said to a boy
or a girl that is not this child's), marked_page (a crop that reaches a website's mark the plan records),
cut_text_maybe, no_stills (the browser itself could not run: its exit code and last words are in the
note; the film is checked without stills), digits (a number the voice cannot say as words), long_film (over 4 minutes), big_crop (a
crop over 80% of a portrait page), sync (a beat with several parts whose narration has not one sentence per part).

With a Chromium browser (Chrome, Edge, Chromium, Brave; nothing installed) it also photographs the film page:
DIR/sheet.png (every part of every beat at rest, with its caption: LOOK at it first) and one still per part at
1920 x 1080 as the MP4 export draws it: DIR/<beat>.png for a beat of one part, DIR/<beat>-<n>.png for part n of a
beat with several (a picture, then its item). Default DIR = frames/ beside film.json; stills of an earlier run are
removed. Open a still only to check a picture or a doubt. Exit 0 = OK, 1 = FAIL, 2 = the film cannot be read.
"""
from __future__ import annotations

import argparse
import html as HTML
import json
import math
import os
import re
import sys
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_film as F  # noqa: E402
import slk_lesson as L  # noqa: E402
import slk_media as M  # noqa: E402
import slk_voice as V  # noqa: E402

def _scene(b: Dict[str, Any]) -> bool:
    """The beat shows illustrations ("art") or an effect that draws its own content in a room of the board."""
    if isinstance(b.get("art"), list) and b["art"]:
        return True
    try:
        import slk_filmkit as FK
        spec = FK.registry()["effects"].get(b.get("effect") or "")
    except Exception:
        spec = None
    return isinstance(spec, dict) and isinstance(spec.get("room"), dict)


MAX_BYTES = 8 * 1024 * 1024
MAX_SIDE = 6000
MAX_BEAT_SECONDS = 40
LONG_FILM = 240
LONG_REVIEW = 1200  # a review film (contract section 8.20): the owner's hand-made ones ran 10-18 minutes
BIG_CROP = 0.8
FAILS = ("empty", "item_missing", "picture_missing", "picture_big", "rejected", "no_text", "caption_long",
         "no_picture", "no_crop", "broken_picture", "blank", "not_drawn", "unreadable", "no_lesson", "ask_first",
         "instructions", "quran_picture", "quran_typed", "sacred_picture", "cut_text", "reads_cards", "third_person",
         "long_line", "no_hook")


def _f(beat: Any, rule: str, note: str, fix: str, level: str = "fail") -> Dict[str, Any]:
    return {"beat": beat, "rule": rule, "level": level, "note": note, "fix": fix}


def photos_in(folder: str) -> List[str]:
    src = os.path.join(folder, "sources")
    if not os.path.isdir(src):
        return []
    return sorted(n for n in os.listdir(src) if os.path.splitext(n)[1].lower() in M.PICTURE_EXT)


def check(film_path: str, lesson_path: Optional[str] = None, strict: bool = False) -> Dict[str, Any]:
    """{"ok", "film", "lesson", "beats", "pictures", "seconds", "findings", "film_beats", "page"}"""
    out: Dict[str, Any] = {"ok": False, "film": film_path, "lesson": None, "beats": 0, "pictures": 0, "seconds": 0,
                           "findings": [], "page": None}
    finds: List[Dict[str, Any]] = out["findings"]
    text = F.read_text(film_path)
    p = L.parse(text) if text is not None else {"ok": False}
    v = p.get("value") if p.get("ok") else None
    if not isinstance(v, dict) or not isinstance(v.get("outline"), dict) or not isinstance(v.get("narration"), dict):
        finds.append(_f(None, "unreadable", "%s is not a film file {\"kind\":\"film\", outline, narration}" % film_path,
                        "Make it again: python3 slk.py film film-script.json (or slk.py make <unit folder>)."))
        return out
    folder = os.path.dirname(os.path.abspath(film_path))
    page = os.path.join(folder, os.path.splitext(os.path.basename(film_path))[0] + ".html")
    out["page"] = page if os.path.isfile(page) else None
    # a review film (slk.py review) carries its parts; its lesson is review-lesson.json beside it
    review = v.get("review") if isinstance(v.get("review"), dict) else None
    if not lesson_path:
        cand = os.path.join(folder, "lesson.json")
        rcand = os.path.join(folder, "review-lesson.json")
        lesson_path = cand if os.path.isfile(cand) else rcand if os.path.isfile(rcand) else \
            F.find_lesson(v["outline"].get("lesson"), film_path)
    if not lesson_path or not os.path.isfile(lesson_path):
        finds.append(_f(None, "no_lesson", "the film's lesson file was not found next to it",
                        "Keep film.json in the lesson's folder, or pass --lesson <lesson.json>."))
        return out
    out["lesson"] = lesson_path
    lr = F.load_lesson(lesson_path)
    lesson = lr["lesson"]
    if not lesson:
        finds.append(_f(None, "no_lesson", "the lesson cannot be read: %s" % lr["error"],
                        "Fix the lesson first: python3 slk.py check %s" % lesson_path))
        return out
    base = os.path.dirname(os.path.abspath(lesson_path))
    ro = F.outline(json.dumps(v["outline"], ensure_ascii=False), lesson=lesson, registry=F.registry())
    for rej in ro["rejected"]:
        for e in rej["errors"]:
            rule = "item_missing" if e.get("rule") == "item" else "rejected"
            finds.append(_f(rej["id"], rule, "%s: expected %s; got %s" % (e["path"], e["expected"], e["got"]), e["fix"]))
    for e in ro["errors"]:
        finds.append(_f(None, "rejected", "%s: expected %s; got %s" % (e["path"], e["expected"], e["got"]), e["fix"]))
    if not ro["ok"]:
        return out
    rn = F.narration(json.dumps(v["narration"], ensure_ascii=False), outline=ro["outline"])
    for rej in rn["rejected"]:
        for e in rej["errors"]:
            finds.append(_f(rej["id"], "no_text" if e.get("rule") in ("required", "minLength") else "caption_long"
                            if e.get("rule") == "maxLength" else "rejected",
                            "%s: expected %s; got %s" % (e["path"], e["expected"], e["got"]), e["fix"]))
    beats = F.film(ro["outline"], rn["narration"] or {"beats": []})
    out["beats"] = len(beats)
    narrated = set(b["id"] for b in beats)
    for b in ro["outline"]["beats"]:
        if b["id"] not in narrated and not any(f["beat"] == b["id"] for f in finds):
            finds.append(_f(b["id"], "no_text", "the beat has no narration", 'Add its "text" in film-script.json.'))
    items = F.lesson_items(lesson)
    lang = V.lesson_lang(lesson)
    used: List[str] = []
    shown: List[Any] = []  # (beat id, media) of every book picture, once per image + crop
    reg = F.registry()
    total = 0.0
    for i, b in enumerate(beats):
        its = [x for x in b.get("items") or [] if x in items]
        pics = list(F.media_list(b.get("media")))
        for x in its:
            pics += F.media_list(items[x].get("media"))
        for m in pics:
            if m["image"] not in used:
                used.append(m["image"])
            k = (m["image"], json.dumps(m.get("crop")))
            if k not in [(x[1]["image"], json.dumps(x[1].get("crop"))) for x in shown]:
                shown.append((b["id"], m))
        parts = F.beat_parts(b, items, reg)
        said = F.sentences(b["text"])
        if len(parts) >= 2 and len(said) != len(parts):
            what = ", ".join("picture" if p["kind"] == "pic" else "item " + p["id"] for p in parts)
            finds.append(_f(b["id"], "sync", "the beat shows %d parts (%s) but its narration has %d sentence(s): the "
                            "screen and the voice drift apart" % (len(parts), what, len(said)),
                            "Write one sentence per part, in order: pictures first, then items (the screen changes "
                            "part at each sentence).", "warn"))
        if not its and not pics:
            first, last = i == 0, i == len(beats) - 1 and len(beats) > 1
            if not first and not (last and b.get("recap")):
                fx_text = isinstance(b.get("params"), dict) and isinstance(b["params"].get("text"), str) and b["params"]["text"].strip()
                # a scene (contract section 8.23): its illustrations, or a moment that draws in its own room (a
                # counter, sound pills), are what the beat shows
                if not fx_text and not _scene(b):
                    finds.append(_f(b["id"], "empty", "the beat shows nothing but its caption (no item, no picture)",
                                    "Give it the items it talks about (\"items\": [\"f1\"]) or the book's picture "
                                    "(\"media\": {\"image\": \"sources/<photo>\", \"crop\": [x, y, w, h]}), or merge it "
                                    "into the next beat."))
        secs = F.words(b["text"]) / 2.2 + 1.5
        total += max(4.0, secs)
        if secs > MAX_BEAT_SECONDS:
            finds.append(_f(b["id"], "caption_long", "about %d s of narration in one beat" % secs,
                            "Split the beat in two or say it in fewer words (1-4 short sentences)."))
        spoken = V.spoken(b["text"], lang)
        if re.search(r"[0-9]", spoken):
            finds.append(_f(b["id"], "digits", "the voice would read digits in: %s" % spoken[:80],
                            "The voice cannot say this number: write it in words in the narration (other digits are "
                            "fine).", "warn"))
    for img in used:
        full = os.path.join(base, img)
        if not M.safe(img) or not os.path.isfile(full):
            finds.append(_f(None, "picture_missing", "the picture %s is not in the lesson's folder" % img,
                            "Copy the photo to %s (python3 slk.py make <unit> --photos <files>) or correct the path."
                            % os.path.join(base, img)))
            continue
        z = M.size(full)
        if os.path.getsize(full) > MAX_BYTES or (z and max(z) > MAX_SIDE):
            finds.append(_f(None, "picture_big", "%s is %d KB%s" % (img, os.path.getsize(full) // 1024,
                                                                   (", %d x %d px" % z) if z else ""),
                            "Use a smaller photo (under 8 MB and 6000 px; a phone photo is fine)."))
    for bid, m in shown:
        img = m["image"]
        if not img.startswith("sources/") or not M.safe(img) or not os.path.isfile(os.path.join(base, img)):
            continue  # the assistant's own drawings (assets/) are shown whole; a missing photo is reported above
        z = M.size(os.path.join(base, img))
        crop = m.get("crop") if isinstance(m.get("crop"), list) and len(m["crop"]) == 4 else None
        portrait = bool(z) and z[1] > z[0] * 1.05
        if crop is None:
            finds.append(_f(bid, "no_crop", "%s is shown whole (no crop): a book page of text and small pictures "
                            "cannot be read on screen" % img,
                            "Crop to the one picture, inside its frame, leaving out captions and text: \"crop\": "
                            "[x, y, w, h] in percent of the photo (look at the photo and read the box off it).",
                            "fail" if strict else "warn"))
        elif portrait and (crop[2] * crop[3]) / 10000.0 > BIG_CROP:
            finds.append(_f(bid, "big_crop", "the crop of %s covers %d%% of a page" % (img, crop[2] * crop[3] / 100.0),
                            "Crop to the one picture on the page, inside its frame (not the whole page).", "warn"))
    # teach, then ask; the narration teaches; the child as a girl or a boy; the religious rules (slk_filmauto)
    import slk_filmauto as A
    focus = os.path.basename(film_path).lower().startswith("focus")
    # a review film's mock exam and key say the tasks by design: the narration teaches in its lesson parts only
    taught = beats
    if review:
        part_ids = set(i for p in review.get("parts") or [] if isinstance(p, dict) for i in p.get("beats") or [])
        taught = [b for k, b in enumerate(beats) if k == 0 or b["id"] in part_ids or b.get("recap")]
    # the host talks TO the child (section 8.22): the narration an assistant wrote; a review film's own narration is
    # put together from the lessons' cards by slk.py review (it says them as they are), so it is not judged here
    style = [] if review else A.style_findings(beats, lesson)
    for f in A.teach_findings(beats, lesson) + A.instruction_findings(taught, lesson) + style:
        if focus and f["level"] == "fail":
            f["level"] = "warn"  # a film for the child after a test goes straight to the skills to fix
        finds.append(f)
    finds.extend(A.gender_findings(beats, A.child_gender(folder)))
    finds.extend(A.faith_findings(beats, lesson))
    finds.extend(marked_findings(shown, base))
    out["pictures"] = len(used)
    # a question beat's thinking time and answer (F.quiz_plan) make the film longer too
    total += sum(F.quiz_seconds(q) for q in F.quiz_plan(beats, lesson, on=ro["outline"].get("quiz") is not False))
    out["seconds"] = round(total, 1)
    photos = photos_in(base)
    if photos and not used:
        # pages of text only (grammar, a surah: never a picture of verses) give no picture to show: the film still
        # passes when it teaches every skill it asks with the lesson's own cards (rule, trick, a verified quran item)
        taught = any(A.is_teach(it) for b in beats for it in (F.lesson_items(lesson).get(i) for i in b.get("items") or []))
        text_only = taught and not any(f["rule"] == "ask_first" for f in finds)
        finds.append(_f(None, "no_picture", "the book's photos are in sources/ (%d) but the film shows none" % len(photos),
                        ("Pages of text only are fine: the rule and trick cards teach. If a page does show a picture "
                         "(a drawing, a photo, a scheme, never verses or a block of text), add \"media\": {\"image\": "
                         "\"sources/%s\", \"crop\": [x, y, w, h]} to that beat. Never ask the parent for other "
                         "photos." if text_only else
                         "Show the book's own pictures where the book shows something: add \"media\": {\"image\": "
                         "\"sources/%s\", \"crop\": [x, y, w, h]} (percent of the photo) to those beats; pages of text "
                         "only: teach each skill with its rule card (callout) before asking.") % photos[0],
                        "warn" if text_only else "fail"))
    if total > (LONG_REVIEW if review else LONG_FILM):
        finds.append(_f(None, "long_film", "the film lasts about %s" % F.minutes(total),
                        "Keep it under 20 minutes: fewer lessons or exercises." if review else
                        "Keep it under 4 minutes: fewer or shorter beats.", "warn"))
    out["film_beats"] = beats
    return out


# ------------------------------------------------------------------ picture hygiene (decision picture-hygiene)
# A book page that carries a website's mark (a URL, a site's logo printed on the scan) is recorded in
# library/plan.json: "marks": [{"pages": "<source>:<a>-<b>", "where": top | bottom | left | right | across}]. A crop of
# such a page (sources/<source>-pNNN.jpg, as make --pages names it) that reaches the mark's side of the page (its
# outer EDGE percent) is a warning: the stills show whether the mark is in the picture. Nothing is guessed from the
# pixels here (no OCR in the kit).
EDGE = 12.0
_PAGE_FILE = re.compile(r"^(.+)-p0*([0-9]+)\.[a-z0-9]+$")


def marks(base: str) -> List[Dict[str, Any]]:
    """The plan's marked pages: [{"source", "pages": set, "where"}] (the kit's library/plan.json above the unit)."""
    d = os.path.abspath(base)
    for _ in range(5):
        p = os.path.join(d, "library", "plan.json")
        if os.path.isfile(p):
            try:
                with open(p, encoding="utf-8") as fh:
                    plan = json.load(fh)
            except (ValueError, OSError):
                return []
            out = []
            for m in plan.get("marks") or [] if isinstance(plan, dict) else []:
                if not isinstance(m, dict) or not isinstance(m.get("pages"), str) or ":" not in m["pages"]:
                    continue
                src, spec = m["pages"].split(":", 1)
                pages = set()
                for part in spec.split(","):
                    a, _, b = part.strip().partition("-")
                    if a.strip().isdigit():
                        pages.update(range(int(a), int(b) + 1 if b.strip().isdigit() else int(a) + 1))
                out.append({"source": src.strip(), "pages": pages, "where": m.get("where") if m.get("where") in
                            ("top", "bottom", "left", "right", "across") else "across"})
            return out
        up = os.path.dirname(d)
        if up == d:
            break
        d = up
    return []


def marked_findings(shown: List[Any], base: str) -> List[Dict[str, Any]]:
    ms = marks(base)
    out: List[Dict[str, Any]] = []
    if not ms:
        return out
    for bid, m in shown:
        k = _PAGE_FILE.match(os.path.basename(m["image"]).lower())
        if not k:
            continue
        crop = m.get("crop") if isinstance(m.get("crop"), list) and len(m["crop"]) == 4 else [0, 0, 100, 100]
        x, y, w, h = [float(v) for v in crop]
        for mk in ms:
            if mk["source"].lower() != k.group(1) or int(k.group(2)) not in mk["pages"]:
                continue
            near = {"top": y < EDGE, "bottom": y + h > 100 - EDGE, "left": x < EDGE, "right": x + w > 100 - EDGE,
                    "across": True}[mk["where"]]
            if near:
                out.append(_f(bid, "marked_page", "%s carries a website's mark (%s of the page, library/plan.json "
                              "\"marks\") and the crop reaches it" % (m["image"], mk["where"]),
                              "LOOK at the still: if the mark shows, crop tighter to the picture, inside its frame.",
                              "warn"))
            break
    return out


def cut_findings(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """cut_text: the page's own measure of a picture part's crop edges (SLK.filmUi.edgeCut in the film page: ink
    strokes of text lines crossing an edge, on paper): sure -> FAIL, likely -> warning."""
    out = []
    for r in rows:
        cut = r.get("cut") if isinstance(r.get("cut"), dict) else None
        if not cut:
            continue
        sure = [e for e in ("top", "bottom", "left", "right") if cut.get(e) == 2]
        maybe = [e for e in ("top", "bottom", "left", "right") if cut.get(e) == 1]
        if sure or maybe:
            out.append(_f(r.get("beat"), "cut_text" if sure else "cut_text_maybe",
                          "the crop's %s edge cuts through lines of text (part %s)%s" % (
                              " and ".join(sure or maybe), r.get("part"), "" if sure else ": LOOK at the still"),
                          "Move that edge of \"crop\" out to the white margin around the lines (or in, to leave the "
                          "text out): a crop never cuts words or verse ends.", "fail" if sure else "warn"))
    return out


def clean_stills(frames: str) -> None:
    """Remove the stills of an earlier run (a beat renamed or removed would leave its old still behind)."""
    if not os.path.isdir(frames):
        return
    for n in os.listdir(frames):
        p = os.path.join(frames, n)
        if n.lower().endswith(".png") and os.path.isfile(p):
            try:
                os.remove(p)
            except OSError:
                pass


def photograph(res: Dict[str, Any], frames: str) -> Dict[str, Any]:
    """Stills of the film page with a Chromium browser: sheet.png + one still per part; findings from the page's own
    report (a picture that did not load, a blank part, a page that drew nothing)."""
    import slk_chromium as C
    page = res.get("page")
    shots: List[str] = []
    if not page:
        return {"ok": False, "note": "no film.html beside film.json", "frames": shots}
    b = C.find()
    if not b:
        return {"ok": False, "note": "no Chromium browser: no stills (the film is checked without them)", "frames": shots}
    beats = res.get("film_beats") or []
    d = C.dom(page, "sheet=1", browser=b)
    if d.get("failed"):
        # the browser itself did not run (its exit code, a time-out): not a fault of the film, which is checked
        # without stills; never a FAIL that would send the assistant to change a film that is fine
        res["findings"].append(_f(None, "no_stills", "the browser could not run here, so there are no stills (%s)"
                                  % d.get("note"), "Nothing to change in the film. Say in one sentence that you could "
                                  "not look at the film's pictures on this computer; never install anything for it.",
                                  level="warn"))
        return {"ok": False, "note": "the browser could not run (%s)" % d.get("note"), "frames": shots}
    m = re.search(r'<pre[^>]*id="fu-sheet-report"[^>]*>(.*?)</pre>', d.get("html") or "", re.S)
    rows: List[Dict[str, Any]] = []
    if m:
        try:
            v = json.loads(HTML.unescape(m.group(1)))
            rows = [r for r in v if isinstance(r, dict)] if isinstance(v, list) else []
        except ValueError:
            rows = []
    for r in rows:
        if r.get("broken"):
            res["findings"].append(_f(r.get("beat"), "broken_picture", "a picture did not load in the film page (part %s)"
                                      % r.get("part"), "Check the picture's path and that it is a jpg/png/webp photo."))
        elif not r.get("letters") and not r.get("pictures"):
            res["findings"].append(_f(r.get("beat"), "blank", "a still with nothing on it (part %s)" % r.get("part"),
                                      "Give the beat items or a picture that shows."))
    res["findings"].extend(cut_findings(rows))
    drawn = set(r.get("beat") for r in rows)
    missing = [bt["id"] for bt in beats if bt["id"] not in drawn]
    if not rows or missing:
        res["findings"].append(_f(missing[0] if rows and missing else None, "not_drawn",
                                  "the film page drew %s (%s)" % ("nothing: no report" if not rows else "no frame for "
                                                                  + ", ".join(missing[:6]), d.get("note") or "page error"),
                                  "Open %s?sheet=1 in a browser to see what fails; make the film again (python3 slk.py "
                                  "make <unit folder>); if it still fails, say so and stop." % os.path.basename(page)))
    clean_stills(frames)
    os.makedirs(frames, exist_ok=True)
    n_parts = max(len(rows), sum(1 for _ in beats))
    rows_n = max(1, int(math.ceil(n_parts / 4.0)))
    sheet = os.path.join(frames, "sheet.png")
    r = C.shot(page, sheet, 1680, 30 + rows_n * 300, "sheet=1", browser=b)
    if r["ok"]:
        shots.append(sheet)
    per_beat: Dict[str, List[Dict[str, Any]]] = {}
    for row in rows:
        per_beat.setdefault(str(row.get("beat")), []).append(row)
    for bt in beats:
        parts = per_beat.get(bt["id"]) or []
        if len(parts) <= 1:
            todo = [(os.path.join(frames, "%s.png" % bt["id"]), "still=%s" % bt["id"])]
        else:
            todo = []
            for row in parts:
                try:
                    at = max(0.0, min(1.0, float(row.get("at"))))
                except (TypeError, ValueError):
                    at = 1.0
                todo.append((os.path.join(frames, "%s-%s.png" % (bt["id"], row.get("part"))),
                             "still=%s&at=%.4f" % (bt["id"], at)))
        for out, query in todo:
            r2 = C.shot(page, out, 1920, 1080, query, browser=b)
            if r2["ok"]:
                shots.append(out)
    return {"ok": bool(shots), "note": "" if shots else "the browser made no still", "frames": shots,
            "report": bool(rows)}


def show(path: Optional[str]) -> str:
    if not path:
        return ""
    rel = os.path.relpath(path)
    return path if rel.startswith("..") else rel


def run_check(target: str, lesson: Optional[str] = None, frames: Optional[str] = None, stills: bool = True,
              strict: bool = False) -> Dict[str, Any]:
    film_path = os.path.join(target, "film.json") if os.path.isdir(target) else target
    res = check(film_path, lesson, strict)
    res["frames"] = []
    res["frames_note"] = ""
    if stills and res.get("film_beats") and not any(f["rule"] in ("unreadable", "no_lesson") for f in res["findings"]):
        ph = photograph(res, frames or os.path.join(os.path.dirname(os.path.abspath(film_path)), "frames"))
        res["frames"] = ph["frames"]
        res["frames_note"] = ph["note"]
    res["ok"] = not any(f["level"] == "fail" for f in res["findings"])
    res.pop("film_beats", None)
    return res


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("film", help="film.json, or the lesson's folder that holds it")
    p.add_argument("--lesson", default=None, help="the lesson file (default: lesson.json beside the film)")
    p.add_argument("--json", action="store_true", help="print one JSON object")
    p.add_argument("--frames", metavar="DIR", default=None, help="where the stills go (default: frames/ beside the film)")
    p.add_argument("--no-frames", action="store_true", help="no stills, even with a browser")
    p.add_argument("--auto", action="store_true", help="the auto pack's rules (slk.py make): a book photo with no crop fails")


def run(args: argparse.Namespace) -> int:
    res = run_check(args.film, args.lesson, args.frames, not args.no_frames, getattr(args, "auto", False))
    unreadable = any(f["rule"] in ("unreadable", "no_lesson") for f in res["findings"])
    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=1))
    else:
        print("Film %s: %d beats, %d book picture(s), %s." % (show(res["film"]), res["beats"], res["pictures"],
                                                                    F.minutes(res["seconds"])))
        for f in res["findings"]:
            print("  %s %s%s: %s\n    fix: %s" % ("FAIL" if f["level"] == "fail" else "warning", f["rule"],
                                                 (" (" + f["beat"] + ")") if f["beat"] else "", f["note"], f["fix"]))
        if res["frames"]:
            print("LOOK at %s before saying the film is ready%s; open a still only to check a picture or a doubt."
                  % (show(res["frames"][0]), " (+ %d stills beside it, one per part)" % (len(res["frames"]) - 1)
                     if len(res["frames"]) > 1 else ""))
        elif res["frames_note"]:
            print("No stills: %s." % res["frames_note"])
        print("OK" if res["ok"] else "FAIL")
    return 2 if unreadable else 0 if res["ok"] else 1


COMMAND = {"name": "film-check", "help": "is the film ready? empty beats, missing pictures, long captions; stills to look at",
           "args": _add_args, "run": run}
