"""slk.py video - the film page from an outline and its narration (plan section 9, step 3; section 7.3; contract
section 8.7). Python 3.9 stdlib only. Nothing is rendered.

    python3 slk.py video <outline.json> <narration.json> [--lesson FILE] [-o film.html] [--no-storyboard]
                         [--mix FILE] [--make-voice [--dry-run] [--env FILE] [--voice V] [--max-requests N]]

The narration ({"slk":1,"kind":"narration",…}; python3 slk.py card narration) holds only the beats the parent kept
on the storyboard, in the kept order: the film plays those. --no-storyboard: the storyboard step was skipped, so
every beat of the outline must be narrated (a beat without text is listed as a problem).

The page (default: film.html next to the narration) draws each beat with the components' slide.js, captions always
on. A beat lasts as long as its recorded narration clip when one exists (the same clip names as the read-aloud
voice: assets/audio/<key>.wav next to the lesson, key = hash of the spoken text, voice and language; numbers are
said as words), else the device's voice reads it, else its caption shows for its reading time. It also writes
film.json ({"kind":"film"}: the outline and the narration), which the app opens like a lesson file: the lesson then
gets a "Film" button under Lessons.

--make-voice makes the missing narration clips with a Gemini key, like `slk.py voice` (--dry-run: the cost only),
then checks each recorded line against its script (tools/slk_voicecheck.py: transcribed with the same key; a line
whose numbers, names or words differ is recorded again once, then reported; results in assets/audio/checks.json).
Narration clips are never put in a lesson file. --mix FILE writes the narration as one WAV that follows the film's
timing (a question beat's thinking time included) with the film's quiet sound effects mixed in (--no-sfx: without),
for an optional MP4: node tools/render_stream.mjs film.html --audio FILE --out out/ (needs Chrome, ffmpeg and
playwright-core; a screen recording of the page is enough for a quick share).
"""
from __future__ import annotations

import argparse
import array
import json
import math
import os
import sys
import time
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_avatars as AV  # noqa: E402
import slk_film as F  # noqa: E402
import slk_voice as V  # noqa: E402
from slk_cmd_storyboard import creative_part, lesson_of  # noqa: E402

LEAD, TAIL = 0.3, 0.6  # seconds of silence before and after a clip (the page uses the same: clip + 0.9 s)


def read_seconds(text: str) -> float:
    """The twin of SLK.film.readSeconds: how long a caption shows with no voice."""
    w = F.words(text)
    return max(4.0, math.floor((w / 2.2 + 1.5) * 10 + 0.5) / 10)


def narration_lines(beats: List[Dict[str, Any]], lang: str) -> List[Dict[str, Any]]:
    return [{"id": b["id"], "text": b["text"], "spoken": V.spoken(b["text"], lang), "lang": lang} for b in beats]


def voice_in_use(lines: List[Dict[str, Any]], adir: str) -> Optional[str]:
    """The voice most of these lines' clips in adir were recorded with (None: no clip yet): a film half recorded in
    one voice is finished in that voice, whatever its host's own (never two voices in one film)."""
    count: Dict[str, int] = {}
    for l in lines:
        for v in V.voices():
            if os.path.isfile(os.path.join(adir, V.clip_key(l["spoken"], v, l["lang"]) + ".wav")):
                count[v] = count.get(v, 0) + 1
                break
    return max(count, key=lambda v: count[v]) if count else None


def find_clips(lines: List[Dict[str, Any]], adir: str, out_dir: str) -> Dict[str, Any]:
    """{beat id: {src (relative to the page), dur, path}} for every narration line with a clip in adir (any voice)."""
    found: Dict[str, Any] = {}
    voices = V.voices()
    for l in lines:
        for v in voices:
            p = os.path.join(adir, V.clip_key(l["spoken"], v, l["lang"]) + ".wav")
            if not os.path.isfile(p):
                continue
            with open(p, "rb") as fh:
                w = V.read_wav(fh.read())
            if not w.get("ok") or w["duration"] <= 0.2:
                continue
            src = os.path.relpath(p, out_dir).replace(os.sep, "/")
            found[l["id"]] = {"src": src, "dur": round(w["duration"], 3), "path": p}
            break
    return found


def beat_seconds(beats: List[Dict[str, Any]], clips: Dict[str, Any], plans: Optional[List[Any]] = None) -> List[float]:
    """Each beat's seconds as the film page plays it (app/ui/film.js durOf): LEAD + clip + TAIL, else the reading time,
    plus a question beat's thinking time and answer (F.quiz_plan)."""
    plans = plans or []
    out = []
    for i, b in enumerate(beats):
        d = (clips[b["id"]]["dur"] + LEAD + TAIL) if b["id"] in clips else read_seconds(b["text"])
        out.append(d + F.quiz_seconds(plans[i] if i < len(plans) else None))
    return out


def write_mix(path: str, beats: List[Dict[str, Any]], clips: Dict[str, Any], plans: Optional[List[Any]] = None,
              sfx: bool = True, lesson: Any = None) -> str:
    """The narration as one mono WAV on the film's timeline: per beat LEAD s, its clip, TAIL s; a beat without a clip is
    silence for its reading time; a question beat then holds its thinking time and answer (plans: F.quiz_plan) in
    silence. With sfx, the film's quiet sound effects (tools/slk_sfx.py, the cues the page plays) are mixed in, 11 dB
    under the narration's measured level. Returns "" or what went wrong."""
    plans = plans or []
    # read every clip first: the WAV's one rate is the clips' rate, so a beat without a clip that comes before the
    # first clip is silence at that same rate (a gap written at another rate would shift the rest of the mix)
    waves = {}
    rate = None
    for b in beats:
        c = clips.get(b["id"])
        if not c:
            continue
        with open(c["path"], "rb") as fh:
            w = V.read_wav(fh.read())
        if rate is None:
            rate = w["rate"]
        if w["rate"] != rate:
            return "the clips have different sample rates (%d and %d)" % (rate, w["rate"])
        waves[b["id"]] = w
    rate = rate or 24000
    out = array.array("h")
    for i, b in enumerate(beats):
        w = waves.get(b["id"])
        # each beat starts where the page starts it (the sum of the seconds before it): no drift from rounding
        start = int(round(sum(beat_seconds(beats[:i], clips, plans)) * rate))
        if len(out) < start:
            out.extend([0] * (start - len(out)))
        if w:
            out.extend([0] * int(LEAD * rate))
            out.extend(w["samples"])
            out.extend([0] * int(TAIL * rate))
        else:
            out.extend([0] * int(read_seconds(b["text"]) * rate))
    end = int(round(sum(beat_seconds(beats, clips, plans)) * rate))
    if len(out) < end:
        out.extend([0] * (end - len(out)))
    if sfx:
        import slk_filmkit as FK
        import slk_sfx as SX
        level = SX.voice_level(out, rate) if waves else None
        cues = SX.cues(beats, beat_seconds(beats, clips, plans), plans, FK.registry()["effects"], lesson)
        SX.mix_into(out, rate, cues, level)
    with open(path, "wb") as fh:
        fh.write(V.wav(out, rate))
    return ""


def make_voice(args: argparse.Namespace, lines: List[Dict[str, Any]], adir: str) -> int:
    """Record the missing narration clips, then check every recorded line against its script (tools/slk_voicecheck.py:
    transcribed with the same key, numbers, names and dropped words compared; a failing line recorded again once, then
    reported). Both share the time budget (args.budget_s: slk.py make); the check never changes the exit code."""
    import slk_cmd_voice as CV
    import slk_voicecheck as VC
    todo = [l for l in lines if not CV.present(adir, l)]
    reqs = len(V.batches(todo, 5))
    print("Narration: %d beats, %d already have a clip, %d to make (%d request(s))." % (len(lines), len(lines) - len(todo), len(todo), reqs))
    if args.dry_run:
        return 0
    keys = CV.keys_from(CV.read_env(args.env, environ=not getattr(args, "file_only", False)))
    if not todo and not keys:
        return 0
    if not keys:
        print("NOT OK: no key. Set GEMINI_API_KEY, or pass --env FILE.")
        return 1

    def have(k: str) -> bool:
        return os.path.isfile(os.path.join(adir, k + ".wav"))

    def save(k: str, data: bytes, meta: Dict[str, Any]) -> Dict[str, Any]:
        try:
            os.makedirs(adir, exist_ok=True)
            tmp = os.path.join(adir, ".%s.tmp" % k)
            with open(tmp, "wb") as fh:
                fh.write(data)
            os.replace(tmp, os.path.join(adir, k + ".wav"))
            return {"ok": True}
        except OSError as exc:
            return {"ok": False, "code": "quota" if getattr(exc, "errno", 0) == 28 else "denied"}

    budget = getattr(args, "budget_s", None)
    deadline = time.monotonic() + budget if budget else None

    def sleep(sec: float) -> None:
        # a time budget (slk.py make): no new wait or request once it is spent
        if deadline is not None and time.monotonic() + sec > deadline:
            raise VC.OutOfTime()
        time.sleep(sec)

    # one request never outlives the budget either (a stalled connection would hold `make` for minutes)
    left = (lambda: max(0.0, min(180.0, deadline - time.monotonic()))) if deadline is not None else 180
    res = None
    late = False
    used = keys[0]
    last_tts = None
    if todo:
        for i, key in enumerate(keys):
            used = key
            try:
                res = V.make_clips(todo, args.voice, have, save, CV.poster(key, left), sleep, gap_ms=22000, batch=5,
                                   max_requests=args.max_requests, style=getattr(args, "style", None))
            except VC.OutOfTime:
                late = True
                break
            if res.get("requests"):
                last_tts = time.monotonic()
            if res["stop"] != "daily" or i == len(keys) - 1:
                break
    ready = len([l for l in lines if CV.present(adir, l)])
    if late:
        print("Voice: %d of %d beats recorded in the time allowed (%d s); the device voice reads the others. "
              "Run make again later to record the rest." % (ready, len(lines), int(budget)))
        return 3 if ready < len(lines) else 0
    stop = res["stop"] if res else None
    if todo:
        print(CV.WORDS[stop].format(n=ready, m=len(lines)) if stop in CV.WORDS else "%d of %d ready." % (ready, len(lines)))
    if stop not in ("key", "offline", "region"):
        try:
            chk = VC.check_lines(lines, adir, CV.poster(used, left), sleep, tts_post=CV.poster(used, left),
                                 last_tts=last_tts, style=getattr(args, "style", None))
            for ln in VC.report(chk):
                print(ln)
        except Exception as exc:  # pragma: no cover - a check that breaks never costs the film its voice
            print("Voice check: not done (%s)." % str(exc)[:120].replace(used, "<key>"))
    return 0 if stop in (None, "daily", "budget") else 1


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("outline", help="the outline file")
    p.add_argument("narration", help="the narration file (only the kept beats, in the kept order)")
    p.add_argument("--lesson", default=None, help="the lesson file (default: found from the outline's lesson id)")
    p.add_argument("-o", "--out", default=None, help="the page to write (default: film.html next to the narration)")
    p.add_argument("--no-storyboard", action="store_true", help="the storyboard was skipped: every beat must be narrated")
    p.add_argument("--mix", metavar="FILE", default=None, help="also write the narration as one WAV on the film's timing")
    p.add_argument("--no-sfx", action="store_true", help="with --mix: leave the quiet sound effects out of the WAV")
    p.add_argument("--make-voice", action="store_true", help="make the missing narration clips first (a Gemini key)")
    p.add_argument("--dry-run", action="store_true", help="with --make-voice: print the cost, call nothing")
    p.add_argument("--env", metavar="FILE", default=None, help="a .env file with GEMINI_API_KEY")
    p.add_argument("--voice", default=V.DEFAULT_VOICE, help="the voice for --make-voice (default %s)" % V.DEFAULT_VOICE)
    p.add_argument("--max-requests", type=int, default=None, help="with --make-voice: stop after this many requests")


def run(args: argparse.Namespace) -> int:
    otext, ntext = F.read_text(args.outline), F.read_text(args.narration)
    if otext is None or ntext is None:
        print("NOT OK: cannot read %s" % (args.outline if otext is None else args.narration))
        return 2
    found = lesson_of(otext, args.outline, args.lesson)
    if found["error"]:
        print("NOT OK: " + found["error"])
        return 1
    lesson = found["lesson"]
    ro = F.outline(otext, lesson=lesson, registry=F.registry())
    if not ro["ok"]:
        print("NOT OK: the outline cannot be used:")
        print("\n".join(F.report(ro, "outline")))
        return 1
    o = ro["outline"]
    for w in ro["warnings"]:  # e.g. a look or an effect the kit does not have: dropped, the film still plays
        print("  warning %s: %s" % (w["path"], w["note"]))
    o = creative_part(o, args.outline)  # creative mode: the scene files put inline, checked (section 8.11)
    rn = F.narration(ntext, outline=o)
    lines = F.report(rn, "narration")
    print("Narration for %s: %d of %d beats ready." % (F.outline_id(o), len(rn["accepted"]), len(rn["accepted"]) + len(rn["rejected"])))
    if lines:
        print("\n".join(lines))
    if not rn["ok"]:
        print("NOT OK: no film; fix the lines above (python3 slk.py card narration).")
        return 1
    n = rn["narration"]
    beats = F.film(o, n)
    narrated = set(b["id"] for b in beats)
    left = [b["id"] for b in o["beats"] if b["id"] not in narrated]
    problems = bool(rn["errors"] or rn["rejected"])
    if left and args.no_storyboard:
        print("  - beats without narration: %s (with --no-storyboard every beat of the outline is narrated)" % ", ".join(left))
        problems = True
    elif left:
        print("Left out (removed on the storyboard): %s" % ", ".join(left))

    lang = V.lesson_lang(lesson)
    adir = os.path.join(os.path.dirname(os.path.abspath(found["path"])), "assets", "audio")
    nlines = narration_lines(beats, lang)
    if args.make_voice:
        code = make_voice(args, nlines, adir)
        if code or args.dry_run:
            return code
    out = args.out or os.path.join(os.path.dirname(os.path.abspath(args.narration)), "film.html")
    out_dir = os.path.dirname(os.path.abspath(out))
    clips = find_clips(nlines, adir, out_dir)
    plans = F.quiz_plan(beats, lesson, on=o.get("quiz") is not False)
    total = sum(beat_seconds(beats, clips, plans))
    print("Film: %d beats, %s; %d with a recorded voice (the others: the device voice, else captions)." % (
        len(beats), F.minutes(total), len(clips)))
    ids = sorted(set(i for b in beats for i in b["items"]))
    title = o.get("title") or lesson.get("title") or "Film"
    data = {"outline": o, "narration": n, "lesson": F.lesson_for_page(lesson, ids), "title": title,
            "lang": lesson.get("lang") or "ar",
            "clips": AV.page_clips(clips, {b["id"]: b["text"] for b in beats})}
    html = F.page("video", data, title, lesson.get("lang") or "ar", lesson.get("dir") or "rtl")
    os.makedirs(out_dir, exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(html)
    fj = os.path.join(out_dir, os.path.splitext(os.path.basename(out))[0] + ".json")
    with open(fj, "w", encoding="utf-8", newline="\n") as fh:
        json.dump({"slk": 1, "kind": "film", "outline": o, "narration": n}, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print("Wrote %s (%d KB) and %s (open it in the app: the lesson gets a Film button)." % (
        os.path.relpath(out), len(html.encode("utf-8")) // 1024, os.path.relpath(fj)))
    if args.mix:
        why = write_mix(args.mix, beats, clips, plans, sfx=not getattr(args, "no_sfx", False), lesson=lesson)
        print(("NOT OK: no mix: " + why) if why else "Wrote %s (the narration on the film's timing)." % os.path.relpath(args.mix))
    print("MP4 is optional: node tools/render_stream.mjs %s%s --out out/ (or a screen recording)." % (
        os.path.relpath(out), " --audio " + os.path.relpath(args.mix) if args.mix else ""))
    if problems:
        print("NOT OK: the film plays the ready beats; fix the lines above.")
    return 1 if problems else 0


COMMAND = {"name": "video", "help": "the film page from an outline and its narration (no render; MP4 optional)",
           "args": _add_args, "run": run}
