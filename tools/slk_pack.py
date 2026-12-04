"""Study Loop Kit - lesson files (.slkpack) and lesson links (contract section 8). Python 3.9 stdlib only.

Mirror of app/core/pack.js: the limits, path rules, `pack check` rules and link forms are documented at the top of
that file. Both run tests/fixtures/pack/*.json.

    entries(data, kind="lesson", limits=None) -> {"ok", "entries", "skipped", "errors"}   the zip's directory, checked
    unzip(data, kind="lesson", limits=None) -> {"ok", "files": {path: bytes}, "skipped", "errors"}
    read(data_or_text, limits=None) -> {"ok", "text", "assets", "skipped", "errors"}
    make(lesson, assets, registry=None, with_audio=False) -> {"ok", "bytes", "errors", "skipped"}   without audio,
                                                     sound entries of "assets" are dropped too (without_audio)
    check(lesson, assets, registry, opts=None) -> {"ok", "errors", "warnings", "sizes"}      slk pack check
    link(lesson, base="", plain=False) -> {"ok", "url", "hash", "length", "form"} | {"ok": False, "reason", ...}
    parse_hash(hash) -> None | {"kind": "lesson", "text", "form"} | {"kind": "open", "id"} | {"kind": "error", ...}
    js_stringify(value) -> text exactly as JavaScript's JSON.stringify writes it (keys in JS order, JS numbers)
"""
from __future__ import annotations

import copy
import io
import re
import unicodedata
import zipfile
import zlib
from typing import Any, Dict, List, Optional

try:
    from . import slk_lesson as L  # type: ignore
    from . import slk_schema as S  # type: ignore
except ImportError:  # pragma: no cover
    import slk_lesson as L  # type: ignore
    import slk_schema as S  # type: ignore

MB = 1048576
LIMITS = {"entries": 200, "file": 16 * MB, "total": 40 * MB, "lesson": 2 * MB, "path": 200, "url": 1800,
          "link": 2 * MB, "audioWarn": 5 * MB, "lessonWarn": MB}
IMG = ["png", "jpg", "jpeg", "gif", "webp"]
AUDIO = ["mp3", "ogg", "oga", "m4a", "wav", "opus"]
PHOTO = ["jpg", "jpeg", "png", "webp"]
CHILD_KEYS = ["events", "evidence", "child", "children", "student", "students", "pupil", "pupils", "profile",
              "gender", "exam_date", "requests", "answers", "photos", "marks", "child_name", "student_name",
              "pupil_name", "first_name", "last_name", "full_name", "surname", "birthday", "birth_date", "email",
              "phone", "address"]


def _lim(limits: Any) -> Dict[str, int]:
    out = dict(LIMITS)
    if isinstance(limits, dict):
        for k in LIMITS:
            v = limits.get(k)
            if S.is_number(v) and v >= 0:
                out[k] = v
    return out


# ------------------------------------------------------------------ JSON text as JavaScript writes it

def _js_str(s: str) -> str:
    out = ['"']
    for ch in s:
        o = ord(ch)
        if ch == '"':
            out.append('\\"')
        elif ch == "\\":
            out.append("\\\\")
        elif ch == "\b":
            out.append("\\b")
        elif ch == "\f":
            out.append("\\f")
        elif ch == "\n":
            out.append("\\n")
        elif ch == "\r":
            out.append("\\r")
        elif ch == "\t":
            out.append("\\t")
        elif o < 0x20 or 0xD800 <= o <= 0xDFFF:
            out.append("\\u%04x" % o)
        else:
            out.append(ch)
    out.append('"')
    return "".join(out)


def js_stringify(v: Any) -> str:
    """JSON.stringify(v): keys in JavaScript order, numbers as String(n), lone surrogates escaped."""
    if v is None:
        return "null"
    if v is True:
        return "true"
    if v is False:
        return "false"
    if isinstance(v, (int, float)):
        t = S.fmt_num(v)
        return "null" if t in ("NaN", "Infinity", "-Infinity") else t
    if isinstance(v, str):
        return _js_str(v)
    if isinstance(v, (list, tuple)):
        return "[" + ",".join(js_stringify(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ",".join(_js_str(k) + ":" + js_stringify(v[k]) for k in S.js_keys(v)) + "}"
    return "null"


def utf8_len(s: str) -> int:
    return len(s.encode("utf-8", "surrogatepass"))


# ------------------------------------------------------------------ base64url

_B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
_B64_RE = re.compile(r"[A-Za-z0-9_-]*\Z")


def b64url(b: bytes) -> str:
    out = []
    i = 0
    n = len(b)
    while i + 2 < n:
        v = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]
        out.append(_B64[v >> 18] + _B64[(v >> 12) & 63] + _B64[(v >> 6) & 63] + _B64[v & 63])
        i += 3
    if n - i == 1:
        x = b[i] << 16
        out.append(_B64[x >> 18] + _B64[(x >> 12) & 63])
    elif n - i == 2:
        y = (b[i] << 16) | (b[i + 1] << 8)
        out.append(_B64[y >> 18] + _B64[(y >> 12) & 63] + _B64[(y >> 6) & 63])
    return "".join(out)


def from_b64url(s: Any) -> Optional[bytes]:
    if not isinstance(s, str):
        return None
    s = re.sub(r"=+\Z", "", s).replace("+", "-").replace("/", "_")
    if not _B64_RE.match(s) or len(s) % 4 == 1:
        return None
    out = bytearray()
    acc = 0
    bits = 0
    for ch in s:
        acc = ((acc << 6) | _B64.index(ch)) & 0xFFFFFF
        bits += 6
        if bits >= 8:
            bits -= 8
            out.append((acc >> bits) & 255)
    return bytes(out)


def from_utf8(b: bytes) -> Optional[str]:
    try:
        return b.decode("utf-8")
    except UnicodeDecodeError:
        return None


# ------------------------------------------------------------------ paths

def _ext(path: str) -> str:
    m = re.search(r"\.([A-Za-z0-9]+)\Z", path)
    return m.group(1).lower() if m else ""


_WIN_DEVICE = re.compile(r"(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|\Z)", re.I)


def path_problem(path: Any, kind: str = "lesson") -> Optional[str]:
    """None = a safe path of an expected kind; "unsafe:*" refuses the whole file; "unexpected"/"dir" skip it."""
    if not isinstance(path, str) or path == "":
        return "unsafe:empty"
    if re.search(r"[\x00-\x1f\x7f]", path):
        return "unsafe:control"
    if "\\" in path:
        return "unsafe:backslash"
    if path[0] == "/" or re.match(r"[A-Za-z]:", path):
        return "unsafe:absolute"
    if len(path.encode("utf-16-le", "surrogatepass")) // 2 > LIMITS["path"]:
        return "unsafe:too_long"
    is_dir = path.endswith("/")
    segs = (path[:-1] if is_dir else path).split("/")
    for s in segs:
        if s in ("", ".", ".."):
            return "unsafe:dot_segment"
        # names Windows cannot hold (a stream "a:b", a device "con.png", a trailing dot or space): refused everywhere
        if re.search(r'[:<>"|?*]', s) or s[-1] in ". " or _WIN_DEVICE.match(s):
            return "unsafe:reserved"
    if is_dir:
        return "dir"
    if kind == "sync":
        if path == "sync.json":
            return None
        if len(segs) == 2 and segs[0] == "photos" and _ext(path) in PHOTO:
            return None
        return "unexpected"
    if path == "lesson.json":
        return None
    if len(segs) >= 2 and segs[0] == "assets" and (_ext(path) in IMG or _ext(path) in AUDIO):
        return None
    return "unexpected"


# ------------------------------------------------------------------ zip

def is_zip(b: Any) -> bool:
    return isinstance(b, (bytes, bytearray)) and len(b) >= 4 and bytes(b[:4]) == b"PK\x03\x04"


def _u16(b: bytes, i: int) -> int:
    return b[i] | (b[i + 1] << 8)


def _u32(b: bytes, i: int) -> int:
    return b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)


def entries(b: Any, kind: str = "lesson", limits: Any = None) -> Dict[str, Any]:
    """The zip's central directory with every limit applied (same codes as pack.js entries())."""
    lim = _lim(limits)
    res: Dict[str, Any] = {"ok": False, "entries": [], "skipped": [], "errors": []}

    def fail(code: str, path: str = "") -> Dict[str, Any]:
        res["errors"].append({"code": code, "path": path})
        return res

    if not isinstance(b, (bytes, bytearray)) or len(b) < 22:
        return fail("not_zip")
    b = bytes(b)
    e = -1
    i = len(b) - 22
    stop = max(0, len(b) - 22 - 65535)
    while i >= stop:
        if _u32(b, i) == 0x06054b50:
            e = i
            break
        i -= 1
    if e < 0:
        return fail("not_zip")
    n, cd_size, cd_off = _u16(b, e + 10), _u32(b, e + 12), _u32(b, e + 16)
    if _u16(b, e + 4) != 0 or _u16(b, e + 6) != 0 or _u16(b, e + 8) != n:
        return fail("multi_disk")
    if n == 0xFFFF or cd_off == 0xFFFFFFFF or cd_size == 0xFFFFFFFF:
        return fail("zip64")
    if n > lim["entries"]:
        return fail("too_many")
    if cd_off + cd_size > e:
        return fail("bad_zip")
    p = cd_off
    seen = set()
    total = 0
    for _k in range(n):
        if p + 46 > e or _u32(b, p) != 0x02014b50:
            return fail("bad_zip")
        flags, method = _u16(b, p + 8), _u16(b, p + 10)
        crc, csize, usize = _u32(b, p + 16), _u32(b, p + 20), _u32(b, p + 24)
        nl, xl, cl, at = _u16(b, p + 28), _u16(b, p + 30), _u16(b, p + 32), _u32(b, p + 42)
        if p + 46 + nl > e:
            return fail("bad_zip")
        name = from_utf8(b[p + 46:p + 46 + nl])
        p += 46 + nl + xl + cl
        if name is None:
            return fail("unsafe:name")
        prob = path_problem(name, kind)
        if prob and prob.startswith("unsafe:"):
            return fail(prob, name)
        if prob == "dir":
            continue
        if name.startswith("__MACOSX/") or re.search(r"(^|/)\.DS_Store\Z", name):
            res["skipped"].append({"path": name, "code": "system"})
            continue
        if prob == "unexpected":
            res["skipped"].append({"path": name, "code": "unexpected"})
            continue
        # the same name in two Unicode forms (é as one or two code points) is the same file on macOS
        low = unicodedata.normalize("NFC", name).lower()
        if low in seen:
            return fail("duplicate", name)
        seen.add(low)
        if flags & 1:
            return fail("encrypted", name)
        if method not in (0, 8):
            return fail("method", name)
        if method == 0 and csize != usize:
            return fail("bad_zip", name)
        if usize > lim["file"] or (name in ("lesson.json", "sync.json") and usize > lim["lesson"]):
            return fail("too_big", name)
        total += usize
        if total > lim["total"]:
            return fail("too_big", name)
        if at + 30 > len(b) or _u32(b, at) != 0x04034b50:
            return fail("bad_zip", name)
        start = at + 30 + _u16(b, at + 26) + _u16(b, at + 28)
        if start + csize > len(b):
            return fail("bad_zip", name)
        res["entries"].append({"path": name, "method": method, "csize": csize, "usize": usize, "crc": crc,
                               "at": start})
    res["ok"] = True
    return res


def unzip(b: Any, kind: str = "lesson", limits: Any = None) -> Dict[str, Any]:
    d = entries(b, kind, limits)
    res: Dict[str, Any] = {"ok": False, "files": {}, "skipped": d["skipped"], "errors": d["errors"]}
    if not d["ok"]:
        return res
    b = bytes(b)
    for e in d["entries"]:
        raw = b[e["at"]:e["at"] + e["csize"]]
        if e["method"] == 0:
            data = raw
        else:
            try:
                z = zlib.decompressobj(-15)
                data = z.decompress(raw, e["usize"] + 1)
            except zlib.error:
                res["errors"].append({"code": "bad_data", "path": e["path"]})
                return res
            if len(data) > e["usize"]:
                res["errors"].append({"code": "size_lie", "path": e["path"]})
                return res
            if not z.eof or z.unused_data:  # bytes after the end of the stream: refused, as browsers do
                res["errors"].append({"code": "bad_data", "path": e["path"]})
                return res
        if len(data) != e["usize"]:
            res["errors"].append({"code": "size_lie", "path": e["path"]})
            return res
        if zlib.crc32(data) & 0xFFFFFFFF != e["crc"]:
            res["errors"].append({"code": "crc", "path": e["path"]})
            return res
        res["files"][e["path"]] = data
    res["ok"] = True
    return res


def zip_bytes(files: List[Dict[str, Any]]) -> bytes:
    """A zip with the store method and a fixed time (1980-01-01), so the same input gives the same file."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED) as zf:
        for f in files:
            info = zipfile.ZipInfo(f["path"], date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_STORED
            info.create_system = 0
            info.external_attr = 0
            data = f["data"].encode("utf-8") if isinstance(f["data"], str) else bytes(f["data"])
            zf.writestr(info, data)
    return buf.getvalue()


def read(inp: Any, limits: Any = None) -> Dict[str, Any]:
    """A lesson file: a .slkpack zip, or plain lesson.json text (or its bytes)."""
    lim = _lim(limits)

    def bad(code: str, path: str = "") -> Dict[str, Any]:
        return {"ok": False, "text": None, "assets": {}, "skipped": [], "errors": [{"code": code, "path": path}]}

    if isinstance(inp, str):
        if len(inp.encode("utf-16-le", "surrogatepass")) // 2 > lim["lesson"]:
            return bad("too_big", "lesson.json")
        return {"ok": True, "text": inp, "assets": {}, "skipped": [], "errors": []}
    if not isinstance(inp, (bytes, bytearray)):
        return bad("not_zip")
    if not is_zip(inp):
        if len(inp) > lim["lesson"]:
            return bad("too_big", "lesson.json")
        t = from_utf8(bytes(inp))
        if t is None:
            return bad("not_text")
        return {"ok": True, "text": t[1:] if t.startswith("\ufeff") else t, "assets": {}, "skipped": [], "errors": []}
    r = unzip(inp, "lesson", limits)
    out: Dict[str, Any] = {"ok": False, "text": None, "assets": {}, "skipped": r["skipped"], "errors": r["errors"]}
    if not r["ok"]:
        return out
    if "lesson.json" not in r["files"]:
        out["errors"].append({"code": "no_lesson", "path": "lesson.json"})
        return out
    t = from_utf8(r["files"]["lesson.json"])
    if t is None:
        out["errors"].append({"code": "not_text", "path": "lesson.json"})
        return out
    out["text"] = t[1:] if t.startswith("\ufeff") else t
    out["assets"] = {k: v for k, v in r["files"].items() if k != "lesson.json"}
    out["ok"] = True
    return out


# ------------------------------------------------------------------ check, needs, make

_ASSET_RE = re.compile(r"assets/[^ \t\n\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\"<>]+"
                       r"\.([A-Za-z0-9]+)\Z")


def referenced(lesson: Any) -> List[str]:
    out: List[str] = []

    def add(p: str) -> None:
        if p not in out:
            out.append(p)

    def walk(v: Any) -> None:
        if isinstance(v, str):
            s = v[2:] if v.startswith("./") else v
            if _ASSET_RE.match(s):
                add(s)
        elif isinstance(v, list):
            for x in v:
                walk(x)
        elif isinstance(v, dict):
            for k in S.js_keys(v):
                walk(v[k])

    if not isinstance(lesson, dict):
        return out
    for k in S.js_keys(lesson):
        if k == "assets" and isinstance(lesson.get("assets"), dict):
            for p in S.js_keys(lesson["assets"]):
                add(p[2:] if p.startswith("./") else p)
        else:
            walk(lesson[k])
    return out


def needs(lesson: Dict[str, Any], registry: Any) -> Dict[str, int]:
    reg = L.to_registry(registry or {})
    names: List[str] = []
    for it in lesson.get("items") or []:
        if not isinstance(it, dict):
            continue
        # an item's own type, and the types of the questions it holds (source_doc "questions": [{"type": …}])
        types = [it.get("type")] + [x.get("type") for v in it.values() if isinstance(v, list) for x in v if isinstance(x, dict)]
        for t in types:
            n = L.resolve_type(t, reg) if isinstance(t, str) else None
            if n and n not in names:
                names.append(n)
    names.sort()
    out = {}
    for n in names:
        v = reg[n].get("version")
        out[n] = v if isinstance(v, int) and not isinstance(v, bool) else 1
    return out


_MARKS = re.compile("[\u064b-\u0652\u0670]")
_YOU = {
    "ar": re.compile("(^|[^ء-ي])(أنت|انت|أنتم|لديك|عندك|منك|إليك)(?=$|[^ء-ي])"),
    "fr": re.compile("(^|[^A-Za-zÀ-ÿ])(tu|toi|ton|ta|tes|vous|votre|vos)(?=$|[^A-Za-zÀ-ÿ])",
                     re.I | re.A),
    "en": re.compile("(^|[^A-Za-z])(you|your|yours)(?=$|[^A-Za-z])", re.I | re.A),
}
_YOU_FIELDS = ["prompt", "question", "front", "title", "teacher_wording"]


def without_child_data(v: Any) -> Any:
    """A copy of the lesson without any key that carries child data (CHILD_KEYS, at any depth), as the app's Share
    sends it (H2)."""
    if isinstance(v, list):
        return [without_child_data(x) for x in v]
    if isinstance(v, dict):
        return {k: without_child_data(x) for k, x in v.items() if not (isinstance(k, str) and k.lower() in CHILD_KEYS)}
    return v


SCENE_CODE = re.compile(r"function\s+scene\s*\(")


def check(lesson: Any, assets: Any, registry: Any, opts: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """slk pack check (plan section 8, H2): loads, no child data, sizes, assets named and present, audio size."""
    opts = opts or {}
    out: Dict[str, Any] = {"ok": True, "errors": [], "warnings": [],
                           "sizes": {"lesson": 0, "assets": 0, "audio": 0, "total": 0}}

    def err(code: str, path: str = "", detail: Any = None) -> None:
        out["errors"].append({"code": code, "path": path, "detail": detail})

    def warn(code: str, path: str = "", detail: Any = None) -> None:
        out["warnings"].append({"code": code, "path": path, "detail": detail})

    if not isinstance(lesson, dict):
        err("not_a_lesson")
        out["ok"] = False
        return out
    r = L.load(lesson, registry or {})
    if not r["ok"]:
        err("lesson", "", "the lesson does not load")
    for e in r["errors"]:
        err("lesson", e["path"], e["rule"])
    for x in r["rejected"]:
        err("item", "items." + ("#%d" % (x["index"] + 1) if x["id"] is None else x["id"]),
            x["errors"][0]["rule"] if x["errors"] else None)

    def walk(v: Any, path: str) -> None:
        # child data anywhere; a creative film's scene code anywhere (section 8.11: lessons and packs stay data only)
        if isinstance(v, list):
            for i, x in enumerate(v):
                walk(x, "%s[%d]" % (path, i))
        elif isinstance(v, dict):
            for k in S.js_keys(v):
                p = path + "." + k if path else k
                if k.lower() in CHILD_KEYS:
                    err("child_data", p, k)
                if k == "custom" and isinstance(v[k], dict) and any(isinstance(v[k].get(x), str) for x in ("js", "html", "css")):
                    err("scene_code", p, k)
                walk(v[k], p)
        elif isinstance(v, str) and SCENE_CODE.search(v):
            err("scene_code", path, None)

    walk(lesson, "")
    lang = lesson.get("lang")[:2].lower() if isinstance(lesson.get("lang"), str) else ""
    rx = _YOU.get(lang)
    if rx is not None:
        def test(s: Any, p: str) -> None:
            if isinstance(s, str) and rx.search(_MARKS.sub("", s)):
                warn("second_person", p)
        for i, it in enumerate(lesson.get("items") if isinstance(lesson.get("items"), list) else []):
            if isinstance(it, dict):
                for f in _YOU_FIELDS:
                    test(it.get(f), "items[%d].%s" % (i, f))
        for i, s in enumerate(lesson.get("skills") if isinstance(lesson.get("skills"), list) else []):
            if isinstance(s, dict):
                test(s.get("teacher_wording"), "skills[%d].teacher_wording" % i)
    out["sizes"]["lesson"] = utf8_len(js_stringify(lesson))
    if out["sizes"]["lesson"] > LIMITS["lesson"]:
        err("too_big", "lesson.json", out["sizes"]["lesson"])
    elif out["sizes"]["lesson"] > LIMITS["lessonWarn"]:
        warn("big_lesson", "lesson.json", out["sizes"]["lesson"])
    have: List[str] = []
    for a in assets if isinstance(assets, list) else []:
        if not isinstance(a, dict) or not isinstance(a.get("path"), str):
            continue
        prob = path_problem(a["path"], "lesson")
        if prob:
            err("asset_kind" if prob == "unexpected" else "asset_path", a["path"], prob)
            continue
        size = a.get("size") if S.is_number(a.get("size")) and a.get("size") >= 0 else 0
        have.append(a["path"])
        out["sizes"]["assets"] += size
        if _ext(a["path"]) in AUDIO:
            out["sizes"]["audio"] += size
        if size > LIMITS["file"]:
            err("too_big", a["path"], size)
    refs = referenced(lesson)
    for p in refs:
        prob = path_problem(p, "lesson")
        if prob:
            err("asset_kind" if prob == "unexpected" else "asset_path", p, prob)
        elif p not in have:
            err("asset_missing", p)
    for p in have:
        if p not in refs:
            warn("asset_unused", p)
    out["sizes"]["total"] = out["sizes"]["lesson"] + out["sizes"]["assets"]
    if out["sizes"]["total"] > LIMITS["total"]:
        err("too_big", "", out["sizes"]["total"])
    if out["sizes"]["audio"] > LIMITS["audioWarn"]:
        warn("audio_big", "", out["sizes"]["audio"])
    if opts.get("withAudio") is False and out["sizes"]["audio"] > 0:
        warn("audio_left_out", "", out["sizes"]["audio"])
    out["ok"] = not out["errors"]
    return out


def without_audio(lesson: Any) -> Any:
    """The lesson without sound entries in "assets" (a recorded clip's mapping): what a file without audio and a link
    carry (pack.js withoutAudio)."""
    if not isinstance(lesson, dict) or not isinstance(lesson.get("assets"), dict):
        return lesson
    les = copy.deepcopy(lesson)
    for p in list(les["assets"].keys()):
        if _ext(p) in AUDIO:
            del les["assets"][p]
    if not les["assets"]:
        del les["assets"]
    return les


def make(lesson: Any, assets: Optional[Dict[str, bytes]] = None, registry: Any = None,
         with_audio: bool = False) -> Dict[str, Any]:
    """A .slkpack: lesson.json (with "needs") + the assets it names; audio only with with_audio."""
    res: Dict[str, Any] = {"ok": False, "bytes": None, "errors": [], "skipped": []}
    if not isinstance(lesson, dict):
        res["errors"].append({"code": "not_a_lesson", "path": ""})
        return res
    les = copy.deepcopy(lesson if with_audio else without_audio(lesson))
    if registry:
        les["needs"] = needs(les, registry)
    import json
    files = [{"path": "lesson.json", "data": json.dumps(les, ensure_ascii=False, indent=1)}]
    refs = referenced(les)
    for p in sorted((assets or {}).keys()):
        prob = path_problem(p, "lesson")
        if prob:
            res["errors"].append({"code": prob if prob.startswith("unsafe:") else "asset_kind", "path": p})
            continue
        if _ext(p) in AUDIO and not with_audio:
            res["skipped"].append({"path": p, "code": "audio"})
            continue
        if p not in refs:
            res["skipped"].append({"path": p, "code": "unused"})
            continue
        files.append({"path": p, "data": (assets or {})[p]})
    if res["errors"]:
        return res
    res["bytes"] = zip_bytes(files)
    res["ok"] = True
    return res


# ------------------------------------------------------------------ lesson links

def _finish_link(base: str, payload: str, form: str) -> Dict[str, Any]:
    h = "#lesson=" + payload
    url = re.sub(r"#.*\Z", "", base or "", flags=re.S) + h
    n = len(url.encode("utf-16-le", "surrogatepass")) // 2
    if n > LIMITS["url"]:
        return {"ok": False, "reason": "too_long", "length": n, "form": form}
    return {"ok": True, "url": url, "hash": h, "length": n, "form": form}


def link(lesson: Any, base: str = "", plain: bool = False) -> Dict[str, Any]:
    """#lesson=<base64url(deflate-raw(json))>, or the plain form #lesson=u.<base64url(json)>; ≤ 1800 characters."""
    if not isinstance(lesson, dict):
        return {"ok": False, "reason": "not_a_lesson"}
    lesson = without_audio(lesson)  # links never carry sound
    if referenced(lesson):
        return {"ok": False, "reason": "has_assets"}
    data = js_stringify(lesson).encode("utf-8", "replace")
    if plain:
        return _finish_link(base, "u." + b64url(data), "plain")
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    return _finish_link(base, b64url(c.compress(data) + c.flush()), "deflate")


_ID_RE = re.compile(r"[a-z0-9-]+(/[a-z0-9-]+){3}\Z")


def parse_hash(h: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(h, str):
        return None
    h = re.sub(r"\A[^#]*#", "", h)
    if h.startswith("open="):
        from urllib.parse import unquote
        try:
            ident = unquote(h[5:], errors="strict")
        except UnicodeDecodeError:
            return {"kind": "error", "reason": "bad_link"}
        return {"kind": "open", "id": ident} if _ID_RE.match(ident) else {"kind": "error", "reason": "bad_link"}
    if not h.startswith("lesson="):
        return None
    payload = h[7:].split("&", 1)[0]
    plain = payload[:2] == "u."
    data = from_b64url(payload[2:] if plain else payload)
    if not data:
        return {"kind": "error", "reason": "bad_link"}
    if not plain:
        try:
            z = zlib.decompressobj(-15)
            out = z.decompress(data, LIMITS["link"] + 1)
        except zlib.error:
            return {"kind": "error", "reason": "bad_link"}
        if len(out) > LIMITS["link"]:
            return {"kind": "error", "reason": "too_big"}
        if not z.eof or z.unused_data:
            return {"kind": "error", "reason": "bad_link"}
        data = out
    elif len(data) > LIMITS["link"]:
        return {"kind": "error", "reason": "too_big"}
    text = from_utf8(data)
    if text is None:
        return {"kind": "error", "reason": "bad_link"}
    return {"kind": "lesson", "text": text, "form": "plain" if plain else "deflate"}

