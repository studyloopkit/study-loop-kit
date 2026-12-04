"""Study Loop Kit - the shared lessons: index, gallery and coverage board (plan section 8, phase 4b). Python 3.9 stdlib.

The shared lessons live in packs/<country>/<grade>/<subject>/<unit>/lesson.json, the curriculum profiles in
curricula/<id>.json, the repository address in app/config.js. `python3 slk.py registry build` writes three generated
files from them (never edit them by hand); `registry check` exits 1 when one is stale or a lesson fails:

    packs/index.json      what the app reads for "Lessons for my child's class" and #open=<id> links
    site/index.html       the gallery: one card per lesson (Open in the app, Download the file, Use with my assistant)
    site/coverage.html    the coverage board: every unit of the profiles, filled or "no lesson yet"
    site/shared.js        the index and the lessons as texts, for the app opened from the folder

The two pages look like the front page (assets/home/site.css + pages.css, one language at a time).

Pure part, mirrored by app/core/registry.js and tested on the same files (tests/fixtures/registry/):

    parse(text) -> {"ok", "index", "errors"}     a forgiving reader: a bad entry is left out and listed, never fatal
    validate(value) -> [{"path", "code"}]        what is wrong with an index (codes: type, missing, pattern, mismatch,
                                                 duplicate, too_long)
    select(index, opts) -> [entry]               the lessons of a curriculum / grade / subject, in book order
    find(index, id) -> entry | None
    normalize_repo(text) -> "owner/name" | ""    also from https://github.com/owner/name(.git)
    brand(pages) -> "studyloopkit.org" | ""       the kit's brand mark, the host of the site address (twin of
                                                 SLK.kit.brand, tests/fixtures/brand/cases.json); brand_url(pages)
                                                 the address for its link; no pages = the one app/config.js names
    issue_url(repo, kind, facts) -> url | None   a pre-filled GitHub issue form: kind "offer" (offer-lesson.yml),
                                                 "report" (report-mistake.yml) or "new" (the offer form, empty);
                                                 under URL_MAX characters; never any child data (facts are lesson
                                                 facts only: lesson_id, version, lesson_title, subject, grade, unit,
                                                 item, seed)

Index format (sorted keys, lists in a fixed order, no time stamps: the same packs give the same bytes):

    {"slk": 1, "kind": "index",
     "curricula": [{"id", "country", "title": {ar, fr, en}, "grades": [{"id", "title", "subjects": [{"id", "title",
                    "units": [{"id", "title", "term"}]}]}]}],
     "packs": [{"id", "version", "title", "lang", "curriculum", "grade", "subject", "unit", "unit_title", "skills",
                "items", "types": {component: n}, "license", "reviewed_by_teacher", "bytes", "link", "assets",
                "path"}]}

`path` is relative to the packs/ folder (where index.json lives); `bytes` is the size of lesson.json with LF line
ends; `link` says whether the lesson fits in a lesson link (no pictures, at most 1800 characters with the site's
address); `types` counts the usable items by kind of question.
"""
from __future__ import annotations

import html
import json
import os
import re
import sys
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

ROOT = os.path.dirname(HERE)
LICENSE = "CC-BY-SA-4.0"
SEG = re.compile(r"[a-z0-9-]+\Z")
ID_RE = re.compile(r"[a-z0-9-]+(/[a-z0-9-]+){3}\Z")
PATH_RE = re.compile(r"[a-z0-9-]+(/[a-z0-9-]+){3}/lesson\.json\Z")
VERSION_RE = re.compile(r"[0-9]+\.[0-9]+\.[0-9]+([-+][0-9A-Za-z.-]+)?\Z")
REPO_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}\Z")
TITLE_MAX = 300
FIELD_MAX = 120
URL_MAX = 8000
LINK_BASE = "https://example.github.io/study-loop-kit/app/"
GENERATED = ["packs/index.json", "site/index.html", "site/coverage.html"]


# ==================================================================== pure part (twin: app/core/registry.js)

def _is_obj(v: Any) -> bool:
    return isinstance(v, dict)


def _is_int(v: Any) -> bool:
    if isinstance(v, bool):
        return False
    if isinstance(v, int):
        return True
    return isinstance(v, float) and v == v and v not in (float("inf"), float("-inf")) and v.is_integer()


def _is_str(v: Any) -> bool:
    return isinstance(v, str)


def _cp_len(s: str) -> int:
    return len(s)


def _entry_errors(p: Any, at: str) -> List[Dict[str, str]]:
    errs: List[Dict[str, str]] = []

    def e(path: str, code: str) -> None:
        errs.append({"path": at + ("." + path if path else ""), "code": code})

    if not _is_obj(p):
        e("", "type")
        return errs
    for k in ("id", "version", "title", "lang", "curriculum", "grade", "subject", "unit", "license", "path"):
        if k not in p:
            e(k, "missing")
        elif not _is_str(p[k]):
            e(k, "type")
    for k in ("skills", "items", "bytes"):
        if k not in p:
            e(k, "missing")
        elif not _is_int(p[k]) or p[k] < 0:
            e(k, "type")
    for k in ("reviewed_by_teacher", "link"):
        if k not in p:
            e(k, "missing")
        elif not isinstance(p[k], bool):
            e(k, "type")
    if "assets" in p and (not _is_int(p["assets"]) or p["assets"] < 0):
        e("assets", "type")
    if "unit_title" in p and p["unit_title"] is not None and not _is_str(p["unit_title"]):
        e("unit_title", "type")
    if "types" in p:
        t = p["types"]
        if not _is_obj(t):
            e("types", "type")
        else:
            for k in sorted(t):
                if not _is_int(t[k]) or t[k] < 0:
                    e("types." + k, "type")
    if errs:
        return errs
    if not ID_RE.match(p["id"]):
        e("id", "pattern")
    else:
        parts = p["id"].split("/")
        for k, v in zip(("grade", "subject", "unit"), parts[1:]):
            if p[k] != v:
                e(k, "mismatch")
        if p["path"] != p["id"] + "/lesson.json":
            e("path", "mismatch")
    if not PATH_RE.match(p["path"]):
        e("path", "pattern")
    if not VERSION_RE.match(p["version"]):
        e("version", "pattern")
    if not p["title"].strip():
        e("title", "missing")
    elif _cp_len(p["title"]) > TITLE_MAX:
        e("title", "too_long")
    return errs


def validate(v: Any) -> List[Dict[str, str]]:
    """Every problem of an index value, in order."""
    if not _is_obj(v):
        return [{"path": "", "code": "type"}]
    errs: List[Dict[str, str]] = []
    if v.get("slk") != 1 or isinstance(v.get("slk"), bool):
        errs.append({"path": "slk", "code": "mismatch"})
    if v.get("kind") != "index":
        errs.append({"path": "kind", "code": "mismatch"})
    if not isinstance(v.get("packs"), list):
        errs.append({"path": "packs", "code": "missing" if "packs" not in v else "type"})
    if "curricula" in v and not isinstance(v["curricula"], list):
        errs.append({"path": "curricula", "code": "type"})
    if errs:
        return errs
    seen: Dict[str, bool] = {}
    for i, p in enumerate(v["packs"]):
        pe = _entry_errors(p, "packs[%d]" % i)
        errs.extend(pe)
        if not pe:
            if p["id"] in seen:
                errs.append({"path": "packs[%d].id" % i, "code": "duplicate"})
            seen[p["id"]] = True
    return errs


def parse(text: Any) -> Dict[str, Any]:
    """The index from its text (or an already parsed value). ok = the index itself is readable; entries with a
    problem are left out of index["packs"] and listed in errors."""
    if _is_str(text):
        try:
            value = json.loads(text, parse_constant=_no_constant)
        except ValueError:
            return {"ok": False, "index": None, "errors": [{"path": "", "code": "json"}]}
    else:
        value = text
    errs = validate(value)
    top = [e for e in errs if not e["path"].startswith("packs[")]
    if top:
        return {"ok": False, "index": None, "errors": errs}
    bad = set()
    for e in errs:
        m = re.match(r"packs\[(\d+)\]", e["path"])
        if m:
            bad.add(int(m.group(1)))
    packs = [p for i, p in enumerate(value["packs"]) if i not in bad]
    cur = value.get("curricula") if isinstance(value.get("curricula"), list) else []
    return {"ok": True, "index": {"slk": 1, "kind": "index", "curricula": cur, "packs": packs}, "errors": errs}


def _no_constant(name: str) -> Any:
    raise ValueError("not JSON: " + name)


def _positions(index: Dict[str, Any], curriculum: str, grade: str) -> Tuple[Dict[str, int], Dict[str, Dict[str, int]]]:
    subj: Dict[str, int] = {}
    units: Dict[str, Dict[str, int]] = {}
    for c in index.get("curricula") or []:
        if not _is_obj(c) or c.get("id") != curriculum or not isinstance(c.get("grades"), list):
            continue
        for g in c["grades"]:
            if not _is_obj(g) or g.get("id") != grade or not isinstance(g.get("subjects"), list):
                continue
            for si, s in enumerate(g["subjects"]):
                if not _is_obj(s) or not _is_str(s.get("id")) or s["id"] in subj:
                    continue
                subj[s["id"]] = si
                units[s["id"]] = {}
                for ui, u in enumerate(s.get("units") if isinstance(s.get("units"), list) else []):
                    if _is_obj(u) and _is_str(u.get("id")) and u["id"] not in units[s["id"]]:
                        units[s["id"]][u["id"]] = ui
    return subj, units


def select(index: Any, opts: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    """The lessons matching opts {curriculum?, grade?, subject?}, ordered by subject and unit as the profile lists
    them (unknown ones last), then by id."""
    opts = opts or {}
    if not _is_obj(index) or not isinstance(index.get("packs"), list):
        return []
    out = []
    for p in index["packs"]:
        if not _is_obj(p):
            continue
        if any(_is_str(opts.get(k)) and opts[k] and p.get(k) != opts[k] for k in ("curriculum", "grade", "subject")):
            continue
        out.append(p)
    big = 1000000
    cache: Dict[Tuple[str, str], Any] = {}

    def key(p: Dict[str, Any]) -> Tuple[int, int, str]:
        ck = (str(p.get("curriculum")), str(p.get("grade")))
        if ck not in cache:
            cache[ck] = _positions(index, ck[0], ck[1])
        subj, units = cache[ck]
        s = subj.get(p.get("subject"), big)
        u = units.get(p.get("subject"), {}).get(p.get("unit"), big)
        return (s, u, str(p.get("id")))

    return sorted(out, key=key)


def find(index: Any, ident: Any) -> Optional[Dict[str, Any]]:
    if not _is_obj(index) or not isinstance(index.get("packs"), list):
        return None
    for p in index["packs"]:
        if _is_obj(p) and p.get("id") == ident:
            return p
    return None


def normalize_repo(text: Any) -> str:
    if not _is_str(text):
        return ""
    s = text.strip()
    s = re.sub(r"\Ahttps?://(www\.)?github\.com/", "", s, flags=re.I)
    s = re.sub(r"/+\Z", "", s)
    s = re.sub(r"\.git\Z", "", s)
    return s if REPO_RE.match(s) else ""


def _clean(v: Any, n: int) -> str:
    if v is None:
        return ""
    s = v if _is_str(v) else (str(int(v)) if _is_int(v) else "")
    out = []
    for ch in s:
        o = ord(ch)
        if 0xD800 <= o <= 0xDFFF:
            out.append("�")
        elif o < 32 or o == 127:
            out.append(" ")
        else:
            out.append(ch)
    return "".join(out).strip()[:n]


def _enc(s: str) -> str:
    return quote(s, safe="-_.!~*'()")


ISSUE = {
    "offer": {"template": "offer-lesson.yml", "title": "Lesson: {lesson_id} {version}",
              "fields": ["lesson_id", "version", "lesson_title", "subject", "grade", "unit"]},
    "report": {"template": "report-mistake.yml", "title": "Mistake: {lesson_id} {item}",
               "fields": ["lesson_id", "version", "item", "seed"]},
    "new": {"template": "offer-lesson.yml", "title": "", "fields": []},
}


def issue_url(repo: Any, kind: str, facts: Optional[Dict[str, Any]] = None) -> Optional[str]:
    r = normalize_repo(repo)
    spec = ISSUE.get(kind)
    if not r or spec is None:
        return None
    facts = facts if _is_obj(facts) else {}
    vals = {k: _clean(facts.get(k), FIELD_MAX) for k in spec["fields"]}
    title = re.sub(r"\{([a-z_]+)\}", lambda m: vals.get(m.group(1), ""), spec["title"])
    title = re.sub(r" +", " ", title).strip()
    base = "https://github.com/" + r + "/issues/new?template=" + _enc(spec["template"])
    if title:
        base += "&title=" + _enc(title)
    parts = [k + "=" + _enc(vals[k]) for k in spec["fields"] if vals[k]]
    while parts and len("&".join([base] + parts)) > URL_MAX:
        parts.pop()
    return "&".join([base] + parts)


# ==================================================================== the kit's files

def read_config(root: str = ROOT) -> Dict[str, str]:
    """{"repo", "pages"} from app/config.js (the one place that holds them); "" when not set or unreadable."""
    out = {"repo": "", "pages": ""}
    try:
        with open(os.path.join(root, "app", "config.js"), encoding="utf-8") as fh:
            text = fh.read()
    except OSError:
        return out
    for k in out:
        m = re.search(r"\b" + k + r"\s*:\s*\"([^\"\\\n]*)\"", text)
        if m:
            out[k] = m.group(1).strip()
    out["repo"] = normalize_repo(out["repo"])
    if out["pages"] and not re.match(r"https://[^\s\"'<>]+\Z", out["pages"]):
        out["pages"] = ""
    if out["pages"] and not out["pages"].endswith("/"):
        out["pages"] += "/"
    return out


_FROM_CONFIG = object()  # brand() with no pages: the address app/config.js names (JS: SLK.kit.brand() reads SLK.config)
_HOST_RE = re.compile(r"[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\Z")


def _site_pages(pages: Any, root: str = ROOT) -> str:
    if pages is _FROM_CONFIG:
        pages = read_config(root)["pages"]
    if not isinstance(pages, str):
        return ""
    p = pages.strip()
    return p if re.match(r"https://[^\s\"'<>]+\Z", p) else ""


def brand(pages: Any = _FROM_CONFIG, root: str = ROOT) -> str:
    """The kit's brand mark: the host of the published site ("https://studyloopkit.org/" -> "studyloopkit.org"),
    "" when there is no https site (then nothing is marked). Twin of SLK.kit.brand (app/core/kit.js)."""
    p = _site_pages(pages, root)
    if not p:
        return ""
    host = re.split(r"[/?#]", p[8:])[0]
    host = re.sub(r":\d*\Z", "", host[host.rfind("@") + 1:]).lower()
    if host.endswith("."):
        host = host[:-1]
    if host.startswith("www."):
        host = host[4:]
    return host if len(host) <= 253 and _HOST_RE.match(host) else ""


def brand_url(pages: Any = _FROM_CONFIG, root: str = ROOT) -> str:
    """The site's address for a link beside the mark ("" with no mark). Twin of SLK.kit.brandUrl."""
    return _site_pages(pages, root) if brand(pages, root) else ""


def load_profiles(root: str = ROOT) -> Tuple[Dict[str, Any], List[Dict[str, str]]]:
    """curricula/*.json -> ({id: profile}, problems). A profile's id is its file name."""
    out: Dict[str, Any] = {}
    probs: List[Dict[str, str]] = []
    folder = os.path.join(root, "curricula")
    if not os.path.isdir(folder):
        return out, probs
    for f in sorted(os.listdir(folder)):
        if not f.endswith(".json"):
            continue
        where = "curricula/" + f
        try:
            with open(os.path.join(folder, f), encoding="utf-8") as fh:
                prof = json.load(fh)
        except (OSError, ValueError) as exc:
            probs.append({"where": where, "code": "unreadable", "detail": str(exc)})
            continue
        probs.extend(profile_problems(prof, f[:-5], where))
        if _is_obj(prof):
            out[f[:-5]] = prof
    return out, probs


def profile_problems(prof: Any, name: str, where: str) -> List[Dict[str, str]]:
    probs: List[Dict[str, str]] = []

    def bad(code: str, detail: str) -> None:
        probs.append({"where": where, "code": code, "detail": detail})

    if not _is_obj(prof):
        bad("profile", "not an object")
        return probs
    if prof.get("id") != name:
        bad("profile", "id must be %r (the file name)" % name)
    if not _is_str(prof.get("country")) or not SEG.match(prof.get("country") or ""):
        bad("profile", "country must be a lower-case code such as \"dz\"")
    if prof.get("digits") not in ("western", "eastern"):
        bad("profile", "digits must be \"western\" or \"eastern\"")
    if not _is_obj(prof.get("grades")):
        bad("profile", "grades must be an object")
        return probs
    for g, gv in prof["grades"].items():
        if not SEG.match(g) or not _is_obj(gv) or not _is_obj(gv.get("subjects")):
            bad("profile", "grade %r needs an id in a-z 0-9 - and a subjects object" % g)
            continue
        for s, sv in gv["subjects"].items():
            if not SEG.match(s) or not _is_obj(sv) or not isinstance(sv.get("units"), list):
                bad("profile", "subject %s/%s needs an id in a-z 0-9 - and a units list" % (g, s))
                continue
            if not sv["units"] and not _is_str(sv.get("note")):
                bad("profile", "subject %s/%s has no units: say why in a note" % (g, s))
            ids: Dict[str, bool] = {}
            for i, u in enumerate(sv["units"]):
                uid = u.get("id") if _is_obj(u) else None
                if not _is_str(uid) or not SEG.match(uid):
                    bad("profile", "unit %d of %s/%s needs an id in a-z 0-9 -" % (i + 1, g, s))
                elif uid in ids:
                    bad("profile", "unit id %s/%s/%s is listed twice" % (g, s, uid))
                else:
                    ids[uid] = True
                if _is_obj(u) and (not _is_str(u.get("title")) or not u["title"].strip()):
                    bad("profile", "unit %s/%s/%s needs a title" % (g, s, uid))
    return probs


def _title(v: Any) -> Dict[str, str]:
    if _is_obj(v):
        return {k: v[k] for k in ("ar", "fr", "en") if _is_str(v.get(k))}
    if _is_str(v):
        return {"ar": v}
    return {}


def curricula_part(profiles: Dict[str, Any]) -> List[Dict[str, Any]]:
    out = []
    for cid in sorted(profiles):
        p = profiles[cid]
        grades = []
        if not _is_obj(p.get("grades")):
            continue  # a profile with a problem is reported by profile_problems, never a crash here
        for g, gv in p["grades"].items():
            if not _is_obj(gv):
                continue
            subjects = []
            for s, sv in (gv.get("subjects") if _is_obj(gv.get("subjects")) else {}).items():
                if not _is_obj(sv):
                    continue
                units = [{"id": u["id"], "title": u.get("title") if _is_str(u.get("title")) else u["id"],
                          "term": u.get("term") if _is_int(u.get("term")) else None}
                         for u in (sv.get("units") if isinstance(sv.get("units"), list) else [])
                         if _is_obj(u) and _is_str(u.get("id"))]
                subjects.append({"id": s, "title": _title(sv.get("title")), "units": units})
            grades.append({"id": g, "title": _title(gv.get("title")), "subjects": subjects})
        out.append({"id": cid, "country": p.get("country"), "title": _title(p.get("title")), "grades": grades})
    return out


def _unit_of(profiles: Dict[str, Any], curriculum: Any, grade: str, subject: str, unit: str) -> Optional[Dict[str, Any]]:
    p = profiles.get(curriculum) if _is_str(curriculum) else None
    try:
        units = p["grades"][grade]["subjects"][subject]["units"]  # type: ignore[index]
    except (KeyError, TypeError):
        return None
    for u in units:
        if _is_obj(u) and u.get("id") == unit:
            return u
    return None


# packs/ is published on the app's own address (GitHub Pages, `slk serve`): only data may be there. A page, a script
# or an SVG next to the app could read the device's storage (the voice key, the child's progress), so any other file
# is an error, and so is a link (it could point anywhere on the machine that builds the site).
ASSET_EXT = (".png", ".jpg", ".jpeg", ".gif", ".webp", ".wav")


def allowed_pack_file(rel: str) -> bool:
    """True for the files packs/ may hold (relative to packs/): index.json, <c>/<g>/<s>/<u>/lesson.json and
    <c>/<g>/<s>/<u>/assets/... pictures (png, jpg, gif, webp) and voice clips (wav)."""
    parts = rel.split("/")
    if any(not p or p.startswith(".") for p in parts):
        return False
    if parts == ["index.json"]:
        return True
    if len(parts) < 5 or not all(SEG.match(x) for x in parts[:4]):
        return False
    if len(parts) == 5:
        return parts[4] == "lesson.json"
    return parts[4] == "assets" and parts[-1].lower().endswith(ASSET_EXT) and \
        all(re.match(r"^[A-Za-z0-9_][A-Za-z0-9_.-]*$", x) for x in parts[5:])


def find_packs(root: str = ROOT) -> Tuple[List[str], List[Dict[str, str]]]:
    """lesson.json files at packs/<country>/<grade>/<subject>/<unit>/ (relative to packs/), and the problems:
    misplaced lesson files, any file that is not allowed_pack_file(), any link (file or folder). Hidden names
    (.DS_Store) are skipped here and never published or served."""
    base = os.path.join(root, "packs")
    good: List[str] = []
    probs: List[Dict[str, str]] = []
    if not os.path.isdir(base):
        return good, probs
    for dirpath, dirnames, filenames in os.walk(base):
        rel_dir = os.path.relpath(dirpath, base).replace(os.sep, "/")
        parts = [] if rel_dir == "." else rel_dir.split("/")
        for d in sorted(dirnames):
            if not d.startswith(".") and os.path.islink(os.path.join(dirpath, d)):
                probs.append({"where": "packs/" + "/".join(parts + [d]), "code": "link",
                              "detail": "a link is not allowed under packs/: put the real folder there"})
        dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and not os.path.islink(os.path.join(dirpath, d)))
        for f in sorted(filenames):
            if f.startswith("."):
                continue
            rel = "/".join(parts + [f])
            if os.path.islink(os.path.join(dirpath, f)):
                probs.append({"where": "packs/" + rel, "code": "link",
                              "detail": "a link is not allowed under packs/: put the real file there"})
                continue
            if f == "lesson.json" or f.endswith(".lesson.json"):
                if f == "lesson.json" and len(parts) == 4 and all(SEG.match(x) for x in parts):
                    good.append(rel)
                else:
                    probs.append({"where": "packs/" + rel, "code": "misplaced",
                                  "detail": "a shared lesson is packs/<country>/<grade>/<subject>/<unit>/lesson.json, "
                                            "each part in a-z 0-9 -"})
                continue
            if not allowed_pack_file(rel):
                probs.append({"where": "packs/" + rel, "code": "not_allowed",
                              "detail": "packs/ holds only lesson.json, index.json and, in a lesson's assets/ folder, "
                                        "pictures (png, jpg, gif, webp) and voice clips (wav)"})
    return sorted(good), probs


def publish_files(root: str = ROOT) -> List[str]:
    """Every file of packs/ that may be published (relative to the kit): what the Pages workflow copies."""
    base = os.path.join(root, "packs")
    out: List[str] = []
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and not os.path.islink(os.path.join(dirpath, d)))
        rel_dir = os.path.relpath(dirpath, base).replace(os.sep, "/")
        parts = [] if rel_dir == "." else rel_dir.split("/")
        for f in sorted(filenames):
            rel = "/".join(parts + [f])
            if not os.path.islink(os.path.join(dirpath, f)) and allowed_pack_file(rel):
                out.append("packs/" + rel)
    return sorted(out)


def check_pack(root: str, rel: str, profiles: Dict[str, Any], reg: Dict[str, Any],
               link_base: str = LINK_BASE) -> Dict[str, Any]:
    """The checks of `slk pack check` plus the place rules. -> {"ok", "errors", "warnings", "entry"}"""
    import slk_cmd_pack as C
    import slk_lesson as L
    import slk_pack as P
    where = "packs/" + rel
    full = os.path.join(root, "packs", *rel.split("/"))
    out: Dict[str, Any] = {"ok": False, "errors": [], "warnings": [], "entry": None, "where": where}

    def err(code: str, detail: str) -> None:
        out["errors"].append({"where": where, "code": code, "detail": detail})

    def warn(code: str, detail: str) -> None:
        out["warnings"].append({"where": where, "code": code, "detail": detail})

    got = C.load_input(full)
    if not got["ok"]:
        err("unreadable", "; ".join(got["errors"]))
        return out
    lesson = got["lesson"]
    assets = [{"path": k, "size": len(v)} for k, v in sorted(got["assets"].items())]
    r = P.check(lesson, assets, reg, {"withAudio": True})
    for e in r["errors"]:
        err(e["code"], "%s%s" % (e["path"] or "", (" (%s)" % e["detail"]) if e["detail"] not in (None, "") else ""))
    for w in r["warnings"]:
        warn(w["code"], w["path"] or "")
    loaded = L.load(lesson, reg)
    les = loaded["lesson"] if _is_obj(loaded.get("lesson")) else lesson
    country, grade, subject, unit = rel.split("/")[:4]
    want = "/".join([country, grade, subject, unit])
    if les.get("id") != want:
        err("place", "the id must be %r (the folder); it is %r" % (want, les.get("id")))
    for k, v in (("grade", grade), ("subject", subject), ("unit", unit)):
        if les.get(k) != v:
            err("place", "%s must be %r (the folder); it is %r" % (k, v, les.get(k)))
    if les.get("license") != LICENSE:
        err("license", "shared lessons use \"license\": %r (CC BY-SA 4.0)" % LICENSE)
    if not _is_str(les.get("version")) or not VERSION_RE.match(les["version"]):
        err("version", "version must be like \"1.0.0\"")
    if not _is_str(les.get("title")) or not les["title"].strip():
        err("title", "the lesson needs a title")
    elif len(les["title"]) > TITLE_MAX:
        err("title", "the title is longer than %d characters" % TITLE_MAX)
    cur = les.get("curriculum")
    prof = profiles.get(cur) if _is_str(cur) else None
    u = None
    if not _is_str(cur) or not cur:
        err("curriculum", "set \"curriculum\" to a profile of curricula/ (for example \"dz-primary\")")
    elif prof is None:
        warn("curriculum", "no curricula/%s.json: the coverage board cannot show this lesson" % cur)
    else:
        if prof.get("country") != country:
            err("place", "the profile %s is for country %r, the folder says %r" % (cur, prof.get("country"), country))
        u = _unit_of(profiles, cur, grade, subject, unit)
        if u is None:
            warn("unit", "unit %s/%s/%s is not in curricula/%s.json: add it there (with its book pages) so the "
                         "coverage board shows it" % (grade, subject, unit, cur))
    if out["errors"]:
        return out
    with open(full, "rb") as fh:
        raw = fh.read().replace(b"\r\n", b"\n")
    types: Dict[str, int] = {}
    accepted = set(loaded["accepted"])
    for it in les.get("items") or []:
        if _is_obj(it) and it.get("id") in accepted and _is_str(it.get("type")):
            types[it["type"]] = types.get(it["type"], 0) + 1
    lk = P.link(les, link_base)
    out["entry"] = {
        "id": want, "version": les["version"], "title": les["title"].strip(),
        "lang": les.get("lang") if _is_str(les.get("lang")) else "",
        "curriculum": cur, "grade": grade, "subject": subject, "unit": unit,
        "unit_title": u.get("title") if u is not None and _is_str(u.get("title")) else None,
        "skills": len([s for s in les.get("skills") or [] if _is_obj(s)]),
        # questions only: a display-only item (a callout, a diagram: read, never answered) is no question
        "items": len([it for it in les.get("items") or [] if _is_obj(it) and it.get("id") in accepted
                      and not L.is_display(reg.get(it.get("type")) if _is_str(it.get("type")) else None)]),
        "types": types, "license": les["license"],
        "reviewed_by_teacher": les.get("reviewed_by_teacher") is True,
        "bytes": len(raw), "link": bool(lk.get("ok")), "assets": len(assets), "path": rel,
    }
    out["ok"] = True
    return out


def build(root: str = ROOT) -> Dict[str, Any]:
    """Everything `registry build` writes, as texts, plus the problems. Nothing is written here."""
    import slk_cmd_pack as C
    cfg = read_config(root)
    profiles, probs = load_profiles(root)
    rels, misplaced = find_packs(root)
    reg = C.registry(None)
    errors = list(probs) + list(misplaced)
    warnings: List[Dict[str, str]] = []
    entries = []
    base = (cfg["pages"] + "app/") if cfg["pages"] else LINK_BASE
    for rel in rels:
        r = check_pack(root, rel, profiles, reg, base)
        errors.extend(r["errors"])
        warnings.extend(r["warnings"])
        if r["entry"]:
            entries.append(r["entry"])
    entries.sort(key=lambda e: e["id"])
    index = {"slk": 1, "kind": "index", "curricula": curricula_part(profiles), "packs": entries}
    index_text = json.dumps(index, ensure_ascii=False, sort_keys=True, indent=1) + "\n"
    texts = {
        "packs/index.json": index_text,
        "site/index.html": gallery_html(index, cfg, root),
        "site/coverage.html": coverage_html(index, cfg),
        "site/shared.js": shared_js(root, index_text, entries),
    }
    return {"index": index, "texts": texts, "errors": errors, "warnings": warnings, "packs": len(rels),
            "config": cfg}


def _js_string(text: str) -> str:
    # a JSON string is a JavaScript string once U+2028 and U+2029 are escaped too
    return json.dumps(text, ensure_ascii=False).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def shared_js(root: str, index_text: str, entries: List[Dict[str, Any]]) -> str:
    """site/shared.js: the index and every shared lesson as texts, for the app opened from the folder (file://),
    where a page may load a classic script but never fetch a file (contract C1). Only data, as JSON strings: the app
    reads them with the same forgiving readers as the fetched files."""
    files = {"index": index_text}
    for e in entries:
        with open(os.path.join(root, "packs", *e["path"].split("/")), "rb") as fh:
            files[e["id"]] = fh.read().decode("utf-8").replace("\r\n", "\n")
    body = ",\n".join("  " + _js_string(k) + ": " + _js_string(files[k]) for k in sorted(files))
    return ("/* GENERATED by `python3 slk.py registry build`: the shared lessons for the app opened from the folder.\n"
            " * Data only (JSON texts); never edit by hand. */\n"
            "(function (root) {\n  var SLK = root.SLK = root.SLK || {};\n  SLK.sharedFiles = {\n" + body +
            "\n  };\n})(typeof globalThis !== \"undefined\" ? globalThis : this);\n")


def write(root: str, texts: Dict[str, str]) -> List[str]:
    changed = []
    for rel, text in sorted(texts.items()):
        full = os.path.join(root, *rel.split("/"))
        old = None
        try:
            with open(full, encoding="utf-8", newline="") as fh:
                old = fh.read()
        except OSError:
            pass
        if old == text:
            continue
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)
        changed.append(rel)
    return changed


def stale(root: str, texts: Dict[str, str]) -> List[str]:
    out = []
    for rel, text in sorted(texts.items()):
        try:
            with open(os.path.join(root, *rel.split("/")), encoding="utf-8", newline="") as fh:
                if fh.read().replace("\r\n", "\n") == text:
                    continue
        except OSError:
            pass
        out.append(rel)
    return out




# ==================================================================== the two pages (static, escaped, the front page's look)
# One block per language (data-l, switched by assets/home/home.js as on the front page and the guides): the page's
# words are in one language at a time; a lesson's own text (title, unit) stays in the lesson's language. The look is
# assets/home/site.css (the front page's tokens, top bar, buttons, footer) + assets/home/pages.css. Scripts only from
# the site itself (theme.js, home.js, pages.js); the gallery's subject filter is links and CSS (:target), its few
# rules in one <style> allowed by its hash.

def esc(v: Any) -> str:
    return html.escape("" if v is None else str(v), quote=True)


LANGS = ("ar", "fr", "en")
DIRS = {"ar": "rtl", "fr": "ltr", "en": "ltr"}
MAKE = "../app/index.html#make"   # the app's "Make one with my assistant" (a parent's way to make a lesson)
ASSISTANT = "../guides/assistant.html"   # starting on a computer with a coding assistant (no app needed)
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'%s; font-src 'self'; img-src 'self'; base-uri 'none'; "
       "form-action 'none'")

BRAND_SVG = ('<svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11" '
             'fill="#0b6e60"/><path d="M28.5 14.5a10 10 0 1 0 1.4 8" fill="none" stroke="#fff" stroke-width="3.2" '
             'stroke-linecap="round"/><path d="M29.6 8.8l-.6 6.4-6.3-1.1" fill="none" stroke="#fff" '
             'stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="20.5" r="3" '
             'fill="#f4c27a"/></svg>')
THEME_SVG = ('<svg class="i-moon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 '
             '1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="currentColor"/></svg><svg class="i-sun" width="20" '
             'height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/>'
             '<path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6'
             'M17.1 6.9l1.6-1.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>')

_S = ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
ICONS = {
    # subjects
    "arabic": '<path d="M3 5.5c3-1 6-.8 9 1 3-1.8 6-2 9-1v13c-3-1-6-.8-9 1-3-1.8-6-2-9-1z"%s/><path d="M12 6.5v13"%s/>' % (_S, _S),
    "mathematics": '<path d="M4.5 7.5h6M7.5 4.5v6M13.5 7.5h6M5 15l5 5M10 15l-5 5M13.5 16h6M13.5 19.5h6"%s/>' % _S,
    "islamic": '<path d="M14.5 3.5a8.5 8.5 0 1 0 6 14 7 7 0 0 1-6-14z"%s/><path d="M18 6.5l.7 1.6 1.7.2-1.3 1.1.4 1.7-1.5-.9-1.5.9.4-1.7-1.3-1.1 1.7-.2z" fill="currentColor"/>' % _S,
    "civic": '<path d="M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16.5 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 19.5c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5M13.5 15.2c.9-.8 1.9-1.2 3-1.2 2.5 0 4.5 2 4.5 4.8"%s/>' % _S,
    "science": '<path d="M9 3h6M10 3v6.5l-5.2 8.6A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-2.9L14 9.5V3M7.2 15h9.6"%s/>' % _S,
    "history": '<path d="M6.5 3h11M6.5 21h11M7.5 3c0 5 9 5.5 9 9s-9 4-9 9M16.5 3c0 5-9 5.5-9 9s9 4 9 9"%s/>' % _S,
    "geography": '<circle cx="12" cy="12" r="9"%s/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"%s/>' % (_S, _S),
    "french": '<path d="M4 5h16v11H10l-5 4v-4H4z"%s/><path d="M8.5 13l2-6 2 6M9.2 11h2.6M14.5 9.5h2.5"%s/>' % (_S, _S),
    "book": '<path d="M5 4.5h11a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"%s/><path d="M5 17a3 3 0 0 1 3-3h11"%s/>' % (_S, _S),
    # actions and facts
    "play": '<path d="M8 5v14l11-7z" fill="currentColor"/>',
    "download": '<path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14"%s/>' % _S,
    "terminal": '<rect x="3" y="4.5" width="18" height="15" rx="3"%s/><path d="M7 10l3 2.5L7 15M12.5 15h4.5"%s/>' % (_S, _S),
    "phone": '<rect x="6" y="2.5" width="12" height="19" rx="3"%s/><path d="M10.5 18.5h3"%s/>' % (_S, _S),
    "question": '<circle cx="12" cy="12" r="9"%s/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.5"%s/><circle cx="12" cy="17" r="1.1" fill="currentColor"/>' % (_S, _S),
    "globe": '<circle cx="12" cy="12" r="9"%s/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"%s/>' % (_S, _S),
    "check": '<path d="M5 12.5l4.5 4.5L19 7.5"%s/>' % _S,
    "plus": '<path d="M12 5v14M5 12h14"%s/>' % _S,
    "arrow": '<path d="M9 5l7 7-7 7"%s/>' % _S,
}


def _svg(key: str, size: int = 24) -> str:
    return '<svg width="%d" height="%d" viewBox="0 0 24 24" aria-hidden="true">%s</svg>' % (
        size, size, ICONS.get(key) or ICONS["book"])


def _subject_icon(subject: str) -> str:
    return _svg(subject if subject in ICONS and subject not in ("play", "download") else "book")


WORDS: Dict[str, Dict[str, str]] = {
    "ar": {
        "brand": "حلقة المراجعة", "brand2": "Study Loop", "menu": "صفحات المشروع", "lang": "اللغة",
        "theme": "تبديل الوضع الفاتح والداكن",
        "m_project": "المشروع", "m_lessons": "الدروس الجاهزة", "m_missing": "الدروس الناقصة", "m_films": "الأفلام",
        "m_guides": "الأدلّة",
        "g_title": "دروس جاهزة، تشاركها العائلات",
        "g_doc": "الدروس الجاهزة — حلقة المراجعة",
        "g_lead": "افتحوا الدرس في التطبيق على الهاتف، أو اعملوا به مع مساعدكم الذكيّ على الحاسوب. مجّانًا، وبلا حساب.",
        "g_desc": "دروس جاهزة صنعتها عائلات لدروس الكتاب المدرسي: افتحوها في التطبيق أو اعملوا بها مع مساعدكم.",
        "free": "مجّانية", "st_lessons": "دروس جاهزة", "st_questions": "سؤالًا وتمرينًا", "st_units": "وحدات لها درس",
        "filter": "المواد", "all": "كلّ المواد",
        "unit": "الوحدة", "kinds": "أنواع التمارين", "in_lang": "بالعربية",
        "open": "افتحوه في التطبيق", "download": "تحميل الملفّ", "assistant": "مع مساعدي",
        "assistant_t": "اعملوا بهذا الدرس مع مساعدكم البرمجي على الحاسوب",
        "reviewed": "راجعه معلّم", "not_reviewed": "لم يراجعه معلّم بعد",
        "empty_t": "لا توجد دروس مشارَكة بعد",
        "empty_p": "كونوا أوّل من يصنع درسًا: يكتبه مساعدكم من صور صفحات الكتاب، ثمّ يمكنكم مشاركته مع العائلات الأخرى.",
        "make_t": "لا درس لوحدة طفلكم بعد؟",
        "make_p": "اصنعوه في دقائق من صور صفحات الكتاب، بإحدى الطريقتين، ثمّ شاركوه مع العائلات الأخرى إن شئتم.",
        "pc_who": "الأسرع", "pc_t": "على الحاسوب، مع مساعدكم البرمجي",
        "pc_p": "Claude Code أو Codex أو Antigravity أو Cursor: الصقوا فيه الرسالة الواحدة من الدليل، ثمّ أعطوه صور "
                "صفحات الكتاب. يجهّز كلّ شيء، ويكتب الدرس ويتحقّق منه، ويفتح التطبيق في متصفّحكم. لا أمر تكتبونه.",
        "pc_btn": "ابدؤوا مع مساعدكم",
        "ph_who": "بلا حاسوب", "ph_t": "على الهاتف، بالتطبيق وأيّ محادثة ذكاء اصطناعي",
        "ph_p": "زرّ «صنع درس مع مساعدي» في التطبيق ينسخ رسالة جاهزة: الصقوها مع صور الكتاب في أيّ محادثة، ثمّ الصقوا الجواب في التطبيق.",
        "ph_btn": "اصنعوا درسًا في التطبيق",
        "offer_p": "صنعتم درسًا جيّدًا؟ اقترحوه لتجده العائلات الأخرى هنا.", "offer": "اقتراح درس",
        "c_title": "الدروس الموجودة والناقصة", "c_doc": "الدروس الناقصة — حلقة المراجعة",
        "c_lead": "كلّ وحدات الكتاب، مادّةً بمادّة. وحدة بلا درس؟ يصنعه مساعدكم من صور صفحاتها، ثمّ يمكنكم مشاركته.",
        "c_desc": "كلّ وحدات الكتاب المدرسي، مادّة بمادّة: ما له درس جاهز، وما ينتظر من يصنعه.",
        "c_have": "{n} من {t} لها درس جاهز", "c_sub": "ابدؤوا بالوحدات التي يدرسها طفلكم الآن.",
        "term": "الفصل {n}", "ready": "درس جاهز", "open_short": "افتحوه",
        "make_pill": "اصنعوه مع مساعدكم", "make_short": "اصنعوه", "missing": "لا درس بعد", "other": "درس لا يطابق وحدة من القائمة",
        "later_t": "مواد لم تُكتب وحداتها بعد",
        "later_p": "أضيفوا وحداتها من فهرس الكتاب، فتظهر هنا مع غيرها.", "later_link": "طريقة الإضافة",
        "ids_t": "للمساهمين: معرّفات الدروس الناقصة",
        "ids_p": "كلّ معرّف هو مجلّد الدرس المطلوب: {path}. الخطوات في {contrib}.",
        "th_id": "المعرّف", "th_unit": "الوحدة", "th_subject": "المادّة", "copy": "نسخ", "copied": "نُسخ ✓",
        "f_app": "التطبيق", "f_parents": "دليل الأولياء", "f_contrib": "المساهمة", "f_films": "معرض الأفلام",
        "f_license": "مشروع مفتوح المصدر برخصة {mit}. الدروس مشارَكة برخصة {cc}، ولا تحمل أيّ معلومة عن الأطفال.",
        "f_assistant": "ابدؤوا مع مساعدكم",
    },
    "fr": {
        "brand": "Study Loop", "brand2": "حلقة المراجعة", "menu": "Pages du projet", "lang": "Langue",
        "theme": "Basculer entre mode clair et mode sombre",
        "m_project": "Le projet", "m_lessons": "Leçons prêtes", "m_missing": "Leçons manquantes", "m_films": "Films",
        "m_guides": "Guides",
        "g_title": "Des leçons prêtes, partagées par des familles",
        "g_doc": "Leçons prêtes — Study Loop",
        "g_lead": "Ouvrez une leçon dans l’application sur le téléphone, ou travaillez-la avec votre assistant IA sur "
                  "l’ordinateur. Gratuit, sans compte.",
        "g_desc": "Des leçons prêtes, faites par des familles à partir du livre de classe : à ouvrir dans l’application "
                  "ou avec votre assistant.",
        "free": "Gratuites", "st_lessons": "leçons prêtes", "st_questions": "questions et exercices",
        "st_units": "unités avec une leçon",
        "filter": "Matières", "all": "Toutes",
        "unit": "Unité", "kinds": "Types d’exercices", "in_lang": "En français",
        "open": "Ouvrir dans l’app", "download": "Télécharger", "assistant": "Avec l’assistant",
        "assistant_t": "Travailler cette leçon avec votre assistant de code sur l’ordinateur",
        "reviewed": "Relue par un enseignant", "not_reviewed": "Pas encore relue par un enseignant",
        "empty_t": "Aucune leçon partagée pour l’instant",
        "empty_p": "Soyez la première famille : votre assistant écrit la leçon à partir de photos des pages du livre, "
                   "puis vous pouvez la partager.",
        "make_t": "Pas encore de leçon pour l’unité de votre enfant ?",
        "make_p": "Faites-la en quelques minutes à partir de photos des pages du livre, de l’une de ces deux façons, "
                  "puis partagez-la si vous le souhaitez.",
        "pc_who": "Le plus rapide", "pc_t": "Sur l’ordinateur, avec votre assistant de code",
        "pc_p": "Claude Code, Codex, Antigravity ou Cursor : collez-y le message du guide, puis donnez-lui les photos "
                "des pages. Il installe tout, écrit et vérifie la leçon, et ouvre l’application dans votre navigateur. "
                "Aucune commande à taper.",
        "pc_btn": "Commencer avec votre assistant",
        "ph_who": "Sans ordinateur", "ph_t": "Sur le téléphone, avec l’app et n’importe quel chat IA",
        "ph_p": "Le bouton « En faire une avec mon assistant » de l’application copie un message prêt : collez-le avec "
                "les photos du livre dans n’importe quel chat, puis collez la réponse dans l’app.",
        "ph_btn": "Faire une leçon dans l’app",
        "offer_p": "Vous avez fait une bonne leçon ? Proposez-la pour que d’autres familles la trouvent ici.",
        "offer": "Proposer une leçon",
        "c_title": "Leçons faites et à faire", "c_doc": "Leçons manquantes — Study Loop",
        "c_lead": "Toutes les unités du livre, matière par matière. Une unité sans leçon ? Votre assistant la fait à "
                  "partir de photos de ses pages, puis vous pouvez la partager.",
        "c_desc": "Toutes les unités du livre de classe, matière par matière : celles qui ont une leçon prête et celles "
                  "qui attendent.",
        "c_have": "Unités avec une leçon prête : {n} sur {t}", "c_sub": "Commencez par les unités que votre enfant étudie en ce moment.",
        "term": "Trimestre {n}", "ready": "Leçon prête", "open_short": "Ouvrir",
        "make_pill": "À faire avec votre assistant", "make_short": "À faire", "missing": "Pas encore de leçon",
        "other": "Leçon qui ne correspond à aucune unité de la liste",
        "later_t": "Matières dont les unités ne sont pas encore listées",
        "later_p": "Ajoutez leurs unités depuis le sommaire du livre : elles apparaîtront ici.",
        "later_link": "Comment les ajouter",
        "ids_t": "Pour les contributeurs : les identifiants des leçons à faire",
        "ids_p": "Chaque identifiant est le dossier de la leçon à faire : {path}. Les étapes sont dans {contrib}.",
        "th_id": "Identifiant", "th_unit": "Unité", "th_subject": "Matière", "copy": "Copier", "copied": "Copié ✓",
        "f_app": "L’application", "f_parents": "Guide des parents", "f_contrib": "Contribuer",
        "f_films": "Galerie des films",
        "f_license": "Projet open source sous licence {mit}. Leçons sous licence {cc}, sans aucune donnée d’enfant.",
        "f_assistant": "Avec votre assistant",
    },
    "en": {
        "brand": "Study Loop", "brand2": "حلقة المراجعة", "menu": "Project pages", "lang": "Language",
        "theme": "Switch between light and dark mode",
        "m_project": "The project", "m_lessons": "Ready lessons", "m_missing": "Missing lessons", "m_films": "Films",
        "m_guides": "Guides",
        "g_title": "Ready lessons, shared by families",
        "g_doc": "Ready lessons — Study Loop",
        "g_lead": "Open one in the app on a phone, or work through it with your AI assistant on a computer. Free, "
                  "no account.",
        "g_desc": "Ready lessons made by families from the school book: open them in the app or use them with your "
                  "assistant.",
        "free": "Free", "st_lessons": "ready lessons", "st_questions": "questions and exercises",
        "st_units": "units with a lesson",
        "filter": "Subjects", "all": "All",
        "unit": "Unit", "kinds": "Kinds of exercise", "in_lang": "In English",
        "open": "Open in the app", "download": "Download", "assistant": "With my assistant",
        "assistant_t": "Work through this lesson with your coding assistant on a computer",
        "reviewed": "Reviewed by a teacher", "not_reviewed": "Not reviewed by a teacher yet",
        "empty_t": "No shared lessons yet",
        "empty_p": "Be the first family: your assistant writes the lesson from photos of the book pages, then you can "
                   "share it.",
        "make_t": "No lesson for your child’s unit yet?",
        "make_p": "Make it in a few minutes from photos of the book pages, one of these two ways, then share it if you "
                  "like.",
        "pc_who": "The quickest", "pc_t": "On a computer, with your coding assistant",
        "pc_p": "Claude Code, Codex, Antigravity or Cursor: paste the one message from the guide into it, then give "
                "it photos of the pages. It sets everything up, writes and checks the lesson, and opens the app in "
                "your browser. No commands to type.",
        "pc_btn": "Start with your assistant",
        "ph_who": "No computer", "ph_t": "On a phone, with the app and any AI chat",
        "ph_p": "The app’s “Make one with my assistant” button copies a ready message: paste it with the book photos "
                "into any chat, then paste the answer back into the app.",
        "ph_btn": "Make a lesson in the app",
        "offer_p": "Made a good lesson? Offer it so other families find it here.", "offer": "Offer a lesson",
        "c_title": "Lessons made and missing", "c_doc": "Missing lessons — Study Loop",
        "c_lead": "Every unit of the book, subject by subject. A unit with no lesson? Your assistant makes it from "
                  "photos of its pages, then you can share it.",
        "c_desc": "Every unit of the school book, subject by subject: which have a ready lesson and which are waiting.",
        "c_have": "{n} of {t} units have a ready lesson", "c_sub": "Start with the units your child is studying now.",
        "term": "Term {n}", "ready": "Lesson ready", "open_short": "Open",
        "make_pill": "Make it with your assistant", "make_short": "Make it", "missing": "No lesson yet",
        "other": "A lesson that matches no unit of the list",
        "later_t": "Subjects whose units are not listed yet",
        "later_p": "Add their units from the book’s table of contents and they show up here.",
        "later_link": "How to add them",
        "ids_t": "For contributors: the ids of the lessons to make",
        "ids_p": "Each id is the folder of the lesson to make: {path}. The steps are in {contrib}.",
        "th_id": "Id", "th_unit": "Unit", "th_subject": "Subject", "copy": "Copy", "copied": "Copied ✓",
        "f_app": "The app", "f_parents": "Parents’ guide", "f_contrib": "Contributing", "f_films": "Film gallery",
        "f_license": "Open source under the {mit} licence. Lessons under {cc}, with no child data.",
        "f_assistant": "With your assistant",
    },
}
LANG_NAMES = {"ar": {"ar": "بالعربية", "fr": "en arabe", "en": "in Arabic"},
              "fr": {"ar": "بالفرنسية", "fr": "en français", "en": "in French"},
              "en": {"ar": "بالإنجليزية", "fr": "en anglais", "en": "in English"}}
COUNTS = {
    "q": {"ar": ("سؤال واحد", "سؤالان", "أسئلة", "سؤالًا", "سؤال"), "fr": ("question", "questions"),
          "en": ("question", "questions")},
    "unit": {"ar": ("وحدة واحدة", "وحدتان", "وحدات", "وحدةً", "وحدة"), "fr": ("unité", "unités"),
             "en": ("unit", "units")},
}


def count(n: int, lang: str, key: str) -> str:
    """"36 سؤالًا", "3 أسئلة", "1 question": a number with its noun, in the grammar of the language."""
    forms = COUNTS[key][lang]
    if lang == "ar":
        one, two, few, many, hundred = forms
        if n == 1:
            return one
        if n == 2:
            return two
        r = n % 100
        return "%d %s" % (n, few if 3 <= r <= 10 else many if 11 <= r <= 99 else hundred)
    return "%d %s" % (n, forms[0] if (n <= 1 if lang == "fr" else n == 1) else forms[1])


def _t(title: Dict[str, str], lang: str, fallback: str) -> str:
    """A {ar, fr, en} title in the page's language (then English, French, Arabic, the id)."""
    return title.get(lang) or title.get("en") or title.get("fr") or title.get("ar") or fallback


def component_names(root: str = ROOT) -> Dict[str, Dict[str, str]]:
    """{component: {ar, fr, en}}: the kind of exercise as the app names it (<root>/components/*/component.json "verb";
    a tree without components/ is checked with the kit's own, so it is named with them too). Read each time (a few
    small files): a build of another tree, or a changed component.json, is never stale."""
    out: Dict[str, Dict[str, str]] = {}
    folder = os.path.join(root, "components")
    if not os.path.isdir(folder):
        folder = os.path.join(ROOT, "components")
    for name in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        try:
            with open(os.path.join(folder, name, "component.json"), encoding="utf-8") as fh:
                verb = json.load(fh).get("verb")
        except (OSError, ValueError):
            continue
        if _is_obj(verb):
            out[name] = {k: v for k, v in verb.items() if _is_str(v)}
    return out


def kinds_of(p: Dict[str, Any], lang: str, root: str = ROOT,
             names: Optional[Dict[str, Dict[str, str]]] = None) -> List[str]:
    """The kinds of exercise of a lesson in the page's language, the most used first, each name once."""
    names = component_names(root) if names is None else names
    types = p.get("types") if _is_obj(p.get("types")) else {}
    out: List[str] = []
    for t in sorted(types, key=lambda k: (-types[k], k)):
        n = names.get(t, {})
        label = n.get(lang) or n.get("en") or t.replace("_", " ")
        if lang != "ar":
            label = label[:1].upper() + label[1:]
        if label not in out:
            out.append(label)
    return out


_AR_MARKS = re.compile("[ً-ٰـ۟]")
# "9 999": a plain space between digit groups is a neutral for the bidi algorithm, so in a right-to-left title the
# number shows as "999 9" and may break across lines. A no-break space (U+00A0) is a number separator: one number.
_DIGIT_GROUP = re.compile(r"(?<=\d) (?=\d{3}(?!\d))")


def text(v: Any) -> str:
    """Lesson or unit text, escaped, with its number groups held together (see _DIGIT_GROUP)."""
    return esc(_DIGIT_GROUP.sub("\u00a0", "" if v is None else str(v)))


def _plain(t: str) -> str:
    return _AR_MARKS.sub("", t or "").strip()


def short_title(title: str, subject: Dict[str, str]) -> str:
    """A lesson title without the subject's name in front ("اللغة العربية — التاء…" -> "التاء…"): the card's band
    already names the subject."""
    head, sep, rest = (title or "").partition(" — ")
    if sep and rest.strip() and any(_plain(head) == _plain(v) for v in subject.values() if v):
        return rest.strip()
    return title


def _subject_title(index: Dict[str, Any], entry: Dict[str, Any]) -> Dict[str, str]:
    for c in index["curricula"]:
        if c["id"] != entry["curriculum"]:
            continue
        for g in c["grades"]:
            if g["id"] != entry["grade"]:
                continue
            for s in g["subjects"]:
                if s["id"] == entry["subject"]:
                    return s["title"]
    return {}


def _grade_title(index: Dict[str, Any], entry: Dict[str, Any]) -> Dict[str, str]:
    for c in index["curricula"]:
        if c["id"] == entry["curriculum"]:
            for g in c["grades"]:
                if g["id"] == entry["grade"]:
                    return g["title"]
    return {}


def _contrib(cfg: Dict[str, str]) -> str:
    if cfg.get("repo"):
        return "https://github.com/" + cfg["repo"] + "/blob/main/CONTRIBUTING.md#add-a-lesson"
    return "../CONTRIBUTING.md#add-a-lesson"


def _offer(cfg: Dict[str, str]) -> str:
    # the GitHub form needs a repository and an account; without one, the contributing steps
    return issue_url(cfg.get("repo"), "new") or _contrib(cfg)


def _open_href(p: Dict[str, Any]) -> str:
    # index.html named: from a folder (file://) "../app/" would show a file list, not the app
    return "../app/index.html#open=" + quote(p["id"], safe="/")


def _card_id(lang: str, p: Dict[str, Any]) -> str:
    return lang + "-" + p["id"]


def _subject_class(sid: str) -> str:
    return "s-" + sid if SEG.match(sid or "") else "s-other"


def site_menu(lang: str) -> List[Tuple[str, str, str]]:
    """The project's pages, as every page outside the front page lists them (site/, guides/: one folder down):
    [(href, label, key)]. The lesson pages, the film gallery and the guides share it."""
    w = WORDS[lang]
    return [("../index.html", w["m_project"], "project"), ("../site/index.html", w["m_lessons"], "gallery"),
            ("../site/coverage.html", w["m_missing"], "coverage"), ("../site/film.html", w["m_films"], "films"),
            ("../index.html#%s-guides" % lang, w["m_guides"], "guides")]


def site_bar(lang: str, here: str) -> str:
    """The top bar (the front page's): logo, the project's pages, light / dark, ع / FR / EN. The language links are
    anchors to each language's <main id="<lang>-top">, so they work without JavaScript too (home.js switches)."""
    return _bar(lang, here)


def _bar(lang: str, here: str) -> str:
    w = WORDS[lang]
    menu = "".join('<a href="%s"%s>%s</a>' % (esc(h), ' aria-current="page"' if k == here else "", esc(t))
                   for h, t, k in site_menu(lang))
    return ('<header class="bar">\n  <div class="wrap">\n'
            '    <a class="brand" href="../index.html" aria-label="%s">%s<span>%s<small lang="%s">%s</small></span></a>\n'
            '    <nav class="menu" aria-label="%s">%s</nav>\n'
            '    <button type="button" class="theme" data-theme-toggle aria-label="%s" title="%s">%s</button>\n'
            '    <nav class="langs" aria-label="%s"><a href="#ar-top" data-set-lang="ar" lang="ar">ع</a>'
            '<a href="#fr-top" data-set-lang="fr" lang="fr">FR</a><a href="#en-top" data-set-lang="en" lang="en">EN</a>'
            '</nav>\n  </div>\n</header>\n' % (
                esc(w["brand"]), BRAND_SVG, esc(w["brand"]), "en" if lang == "ar" else "ar", esc(w["brand2"]),
                esc(w["menu"]), menu, esc(w["theme"]), esc(w["theme"]), THEME_SVG, esc(w["lang"])))


def footer_links(lang: str, repo: str = "") -> List[Tuple[str, str]]:
    """The footer's links, the same on the lesson pages, the film gallery and the guides (one folder down)."""
    w = WORDS[lang]
    links = [("../app/index.html", w["f_app"]), ("../site/index.html", w["m_lessons"]),
             ("../site/coverage.html", w["m_missing"]), ("../site/film.html", w["f_films"]),
             ("../guides/parents.html", w["f_parents"]), ("../guides/assistant.html", w["f_assistant"]),
             ("../guides/contribute.html", w["f_contrib"])]
    if repo:
        links.append(("https://github.com/" + repo, "GitHub"))
    return links


def footer_line(lang: str) -> str:
    """The licence line under the footer's links (HTML)."""
    return esc(WORDS[lang]["f_license"]).replace("{cc}", '<bdi dir="ltr">CC BY-SA 4.0</bdi>').replace(
        "{mit}", '<bdi dir="ltr">MIT</bdi>')


def site_footer(lang: str, repo: str = "") -> str:
    cols = "".join('<a href="%s">%s</a>' % (esc(h), esc(t)) for h, t in footer_links(lang, repo))
    return ('<footer>\n  <div class="wrap">\n    <div class="cols">%s</div>\n    <p>%s</p>\n'
            '  </div>\n</footer>\n' % (cols, footer_line(lang)))


def _footer(lang: str, cfg: Dict[str, str]) -> str:
    return site_footer(lang, cfg.get("repo", ""))


_FR_SKIP = re.compile(r"<(code|pre|script|style)\b[^>]*>.*?</\1>", re.S)
_FR_PIECE = re.compile(r"(<[^>]*>)|([^<]+)")
_FR_ATTR = re.compile(r'((?:aria-label|title|alt|data-title|data-description|data-done)=")([^"]*)(")')


def fr_text(s: str) -> str:
    """French spacing in plain text: a narrow no-break space (U+202F) before : ; ? ! and inside « », so the mark
    never starts a line alone."""
    s = re.sub(r"(?:[ \u00a0]|&nbsp;)([:;?!»])", "\u202f\\1", s)
    return re.sub(r"«(?:[ \u00a0]|&nbsp;)", "«\u202f", s)


def fr_typography(markup: str) -> str:
    """fr_text on the text and the readable attributes of an HTML fragment; code, pre, script and style untouched."""
    def piece(m: "re.Match[str]") -> str:
        if m.group(1):
            return _FR_ATTR.sub(lambda a: a.group(1) + fr_text(a.group(2)) + a.group(3), m.group(1))
        return fr_text(m.group(2))
    out, pos = [], 0
    for m in _FR_SKIP.finditer(markup):
        out.append(_FR_PIECE.sub(piece, markup[pos:m.start()]))
        out.append(m.group(0))
        pos = m.end()
    out.append(_FR_PIECE.sub(piece, markup[pos:]))
    return "".join(out)


def _style_hash(css: str) -> str:
    import base64
    import hashlib
    return "'sha256-" + base64.b64encode(hashlib.sha256(css.encode("utf-8")).digest()).decode("ascii") + "'"


def _page(doc_key: str, desc_key: str, here: str, mains: Dict[str, str], cfg: Dict[str, str], css: str = "") -> str:
    """The whole page: one block per language (top bar, main, footer), the front page's look and scripts."""
    blocks = []
    for lang in LANGS:
        w = WORDS[lang]
        block = '<div data-l="%s" lang="%s" dir="%s"%s data-title="%s" data-description="%s">\n%s%s%s</div>\n' % (
            lang, lang, DIRS[lang], "" if lang == "ar" else " hidden", esc(w[doc_key]), esc(w[desc_key]),
            _bar(lang, here), mains[lang], _footer(lang, cfg))
        blocks.append(fr_typography(block) if lang == "fr" else block)
    style = "<style>%s</style>\n" % css if css else ""
    return (
        "<!doctype html>\n<html lang=\"ar\" dir=\"rtl\">\n<head>\n<meta charset=\"utf-8\">\n"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
        "<meta name=\"referrer\" content=\"no-referrer\">\n"
        "<meta http-equiv=\"Content-Security-Policy\" content=\"" + CSP % ((" " + _style_hash(css)) if css else "") + "\">\n"
        "<meta name=\"description\" content=\"" + esc(WORDS["ar"][desc_key]) + "\">\n"
        "<meta name=\"color-scheme\" content=\"light dark\">\n"
        "<script src=\"../assets/home/theme.js\"></script>\n"
        "<title>" + esc(WORDS["ar"][doc_key]) + "</title>\n"
        "<!-- GENERATED by `python3 slk.py registry build` (tools/slk_registry.py): never edit by hand. -->\n"
        "<link rel=\"stylesheet\" href=\"../assets/home/site.css\">\n"
        "<link rel=\"stylesheet\" href=\"../assets/home/pages.css\">\n"
        "<noscript><link rel=\"stylesheet\" href=\"../assets/home/noscript.css\"></noscript>\n" + style +
        "</head>\n<body class=\"p-page\">\n\n" + "\n".join(blocks) +
        "\n<script src=\"../assets/home/home.js\"></script>\n<script src=\"../assets/home/pages.js\"></script>\n"
        "</body>\n</html>\n")


def _ways(lang: str, cfg: Dict[str, str], title_key: str = "make_t", lead_key: str = "make_p") -> str:
    """The two ways to make a lesson (computer + coding assistant, phone + app), and offering one."""
    w = WORDS[lang]
    return (
        '<section class="p-make">\n  <div class="wrap">\n'
        '    <h2>%s</h2>\n    <p class="intro">%s</p>\n    <div class="p-ways">\n'
        '      <div class="p-way pc"><span class="p-ico">%s</span><span class="who">%s</span><h3>%s</h3><p>%s</p>'
        '<div class="btns"><a class="btn primary" href="%s">%s%s</a></div></div>\n'
        '      <div class="p-way phone"><span class="p-ico">%s</span><span class="who">%s</span><h3>%s</h3><p>%s</p>'
        '<div class="btns"><a class="btn" href="%s">%s</a></div></div>\n'
        '    </div>\n    <div class="p-offer"><p>%s</p><a href="%s" rel="noopener">%s</a></div>\n  </div>\n</section>\n' % (
            esc(w[title_key]), esc(w[lead_key]),
            _svg("terminal"), esc(w["pc_who"]), esc(w["pc_t"]), esc(w["pc_p"]),
            esc(ASSISTANT), _svg("terminal", 20), esc(w["pc_btn"]),
            _svg("phone"), esc(w["ph_who"]), esc(w["ph_t"]), esc(w["ph_p"]), esc(MAKE), esc(w["ph_btn"]),
            esc(w["offer_p"]), esc(_offer(cfg)), esc(w["offer"])))


def _coverage_numbers(index: Dict[str, Any]) -> Tuple[int, int]:
    have = set((p["curriculum"], p["grade"], p["subject"], p["unit"]) for p in index["packs"])
    total = filled = 0
    for c in index["curricula"]:
        for g in c["grades"]:
            for s in g["subjects"]:
                for u in s["units"]:
                    total += 1
                    filled += (c["id"], g["id"], s["id"], u["id"]) in have
    return filled, total


def _scope_chips(index: Dict[str, Any], lang: str) -> str:
    """The country and class of the lessons, when there is one of each (the case of the kit today)."""
    pairs = sorted(set((p["curriculum"], p["grade"]) for p in index["packs"])) or \
        [(c["id"], g["id"]) for c in index["curricula"] for g in c["grades"]]
    if len(pairs) != 1:
        return ""
    cur = [c for c in index["curricula"] if c["id"] == pairs[0][0]]
    if not cur:
        return ""
    grade = [g for g in cur[0]["grades"] if g["id"] == pairs[0][1]]
    chips = [_t(cur[0]["title"], lang, cur[0]["id"])]
    if grade:
        chips.append(_t(grade[0]["title"], lang, grade[0]["id"]))
    return "".join('<span class="chip">%s</span>' % esc(c) for c in chips)


KINDS_SHOWN = 4   # a card lists at most this many kinds of exercise; past it, three, the third with "+N" in it


def assistant_href(lang: str) -> str:
    """The assistant guide, in the page's language, at its part on a ready lesson from the gallery."""
    import slk_guides as G
    return "%s?lang=%s#%s" % (ASSISTANT, lang, G.ready_anchor(lang))


def gallery_html(index: Dict[str, Any], cfg: Dict[str, str], root: str = ROOT) -> str:
    packs = select(index)
    names = component_names(root)
    filled, total = _coverage_numbers(index)
    questions = sum(p["items"] for p in packs)
    subjects: List[Tuple[str, Dict[str, str], int]] = []   # (id, title, lessons) in book order
    for p in packs:
        if subjects and subjects[-1][0] == p["subject"]:
            subjects[-1] = (subjects[-1][0], subjects[-1][1], subjects[-1][2] + 1)
        elif p["subject"] not in [s[0] for s in subjects]:
            subjects.append((p["subject"], _subject_title(index, p), 1))
        else:
            i = [s[0] for s in subjects].index(p["subject"])
            subjects[i] = (subjects[i][0], subjects[i][1], subjects[i][2] + 1)
    mains = {}
    for lang in LANGS:
        w = WORDS[lang]
        hero = (
            '<section class="p-hero">\n  <div class="wrap">\n    <div>\n'
            '      <p class="eyebrow">%s<span class="chip">%s</span></p>\n      <h1>%s</h1>\n      <p class="lead">%s</p>\n'
            '    </div>\n    <div class="p-stats"><div><b>%s</b><span>%s</span></div><div><b>%s</b><span>%s</span></div>'
            '<a href="coverage.html"><b><bdi dir="ltr">%s<small> / %s</small></bdi></b><span>%s</span></a></div>\n  </div>\n</section>\n' % (
                _scope_chips(index, lang), esc(w["free"]), esc(w["g_title"]), esc(w["g_lead"]),
                len(packs), esc(w["st_lessons"]), questions, esc(w["st_questions"]), filled, total, esc(w["st_units"])))
        if not packs:
            body = ('<section class="p-lessons" id="%s-lessons">\n  <div class="wrap">\n    <div class="p-empty">'
                    '<span class="p-ico">%s</span><h2>%s</h2><p>%s</p></div>\n  </div>\n</section>\n' % (
                        lang, _svg("book"), esc(w["empty_t"]), esc(w["empty_p"])))
            mains[lang] = '<main id="%s-top">\n%s%s%s</main>\n' % (lang, hero, body, _ways(lang, cfg))
            continue
        marks = "".join('<span class="p-mark" id="%s-f-%s" data-f="%s"></span>' % (lang, esc(s), esc(s))
                        for s, _, _ in subjects)
        chips = ['<a href="#%s-lessons" data-f="all">%s <span class="n">%d</span></a>' % (lang, esc(w["all"]), len(packs))]
        chips += ['<a class="%s" href="#%s-f-%s" data-f="%s"><span class="fdot">%s</span>%s <span class="n">%d</span></a>' % (
            _subject_class(s), lang, esc(s), esc(s), _subject_icon(s), esc(_t(t, lang, s)), n) for s, t, n in subjects]
        cards = []
        for p in packs:
            subj = _subject_title(index, p)
            kinds = kinds_of(p, lang, names=names)
            shown = kinds if len(kinds) <= KINDS_SHOWN else kinds[:KINDS_SHOWN - 1]
            more = len(kinds) - len(shown)
            unit = ('<p class="lc-unit"><b>%s</b> · <bdi dir="auto" lang="%s">%s</bdi></p>\n' % (
                esc(w["unit"]), esc(p["lang"] or "ar"), text(p["unit_title"])) if p["unit_title"] else "")
            lesson_lang = p["lang"] or "ar"
            facts = '<span class="lc-q">%s%s</span>' % (_svg("question", 15), esc(count(p["items"], lang, "q")))
            if lesson_lang != lang and lesson_lang in LANG_NAMES:
                facts += '<span>%s%s</span>' % (_svg("globe", 15), esc(LANG_NAMES[lesson_lang][lang]))
            status = ('<p class="lc-status ok">%s</p>' % esc(w["reviewed"]) if p["reviewed_by_teacher"] else
                      '<p class="lc-status">%s</p>' % esc(w["not_reviewed"]))
            kinds_html = ""
            if kinds:
                # "+N" rides inside the last chip shown, so it never wraps onto a line of its own (m13)
                lis = ["<li>%s</li>" % esc(k) for k in shown]
                if more > 0:
                    lis[-1] = '<li>%s <span class="more" title="%s"><bdi dir="ltr">+%d</bdi></span></li>' % (
                        esc(shown[-1]), esc(" · ".join(kinds[len(shown):])), more)
                kinds_html = '<div class="lc-kinds"><p>%s</p><ul>%s</ul></div>\n' % (esc(w["kinds"]), "".join(lis))
            cards.append(
                '<article class="lcard %s" id="%s" data-id="%s" data-subject="%s">\n'
                '<div class="lc-top"><span class="p-ico">%s</span><span class="lc-subj"><b>%s</b><small>%s</small></span></div>\n'
                '<div class="lc-body">\n%s<h3 dir="auto" lang="%s">%s</h3>\n<p class="lc-facts">%s</p>\n%s%s\n</div>\n'
                '<div class="lc-act"><a class="btn primary" href="%s">%s%s</a><div class="lc-sub">'
                '<a href="%s" download="%s" type="application/json">%s%s</a>'
                '<a href="%s" title="%s">%s%s</a></div></div>\n</article>\n' % (
                    _subject_class(p["subject"]), esc(_card_id(lang, p)), esc(p["id"]), esc(p["subject"]),
                    _subject_icon(p["subject"]), esc(_t(subj, lang, p["subject"])),
                    esc(_t(_grade_title(index, p), lang, p["grade"])),
                    unit, esc(lesson_lang), text(short_title(p["title"], subj)), facts, kinds_html, status,
                    esc(_open_href(p)), _svg("play", 18), esc(w["open"]),
                    esc("../packs/" + p["path"]), esc(p["id"].replace("/", "-") + ".lesson.json"),
                    _svg("download", 17), esc(w["download"]),
                    esc(assistant_href(lang)), esc(w["assistant_t"]), _svg("terminal", 17), esc(w["assistant"])))
        body = ('<section class="p-lessons" id="%s-lessons">\n  <div class="wrap">\n    %s\n'
                '    <nav class="p-filter" aria-label="%s">%s</nav>\n    <div class="p-grid">\n%s    </div>\n'
                '  </div>\n</section>\n' % (lang, marks, esc(w["filter"]), "".join(chips), "".join(cards)))
        mains[lang] = '<main id="%s-top">\n%s%s%s</main>\n' % (lang, hero, body, _ways(lang, cfg))
    # the subject filter without JavaScript: a chip is a link to its marker; the marker in the address hides the
    # other subjects' cards and marks its chip
    css = "".join(
        '.p-mark[data-f="%s"]:target~.p-grid .lcard:not([data-subject="%s"]){display:none}'
        '.p-mark[data-f="%s"]:target~.p-filter a[data-f="%s"]{background:var(--s);border-color:var(--s);color:var(--paper)}'
        '.p-mark[data-f="%s"]:target~.p-filter a[data-f="%s"] .n{color:inherit}'
        '.p-mark[data-f="%s"]:target~.p-filter a[data-f="%s"] .fdot{background:var(--paper)}' % ((s, s) * 4)
        for s, _, _ in subjects if SEG.match(s))
    return _page("g_doc", "g_desc", "gallery", mains, cfg, css)


def coverage_html(index: Dict[str, Any], cfg: Dict[str, str]) -> str:
    by_unit: Dict[Tuple[str, str, str, str], Dict[str, Any]] = {}
    for p in index["packs"]:
        by_unit[(p["curriculum"], p["grade"], p["subject"], p["unit"])] = p
    contrib = _contrib(cfg)
    filled, total = _coverage_numbers(index)
    mains = {}
    for lang in LANGS:
        w = WORDS[lang]
        todo: List[Tuple[str, str, str]] = []  # (lesson id to make, unit title, subject): for contributors (F9)
        have = esc(w["c_have"]).replace("{n}", esc(count(filled, lang, "unit") if lang == "ar" else str(filled))).replace(
            "{t}", str(total))
        hero = (
            '<section class="p-hero">\n  <div class="wrap">\n    <div>\n'
            '      <p class="eyebrow">%s</p>\n      <h1>%s</h1>\n      <p class="lead">%s</p>\n    </div>\n'
            '    <div class="p-progress"><div class="p-big"><bdi dir="ltr"><b>%d</b><span> / %d</span></bdi></div>'
            '<progress class="p-bar" max="%d" value="%d"></progress><p>%s</p><p class="p-sub">%s</p></div>\n'
            '  </div>\n</section>\n' % (
                _scope_chips(index, lang), esc(w["c_title"]), esc(w["c_lead"]), filled, total, max(total, 1), filled,
                have, esc(w["c_sub"])))
        body: List[str] = []
        for c in index["curricula"]:
            for g in c["grades"]:
                body.append('<section class="p-grade">\n<h2>%s — %s</h2>\n<div class="p-board">\n' % (
                    esc(_t(c["title"], lang, c["id"])), esc(_t(g["title"], lang, g["id"]))))
                later = []
                for s in g["subjects"]:
                    sname = _t(s["title"], lang, s["id"])
                    extra = sorted(k for k in by_unit if k[:3] == (c["id"], g["id"], s["id"]) and
                                   k[3] not in set(u["id"] for u in s["units"]))
                    if not s["units"] and not extra:
                        later.append('<li class="%s" data-subject="%s"><span class="p-ico">%s</span>%s</li>' % (
                            _subject_class(s["id"]), esc(s["id"]), _subject_icon(s["id"]), esc(sname)))
                        continue
                    rows = []
                    got = 0
                    for u in s["units"]:
                        p = by_unit.get((c["id"], g["id"], s["id"], u["id"]))
                        uid = "/".join([c["country"] or "", g["id"], s["id"], u["id"]])
                        tt = w["term"].replace("{n}", str(u["term"])) if u.get("term") is not None else ""
                        term = '<small>%s</small>' % esc(tt) if tt else ""
                        if p:
                            got += 1
                            rows.append(
                                '<li class="p-u full" data-unit="%s"><span class="p-u-t"><span dir="auto">%s</span>%s</span>'
                                '<span class="p-acts"><span class="pill ok">%s%s</span>'
                                '<a class="pill go" href="%s">%s%s</a></span></li>' % (
                                    esc(u["id"]), text(u["title"]), term, _svg("check", 14),
                                    esc(w["ready"]), esc(_open_href(p)), _svg("play", 14), esc(w["open_short"])))
                        else:
                            todo.append((uid, u["title"], sname))
                            rows.append(
                                '<li class="p-u gap" data-unit="%s" title="%s"><span class="p-u-t"><span dir="auto">%s</span>%s'
                                '</span><span class="p-acts"><a class="pill make" href="%s">%s<span class="lg">%s</span><span class="sm">%s</span></a></span></li>' % (
                                    esc(u["id"]), esc(uid), text(u["title"]),
                                    '<small>%s</small>' % esc(" · ".join(x for x in (tt, w["missing"]) if x)), MAKE, _svg("plus", 14), esc(w["make_pill"]), esc(w["make_short"])))
                    for key in extra:
                        p = by_unit[key]
                        rows.append(
                            '<li class="p-u full other" data-unit="%s"><span class="p-u-t"><span dir="auto">%s</span>'
                            '<small>%s</small><span class="p-id">%s</span></span><span class="p-acts">'
                            '<a class="pill ok" href="index.html?lang=%s#%s">%s%s</a></span></li>' % (
                                esc(p["unit"]), text(p["title"]), esc(w["other"]), esc(p["id"]), lang,
                                esc(_card_id(lang, p)), _svg("check", 14), esc(w["ready"])))
                    n_units = len(s["units"])
                    body.append(
                        '<article class="p-subj %s" data-subject="%s">\n<header><span class="p-ico">%s</span><h3>%s</h3>'
                        '<span class="p-frac" dir="ltr">%d / %d</span><progress class="p-bar" max="%d" value="%d"></progress>'
                        '</header>\n<ol class="p-units">%s</ol>\n</article>\n' % (
                            _subject_class(s["id"]), esc(s["id"]), _subject_icon(s["id"]), esc(sname), got, n_units,
                            max(n_units, 1), got, "".join(rows)))
                if later:
                    body.append('<article class="p-subj p-later">\n<h3>%s</h3>\n<ul>%s</ul>\n<p>%s <a href="%s">%s</a></p>\n'
                                '</article>\n' % (esc(w["later_t"]), "".join(later), esc(w["later_p"]), esc(contrib),
                                                  esc(w["later_link"])))
                body.append("</div>\n</section>\n")
        ids = ""
        if todo:
            rows = "".join(
                '<tr><td><code>%s</code><button type="button" class="p-copy" data-copy-text="%s" data-done="%s" hidden>%s'
                '</button></td><td dir="auto">%s</td><td>%s</td></tr>' % (
                    esc(i), esc(i), esc(w["copied"]), esc(w["copy"]), text(t), esc(sn)) for i, t, sn in todo)
            ids = ('<section class="helpers p-ids">\n<details>\n<summary>%s <span class="g-count">%d</span></summary>\n'
                   '<div class="p-in">\n<p>%s</p>\n<div class="g-table"><table class="wide"><thead><tr><th>%s</th><th>%s</th>'
                   '<th>%s</th></tr></thead><tbody>%s</tbody></table></div>\n</div>\n</details>\n</section>\n' % (
                       esc(w["ids_t"]), len(todo),
                       esc(w["ids_p"]).replace("{path}", '<code dir="ltr">packs/&lt;id&gt;/lesson.json</code>').replace(
                           "{contrib}", '<a href="%s">CONTRIBUTING.md</a>' % esc(contrib)),
                       esc(w["th_id"]), esc(w["th_unit"]), esc(w["th_subject"]), rows))
        mains[lang] = ('<main id="%s-top">\n%s<div class="p-cov">\n  <div class="wrap">\n%s%s  </div>\n</div>\n%s</main>\n' % (
            lang, hero, "".join(body), ids, _ways(lang, cfg)))
    return _page("c_doc", "c_desc", "coverage", mains, cfg)
