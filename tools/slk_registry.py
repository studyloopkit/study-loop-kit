"""Study Loop Kit - the shared lessons: index, gallery and coverage board (plan section 8, phase 4b). Python 3.9 stdlib.

The shared lessons live in packs/<country>/<grade>/<subject>/<unit>/lesson.json, the curriculum profiles in
curricula/<id>.json, the repository address in app/config.js. `python3 slk.py registry build` writes three generated
files from them (never edit them by hand); `registry check` exits 1 when one is stale or a lesson fails:

    packs/index.json      what the app reads for "Lessons for my child's class" and #open=<id> links
    site/index.html       the gallery: one card per lesson (Open in the app, Download the file)
    site/coverage.html    the coverage board: every unit of the profiles, filled or "no lesson yet"

Pure part, mirrored by app/core/registry.js and tested on the same files (tests/fixtures/registry/):

    parse(text) -> {"ok", "index", "errors"}     a forgiving reader: a bad entry is left out and listed, never fatal
    validate(value) -> [{"path", "code"}]        what is wrong with an index (codes: type, missing, pattern, mismatch,
                                                 duplicate, too_long)
    select(index, opts) -> [entry]               the lessons of a curriculum / grade / subject, in book order
    find(index, id) -> entry | None
    normalize_repo(text) -> "owner/name" | ""    also from https://github.com/owner/name(.git)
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
        "items": len(accepted), "types": types, "license": les["license"],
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
        "site/index.html": gallery_html(index, cfg),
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


# ==================================================================== the two pages (static, escaped, no scripts)

def esc(v: Any) -> str:
    return html.escape("" if v is None else str(v), quote=True)


SITE_CSS = """
@font-face{font-family:"Readex";src:url("../assets/fonts/readex-arabic-400.woff2") format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:"Readex";src:url("../assets/fonts/readex-arabic-700.woff2") format("woff2");font-weight:700;font-display:swap}
:root{--bg:#f6f4ef;--card:#fff;--ink:#1d2421;--muted:#55605b;--line:#d9d5cc;--brand:#0b6e60;--brand-ink:#fff;--soft:#e6f2ef;--warn:#8a4b00;--empty:#faf8f3}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#141816;--card:#1d2321;--ink:#eef2f0;--muted:#a9b4af;--line:#34403b;--brand:#3fb39f;--brand-ink:#0b1412;--soft:#1f3530;--warn:#f0b36b;--empty:#181d1b}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 "Readex",system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
.wrap{max-width:1100px;margin:0 auto;padding:16px}
header h1{font-size:1.5rem;margin:8px 0 0;line-height:1.3}
.alt{display:block;color:var(--muted);font-size:.85rem;font-weight:400;text-align:right;line-height:1.4}
nav.top{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 4px}
nav.top .btn{flex:1 1 140px}
a{color:var(--brand)}
.btn{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid var(--brand);color:var(--brand);background:transparent;text-decoration:none;font-weight:700;text-align:center;line-height:1.3}
.btn.primary{background:var(--brand);color:var(--brand-ink)}
.btn small{display:block;font-weight:400;font-size:.72rem;opacity:.9;margin-top:2px}
h2{font-size:1.2rem;margin:24px 0 8px;line-height:1.4}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:4px;min-width:0}
.card h3{margin:0;font-size:1.05rem;line-height:1.45;overflow-wrap:anywhere}
.meta{margin:0;color:var(--muted);font-size:.9rem;overflow-wrap:anywhere}
.badge{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.8rem;background:var(--soft);color:var(--ink);margin:2px 0}
.badge.no{background:transparent;border:1px solid var(--line);color:var(--muted)}
.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.row .btn{flex:1 1 130px}
.empty-page{background:var(--card);border:1px dashed var(--line);border-radius:14px;padding:16px}
.board{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;align-items:start}
.col{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;min-width:0}
.col h3{margin:0 0 8px;font-size:1.05rem;line-height:1.4}
.col ol{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.cell{border-radius:10px;padding:8px 10px;border:1px solid var(--line);overflow-wrap:anywhere}
.cell.full{background:var(--soft);border-color:var(--brand)}
.cell.full>a{font-weight:700;text-decoration:none;display:block}
.cell.gap{background:var(--empty);border-style:dashed}
.cell .u{display:block}
.cell .grp{display:block;color:var(--muted);font-size:.8rem}
.cell .todo{display:block;font-size:.85rem;color:var(--warn)}
.cell .todo a{color:inherit;font-weight:700}
.cell a{display:flex;align-items:center;min-height:44px}
.helpers{margin-top:24px}
.helpers ul{padding-inline-start:20px;margin:4px 0}
.helpers code{direction:ltr;unicode-bidi:isolate;font-size:.85rem}
.note{color:var(--muted);font-size:.9rem;margin:4px 0 0}
.count{font-weight:700;margin:12px 0 0}
footer{margin:32px 0 8px;color:var(--muted);font-size:.85rem}
footer p{margin:4px 0}
bdi{unicode-bidi:isolate}
"""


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


def _three(t: Dict[str, str], fallback: str) -> Tuple[str, str]:
    """(Arabic main line, "fr · en" line) of a {ar, fr, en} title."""
    main = t.get("ar") or t.get("fr") or t.get("en") or fallback
    alt = " · ".join(x for x in (t.get("fr"), t.get("en")) if x)
    return main, alt


def _alt(fr: str, en: str = "", tag: str = "span") -> str:
    """The French and English words, on their own line, left-to-right (never mixed into an Arabic line)."""
    text = " · ".join(x for x in (fr, en) if x)
    return "<%s class=\"alt\" dir=\"ltr\" lang=\"fr\">%s</%s>" % (tag, esc(text), tag) if text else ""


def _page(title: str, alt: str, body: str, links: str) -> str:
    return (
        "<!doctype html>\n<html lang=\"ar\" dir=\"rtl\">\n<head>\n<meta charset=\"utf-8\">\n"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
        "<meta name=\"referrer\" content=\"no-referrer\">\n"
        "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; "
        "font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'\">\n"
        "<title>" + esc(title) + "</title>\n<style>" + SITE_CSS + "</style>\n</head>\n<body>\n<div class=\"wrap\">\n"
        "<header>\n<h1>" + esc(title) + "</h1>\n" + _alt(alt, tag="p") + "\n"
        "<nav class=\"top\">" + links + "</nav>\n</header>\n" + body +
        "<footer>\n<p>الدُّروسُ مُشارَكَةٌ بِرُخْصَةِ <bdi dir=\"ltr\">CC BY-SA 4.0</bdi>، وَلا تَحْمِلُ أَيَّ مَعْلومَةٍ "
        "عَنِ الأَطْفال.</p>\n" + _alt("Leçons sous licence CC BY-SA 4.0, sans aucune donnée d’enfant.",
                                         "Lessons under CC BY-SA 4.0, with no child data.", "p") + "\n"
        "<p>صَفْحَةٌ مُوَلَّدَة: <code dir=\"ltr\">python3 slk.py registry build</code></p>\n</footer>\n"
        "</div>\n</body>\n</html>\n")


_AR_MARKS = re.compile("[\u064b-\u0670\u0640\u06df]")
MAKE = "../app/index.html#make"   # the app's "Make one with my assistant" (a parent's way to make a lesson)


def _plain(t: str) -> str:
    return _AR_MARKS.sub("", t or "").strip()


def short_title(title: str, subject: Dict[str, str]) -> str:
    """A lesson title without the subject's name in front ("اللغة العربية — التاء…" -> "التاء…"): the card's heading
    already names the subject."""
    head, sep, rest = (title or "").partition(" — ")
    if sep and rest.strip() and any(_plain(head) == _plain(v) for v in subject.values() if v):
        return rest.strip()
    return title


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


def _btn(href: str, ar: str, alt: str, cls: str = "btn", extra: str = "") -> str:
    return ("<a class=\"" + cls + "\" href=\"" + esc(href) + "\"" + extra + "><span>" + esc(ar) + "</span>"
            "<small dir=\"ltr\" lang=\"fr\">" + esc(alt) + "</small></a>")


def _nav(cfg: Dict[str, str], here: str) -> str:
    out = [_btn("../index.html", "عَنِ المَشْروع", "Le projet · About the project")]
    if here != "gallery":
        out.append(_btn("index.html", "كُلُّ الدُّروس", "Toutes les leçons · All lessons"))
    if here != "coverage":
        out.append(_btn("coverage.html", "الدُّروسُ النّاقِصَة", "Leçons manquantes · Missing lessons"))
    out.append(_btn("../app/index.html", "فَتْحُ التَّطْبيق", "Ouvrir l’app · Open the app"))
    # a parent makes a lesson in the app with an assistant (and offers it from there); the GitHub form needs a
    # repository and an account
    offer = issue_url(cfg.get("repo"), "new")
    out.append(_btn(offer or MAKE, "اِقْتِراحُ دَرْس", "Proposer une leçon · Offer a lesson", extra=" rel=\"noopener\""))
    return "".join(out)


def _open_href(p: Dict[str, Any]) -> str:
    # index.html named: from a folder (file://) "../app/" would show a file list, not the app
    return "../app/index.html#open=" + quote(p["id"], safe="/")


def gallery_html(index: Dict[str, Any], cfg: Dict[str, str]) -> str:
    packs = select(index)
    body: List[str] = []
    if not packs:
        body.append("<section class=\"empty-page\"><p>لا تُوجَدُ دُروسٌ مُشْتَرَكَةٌ بَعْد.</p>" +
                    _alt("Aucune leçon pour l’instant.", "No lessons yet.", "p") + "</section>\n")
    group = None
    for p in packs:
        g = (p["curriculum"], p["grade"], p["subject"])
        subj = _subject_title(index, p)
        st_main, st_alt = _three(subj, p["subject"])
        gt_main, gt_alt = _three(_grade_title(index, p), p["grade"])
        if g != group:
            if group is not None:
                body.append("</div>\n</section>\n")
            group = g
            # the class is named with the subject: a parent picks lessons for a child's class (F14)
            body.append("<section>\n<h2>" + esc(st_main) + " — " + esc(gt_main) +
                        _alt(" — ".join(x for x in (st_alt, gt_alt) if x)) + "</h2>\n<div class=\"grid\">\n")
        meta = ("الوَحْدَة: " + esc(p["unit_title"]) + " · " if p["unit_title"] else "") + esc(gt_main)
        reviewed = ("<span class=\"badge\">راجَعَهُ مُعَلِّم</span>" if p["reviewed_by_teacher"] else
                    "<span class=\"badge no\">لَمْ يُراجِعْهُ مُعَلِّمٌ بَعْد</span>")
        body.append(
            "<article class=\"card\" id=\"" + esc(p["id"]) + "\" data-id=\"" + esc(p["id"]) + "\">\n"
            "<h3 dir=\"auto\" lang=\"" + esc(p["lang"] or "ar") + "\">" + esc(short_title(p["title"], subj)) + "</h3>\n"
            "<p class=\"meta\">" + meta + "</p>\n"
            "<p class=\"meta\">عَدَدُ الأَسْئِلَة: <bdi>" + esc(p["items"]) + "</bdi></p>\n<p>" + reviewed + "</p>\n"
            "<div class=\"row\">" +
            _btn(_open_href(p), "اِفْتَحوهُ في التَّطْبيق", "Ouvrir dans l’app · Open in the app", "btn primary") +
            _btn("../packs/" + p["path"], "تَحْميلُ المِلَفّ", "Télécharger · Download",
                 extra=" download=\"" + esc(p["id"].replace("/", "-") + ".lesson.json") + "\" type=\"application/json\"") +
            "</div>\n</article>\n")
    if group is not None:
        body.append("</div>\n</section>\n")
    return _page("دُروسٌ تُشارِكُها العائِلات", "Leçons partagées par des familles · Lessons shared by families",
                 "".join(body), _nav(cfg, "gallery"))


def coverage_html(index: Dict[str, Any], cfg: Dict[str, str]) -> str:
    by_unit: Dict[Tuple[str, str, str, str], Dict[str, Any]] = {}
    for p in index["packs"]:
        by_unit[(p["curriculum"], p["grade"], p["subject"], p["unit"])] = p
    contrib = _contrib(cfg)
    body: List[str] = []
    todo: List[Tuple[str, str]] = []  # (lesson id to make, unit title): for contributors, at the bottom
    total = filled = 0
    for c in index["curricula"]:
        for g in c["grades"]:
            gt_main, gt_alt = _three(g["title"], g["id"])
            ct_main, ct_alt = _three(c["title"], c["id"])
            body.append("<section>\n<h2>" + esc(ct_main) + " — " + esc(gt_main) + _alt(gt_alt) + "</h2>\n"
                        "<div class=\"board\">\n")
            for s in g["subjects"]:
                st_main, st_alt = _three(s["title"], s["id"])
                body.append("<div class=\"col\" data-subject=\"" + esc(s["id"]) + "\">\n<h3>" + esc(st_main) +
                            _alt(st_alt) + "</h3>\n")
                known = set()
                cells = []
                for u in s["units"]:
                    known.add(u["id"])
                    total += 1
                    p = by_unit.get((c["id"], g["id"], s["id"], u["id"]))
                    uid = "/".join([c["country"] or "", g["id"], s["id"], u["id"]])
                    if p:
                        filled += 1
                        cells.append("<li class=\"cell full\" data-unit=\"" + esc(u["id"]) + "\"><a href=\"index.html#" +
                                     esc(p["id"]) + "\" dir=\"auto\">" + esc(u["title"]) + "</a><span class=\"grp\" "
                                     "dir=\"auto\">" + esc(p["title"]) + "</span><span class=\"grp\">الأَسْئِلَة: <bdi>" +
                                     esc(p["items"]) + "</bdi></span><a href=\"" + esc(_open_href(p)) + "\">اِفْتَحوهُ في "
                                     "التَّطْبيق</a></li>")
                    else:
                        todo.append((uid, u["title"]))
                        cells.append("<li class=\"cell gap\" data-unit=\"" + esc(u["id"]) + "\" title=\"" + esc(uid) +
                                     "\"><span class=\"u\">" + esc(u["title"]) + "</span><span class=\"todo\"><a href=\"" +
                                     MAKE + "\">لا دَرْسَ بَعْد — اِصْنَعوهُ مَعَ مُساعِدِكُم</a></span>" +
                                     _alt("pas encore de leçon — à faire", "no lesson yet — make one") + "</li>")
                for key in sorted(k for k in by_unit if k[:3] == (c["id"], g["id"], s["id"]) and k[3] not in known):
                    p = by_unit[key]
                    cells.append("<li class=\"cell full other\" data-unit=\"" + esc(p["unit"]) + "\"><a href=\"index.html#" +
                                 esc(p["id"]) + "\" dir=\"auto\">" + esc(p["title"]) + "</a><span class=\"grp\">"
                                 "دَرْسٌ لا يُطابِقُ وَحْدَةً مِنْ وَحَداتِ القائِمَة</span><span class=\"grp\" dir=\"ltr\">" +
                                 esc(p["id"]) + "</span></li>")
                if cells:
                    body.append("<ol>" + "".join(cells) + "</ol>\n")
                else:
                    body.append("<p class=\"note\">لَمْ تُكْتَبْ وَحَداتُ هذِهِ المادَّةِ بَعْد — <a href=\"" +
                                esc(contrib) + "\">أَضيفوها مِنَ الكِتاب</a>.</p>" +
                                _alt("Unités pas encore listées.", "Units not listed yet.", "p") + "\n")
                body.append("</div>\n")
            body.append("</div>\n</section>\n")
    head = ("<p class=\"count\">وَحَداتٌ لَها دَرْس: <bdi>" + esc(filled) + "</bdi> مِنْ <bdi>" + esc(total) + "</bdi></p>" +
            _alt("Unités couvertes : %d / %d" % (filled, total), "units covered: %d of %d" % (filled, total), "p") + "\n")
    # the lesson ids to make, for contributors (CONTRIBUTING.md "Add a lesson"): out of the parents' cells (F9)
    if todo:
        body.append("<section class=\"helpers\">\n<h2>لِلْمُساهِمين" + _alt("Pour les contributeurs", "For contributors") +
                    "</h2>\n<p class=\"note\"><a href=\"" + esc(contrib) + "\">CONTRIBUTING.md — Add a lesson</a></p>\n<ul>" +
                    "".join("<li><code>" + esc(i) + "</code> <span dir=\"auto\">" + esc(t) + "</span></li>" for i, t in todo) +
                    "</ul>\n</section>\n")
    return _page("الدُّروسُ المَوْجودَةُ وَالنّاقِصَة", "Leçons faites et à faire · Lessons made and missing",
                 head + "".join(body), _nav(cfg, "coverage"))
