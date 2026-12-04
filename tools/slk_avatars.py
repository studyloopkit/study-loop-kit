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
    persona(spec)                 the avatar's character (avatar.json "persona"), or None
    persona_problems(p)           what the schema cannot say: three forms for every word to the child, vowelled
                                  Arabic, lines that fit the badge and the stamp
    line(spec, kind, lang, gender, seed) -> text   one of its lines (greeting, signoff, turn, catchphrase; praise and
                                  retry: the seed picks one), in the child's form; "" when it has none in that language
                                  (twin of SLK.film.hostLine, fixture tests/fixtures/avatars/persona.json)
    voice_of(spec) -> (voice name, style)   the recorded voice and its direction (tools/slk_voice.py request)
    persona_block(name, spec, lang)   the lines `card script` carries so the narration is written in that voice
    has_greeting(text, lang) · has_signoff(text, lang) · fills(beats, spec, lang, gender)   what `make` adds to a
                                  script that leaves the fixed moments out (contract section 8.22)

An avatar is not private: it is art and a character shared with every film. It never holds a child's photo or name.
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
# the poses the host layer plays: [min frames, max frames]; idle, talk and cheer are required. The others fall back:
# think (the child's thinking time) -> point -> idle; point -> talk or idle; wave (the goodbye) -> cheer; blink -> none
POSES = {"idle": (1, 2), "talk": (2, 4), "cheer": (1, 4), "point": (1, 3), "think": (1, 2), "blink": (1, 1), "wave": (1, 4)}
REQUIRED_POSES = ("idle", "talk", "cheer")
MIME = {".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp"}
MAX_FILE = 200 * 1024
MAX_TOTAL = 600 * 1024
SIDE = (64, 1024)
FPS = 12.5  # the mouth levels of a voice clip: one per 80 ms

LABEL = {"type": "object", "required": ["ar", "fr", "en"], "properties": {
    "ar": {"type": "string", "minLength": 1, "maxLength": 40},
    "fr": {"type": "string", "minLength": 1, "maxLength": 40},
    "en": {"type": "string", "minLength": 1, "maxLength": 40}}}

# ------------------------------------------------------------------ the character (avatar.json "persona", section 8.22)
# An avatar is a character, not only pictures: its name, whether it says «أَنا مُتَأَكِّدَةٌ» or «أَنا مُتَأَكِّدٌ» (gender),
# a paragraph for whoever writes the narration (tone, energy, humour, favourite images), what it calls the child, its
# own short lines, and its recorded voice. A word said TO the child is written in the kit's three forms,
# «{girl|boy|unknown}»: a shared film never guesses.
LANGS = ("ar", "fr", "en")
VOICE_RE = "^[A-Z][a-z]{1,23}$"  # a Gemini prebuilt voice name (Sulafat, Kore, Puck…)
# the direction of the recorded voice: one short line of plain English (letters, spaces, comma, semicolon, apostrophe,
# hyphen). Nothing in it can pass for a line of the transcript or a heading of the request; it travels in the
# request's notes, never in the text to say, and the voice check knows its words (tools/slk_voicecheck.py)
STYLE_RE = "^[A-Za-z][A-Za-z ,;'-]{10,158}[a-z]$"
LINE_KINDS = ("greeting", "signoff", "turn", "catchphrase")  # one text each
LIST_KINDS = ("praise", "retry")                             # several texts: a seed picks one
TURN_MAX = 24   # the your-turn badge (film/effects/your_turn)
STAMP_MAX = 24  # the recap's stamp (film/effects/stamp params.text)


def _txt(lo: int, hi: int) -> Dict[str, Any]:
    return {"type": "string", "minLength": lo, "maxLength": hi}


PERSONA_LINES: Dict[str, Any] = {
    "type": "object", "required": ["greeting", "signoff", "praise", "retry", "turn"], "properties": {
        "greeting": _txt(2, 120),     # the title beat, said first
        "signoff": _txt(2, 120),      # the last beat, said last
        "turn": _txt(2, 90),          # the badge while the child answers (24 letters at most once a form is picked)
        "catchphrase": _txt(2, 90),   # a few words it likes to say (the script writer uses it once, where it fits)
        "praise": {"type": "array", "minItems": 2, "maxItems": 6, "items": _txt(2, 70)},   # on a star, the recap's stamp
        "retry": {"type": "array", "minItems": 2, "maxItems": 6, "items": _txt(2, 110)}}}  # after a mistake: kind, never blame

PERSONA_SCHEMA: Dict[str, Any] = {
    "type": "object", "required": ["name", "gender", "voice", "about", "calls", "lines"], "properties": {
        "name": {"type": "object", "required": list(LANGS), "properties": {l: _txt(1, 24) for l in LANGS}},
        # its grammatical gender, for lines in the first person
        "gender": {"type": "string", "enum": ["f", "m"]},
        "voice": {"type": "object", "required": ["name", "style"], "properties": {
            "name": {"type": "string", "pattern": VOICE_RE}, "style": {"type": "string", "pattern": STYLE_RE}}},
        # one paragraph for the script writer (English first: the assistant reads it; ar / fr for the gallery)
        "about": {"type": "object", "required": ["en"], "properties": {l: _txt(40, 700) for l in LANGS}},
        # what it calls the child, per language: «{يا بَطَلَة|يا بَطَل|يا أَبْطال}»
        "calls": {"type": "object", "minProperties": 1, "properties": {l: _txt(2, 70) for l in LANGS}},
        # its own lines in the languages it speaks (one at least; a film in another gets the kit's plain words)
        "lines": {"type": "object", "minProperties": 1, "properties": {l: PERSONA_LINES for l in LANGS}}}}

AVATAR_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "required": ["name", "version", "label", "about", "licence", "drawing", "size", "anchor", "faces", "poses", "persona"],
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
        # the character: who it is, how it talks to the child, its own lines, its recorded voice (PERSONA_SCHEMA)
        "persona": PERSONA_SCHEMA,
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


def webp_info(data: bytes) -> Optional[Dict[str, Any]]:
    """{w, h, alpha} of a WebP picture (the canvas of VP8X, a lossless VP8L or a plain lossy VP8 frame), else None."""
    if len(data) < 30 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        return None
    kind = data[12:16]
    if kind == b"VP8X":
        w = 1 + (data[24] | data[25] << 8 | data[26] << 16)
        h = 1 + (data[27] | data[28] << 8 | data[29] << 16)
        return {"w": w, "h": h, "alpha": bool(data[20] & 0x10)}
    if kind == b"VP8L" and data[20] == 0x2F:
        bits = data[21] | data[22] << 8 | data[23] << 16 | data[24] << 24
        return {"w": 1 + (bits & 0x3FFF), "h": 1 + ((bits >> 14) & 0x3FFF), "alpha": bool((bits >> 28) & 1)}
    if kind == b"VP8 " and data[23:26] == b"\x9d\x01\x2a":
        w, h = struct.unpack("<HH", data[26:30])
        return {"w": w & 0x3FFF, "h": h & 0x3FFF, "alpha": False}
    return None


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
        elif ext in (".png", ".webp"):
            what = "PNG" if ext == ".png" else "WebP"
            info = png_info(data) if ext == ".png" else webp_info(data)
            if not info:
                probs.append("%s: not a %s picture" % (where, what))
                continue
            if not info["alpha"]:
                probs.append("%s: the %s has no transparency: export it with a transparent background" % (where, what))
            if size and (info["w"], info["h"]) != (size[0], size[1]):
                probs.append("%s: %dx%d px but \"size\" says %dx%d: every frame has the avatar's size" % (
                    where, info["w"], info["h"], size[0], size[1]))
        else:
            probs.append("%s: only .svg, .png or .webp pictures" % where)
    if total > MAX_TOTAL:
        probs.append("the pictures weigh %d KB in all, over %d KB (every film page carries them)" % (total // 1024, MAX_TOTAL // 1024))
    if isinstance(spec.get("persona"), dict):
        probs.extend("persona: " + x for x in persona_problems(spec["persona"]))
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
        mime = MIME.get(os.path.splitext(full)[1].lower(), "image/png")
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


# ------------------------------------------------------------------ the character's words (section 8.22)

_AR_LETTER = re.compile("[\u0621-\u063a\u0641-\u064a]")
_AR_MARK = re.compile("[\u064b-\u0652\u0670]")
_FORMS = re.compile(r"\{([^{}|]*)\|([^{}|]*)(?:\|([^{}|]*))?\}")
VOWELLED = 0.15  # marks per Arabic letter: under it the text is surely not vowelled (long vowels and ال carry none)
# how a title beat already says hello and a last beat goodbye (normalised words: tools/slk_filmauto.py norm)
GREET = {"ar": ["اهلا", "مرحبا", "السلام عليكم", "سلام", "صباح الخير", "مساء الخير", "حياك", "حياكم"],
         "fr": ["bonjour", "bonsoir", "salut", "coucou", "bienvenue"],
         "en": ["hello", "hi", "hey", "welcome", "good morning", "good afternoon"]}
BYE = {"ar": ["الي اللقاء", "مع السلامه", "وداعا", "الي الملتقي", "نلتقي", "اراك", "اراكم", "في امان الله"],
       "fr": ["a bientot", "au revoir", "a la prochaine", "a tres vite", "a demain", "salut"],
       "en": ["goodbye", "bye", "see you", "until next time", "so long"]}


def _lang2(lang: Any) -> str:
    l = str(lang or "")[:2].lower()
    return l if l in LANGS else "en"


def _one_line(v: Any) -> str:
    return " ".join(v.split()) if isinstance(v, str) else ""


def persona(spec: Any) -> Optional[Dict[str, Any]]:
    p = spec.get("persona") if isinstance(spec, dict) else None
    return p if isinstance(p, dict) and isinstance(p.get("lines"), dict) else None


def _forms(text: str) -> List[str]:
    """The text as a girl, a boy and a child the kit does not know hear it."""
    import slk_film as F
    return [_one_line(F.gendered(text, g)) for g in ("f", "m", None)]


def line(spec: Any, kind: str, lang: Any, gender: Optional[str] = None, seed: Any = 0) -> str:
    """One of the character's lines in the child's form: greeting, signoff, turn, catchphrase; praise and retry hold
    several and the seed (a whole number: the stars so far, the beat's index) picks one. "" when the avatar has no
    persona, no lines in that language, or no such line. Twin of SLK.film.hostLine (app/core/filmhost.js)."""
    p = persona(spec)
    ls = p["lines"].get(_lang2(lang)) if p else None
    v = ls.get(kind) if isinstance(ls, dict) else None
    if isinstance(v, list):
        v = [x for x in v if isinstance(x, str) and x.strip()]
        try:
            k = int(seed)
        except (TypeError, ValueError):
            k = 0
        v = v[k % len(v)] if v else ""
    if not isinstance(v, str) or not v.strip():
        return ""
    import slk_film as F
    return _one_line(F.gendered(v, gender if gender in ("f", "m") else None))


def stamp_text(spec: Any, lang: Any, gender: Optional[str] = None) -> str:
    """The praise the recap's stamp prints: the character's first praise that fits a stamp, else ""."""
    p = persona(spec)
    ls = p["lines"].get(_lang2(lang)) if p else None
    for k, v in enumerate(ls.get("praise") or [] if isinstance(ls, dict) else []):
        t = line(spec, "praise", lang, gender, k)
        if t and len(t) <= STAMP_MAX:
            return t
    return ""


def voice_of(spec: Any) -> Tuple[Optional[str], str]:
    """(the Gemini voice name, the style direction) of the character; (None, "") when it names none. Both are checked
    again here: a name or a direction that is not in the contract's shape never reaches a request."""
    p = persona(spec)
    v = p.get("voice") if p and isinstance(p.get("voice"), dict) else {}
    import slk_voice as V
    name = v.get("name") if isinstance(v.get("name"), str) and re.fullmatch(VOICE_RE, v["name"]) else None
    return name, V.clean_style(v.get("style"))


def persona_problems(p: Any) -> List[str]:
    """What PERSONA_SCHEMA cannot say (the schema's own errors come from check_module)."""
    out: List[str] = []
    if not isinstance(p, dict):
        return out
    lines = p.get("lines") if isinstance(p.get("lines"), dict) else {}
    calls = p.get("calls") if isinstance(p.get("calls"), dict) else {}
    texts: List[Tuple[str, str, str]] = []  # (where, language, text)
    for lang in LANGS:
        ls = lines.get(lang)
        if not isinstance(ls, dict):
            continue
        if not isinstance(calls.get(lang), str):
            out.append("calls.%s is missing: what the character calls the child in that language, in three forms "
                       "{girl|boy|unknown}" % lang)
        for kind in LINE_KINDS:
            if isinstance(ls.get(kind), str):
                texts.append(("lines.%s.%s" % (lang, kind), lang, ls[kind]))
        for kind in LIST_KINDS:
            for k, v in enumerate(ls.get(kind) if isinstance(ls.get(kind), list) else []):
                if isinstance(v, str):
                    texts.append(("lines.%s.%s[%d]" % (lang, kind, k), lang, v))
        turn = ls.get("turn")
        if isinstance(turn, str) and any(len(f) > TURN_MAX for f in _forms(turn)):
            out.append("lines.%s.turn: over %d letters once a form is picked (it is the your-turn badge)" % (lang, TURN_MAX))
        praise = [v for v in (ls.get("praise") if isinstance(ls.get("praise"), list) else []) if isinstance(v, str)]
        if praise and not any(all(len(f) <= STAMP_MAX for f in _forms(v)) for v in praise):
            out.append("lines.%s.praise: one praise of %d letters at most in every form (the recap's stamp prints it)"
                       % (lang, STAMP_MAX))
    for lang in LANGS:
        if isinstance(calls.get(lang), str):
            texts.append(("calls.%s" % lang, lang, calls[lang]))
    voice = p.get("voice") if isinstance(p.get("voice"), dict) else {}
    for k in ("name", "style"):
        if isinstance(voice.get(k), str) and ("\n" in voice[k] or "\r" in voice[k]):
            out.append("voice.%s: one line" % k)
    for where, lang, text in texts:
        if "\n" in text or "\r" in text or text != text.strip():
            out.append("%s: one line, no space around it" % where)
        gaps = [m.group(0) for m in _FORMS.finditer(text) if m.group(3) is None]
        if gaps:
            out.append("%s: %s has no third form: write {girl|boy|unknown} (a shared film does not know the child)"
                       % (where, gaps[0]))
        if re.search(r"[{}|]", _FORMS.sub("", text)):
            out.append("%s: a brace or a bar outside a {girl|boy|unknown} form" % where)
        if lang == "ar" or _AR_LETTER.search(text):
            letters, marks = len(_AR_LETTER.findall(text)), len(_AR_MARK.findall(text))
            if lang == "ar" and not letters:
                out.append("%s: the Arabic line is not in Arabic" % where)
            elif letters >= 6 and marks < VOWELLED * letters:
                out.append("%s: write Arabic fully vowelled (the voice reads the marks): «أَحْسَنْتِ», not «أحسنت»" % where)
    return out


def _has(text: Any, words: List[str], own: str, head: bool) -> bool:
    import slk_filmauto as A
    ws = A.norm(text).split()
    part = " " + " ".join(ws[:10] if head else ws[-12:]) + " "
    if any((" " + w + " ") in part or (" و" + w + " ") in part for w in words):
        return True
    mine = " ".join(A.norm(own).split()[:2])
    return bool(mine) and (" " + mine + " ") in part


def has_greeting(text: Any, lang: Any, own: str = "") -> bool:
    """The text already says hello in its first words (or the character's own greeting is there)."""
    return _has(text, GREET[_lang2(lang)], own, True)


def has_signoff(text: Any, lang: Any, own: str = "") -> bool:
    """The text already says goodbye in its last words (or the character's own sign-off is there)."""
    return _has(text, BYE[_lang2(lang)], own, False)


def fills(outline_beats: List[Dict[str, Any]], narration_beats: List[Dict[str, Any]], spec: Any, lang: Any,
          gender: Optional[str] = None, limit: int = 700) -> List[Tuple[str, str]]:
    """The fixed moments a script left out, added in place to the narration from the host's persona: its greeting
    before the title beat's words (the first beat, when it shows no item and no picture) and its sign-off after the
    last beat's (the recap). Nothing when the words are there already, when the character has no lines in the
    lesson's language, or when the beat's text would pass `limit` letters. -> [(beat id, "greeting" | "signoff")]
    The your-turn badge, the praise on a star and the recap's stamp are drawn from the persona by the film itself
    (app/core/filmhost.js hostLine; slk_filmauto.auto_pick)."""
    done: List[Tuple[str, str]] = []
    if not persona(spec) or not outline_beats:
        return done
    by = {b.get("id"): b for b in narration_beats if isinstance(b, dict) and isinstance(b.get("text"), str)}

    def bare(b: Any) -> bool:
        return isinstance(b, dict) and not b.get("items") and not b.get("media") and not b.get("component") \
            and b.get("effect") not in ("custom", "pause_card")

    first, last = outline_beats[0], outline_beats[-1]
    hello = line(spec, "greeting", lang, gender)
    nb = by.get(first.get("id")) if bare(first) else None
    if hello and nb and not has_greeting(nb["text"], lang, hello) and len(hello) + 1 + len(nb["text"]) <= limit:
        nb["text"] = hello + " " + nb["text"].strip()
        done.append((first["id"], "greeting"))
    bye = line(spec, "signoff", lang, gender)
    nb = by.get(last.get("id")) if len(outline_beats) > 1 and bare(last) else None
    if bye and nb and not has_signoff(nb["text"], lang, bye) and len(bye) + 1 + len(nb["text"]) <= limit:
        nb["text"] = nb["text"].strip() + " " + bye
        done.append((last["id"], "signoff"))
    return done


WHO = {"f": ("she", "HER", "feminine: «أَنا مُتَأَكِّدَةٌ», « je suis sûre »", "her"),
       "m": ("he", "HIS", "masculine: «أَنا مُتَأَكِّدٌ», « je suis sûr »", "his")}


def persona_block(name: str, spec: Any, lang: Any = None) -> str:
    """The host's character for `card script` (python3 slk.py card script [--host NAME] [--lang ar|fr|en]): who it is,
    how it talks, and its own lines, so the narration is written in that voice. One line per language it speaks
    (only `lang` when given and spoken)."""
    p = persona(spec)
    if not p:
        return ""
    who = WHO.get(p.get("gender"), WHO["m"])
    nm = p.get("name") if isinstance(p.get("name"), dict) else {}
    about = p.get("about") if isinstance(p.get("about"), dict) else {}
    out = ["HOST \"%s\" = %s (%s; first-person words in the %s). Write the narration in %s voice: %s" % (
        name, " · ".join(dict.fromkeys(nm[l] for l in LANGS if isinstance(nm.get(l), str))), who[0], who[2], who[1],
        _one_line(about.get("en")))]
    lines = p["lines"]
    langs = [l for l in LANGS if isinstance(lines.get(l), dict)]
    if lang and _lang2(lang) in langs:
        langs = [_lang2(lang)]
    calls = p.get("calls") if isinstance(p.get("calls"), dict) else {}
    for l in langs:
        ls = lines[l]
        bits = ["calls the child %s" % _one_line(calls.get(l))] if isinstance(calls.get(l), str) else []
        if isinstance(ls.get("catchphrase"), str):
            bits.append("likes to say «%s»" % _one_line(ls["catchphrase"]))
        got = ["«%s»" % _one_line(x) for x in (ls.get("praise") or []) if isinstance(x, str)][:2]
        if got:
            bits.append("praises with %s" % " ".join(got))
        out.append("- %s: %s." % (l, "; ".join(bits)))
    out.append("make adds %s greeting (title beat), sign-off (last beat), your-turn badge and praise (a star, the "
               "recap's stamp) BY ITSELF: do not write those. Write the rest as %s would say it (%s images, %s "
               "humour), and \"host\": \"%s\" in the script." % (who[3], who[0], who[3], who[3], name))
    return "\n".join(out)


# ------------------------------------------------------------------ the card

RULES = """Pictures (each frame one file in art/: SVG, PNG or WebP):
- a drawn character (animal, robot, creature, a person drawn by hand or modelled in 3D), never a photo of a real child
  or person; no child's name or face from your family; "drawing": true in avatar.json says so;
- a transparent background (PNG, WebP: with alpha; SVG: nothing behind the character), the character only, no text,
  clean edges (no white or coloured fringe from the background it was cut from);
- every frame the same size ("size" [w, h], 64-1024 px; 200x240 reads well), the feet at "anchor" ([0.5, 0.97]),
  looking the way "faces" says (the film mirrors it toward the board);
- poses: idle (1-2), talk (2-4: the mouth a little, more, most open), cheer (1-4); optional point (1-3: an arm or wing
  toward "faces"; a 2nd frame with the mouth open), think (1-2: while the child answers; without it: point), blink (1)
  and wave (1-4: the goodbye; without it: cheer);
- at most 200 KB a picture and 600 KB in all (every film page carries them); SVG without scripts or links;
- a licence you may share: your own drawing ("own", your credit), CC0, or CC BY with the author's credit and url.
Character ("persona" in avatar.json: who it is and how it talks; avatar new writes a starter to rewrite):
- name {ar, fr, en}; gender "f" | "m" (its own first-person words: «أَنا مُتَأَكِّدَةٌ» / «أَنا مُتَأَكِّدٌ»); about.en: ONE
  paragraph for whoever writes the narration (tone, energy, humour, the images it likes, what it never does);
- calls {lang: what it calls the child} and lines {lang: …} for each language it speaks (ar, fr, en; one at least; a
  film in another language gets the kit's plain words): greeting, signoff, turn (the your-turn badge, 24 letters at
  most), catchphrase, praise (2-6; one of 24 letters at most: the recap's stamp), retry (2-6: after a mistake, kind);
- a word said TO the child in three forms {girl|boy|unknown}: {أَحْسَنْتِ|أَحْسَنْتَ|مُمْتاز}; Arabic fully vowelled;
- voice {"name": a Gemini prebuilt voice (Sulafat, Kore, Leda, Puck…), "style": one short line of plain English for
  the recording, letters and commas only: it is a direction, never spoken};
- no child's name, no real person, no brand, nothing that mocks, frightens, sells or preaches."""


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
        p = persona(v)
        if p:
            voice = voice_of(v)[0] or "?"
            about = _one_line((p.get("about") or {}).get("en"))
            first = re.split(r"(?<=[.!?])\s", about, 1)[0]
            lines.append("  Character: %s (%s; speaks %s; voice %s). %s Its lines: %s … (python3 slk.py card script "
                         "--host %s: all of them)." % (
                             (p.get("name") or {}).get("en", k), WHO.get(p.get("gender"), WHO["m"])[0],
                             ", ".join(l for l in LANGS if isinstance(p["lines"].get(l), dict)), voice, first,
                             " · ".join("«%s»" % line(v, "greeting", l) for l in LANGS if line(v, "greeting", l)), k))
    lines.append("The host stands in the free margin beside the board (the board makes room; it never covers it), "
                 "talks while the beat is narrated (its mouth follows the recorded voice), points at a book picture, "
                 "thinks beside the your-turn badge (its own words on it), cheers on a star (a word of its praise) "
                 "and the recap, waves goodbye at the end; it is bigger on the title, still while the board explains, "
                 "and steps out of dense beats and stage effects. Never an effect (not in the half-the-beats rule). "
                 "Light mode: one still pose.")
    lines.append("A host is a CHARACTER: the narration is written in its voice (card script carries its persona), "
                 "make adds its greeting and sign-off when the script has none, and its voice records the film.")
    lines.append("Add one: python3 slk.py avatar new <name> (a working starter in film/avatars/<name>/), replace the "
                 "pictures in art/ and the words of avatar.json (its persona too), python3 slk.py avatar check, "
                 "python3 slk.py bundle, SLK_UPDATE_GOLDEN=<name> node tests/run.mjs, python3 slk.py film-gallery "
                 "(site/film.html shows its poses and its lines). CONTRIBUTING.md \"A film host\": the review checklist.")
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


def starter_persona(name: str) -> Dict[str, Any]:
    """A plain, kind character that passes the checks: every word of it is to be rewritten by the avatar's author."""
    friend_ar = "{يا صَديقَتي|يا صَديقي|يا أَصْدِقائي}"
    return {
        "name": {"ar": name, "fr": name, "en": name},
        "gender": "f",
        "voice": {"name": "Sulafat", "style": "A calm, kind teacher who smiles while speaking; clear and unhurried"},
        "about": {"en": "TODO: one paragraph for whoever writes the narration: who this character is, its tone and "
                        "energy, its humour, the pictures it likes to use, what it never does."},
        "calls": {"ar": friend_ar, "fr": "{mon amie|mon ami|les amis}", "en": "my friend"},
        "lines": {
            "ar": {"greeting": "أَهْلًا %s!" % friend_ar, "signoff": "إِلى اللِّقاءِ في الدَّرْسِ القادِم!",
                   "turn": "{دَوْرُكِ!|دَوْرُكَ!|دَوْرُكُمْ!}", "catchphrase": "هَيّا نَتَعَلَّمُ مَعًا!",
                   "praise": ["{أَحْسَنْتِ!|أَحْسَنْتَ!|مُمْتاز!}", "رائِع!"],
                   "retry": ["لا بَأْس، نُحاوِلُ مَرَّةً أُخْرى.", "قَريبٌ جِدًّا! {فَكِّري|فَكِّرْ|لِنُفَكِّرْ} قَليلًا."]},
            "fr": {"greeting": "Bonjour {mon amie|mon ami|les amis} !", "signoff": "À bientôt pour la prochaine leçon !",
                   "turn": "À toi !", "catchphrase": "Allez, on apprend ensemble !",
                   "praise": ["Bravo !", "Très bien !"],
                   "retry": ["Ce n’est pas grave, on réessaie.", "Presque ! Regarde encore une fois."]},
            "en": {"greeting": "Hello, my friend!", "signoff": "See you in the next lesson!",
                   "turn": "Your turn!", "catchphrase": "Come on, let's learn together!",
                   "praise": ["Well done!", "Great!"],
                   "retry": ["No problem, let's try again.", "So close! Look once more."]}}}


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
            "drawing": True, "size": [200, 240], "anchor": [0.5, 0.97], "faces": "right", "poses": poses,
            "persona": starter_persona(name)}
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
    {"case": "ar-star", "about": "a star: the host cheers with a word of its own praise in a small bubble, then rests",
     "lang": "ar", "role": "beat", "dur": 15.4, "quiz": [8, 5, 2.4], "say": "أَحْسَنْتِ!", "times": [13.6, 13.9, 14.6, 15.2, 15.4]},
    {"case": "fr-last", "about": "the recap, last beat: a cheer at the start, then the goodbye wave and the exit",
     "lang": "fr", "role": "recap", "last": True, "dur": 7, "times": [0.4, 1.0, 3.0, 5.4, 6.0, 6.7, 7]},
    {"case": "ar-light", "about": "light mode: one still pose whatever the time, no entrance",
     "lang": "ar", "role": "title", "first": True, "light": True, "dur": 6, "talk": [0.3, 5.4], "times": [0, 0.5, 2, 5.9]},
]
