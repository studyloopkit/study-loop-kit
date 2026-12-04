"""Study Loop Kit - the film's host avatars: one folder each in film/avatars/<name>/ (film/README.md "An avatar",
contract section 8.18). Python 3.9 stdlib only. The JS side is app/core/filmhost.js (the host layer) and the avatars'
part of app/filmkit.js (written by `python3 slk.py bundle` through tools/slk_filmkit.py).

    find()                        [(name, folder)] of film/avatars, sorted (folders "_x"/".x" skipped)
    registry()                    {name: avatar.json} (readable ones whose name is their folder's)
    check_module(name, folder, spec) -> [problem sentence]   the folder contract (schema, art files, sizes, licence)
    problems()                    every problem of every avatar folder
    frames(spec)                  [(pose, k, relative path)] in a stable order
    css_of(name, folder, spec)    the avatar's CSS: one class per frame (.av-<name>-<pose>-<k>) holding its picture
                                  as a data: URL (a film page and the app need no other file)
    bundle_parts(only=None)       the JS blocks of app/filmkit.js for the avatars (only: the names a page needs)
    pick(script, device, kit, lesson, names) -> name | None   twin of SLK.film.hostPick: who hosts a film
    kit_default(root)             app/config.js filmHost ("auto" when not set)
    subject_of(lesson)            twin of SLK.film.subjectOf (app/core/filmstage.js)
    envelope(samples, rate)       a voice clip's mouth levels: one digit 0-3 per 80 ms (the host's mouth follows it)
    page_clips(clips, texts)      {beat: {src, dur, env, say}} for a film page
    card()                        `python3 slk.py card avatars`
    scaffold(name, …)             the starter folder `python3 slk.py avatar new <name>` writes

An avatar is not private: it is art shared with every film. It never holds a child's photo or name.
"""
from __future__ import annotations

import base64
import json
import math
import os
import re
import struct
import sys
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_schema as S  # noqa: E402

AV_DIR = os.path.join(ROOT, "film", "avatars")
DEFAULT = "finch"  # the kit's own host (film/avatars/finch), drawn in code
NAME_RE = re.compile(r"^[a-z][a-z0-9_]{1,31}$")
POSE_RE = re.compile(r"^[a-z]{2,12}$")
# the poses the host layer plays: [min frames, max frames]; idle, talk, cheer and point are required
POSES = {"idle": (1, 2), "talk": (2, 4), "cheer": (1, 4), "point": (1, 3), "blink": (1, 1), "wave": (1, 4)}
REQUIRED_POSES = ("idle", "talk", "cheer", "point")
MAX_FILE = 200 * 1024
MAX_TOTAL = 600 * 1024
SIDE = (64, 1024)
FPS = 12.5  # the mouth levels of a voice clip: one per 80 ms

LABEL = {"type": "object", "required": ["ar", "fr", "en"], "properties": {
    "ar": {"type": "string", "minLength": 1, "maxLength": 40},
    "fr": {"type": "string", "minLength": 1, "maxLength": 40},
    "en": {"type": "string", "minLength": 1, "maxLength": 40}}}

AVATAR_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "required": ["name", "version", "label", "about", "licence", "drawing", "size", "anchor", "faces", "poses"],
    "properties": {
        "name": {"type": "string", "pattern": "^[a-z][a-z0-9_]{1,31}$"},
        "version": {"type": "integer", "minimum": 1},
        "label": LABEL,
        "about": {"type": "string", "minLength": 10, "maxLength": 160},
        "about_ar": {"type": "string", "minLength": 10, "maxLength": 220},
        "about_fr": {"type": "string", "minLength": 10, "maxLength": 220},
        # who drew it and under which licence it may be shared (the kit is shared: the art must be too)
        "licence": {"type": "object", "required": ["name", "credit"], "properties": {
            "name": {"type": "string", "minLength": 2, "maxLength": 40},
            "credit": {"type": "string", "minLength": 2, "maxLength": 120},
            "url": {"type": "string", "pattern": "^https://[^\\s\"'<>]+$", "maxLength": 200}}},
        # a promise written by the author: the pictures are a drawn character, never a photo of a real person
        "drawing": {"type": "boolean", "enum": [True]},
        # the art box of every frame in px [width, height]; the feet at anchor [x, y] (0..1 of the box)
        "size": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "integer", "minimum": SIDE[0], "maximum": SIDE[1]}},
        "anchor": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "number", "minimum": 0, "maximum": 1}},
        # the way the drawing looks; the film mirrors it so the host always faces the board
        "faces": {"type": "string", "enum": ["left", "right"]},
        "poses": {"type": "object", "required": list(REQUIRED_POSES), "properties": {
            k: {"type": "array", "minItems": lo, "maxItems": hi, "items": {"type": "string", "minLength": 5, "maxLength": 80}}
            for k, (lo, hi) in POSES.items()}},
    },
}

HEADER = "\n/* ================================================================ avatar %s */\n/* film/avatars/%s/avatar.json + its pictures */\n"
BLOCK = """(function (root) {
  "use strict";
  var SLK = root.SLK;
  SLK.filmkit.avatars = SLK.filmkit.avatars || {};
  SLK.filmAvatars = SLK.filmAvatars || {};
  SLK.filmkit.avatars[%s] = %s;
  SLK.filmAvatars[%s] = { spec: SLK.filmkit.avatars[%s], css: %s };
})(typeof globalThis !== "undefined" ? globalThis : this);
"""


def _js(value: Any, indent: Any = None) -> str:
    text = json.dumps(value, ensure_ascii=False, indent=indent)
    return text.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def _read(path: str) -> str:
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    return text[1:] if text.startswith("\ufeff") else text


def find(adir: str = AV_DIR) -> List[Tuple[str, str]]:
    out = []
    if not os.path.isdir(adir):
        return out
    for entry in sorted(os.listdir(adir)):
        full = os.path.join(adir, entry)
        if entry.startswith(("_", ".")) or not os.path.isdir(full):
            continue
        if os.path.isfile(os.path.join(full, "avatar.json")):
            out.append((entry, full))
    return out


def read_spec(folder: str) -> Any:
    return S.loads(_read(os.path.join(folder, "avatar.json")))


def registry(adir: str = AV_DIR) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for name, folder in find(adir):
        try:
            spec = read_spec(folder)
        except (ValueError, OSError):
            continue
        if isinstance(spec, dict) and spec.get("name") == name:
            out[name] = spec
    return out


def frames(spec: Dict[str, Any]) -> List[Tuple[str, int, str]]:
    out = []
    poses = spec.get("poses") if isinstance(spec.get("poses"), dict) else {}
    for pose in sorted(poses):
        files = poses[pose] if isinstance(poses[pose], list) else []
        for k, rel in enumerate(files):
            if isinstance(rel, str):
                out.append((pose, k, rel))
    return out


# ------------------------------------------------------------------ the pictures

SVG_BAD = [
    (re.compile(r"<\s*script", re.I), "a <script>"),
    (re.compile(r"<\s*foreignObject", re.I), "a <foreignObject>"),
    (re.compile(r"\son[a-z]+\s*=", re.I), "an on…= event attribute"),
    (re.compile(r"(?:href|src)\s*=\s*[\"'](?!#|data:image/)", re.I), "a link to another file (only #ids and data:image pictures)"),
    (re.compile(r"url\(\s*[\"']?(?!#|data:image/)", re.I), "a url() to another file"),
    (re.compile(r"<!ENTITY|<!DOCTYPE", re.I), "a DOCTYPE or entity"),
    (re.compile(r"@import", re.I), "an @import"),
    (re.compile(r"<\s*(?:image|use)\b[^>]*(?:href)\s*=\s*[\"']https?:", re.I), "a picture from the network"),
]


def svg_problems(text: str) -> List[str]:
    out = []
    if not re.search(r"<svg\b", text):
        out.append("it is not an SVG drawing (no <svg>)")
    for rx, what in SVG_BAD:
        if rx.search(text):
            out.append("it holds %s" % what)
    if not re.search(r"\bviewBox\s*=", text):
        out.append("it has no viewBox (the film scales the drawing to the avatar's size)")
    return out


def png_info(data: bytes) -> Optional[Dict[str, Any]]:
    """{w, h, alpha} of a PNG (alpha: a colour type with alpha, or a tRNS chunk), else None."""
    if data[:8] != b"\x89PNG\r\n\x1a\n" or len(data) < 33 or data[12:16] != b"IHDR":
        return None
    w, h = struct.unpack(">II", data[16:24])
    ctype = data[25]
    alpha = ctype in (4, 6)
    pos = 8
    while not alpha and pos + 8 <= len(data):
        ln = struct.unpack(">I", data[pos:pos + 4])[0]
        kind = data[pos + 4:pos + 8]
        if kind == b"tRNS":
            alpha = True
        if kind == b"IDAT":
            break
        pos += 12 + ln
    return {"w": w, "h": h, "alpha": alpha}


def _inside(folder: str, rel: str) -> Optional[str]:
    if not isinstance(rel, str) or rel.startswith(("/", "\\")) or ".." in rel.replace("\\", "/").split("/") or ":" in rel:
        return None
    full = os.path.normpath(os.path.join(folder, rel))
    return full if full.startswith(os.path.normpath(folder) + os.sep) else None


def check_module(name: str, folder: str, spec: Any) -> List[str]:
    probs = ["%s: expected %s; got %s. %s" % (e["path"] or "avatar.json", e["expected"], e["got"], e["fix"])
             for e in S.check(AVATAR_SCHEMA, spec, root="avatar.json")["errors"]]
    if not isinstance(spec, dict):
        return probs
    if spec.get("name") != name:
        probs.append('"name" is %s but the folder is %s: they must be the same' % (_js(spec.get("name")), name))
    if name in ("none", "auto"):
        probs.append('"%s" is a word of the film\'s "host" field: choose another name' % name)
    poses = spec.get("poses") if isinstance(spec.get("poses"), dict) else {}
    for pose in poses:
        if pose not in POSES:
            probs.append("pose %r is not one the film plays (%s)" % (pose, ", ".join(sorted(POSES))))
    size = spec.get("size") if isinstance(spec.get("size"), list) and len(spec.get("size")) == 2 else None
    total = 0
    for pose, k, rel in frames(spec):
        full = _inside(folder, rel)
        where = "poses.%s[%d] %s" % (pose, k, rel)
        if not full:
            probs.append("%s: a path inside the avatar's folder (like art/%s%d.svg)" % (where, pose, k))
            continue
        if not os.path.isfile(full):
            probs.append("%s: the file is missing" % where)
            continue
        ext = os.path.splitext(full)[1].lower()
        with open(full, "rb") as fh:
            data = fh.read()
        total += len(data)
        if len(data) > MAX_FILE:
            probs.append("%s: %d KB, over %d KB a picture (make it smaller)" % (where, len(data) // 1024, MAX_FILE // 1024))
        if ext == ".svg":
            try:
                text = data.decode("utf-8")
            except UnicodeDecodeError:
                probs.append("%s: an SVG must be UTF-8 text" % where)
                continue
            probs.extend("%s: %s" % (where, p) for p in svg_problems(text))
        elif ext == ".png":
            info = png_info(data)
            if not info:
                probs.append("%s: not a PNG picture" % where)
                continue
            if not info["alpha"]:
                probs.append("%s: the PNG has no transparency: export it with a transparent background" % where)
            if size and (info["w"], info["h"]) != (size[0], size[1]):
                probs.append("%s: %dx%d px but \"size\" says %dx%d: every frame has the avatar's size" % (
                    where, info["w"], info["h"], size[0], size[1]))
        else:
            probs.append("%s: only .svg or .png pictures" % where)
    if total > MAX_TOTAL:
        probs.append("the pictures weigh %d KB in all, over %d KB (every film page carries them)" % (total // 1024, MAX_TOTAL // 1024))
    if not os.path.isdir(os.path.join(folder, "golden")):
        probs.append("missing golden/ (run SLK_UPDATE_GOLDEN=%s node tests/run.mjs)" % name)
    return probs


def problems(adir: str = AV_DIR) -> List[str]:
    out = []
    for name, folder in find(adir):
        try:
            spec = read_spec(folder)
        except (ValueError, OSError) as exc:
            out.append("film/avatars/%s/avatar.json cannot be read: %s" % (name, exc))
            continue
        out.extend("film/avatars/%s: %s" % (name, p) for p in check_module(name, folder, spec))
    return out


def frame_class(name: str, pose: str, k: int) -> str:
    return "av-%s-%s-%d" % (name, pose, k)


def css_of(name: str, folder: str, spec: Dict[str, Any]) -> str:
    rules = []
    for pose, k, rel in frames(spec):
        full = _inside(folder, rel)
        if not full or not os.path.isfile(full):
            continue
        with open(full, "rb") as fh:
            data = fh.read()
        mime = "image/svg+xml" if full.lower().endswith(".svg") else "image/png"
        rules.append('.%s{background-image:url("data:%s;base64,%s")}' % (
            frame_class(name, pose, k), mime, base64.b64encode(data).decode("ascii")))
    return "\n".join(rules) + "\n"


def bundle_parts(adir: str = AV_DIR, only: Optional[List[str]] = None) -> Tuple[List[str], List[str]]:
    """(the JS blocks for app/filmkit.js, ["name@version"]) of the readable avatars (only: those names)."""
    parts, names = [], []
    for name, folder in find(adir):
        if only is not None and name not in only:
            continue
        try:
            spec = read_spec(folder)
        except (ValueError, OSError):
            continue
        if not isinstance(spec, dict) or spec.get("name") != name:
            continue
        q = _js(name)
        parts.append(HEADER % (name, name))
        parts.append(BLOCK % (q, _js(spec, 2).replace("\n", "\n  "), q, q, _js(css_of(name, folder, spec))))
        names.append("%s@%s" % (name, spec.get("version")))
    return parts, names


# ------------------------------------------------------------------ who hosts a film (twin of SLK.film.hostPick)

SUBJECTS = [("history", r"^(hist|histoire|tarikh|تاريخ)"), ("geography", r"^(geo|جغرافيا)"), ("science", r"^(sci|svt|bio|علوم)"),
            ("math", r"^(math|رياضيات)"), ("islamic", r"^(islam|quran|tarbiya|تربية)"), ("arabic", r"^(arab|lugha|عربية)"),
            ("french", r"^(french|francais|français|فرنسية)$"), ("english", r"^(english|anglais|إنجليزية)$"),
            ("civic", r"^(civi|madani)")]


def subject_of(lesson: Any) -> str:
    """The lesson's subject (lesson.subject, else a word of its id, never the country): twin of SLK.film.subjectOf."""
    if not isinstance(lesson, dict):
        return ""
    words = ([lesson["subject"]] if isinstance(lesson.get("subject"), str) else []) + \
            (lesson["id"].split("/")[1:] if isinstance(lesson.get("id"), str) else [])
    for w in words:
        w = str(w).lower()
        for sid, rx in SUBJECTS:
            if re.search(rx, w):
                return sid
    return ""


def _word(v: Any) -> str:
    return v.strip().lower() if isinstance(v, str) else ""


def pick(script: Any = None, device: Any = None, kit: Any = None, lesson: Any = None,
         names: Optional[List[str]] = None) -> Optional[str]:
    """Who hosts the film: the parent's choice on the device, then the film's "host", then the kit's (app/config.js
    filmHost); "none" stops there, "auto" (or nothing, or a name the kit lacks) asks the next one. In the end "auto":
    the kit's own host, except in maths (characters everywhere were too much there: the owner's audiences)."""
    have = set(names if names is not None else registry())
    for v in (device, script, kit):
        w = _word(v)
        if not w or w == "auto":
            continue
        if w == "none":
            return None
        if w in have:
            return w
    if subject_of(lesson) == "math":
        return None
    return DEFAULT if DEFAULT in have else None


def kit_default(root: str = ROOT) -> str:
    """app/config.js filmHost: "auto" (the default), "none" or an avatar's name."""
    try:
        with open(os.path.join(root, "app", "config.js"), encoding="utf-8") as fh:
            text = fh.read()
    except OSError:
        return "auto"
    m = re.search(r"\bfilmHost\s*:\s*\"([a-z0-9_]*)\"", text)
    return m.group(1) if m and m.group(1) else "auto"


# ------------------------------------------------------------------ the mouth follows the recorded voice

def envelope(samples: Any, rate: int, fps: float = FPS) -> str:
    """One digit per 1/fps s of a clip: 0 = the mouth shut (silence), 1-3 = more open. Levels are relative to the
    clip's own loud frames (the 90th percentile), so a quiet take moves the mouth as much as a loud one."""
    n = len(samples)
    step = max(1, int(round(rate / fps)))
    rms = []
    for i in range(0, n, step):
        chunk = samples[i:i + step]
        if not len(chunk):
            break
        s = 0.0
        for x in chunk[::4]:
            s += float(x) * float(x)
        rms.append(math.sqrt(s / max(1, len(chunk[::4]))))
    if not rms:
        return ""
    ref = sorted(rms)[int(0.9 * (len(rms) - 1))] or 1.0
    out = []
    for v in rms:
        u = v / ref
        out.append("0" if u < 0.14 else "1" if u < 0.4 else "2" if u < 0.72 else "3")
    return "".join(out)


def clip_env(path: str) -> str:
    try:
        import slk_voice as V
        with open(path, "rb") as fh:
            w = V.read_wav(fh.read())
    except (OSError, ImportError):
        return ""
    if not w.get("ok"):
        return ""
    return envelope(w["samples"], w["rate"])


def page_clips(clips: Dict[str, Any], texts: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
    """The clips a film page carries: {beat: {src, dur, env?, say?, credit?}} (env: the mouth levels, when the WAV
    reads; say: when each word of the beat's text is said, tools/slk_filmsay.py, when texts {beat: narration} are
    given; credit: a recitation's credit, shown as its caption)."""
    out = {}
    for k, v in clips.items():
        one = {"src": v["src"], "dur": v["dur"]}
        env = clip_env(v["path"]) if isinstance(v.get("path"), str) else ""
        if env:
            one["env"] = env
        if texts and isinstance(texts.get(k), str) and isinstance(v.get("path"), str) and not v.get("credit"):
            import slk_filmsay as SAY
            say = SAY.clip_say(v["path"], texts[k])
            if say and say.get("n"):
                one["say"] = say
        if v.get("credit"):
            one["credit"] = v["credit"]
        out[k] = one
    return out


# ------------------------------------------------------------------ the card

RULES = """Pictures (each frame one file in art/, SVG or PNG):
- a drawn character (animal, robot, creature, a person drawn by hand), never a photo of a real child or person; no
  child's name or face from your family; "drawing": true in avatar.json says so;
- a transparent background (PNG: with alpha; SVG: nothing behind the character), the character only, no text;
- every frame the same size ("size" [w, h], 64-1024 px; 200x240 reads well), the feet at "anchor" ([0.5, 0.97]),
  looking the way "faces" says (the film mirrors it toward the board);
- poses: idle (1-2), talk (2-4: the mouth a little, more, most open), cheer (1-4), point (1-3: an arm or wing toward
  "faces"; a 2nd frame with the mouth open), optional blink (1) and wave (1-4: the goodbye);
- at most 200 KB a picture and 600 KB in all (every film page carries them); SVG without scripts or links;
- a licence you may share: your own drawing ("own", your credit), CC0, or CC BY with the author's credit and url."""


def card(adir: str = AV_DIR) -> str:
    reg = registry(adir)
    lines = ["## avatars (the film's host: a small character beside the board; film/avatars/<name>/)",
             'host (film level, in film-script.json or the outline): "<name>" | "none". Leave it out: the parent\'s '
             'choice in the app (Settings), else app/config.js filmHost, else "auto" = %s, and no host in maths.' % DEFAULT]
    for k, v in sorted(reg.items()):
        poses = v.get("poses") or {}
        lic = v.get("licence") or {}
        lines.append("- %s (%s): %s Poses: %s. Licence: %s, %s." % (
            k, (v.get("label") or {}).get("en", k), v.get("about", ""),
            ", ".join("%s %d" % (p, len(poses[p])) for p in sorted(poses)), lic.get("name", "?"), lic.get("credit", "?")))
    lines.append("The host stands in the free margin beside the board (the board makes room; it never covers it), "
                 "talks while the beat is narrated (its mouth follows the recorded voice), points at a book picture, "
                 "asks with the your-turn badge, cheers on a star and the recap, waves goodbye at the end; it is bigger "
                 "on the title, still while the board explains, and steps out of dense beats and stage effects. Never "
                 "an effect (not in the half-the-beats rule). Light mode: one still pose.")
    lines.append("Add one: python3 slk.py avatar new <name> (a working starter in film/avatars/<name>/), replace the "
                 "pictures in art/ and the words of avatar.json, python3 slk.py avatar check, python3 slk.py bundle, "
                 "SLK_UPDATE_GOLDEN=<name> node tests/run.mjs, python3 slk.py film-gallery (site/film.html shows its poses).")
    lines.append(RULES)
    return "\n".join(lines)


# ------------------------------------------------------------------ the starter folder (slk.py avatar new)

def _starter_svg(pose: str, k: int) -> str:
    """A plain round character drawn in code: the starter's art, to be replaced by the author's own pictures."""
    mouth = {("idle", 0): "M84 132 Q100 140 116 132", ("blink", 0): "M84 132 Q100 140 116 132",
             ("point", 0): "M86 132 Q100 138 114 132"}
    eyes = '<circle cx="80" cy="104" r="8" fill="#1d2a33"/><circle cx="120" cy="104" r="8" fill="#1d2a33"/>'
    if pose == "blink":
        eyes = '<path d="M72 106 h16 M112 106 h16" stroke="#1d2a33" stroke-width="5" stroke-linecap="round"/>'
    if pose in ("cheer", "wave"):
        eyes = '<path d="M72 108 q8 -10 16 0 M112 108 q8 -10 16 0" fill="none" stroke="#1d2a33" stroke-width="5" stroke-linecap="round"/>'
    if (pose, k) in mouth:
        m = '<path d="%s" fill="none" stroke="#1d2a33" stroke-width="5" stroke-linecap="round"/>' % mouth[(pose, k)]
    else:
        o = 6 + 7 * k if pose == "talk" else 12
        m = '<ellipse cx="100" cy="134" rx="14" ry="%d" fill="#6b2430"/>' % o
    arms = '<path d="M46 150 q-16 20 -6 40 M154 150 q16 20 6 40" fill="none" stroke="#c0571f" stroke-width="10" stroke-linecap="round"/>'
    if pose == "cheer":
        up = 1 if k % 2 == 0 else 0.8
        arms = ('<path d="M48 140 q-24 -%d -20 -60 M152 140 q24 -%d 20 -60" fill="none" stroke="#c0571f" stroke-width="10" '
                'stroke-linecap="round"/>' % (30 * up, 30 * up))
    if pose == "point":
        arms = ('<path d="M46 150 q-16 20 -6 40" fill="none" stroke="#c0571f" stroke-width="10" stroke-linecap="round"/>'
                '<path d="M154 146 h40" stroke="#c0571f" stroke-width="10" stroke-linecap="round"/>')
    if pose == "wave":
        arms = ('<path d="M46 150 q-16 20 -6 40" fill="none" stroke="#c0571f" stroke-width="10" stroke-linecap="round"/>'
                '<path d="M152 140 l%d -54" stroke="#c0571f" stroke-width="10" stroke-linecap="round"/>' % (30 if k else 6))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240" width="200" height="240">'
            '<ellipse cx="100" cy="150" rx="62" ry="78" fill="#f39a4a" stroke="#c0571f" stroke-width="5"/>'
            '<ellipse cx="86" cy="118" rx="22" ry="14" fill="#ffd2a6" opacity=".7"/>%s%s%s'
            '<path d="M80 226 v10 M120 226 v10" stroke="#c0571f" stroke-width="8" stroke-linecap="round"/></svg>\n'
            % (arms, eyes, m))


STARTER_POSES = {"idle": 1, "blink": 1, "talk": 3, "cheer": 2, "point": 1, "wave": 2}


def scaffold(name: str, adir: str = AV_DIR) -> Dict[str, Any]:
    """Write film/avatars/<name>/ (avatar.json, art/*.svg, golden/ cases): a working avatar to replace. Returns
    {"ok", "folder", "files", "note"}; never overwrites a folder that exists."""
    if not NAME_RE.match(name or "") or name in ("none", "auto"):
        return {"ok": False, "folder": "", "files": [], "note": "a name in a-z, 0-9 and _ (2-32 letters, starting with a "
                                                               "letter; not none or auto)"}
    folder = os.path.join(adir, name)
    if os.path.exists(folder):
        return {"ok": False, "folder": folder, "files": [], "note": "film/avatars/%s exists already" % name}
    os.makedirs(os.path.join(folder, "art"))
    os.makedirs(os.path.join(folder, "golden"))
    files = []
    poses: Dict[str, List[str]] = {}
    for pose, n in STARTER_POSES.items():
        for k in range(n):
            rel = "art/%s%d.svg" % (pose, k)
            with open(os.path.join(folder, rel), "w", encoding="utf-8", newline="\n") as fh:
                fh.write(_starter_svg(pose, k))
            poses.setdefault(pose, []).append(rel)
            files.append(rel)
    spec = {"name": name, "version": 1,
            "label": {"ar": name, "fr": name, "en": name},
            "about": "A starter host made by `slk.py avatar new`: replace its pictures and this line.",
            "licence": {"name": "own", "credit": "TODO: who drew it"},
            "drawing": True, "size": [200, 240], "anchor": [0.5, 0.97], "faces": "right", "poses": poses}
    with open(os.path.join(folder, "avatar.json"), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(spec, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    files.append("avatar.json")
    for case in GOLDEN_CASES:
        rel = "golden/%s.json" % case["case"]
        body = {k: v for k, v in case.items() if k != "case"}
        with open(os.path.join(folder, rel), "w", encoding="utf-8", newline="\n") as fh:
            json.dump(body, fh, ensure_ascii=False, indent=2)
            fh.write("\n")
        files.append(rel)
    return {"ok": True, "folder": folder, "files": files, "note": ""}


# the golden cases every avatar gets (tests/avatars.test.mjs draws the host layer at these seconds)
GOLDEN_CASES = [
    {"case": "ar-intro", "about": "the title beat in Arabic: the entrance, then the host talks (mouth from a voice clip)",
     "lang": "ar", "role": "title", "first": True, "dur": 6, "talk": [0.3, 5.4], "env": "0123321012332100123",
     "times": [0, 0.3, 0.6, 1.0, 1.6, 3.0, 5.8]},
    {"case": "fr-beat", "about": "a plain beat in French: idle, blinks, talks with no clip (from the text), on the right",
     "lang": "fr", "role": "beat", "dur": 8, "talk": [0.3, 7.1], "text": "Le temps passe. Le passé vient avant le présent.",
     "times": [0, 0.2, 1.4, 2.5, 4.0, 7.6]},
    {"case": "ar-picture", "about": "a book picture beat: the host points toward the board",
     "lang": "ar", "role": "beat", "dur": 9, "point": [[0.35, 2.3]], "talk": [0.3, 8.1], "times": [0.2, 0.8, 1.6, 3.0]},
    {"case": "ar-quiz", "about": "a question beat: your turn (the host steps up beside the ring), then a cheer on the star",
     "lang": "ar", "role": "beat", "dur": 14, "quiz": [8, 5, 2.4], "times": [7.0, 8.2, 10.5, 13.0, 13.9, 14]},
    {"case": "fr-last", "about": "the recap, last beat: a cheer at the start, then the goodbye wave and the exit",
     "lang": "fr", "role": "recap", "last": True, "dur": 7, "times": [0.4, 1.0, 3.0, 5.4, 6.0, 6.7, 7]},
    {"case": "ar-light", "about": "light mode: one still pose whatever the time, no entrance",
     "lang": "ar", "role": "title", "first": True, "light": True, "dur": 6, "talk": [0.3, 5.4], "times": [0, 0.5, 2, 5.9]},
]
