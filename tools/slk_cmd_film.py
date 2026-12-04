"""slk.py film - the default film: one script (plan and words together, no storyboard) -> film.json + film.html
(contract section 8.13). Python 3.9 stdlib only. Nothing is rendered.

    python3 slk.py film <film-script.json> [--lesson FILE] [-o DIR] [--no-voice] [--voice NAME] [--env FILE]

The script ({"slk":1,"kind":"script","lesson":…,"beats":[{"id","items","media"?,"text","intent"?,"effect"?…}]};
python3 slk.py card script) is split into the outline and the narration the film page already reads, checked by the
same readers (tools/slk_film.py), then written as DIR/film.json (the app's "Film" button) and DIR/film.html (default
DIR: the script's folder). A script named focus-script.json (a film made for the child after a test) gives
focus.json + focus.html instead. Book pictures (a beat's or an item's "media") get their size in px written into the script
and the lesson (slk_media.fill_sizes) and are shown from the page by relative address: keep the folder together.

The host is a character (contract section 8.22): who hosts is decided here as the page does (the script's "host", the
kit's, auto; none in maths), and its persona (film/avatars/<name>/avatar.json) gives the fixed moments the script left
out: its greeting before the title beat's words, its sign-off after the last beat's, its praise on the recap's stamp,
its own voice and voice direction for the recording. film.json then names the host that speaks.

Voice, never asked: a Gemini key in KIT/.env (not the shell's environment) -> the narration is recorded (assets/audio/ beside the
lesson, the clips the app's read-aloud voice uses too); no key, --no-voice, or a failed request -> the device's voice
reads it, else the captions show. Recording stops after about 60 s (the rest: the device voice; the next run goes on
from the clips already made). Exit 0 = the film is ready; 1 = a beat has a problem (the lines say what to fix;
the page still plays the ready beats); 2 = the script cannot be read.
"""
from __future__ import annotations

import argparse
import contextlib
import io
import json
import os
import sys
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_avatars as AV  # noqa: E402
import slk_film as F  # noqa: E402
import slk_lesson as L  # noqa: E402
import slk_media as M  # noqa: E402
import slk_voice as V  # noqa: E402

SCRIPT_KEYS = ["slk", "kind", "lesson", "id", "title", "style", "mode", "quiz", "host", "beats"]
INTENT_WORDS = 14


def _intent(text: str) -> str:
    words = [w for w in F.WS_RUN.split(text or "") if w]
    out = " ".join(words[:INTENT_WORDS])
    if len(words) > INTENT_WORDS:
        out += " …"
    return out[:190]


def split_script(value: Dict[str, Any]) -> Dict[str, Any]:
    """{"outline", "narration", "problems": [line]} from a script object (forgiving: a beat's text may sit in
    "narration" or "say"; an intent is made from the text when missing)."""
    probs: List[str] = []
    o: Dict[str, Any] = {"slk": 1, "kind": "outline"}
    for k in ("lesson", "id", "title", "style", "mode", "quiz", "host"):
        if k in value:
            o[k] = value[k]
    beats = value.get("beats") if isinstance(value.get("beats"), list) else []
    if not beats:
        probs.append('  - beats: expected a list of beats [{"id","items","text"}]; got none.\n'
                     '    fix: Write 6-10 beats (python3 slk.py card script).')
    ob, nb = [], []
    for i, b in enumerate(beats):
        if not isinstance(b, dict):
            probs.append("  - beats[%d]: expected a beat object; got %s.\n    fix: Write each beat as an object." % (i, type(b).__name__))
            continue
        bid = b.get("id") if b.get("id") not in (None, "") else "b%d" % (i + 1)
        text = b.get("text")
        if not isinstance(text, str):
            text = b.get("narration") if isinstance(b.get("narration"), str) else b.get("say")
        x = {k: v for k, v in b.items() if k not in ("text", "narration", "say")}
        x["id"] = bid
        if not isinstance(x.get("intent"), str) or not x["intent"].strip():
            x["intent"] = _intent(text) if isinstance(text, str) and text.strip() else "beat %s" % bid
        ob.append(x)
        if isinstance(text, str) and text.strip():
            nb.append({"id": bid if isinstance(bid, str) else str(bid), "text": text})
        else:
            probs.append('  - %s text: expected what the voice says (1-4 short sentences); got nothing.\n'
                         '    fix: Add "text" to this beat.' % bid)
    o["beats"] = ob
    lid = value.get("lesson") if isinstance(value.get("lesson"), str) else ""
    n = {"slk": 1, "kind": "narration", "outline": value.get("id") or lid, "beats": nb}
    return {"outline": o, "narration": n, "problems": probs}


def resolve_gender(value: Dict[str, Any], gender: Optional[str]) -> Any:
    """(a copy of the script with every «{girl|boy|unknown}» of the beats' texts and string params resolved, the pairs
    with no third form when the gender is unknown)."""
    import copy
    v = copy.deepcopy(value)
    gaps: List[str] = []
    for b in v.get("beats") if isinstance(v.get("beats"), list) else []:
        if not isinstance(b, dict):
            continue
        for k in ("text", "narration", "say"):
            if isinstance(b.get(k), str):
                if gender is None:
                    gaps += F.gender_gaps(b[k])
                b[k] = F.gendered(b[k], gender)
        ps = b.get("params")
        if isinstance(ps, dict):
            for k, x in list(ps.items()):
                if isinstance(x, str):
                    ps[k] = F.gendered(x, gender)
                elif isinstance(x, list):
                    ps[k] = [F.gendered(y, gender) for y in x]
    if isinstance(v.get("title"), str):
        v["title"] = F.gendered(v["title"], gender)
    return v, gaps


# the recitation hook (decision religious-rules): a beat that shows a quran item (task recite) plays a recording of
# those verses when one is in assets/recitation/ (the unit's, else the kit's) as <surah>-<from>-<to>.wav with its
# credit in credits.json beside it ({"102-1-8.wav": "<reciter> — <source>, <licence>"}); no recording is bundled. The
# device voice never reads a verse (the quran component: listen false); the film page shows the credit as the caption
# and plays no sound effect under it (filmsfx hushed).
def recitations(beats: List[Dict[str, Any]], lesson: Dict[str, Any], base: str, odir: str) -> Dict[str, Any]:
    import wave
    out: Dict[str, Any] = {"clips": {}, "notes": []}
    items = F.lesson_items(lesson)
    for b in beats:
        q = next((items[i] for i in b.get("items") or [] if isinstance(items.get(i), dict) and items[i].get("type") == "quran"
                  and items[i].get("task", "recite") == "recite"), None)
        if not q or not isinstance(q.get("surah"), int):
            continue
        a = q.get("from") if isinstance(q.get("from"), int) else 1
        name = "%d-%d-%s.wav" % (q["surah"], a, q.get("to") if isinstance(q.get("to"), int) else "end")
        for d in (os.path.join(base, "assets", "recitation"), os.path.join(ROOT, "assets", "recitation")):
            path = os.path.join(d, name)
            if not os.path.isfile(path):
                continue
            credit = ""
            try:
                with open(os.path.join(d, "credits.json"), encoding="utf-8") as fh:
                    credit = json.load(fh).get(name) or ""
            except (OSError, ValueError, AttributeError):
                credit = ""
            if not isinstance(credit, str) or not credit.strip():
                out["notes"].append("  - warning recitation (%s): %s has no credit in credits.json beside it: not played. "
                                    "fix: add {\"%s\": \"<reciter> — <source>, <licence>\"}." % (b["id"], name, name))
                break
            try:
                with wave.open(path, "rb") as w:
                    dur = w.getnframes() / float(w.getframerate() or 1)
            except (wave.Error, EOFError, OSError):
                out["notes"].append("  - warning recitation (%s): %s is not a readable WAV file." % (b["id"], name))
                break
            out["clips"][b["id"]] = {"src": os.path.relpath(path, odir).replace(os.sep, "/"), "dur": round(dur, 3),
                                     "path": path, "credit": credit.strip()[:120]}
            break
    return out


def stem_of(script_path: str) -> str:
    """film-script.json -> "film" (the lesson's film); focus-script.json (or a name with "child", film-child.json) ->
    "focus" (a film made for the child after a test: the same shape, 3-5 beats on the skills to fix); else "film"."""
    name = os.path.basename(script_path).lower()
    return "focus" if name.startswith("focus") or "child" in name else "film"


def _show(path: str) -> str:
    rel = os.path.relpath(path)
    return path if rel.startswith("..") else rel


def env_file() -> Optional[str]:
    p = os.path.join(ROOT, ".env")
    return p if os.path.isfile(p) else None


VOICE_BUDGET = 60  # seconds `make` may spend recording the narration


def has_key(env: Optional[str] = None) -> bool:
    """A Gemini key in KIT/.env (or the --env file): the environment's keys are not used for the film (a key exported
    for another project is never spent without notice)."""
    import slk_cmd_voice as CV
    return bool(CV.keys_from(CV.read_env(env or env_file(), environ=False)))


def build(script_path: str, lesson_path: Optional[str] = None, out_dir: Optional[str] = None, voice: bool = True,
          voice_name: Optional[str] = None, env: Optional[str] = None, say=print,
          voice_budget: Optional[float] = VOICE_BUDGET, page_extra=None) -> Dict[str, Any]:
    """The film from a script. -> {"ok", "code", "film_json", "film_html", "voice": "recorded"|"device", "beats",
    "pictures", "seconds", "lines", "host"}. page_extra(beats, clips, outline, lesson) -> {key: value} adds keys to
    the page's data and to film.json (a review film's chapters: tools/slk_review.py). voice_name: None = the host's
    own voice (its persona), else the kit's default; a film already partly recorded keeps the voice it has."""
    import slk_cmd_video as VID
    from slk_cmd_storyboard import creative_part, lesson_of
    out: Dict[str, Any] = {"ok": False, "code": 2, "film_json": None, "film_html": None, "voice": "device",
                           "beats": 0, "pictures": 0, "seconds": 0, "lines": []}
    text = F.read_text(script_path)
    if text is None:
        say("NOT OK: cannot read %s" % script_path)
        return out
    p = L.parse(text)
    if not p["ok"] or not isinstance(p["value"], dict):
        say("NOT OK: %s is not one JSON object. fix: write it as {\"slk\":1,\"kind\":\"script\",…} (python3 slk.py card script)."
            % script_path)
        return out
    value = p["value"]
    if value.get("kind") not in (None, "script", "film"):
        say('NOT OK: %s has kind %r. fix: a film script has "kind": "script" (python3 slk.py card script).'
            % (script_path, value.get("kind")))
        return out
    folder = os.path.dirname(os.path.abspath(script_path))
    if not lesson_path:
        cand = os.path.join(folder, "lesson.json")
        lesson_path = cand if os.path.isfile(cand) else None
    found = lesson_of(json.dumps({"lesson": value.get("lesson")}), script_path, lesson_path)
    if found["error"]:
        say("NOT OK: " + found["error"])
        return out
    lesson, lpath = found["lesson"], found["path"]
    if not value.get("lesson") and isinstance(lesson.get("id"), str):
        value["lesson"] = lesson["id"]
    base = os.path.dirname(os.path.abspath(lpath))
    # sizes of the book pictures (the crop box needs the photo's proportions): written into the script and the lesson
    if M.fill_sizes(value, base):
        with open(script_path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(M.dumps(value))
    with open(lpath, encoding="utf-8") as fh:
        raw_lesson = L.parse(fh.read())
    if raw_lesson["ok"] and isinstance(raw_lesson["value"], dict) and M.fill_sizes(raw_lesson["value"], base):
        with open(lpath, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(M.dumps(raw_lesson["value"]))
        lesson = F.load_lesson(lpath)["lesson"] or lesson

    # the child as a girl or a boy (decision gender): «{girl|boy|unknown}» forms in the narration and the effects'
    # texts become the child's (child.json beside the unit, its subject or subjects/), else the third form
    import slk_filmauto as A
    gender = A.child_gender(folder)
    value, gaps = resolve_gender(value, gender)
    parts = split_script(value)
    lines: List[str] = list(parts["problems"])
    # the host is a character: its greeting and sign-off where the script has none (never written into the script)
    host = AV.pick(script=value.get("host"), kit=AV.kit_default(), lesson=lesson)
    hspec = AV.registry().get(host) if host else None
    filled = AV.fills(parts["outline"]["beats"], parts["narration"]["beats"], hspec, V.lesson_lang(lesson), gender) if hspec else []
    ro = F.outline(json.dumps(parts["outline"], ensure_ascii=False), lesson=lesson, registry=F.registry())
    lines += F.report(ro, "script")
    if gaps:
        lines.append("  - warning gender: %s has no third form; a child the kit does not know hears the boy's. fix: write "
                     "{girl|boy|unknown}, e.g. {تَذَكَّري|تَذَكَّرْ|أَتَذَكَّرُ}." % ", ".join(gaps[:3]))
    if not ro["ok"]:
        say("NOT OK: the film script cannot be used:")
        say("\n".join(lines))
        out["code"], out["lines"] = 1, lines
        return out
    o = creative_part(ro["outline"], script_path)
    # the look of the subject and the rule table's effects, when the script names none (decisions look-per-subject,
    # auto-pick): nothing for a model to write
    if not o.get("style"):
        o["style"] = A.look_for(lesson)
    picked = A.auto_pick(o, lesson, gender, {b["id"]: b["text"] for b in parts["narration"]["beats"]},
                         praise=AV.stamp_text(hspec, V.lesson_lang(lesson), gender) if hspec else "")
    if hspec and AV.persona(hspec):
        o["host"] = host  # the film says this character's words: it names it
    # the beats' illustrations (contract section 8.23): the unit's art/ folder and the kit's packs, picked by a tag
    # match on the narration's words when the script names none; a layout per beat comes after (it sees them)
    import slk_art as ART
    drawn = ART.auto_art(o, lesson, {b["id"]: b["text"] for b in parts["narration"]["beats"]}, base, gender)
    # the moments (contract section 8.23): sound words, a count and its sum, a key word, a path between two drawings
    staged = A.auto_moments(o, lesson, {b["id"]: b["text"] for b in parts["narration"]["beats"]}) if hasattr(A, "auto_moments") else []
    # a layout per beat (contract section 8.21): the rule table, so no two beats in a row look the same
    laid = A.auto_layout(o, lesson)
    rn = F.narration(json.dumps(parts["narration"], ensure_ascii=False), outline=o)
    # a beat the outline reader refused (a bad crop, a bad path…) is missing from the outline, so its text is "not a
    # beat of the outline": that follows from the line above, never a second problem to fix (no renaming of beats)
    dropped = set(r["id"] for r in ro["rejected"] if r.get("id") is not None)
    for rej in rn["rejected"]:
        if rej.get("id") in dropped:
            rej["errors"] = [e for e in rej["errors"] if e.get("rule") != "beat"]
    rn["rejected"] = [r for r in rn["rejected"] if r["errors"]]
    lines += [l for l in F.report(rn, "script") if l not in lines]
    if not rn["ok"]:
        say("NOT OK: no film; fix the lines below (python3 slk.py card script).")
        say("\n".join(lines))
        out["code"], out["lines"] = 1, lines
        return out
    n = rn["narration"]
    beats = F.film(o, n)
    problems = bool(parts["problems"] or ro["rejected"] or ro["errors"] or rn["rejected"] or rn["errors"])

    lang = V.lesson_lang(lesson)
    adir = os.path.join(base, "assets", "audio")
    nlines = VID.narration_lines(beats, lang)
    voice_note = ""
    # the host's own voice and voice direction; a film already partly recorded is finished in the voice it has
    pvoice, pstyle = AV.voice_of(hspec) if hspec else (None, "")
    if not voice_name:
        voice_name = VID.voice_in_use(nlines, adir) or pvoice or V.DEFAULT_VOICE
    if voice and has_key(env):
        # the key in KIT/.env only (never one exported for another project); a time budget so `make` never waits on
        # the voice for minutes: what is not recorded in time is read by the device voice, and the next make goes on
        args = argparse.Namespace(dry_run=False, env=env or env_file(), voice=voice_name, max_requests=None,
                                  file_only=True, budget_s=voice_budget, style=pstyle)
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):  # make --json prints one JSON object: the voice's lines go to say
                code = VID.make_voice(args, nlines, adir)
        except Exception as exc:  # a network or quota failure never stops the film: the device voice reads it
            code, voice_note = 1, str(exc)[:160]
        for ln in buf.getvalue().splitlines():
            if ln.strip():
                say(ln)
        if code == 3:
            voice_note = "partly recorded in the time allowed; run make again later to finish the voice"
        elif code:
            voice_note = voice_note or "the recorded voice could not be made now"
    odir = os.path.abspath(out_dir) if out_dir else folder
    os.makedirs(odir, exist_ok=True)
    stem = stem_of(script_path)
    page_path = os.path.join(odir, stem + ".html")
    clips = VID.find_clips(nlines, adir, odir)
    reci = recitations(beats, lesson, base, odir)
    clips.update(reci["clips"])
    total = sum(VID.beat_seconds(beats, clips, F.quiz_plan(beats, lesson, on=o.get("quiz") is not False)))
    ids = sorted(set(i for b in beats for i in b["items"]))
    page_lesson = F.lesson_for_page(lesson, ids)
    pics = M.pictures({"beats": beats, "items": page_lesson.get("items")})
    urls = M.page_urls(pics, base, odir)
    title = o.get("title") or lesson.get("title") or "Film"
    data = {"outline": o, "narration": n, "lesson": page_lesson, "title": title, "lang": lesson.get("lang") or "ar",
            "clips": AV.page_clips(clips, {b["id"]: b["text"] for b in beats}), "pictures": urls, "gender": gender}
    sprites = ART.used(o, page_lesson)
    own_art = ART.page_art(sprites, base, odir)
    if own_art:
        data["art"] = own_art
    for nm in ART.missing(sprites, base):
        lines.append("  - warning art: no picture named «%s» in the unit's art/ folder or in a pack: not shown. fix: put "
                     "art/%s.png (a transparent background) beside the lesson, or use a name of `python3 slk.py card art`." % (nm, nm))
    extra = page_extra(beats, clips, o, lesson) if page_extra else {}
    data.update(extra or {})
    html = F.page("video", data, title, lesson.get("lang") or "ar", lesson.get("dir") or "rtl")
    with open(page_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(html)
    fj = os.path.join(odir, stem + ".json")
    with open(fj, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(dict({"slk": 1, "kind": "film", "outline": o, "narration": n}, **(extra or {})), fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    voice_kind = "recorded" if clips and len(clips) == len(beats) else ("partly recorded" if clips else "device")
    say("Film: %d beats, %s, %d book picture(s); voice: %s%s." % (
        len(beats), F.minutes(total), len(pics), voice_kind, (" (" + voice_note + ")") if voice_note else ""))
    say("Wrote %s and %s." % (_show(page_path), _show(fj)))
    if picked:
        say("Look %s; effects picked by the rule table: %s." % (o.get("style"), ", ".join("%s %s" % x for x in picked)))
    if hspec and AV.persona(hspec):
        say("Host %s (%s)%s." % (host, (AV.persona(hspec).get("name") or {}).get("en", host),
                                 ": its %s added" % " and ".join("%s (%s)" % (w, b) for b, w in filled) if filled else ""))
    if drawn:
        say("Illustrations picked by their tags: %s." % ", ".join("%s %s" % (bid, "+".join(names)) for bid, names in drawn))
    if staged:
        say("Moments: %s." % ", ".join("%s %s" % x for x in staged))
    if laid:
        say("Layouts: %s." % ", ".join("%s %s" % x for x in laid))
    for ln in reci["notes"]:
        say(ln)
    if lines:
        say("\n".join(lines))
    if problems:
        say("NOT OK: the film plays the ready beats; fix the lines above.")
    out.update({"ok": not problems, "code": 1 if problems else 0, "film_json": fj, "film_html": page_path,
                "voice": "recorded" if clips else "device", "beats": len(beats), "pictures": len(pics),
                "seconds": round(total, 1), "lines": lines, "host": host})
    return out


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("script", help="the film script (film-script.json; python3 slk.py card script)")
    p.add_argument("--lesson", default=None, help="the lesson file (default: lesson.json next to the script)")
    p.add_argument("-o", "--out", default=None, help="the folder for film.json and film.html (default: the script's)")
    p.add_argument("--no-voice", action="store_true", help="do not record the narration even when a key exists")
    p.add_argument("--voice", default=None, help="the recorded voice (default: the host's own, else %s)" % V.DEFAULT_VOICE)
    p.add_argument("--env", metavar="FILE", default=None, help="a .env file with GEMINI_API_KEY (default: KIT/.env)")


def run(args: argparse.Namespace) -> int:
    r = build(args.script, args.lesson, args.out, voice=not args.no_voice, voice_name=args.voice, env=args.env)
    return r["code"]


COMMAND = {"name": "film", "help": "the default film from one script (no storyboard): film.json + film.html",
           "args": _add_args, "run": run}
