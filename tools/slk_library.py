"""The library: a folder of all the child's materials (book PDFs, activity books, exam photos, the teacher's list)
digested into KIT/library/ (git-ignored, private), and the plan the assistant writes from it. Python 3.9 stdlib only.

    digest(folder, kit, force=False, say=print) -> result      slk.py digest <folder>
    look(spec, kit) -> {"ok", "files", "note"}                  slk.py digest --look <source>:<pages>
    read_manifest(kit) / read_plan(kit)
    check_plan(plan, manifest, kit) -> {"ok", "problems", "warnings", "subjects", "lessons", "on_exam"}
    lessons_in_order(plan) -> [lesson]                          the plan's lessons in working order
    lesson_status(kit, subject, unit) -> "ready" | "making" | "todo"
    plan_weights(subject, kit) -> {component: weight} | None    exam formats -> the diagnostic test's weights
    copy_pages(specs, unit, kit) -> {"copied", "skipped", "problems"}   make --pages

The parent's files are never copied by digest: library.json names them (the folder + a path inside it); contact
sheets (numbered page thumbnails) are the only pictures written, and page pictures are made only when asked
(--look, make --pages). Contract: docs/ARCHITECTURE.md section 8.14.
"""
from __future__ import annotations

import hashlib
import html as H
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
from typing import Any, Callable, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_pdf as P  # noqa: E402

LIB = "library"
SHEET_VERSION = 2
PHOTO_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif"}
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
MAX_FILES = 2000   # PDFs and photos in one folder: more is not a child's revision (a home or Downloads folder)
MAX_PDFS = 80
MAX_BYTES = 4 << 30
BROAD = ("", "Desktop", "Downloads", "Documents", "Pictures", "Library", "Movies", "Music", "Public", "OneDrive",
         "iCloud Drive", "Bureau", "Téléchargements", "Images")  # a home folder itself or its big ones: never digested
NEAR = 16      # difference-hash bits (of 256) under which two photos are the same photo (re-sent, re-compressed)
SIMILAR = 28   # under this: listed as "similar" (kept: often the same exam in another year)

# ------------------------------------------------------------------ names

SUBJECTS: Dict[str, Dict[str, str]] = {
    "arabic": {"ar": "اللغة العربية", "fr": "Arabe", "en": "Arabic"},
    "math": {"ar": "الرياضيات", "fr": "Mathématiques", "en": "Mathematics"},
    "science": {"ar": "التربية العلمية", "fr": "Sciences", "en": "Science"},
    "islamic": {"ar": "التربية الإسلامية", "fr": "Éducation islamique", "en": "Islamic education"},
    "history": {"ar": "التاريخ", "fr": "Histoire", "en": "History"},
    "geography": {"ar": "الجغرافيا", "fr": "Géographie", "en": "Geography"},
    "civics": {"ar": "التربية المدنية", "fr": "Éducation civique", "en": "Civics"},
    "french": {"ar": "اللغة الفرنسية", "fr": "Français", "en": "French"},
    "english": {"ar": "اللغة الإنجليزية", "fr": "Anglais", "en": "English"},
    "tamazight": {"ar": "الأمازيغية", "fr": "Tamazight", "en": "Tamazight"},
    "physics": {"ar": "الفيزياء", "fr": "Physique", "en": "Physics"},
    "art": {"ar": "التربية الفنية", "fr": "Arts", "en": "Art"},
    "music": {"ar": "التربية الموسيقية", "fr": "Musique", "en": "Music"},
}

# (subject, words): Arabic words are matched inside the normalised text; Latin ones as whole words
SUBJECT_WORDS: List[Tuple[str, List[str]]] = [
    ("islamic", ["تربيه اسلاميه", "التربيه الاسلاميه", "اسلاميه", "islamique", "islamic", "islam", "tarbia islamia"]),
    ("civics", ["تربيه مدنيه", "التربيه المدنيه", "مدنيه", "civique", "civics", "civic", "citizenship"]),
    ("science", ["تربيه علميه", "التربيه العلميه", "علميه", "العلوم", "علوم", "sciences", "science", "svt",
                 "scientifique", "eveil"]),
    ("art", ["تربيه فنيه", "تشكيليه", "arts plastiques", "art", "dessin"]),
    ("music", ["تربيه موسيقيه", "موسيقيه", "musique", "music"]),
    ("history", ["تاريخ", "التاريخ", "histoire", "history", "hist"]),
    ("geography", ["جغرافيا", "جغرافيه", "الجغرافيا", "geographie", "geography", "geo"]),
    ("math", ["رياضيات", "الرياضيات", "mathematiques", "mathematique", "maths", "math", "mathematics"]),
    ("physics", ["فيزياء", "physique", "physics"]),
    ("french", ["فرنسيه", "الفرنسيه", "francais", "french"]),
    ("english", ["انجليزيه", "انكليزيه", "الانجليزيه", "anglais", "english"]),
    ("tamazight", ["امازيغيه", "الامازيغيه", "tamazight", "amazigh"]),
    ("arabic", ["لغه عربيه", "اللغه العربيه", "العربيه", "عربيه", "arabe", "arabic", "arab"]),
]

KIND_WORDS: List[Tuple[str, List[str]]] = [
    ("activity_book", ["كراس النشاطات", "كراس الانشطه", "كراس", "دفتر الانشطه", "دفتر النشاطات", "cahier",
                       "activites", "activity", "activities", "workbook"]),
    ("teacher_list", ["قائمه", "الدروس المقرره", "دروس الاختبار", "دروس المراجعه", "برنامج الاختبار", "liste",
                      "programme", "list", "syllabus", "teacher", "enseignant", "maitresse"]),
    ("exams", ["اختبارات", "اختبار", "امتحانات", "امتحان", "فروض", "فرض", "تقويم", "exams", "exam", "examen",
               "examens", "tests", "test", "devoirs", "devoir", "controles", "controle", "compositions", "composition",
               "evaluations", "evaluation", "interrogations", "interrogation", "quizzes", "quiz", "worksheets",
               "worksheet", "assessments", "assessment"]),
    ("book", ["كتاب", "كتابي", "الكتاب", "livre", "manuel", "book", "textbook"]),
]

KIND_WORD = {"book": "book", "activity_book": "activity", "exams": "exams", "teacher_list": "list", "photos": "photos"}


def norm(s: str) -> str:
    """Lower case, no accents, no Arabic vowel marks or tatweel, alef/ta marbuta/ya forms unified."""
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c) and c != "ـ")
    s = s.lower()
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ٱ", "ا"), ("ة", "ه"), ("ى", "ي")):
        s = s.replace(a, b)
    return re.sub(r"[_\-.()\[\]]+", " ", s)


def _has(text: str, word: str) -> bool:
    if re.search(r"[a-z]", word):
        return re.search(r"(?<![a-z])" + re.escape(word) + r"(?![a-z])", text) is not None
    return word in text


def subject_of(text: str) -> Optional[str]:
    t = norm(text)
    for sid, words in SUBJECT_WORDS:
        # the words go through the same norm() as the text (ئ -> ي, accents off…), so a word list never misses
        if any(_has(t, norm(w)) for w in words):
            return sid
    return None


def kind_of(text: str) -> Optional[str]:
    t = norm(text)
    for kid, words in KIND_WORDS:
        if any(_has(t, norm(w)) for w in words):
            return kid
    return None


def _natural(s: str) -> List[Any]:
    return [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", s.lower())]


COPY_RE = re.compile(r"(\s*\(\d+\)|\s*-\s*(copie|copy|نسخة)(\s*\d+)?|\s+copy(\s*\d+)?)$", re.I)


def _canon_key(rel: str) -> Tuple[int, int, List[Any]]:
    stem = os.path.splitext(os.path.basename(rel))[0]
    return (1 if COPY_RE.search(stem) else 0, len(rel), _natural(rel))


# ------------------------------------------------------------------ paths and files

def lib_dir(kit: str = ROOT) -> str:
    return os.path.join(kit, LIB)


def _json(path: str) -> Any:
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError, UnicodeDecodeError):
        return None


def _write_json(path: str, v: Any) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(v, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    os.replace(tmp, path)


def read_manifest(kit: str = ROOT) -> Optional[Dict[str, Any]]:
    v = _json(os.path.join(lib_dir(kit), "library.json"))
    return v if isinstance(v, dict) and isinstance(v.get("sources"), list) else None


def read_plan(kit: str = ROOT) -> Any:
    path = os.path.join(lib_dir(kit), "plan.json")
    if not os.path.isfile(path):
        return None
    try:
        import slk_lesson as L  # the forgiving reader of `slk.py check` (a BOM, a fenced block, trailing commas)
        with open(path, encoding="utf-8") as fh:
            r = L.parse(fh.read())
        return r.get("value") if r.get("ok") else {"__error__": "plan.json is not readable JSON"}
    except (OSError, UnicodeDecodeError, ImportError):
        return _json(path)


def _sha1(path: str) -> str:
    h = hashlib.sha1()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _picture_size(path: str) -> Optional[Tuple[int, int]]:
    try:
        import slk_media as M
        return M.size(path)
    except Exception:
        return None


# ------------------------------------------------------------------ digest

def _too_broad(folder: str) -> Optional[str]:
    """Why this folder is not one child's materials (the home folder, a disk, Downloads…), or None."""
    real = os.path.realpath(folder)
    home = os.path.realpath(os.path.expanduser("~"))
    if os.path.dirname(real) == real:
        return "%s is a whole disk" % folder
    if real == home or os.path.dirname(real) == os.path.dirname(home) or (
            os.path.dirname(real) == home and os.path.basename(real) in BROAD):
        return "%s is a big folder of the computer, not the child's materials" % folder
    return None


def _walk(folder: str, kit: str = ROOT) -> Tuple[List[str], List[Dict[str, str]], Optional[str]]:
    """(files, skipped, too_much): the PDFs and photos under folder, never inside the kit (its own library and
    sheets) nor hidden folders; too_much = why the walk stopped (more than a revision: MAX_FILES, MAX_PDFS, MAX_BYTES)."""
    files, skipped = [], []
    kit_real = os.path.realpath(kit)
    pdfs, size = 0, 0
    for dp, dns, fns in os.walk(folder):
        dns[:] = sorted(d for d in dns if not d.startswith(".") and d not in ("__MACOSX", "node_modules", "__pycache__")
                        and os.path.realpath(os.path.join(dp, d)) != kit_real)
        for fn in sorted(fns, key=_natural):
            if fn.startswith(".") or fn in ("Thumbs.db", "desktop.ini"):
                continue
            rel = os.path.relpath(os.path.join(dp, fn), folder).replace(os.sep, "/")
            ext = os.path.splitext(fn)[1].lower()
            if ext == ".pdf" or ext in PHOTO_EXT:
                files.append(rel)
                pdfs += ext == ".pdf"
                try:
                    size += os.path.getsize(os.path.join(dp, fn))
                except OSError:
                    pass
                if len(files) > MAX_FILES or pdfs > MAX_PDFS or size > MAX_BYTES:
                    return files, skipped, ("more than %s in %s: this is not one child's revision" % (
                        "%d PDFs" % MAX_PDFS if pdfs > MAX_PDFS else "%d GB" % (MAX_BYTES >> 30) if size > MAX_BYTES
                        else "%d PDFs and photos" % MAX_FILES, folder))
            elif len(skipped) < 200:
                skipped.append({"path": rel, "why": "not a PDF or a photo (%s): convert it to PDF or photograph it"
                                % (ext or "no extension")})
    return files, skipped, None


def _classify(rel: str) -> Tuple[Optional[str], str]:
    parts = rel.split("/")
    subject = None
    for p in parts:  # the top-most folder that names a subject wins, then the file name
        subject = subject_of(os.path.splitext(p)[0])
        if subject:
            break
    is_pdf = rel.lower().endswith(".pdf")
    kind = None
    name_kind = kind_of(os.path.splitext(parts[-1])[0])
    for p in reversed(parts[:-1]):  # the nearest folder that names a kind
        kind = kind_of(p)
        if kind:
            break
    if is_pdf:
        # a PDF is a book unless its own name or folder says activity book / exam / list
        k = name_kind if name_kind and name_kind != "book" else kind if kind and kind != "book" else "book"
        return subject, k
    k = name_kind if name_kind in ("teacher_list", "exams") else kind or name_kind or "photos"
    return subject, k


def _id_base(subject: Optional[str], kind: str) -> str:
    return ("%s-%s" % (subject, KIND_WORD[kind])) if subject else KIND_WORD[kind]


def _source_id(subject: Optional[str], kind: str, used: set) -> str:
    """The first free id <subject>-<kind word>[-2, -3…] (ids kept from the previous digest are already in used)."""
    base, n = _id_base(subject, kind), 1
    while True:
        cand = base if n == 1 else "%s-%d" % (base, n)
        if cand not in used:
            used.add(cand)
            return cand
        n += 1


def _sticky_ids(order: List[Tuple[Any, ...]], groups: Dict[Tuple[Any, ...], Dict[str, Any]],
                facts: Dict[str, Dict[str, Any]], old_sources: List[Dict[str, Any]]) -> Dict[Tuple[Any, ...], str]:
    """Ids kept from the previous library.json, so plan.json never points at another book when a file is added:
    a PDF keeps its id by path (or by content when it was renamed or moved), the photos of a folder by folder,
    subject and kind; only while the id still fits its subject and kind."""
    by_path, by_sha, by_dir = {}, {}, {}
    for s in old_sources:
        if not isinstance(s, dict) or not isinstance(s.get("id"), str):
            continue
        if s.get("type") == "pdf":
            by_path.setdefault(s.get("path"), s["id"])
            by_sha.setdefault(s.get("sha1"), s["id"])
        else:
            by_dir.setdefault((s.get("subject"), s.get("kind"), s.get("path")), s["id"])
    out: Dict[Tuple[Any, ...], str] = {}
    claimed: set = set()
    for key in order:
        g = groups[key]
        base = _id_base(g["subject"], g["kind"])
        if key[0] == "pdf":
            cands = [by_path.get(key[1]), by_sha.get(facts[key[1]]["sha1"])]
        else:
            cands = [by_dir.get((g["subject"], g["kind"], key[3]))]
        for c in cands:
            if c and c not in claimed and (c == base or re.match(re.escape(base) + r"-\d+$", c)):
                out[key] = c
                claimed.add(c)
                break
    return out


def _sheet_backends() -> List[str]:
    """The contact-sheet makers this computer has, best first (a sheet one of them fails is tried with the next)."""
    return [n for n, have in (("pdfkit", P.has_pdfkit), ("fitz", P.has_fitz), ("chromium", P.chromium)) if have()]


def _sheet_backend() -> str:
    b = _sheet_backends()
    return b[0] if b else "none"


def _compose_all(jobs: List[Dict[str, Any]], tmp: str) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Contact sheets with the best backend; the sheets it could not make are tried again with the next one (e.g.
    PDFKit refused by an assistant's sandbox -> PyMuPDF -> Chromium). -> (one result per job, the backends used)"""
    results: List[Dict[str, Any]] = [{"ok": False, "note": "no picture tool"} for _ in jobs]
    used: List[str] = []
    for be in _sheet_backends():
        left = [i for i, r in enumerate(results) if not r.get("ok")]
        if not left:
            break
        try:
            again = _compose([jobs[i] for i in left], be, tmp)
        except Exception as exc:  # a backend's own crash never stops the next one
            again = [{"ok": False, "note": "%s: %s" % (be, str(exc)[:160])} for _ in left]
        made = False
        for i, r in zip(left, again):
            if r.get("ok") and os.path.isfile(jobs[i]["out"]):
                results[i], made = r, True
            else:
                first = results[i].get("note") if used else None
                note = "%s: %s" % (be, r.get("note") or "not written")
                results[i] = {"ok": False, "note": ("%s; %s" % (first, note)) if first else note}
        if made:
            used.append(be)
        elif not used:
            used.append(be + " (failed)")
    return results, [u for u in used if not u.endswith("(failed)")] or used


def _hashes(paths: List[str]) -> Dict[str, str]:
    """Difference hashes of photos (macOS helper or PyMuPDF); {} when this computer has neither."""
    out: Dict[str, str] = {}
    if not paths:
        return out
    if P.has_pdfkit():
        for p, r in zip(paths, P.jxa([{"op": "hash", "image": p} for p in paths])):
            if r.get("ok") and r.get("hash"):
                out[p] = r["hash"]
        return out
    if P.has_fitz():
        for p in paths:
            try:
                out[p] = _fitz_hash(p)
            except Exception:
                continue
    return out


def _fitz_hash(path: str) -> str:
    """The 17 x 16 difference hash with PyMuPDF, each cell the MEAN of its pixels (as PDFKit's smooth downscale
    does): a single sampled pixel per cell sees JPEG noise and misses most re-compressed copies."""
    import fitz  # type: ignore
    pix = fitz.Pixmap(path)
    if pix.alpha:
        pix = fitz.Pixmap(pix, 0)
    if pix.n != 1:
        pix = fitz.Pixmap(fitz.csGRAY, pix)
    w, h, st, sm = pix.width, pix.height, pix.stride, pix.samples
    lum = []
    for y in range(16):
        y0, y1 = y * h // 16, max(y * h // 16 + 1, (y + 1) * h // 16)
        for x in range(17):
            x0, x1 = x * w // 17, max(x * w // 17 + 1, (x + 1) * w // 17)
            tot = 0
            for yy in range(y0, y1):
                row = yy * st
                tot += sum(sm[row + x0:row + x1])
            lum.append(tot / float((y1 - y0) * (x1 - x0)))
    bits = "".join("1" if lum[y * 17 + x] > lum[y * 17 + x + 1] else "0" for y in range(16) for x in range(16))
    return "%064x" % int(bits, 2)


def _dist(a: str, b: str) -> int:
    return bin(int(a, 16) ^ int(b, 16)).count("1")


def _compose(jobs: List[Dict[str, Any]], backend: str, tmp: str) -> List[Dict[str, Any]]:
    """Contact sheets with the chosen backend. Cells: {"label", "pdf", "page"} or {"label", "image"}."""
    if backend == "pdfkit":
        return P.jxa(jobs)
    out = []
    for j in jobs:
        try:
            out.append(_compose_fitz(j) if backend == "fitz" else _compose_chromium(j, tmp))
        except Exception as exc:  # one sheet's failure never stops the others
            out.append({"ok": False, "note": str(exc)[:200]})
    return out


def _compose_fitz(j: Dict[str, Any]) -> Dict[str, Any]:
    import fitz  # type: ignore
    cols, cw, ch = j["cols"], j["cell_w"], j["cell_h"]
    rows = max(1, -(-len(j["cells"]) // cols))
    top = 56
    W, Hh = cols * cw, top + rows * ch
    doc = fitz.open()
    page = doc.new_page(width=W, height=Hh)
    page.insert_text((16, 38), j.get("title", ""), fontsize=24, color=(0.1, 0.1, 0.1))
    docs: Dict[str, Any] = {}
    for i, c in enumerate(j["cells"]):
        x, y = (i % cols) * cw, top + (i // cols) * ch
        r = fitz.Rect(x + 8, y + 8, x + cw - 8, y + ch - 8)
        page.draw_rect(fitz.Rect(x, y, x + cw, y + ch), color=(0.85, 0.85, 0.85), width=1)
        try:
            if c.get("pdf"):
                d = docs.get(c["pdf"]) or docs.setdefault(c["pdf"], fitz.open(c["pdf"]))
                sp = d[c["page"]]
                z = min(r.width / sp.rect.width, r.height / sp.rect.height) * 1.5
                page.insert_image(r, pixmap=sp.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False), keep_proportion=True)
            else:
                page.insert_image(r, filename=c["image"], keep_proportion=True)
        except Exception:
            page.insert_text((x + cw / 2 - 10, y + ch / 2), "?", fontsize=40, color=(0.6, 0.6, 0.6))
        lab = str(c["label"])
        bw = max(54, 20 * len(lab) + 22)
        page.draw_rect(fitz.Rect(x + 6, y + 6, x + 6 + bw, y + 50), color=None, fill=(0.08, 0.08, 0.08))
        page.insert_text((x + 6 + (bw - 19 * len(lab)) / 2, y + 40), lab, fontsize=32, color=(1, 1, 1),
                         fontname="hebo")
    pix = page.get_pixmap(alpha=False)
    pix.save(j["out"])
    for d in docs.values():
        d.close()
    doc.close()
    return {"ok": os.path.isfile(j["out"]), "w": W, "h": Hh}


def _compose_chromium(j: Dict[str, Any], tmp: str) -> Dict[str, Any]:
    import slk_chromium as C
    from urllib.request import pathname2url
    cols, cw, ch = j["cols"], j["cell_w"], j["cell_h"]
    rows = max(1, -(-len(j["cells"]) // cols))
    W, Hh = cols * cw, 56 + rows * ch
    cells = []
    lays: Dict[str, Dict[int, Dict[str, Any]]] = {}
    for c in j["cells"]:  # the pages of each PDF read at once (slk_pdf keeps the parsed document between sheets)
        if c.get("pdf") and c["pdf"] not in lays:
            lays[c["pdf"]] = P.layouts(c["pdf"], [x["page"] + 1 for x in j["cells"] if x.get("pdf") == c["pdf"]])
    nfile = 0
    for c in j["cells"]:
        inner = '<span class="no">?</span>'
        if c.get("pdf"):
            lay = lays[c["pdf"]].get(c["page"] + 1)
            if lay:  # a page of JPEG pictures (a scan, strips, turned): put together here; a drawn page stays "?"
                srcs = []
                for im in lay["images"]:
                    f = os.path.join(tmp, "c%d.jpg" % nfile)
                    nfile += 1
                    with open(f, "wb") as fh:
                        fh.write(im["data"])
                    srcs.append("file://" + pathname2url(f))
                dw, dh = (lay["h"], lay["w"]) if lay["rotate"] in (90, 270) else (lay["w"], lay["h"])
                inner = P.page_html(lay, srcs, min((cw - 16) / dw, (ch - 16) / dh))[0]
            elif P.has_pdftoppm():  # poppler is here: it draws any page
                f = os.path.join(tmp, "c%d.jpg" % nfile)
                nfile += 1
                try:
                    if P._pdftoppm_render(c["pdf"], c["page"] + 1, f, max(cw, ch)):
                        inner = '<img src="%s">' % H.escape("file://" + pathname2url(f))
                except Exception:
                    pass
        elif c.get("image"):
            inner = '<img src="%s">' % H.escape("file://" + pathname2url(os.path.abspath(c["image"])))
        cells.append('<div class="c">%s<b>%s</b></div>' % (inner, H.escape(str(c["label"]))))
    page = os.path.join(tmp, "sheet.html")
    with open(page, "w", encoding="utf-8") as fh:
        fh.write("<!doctype html><meta charset=utf-8><style>body{margin:0;background:#fff;font:700 26px system-ui,"
                 "sans-serif;width:%dpx}h1{margin:0;height:56px;line-height:56px;padding:0 16px;font-size:26px}"
                 ".g{display:grid;grid-template-columns:repeat(%d,%dpx)}.c{position:relative;width:%dpx;height:%dpx;"
                 "box-sizing:border-box;border:1px solid #d9d9d9;display:flex;align-items:center;justify-content:center}"
                 ".c>img{max-width:%dpx;max-height:%dpx}.c b{position:absolute;left:6px;top:6px;background:#141414;"
                 "color:#fff;font-size:34px;padding:2px 12px;border-radius:9px;min-width:30px;text-align:center}"
                 ".no{font-size:60px;color:#aaa}</style><h1>%s</h1><div class=g>%s</div>"
                 % (W, cols, cw, cw, ch, cw - 16, ch - 16, H.escape(j.get("title", "")), "".join(cells)))
    out = os.path.splitext(j["out"])[0] + ".jpg"  # JPEG: half the size of a PNG sheet
    r = C.shot(page, out, W, Hh)
    for n in os.listdir(tmp):
        if n.startswith("c") and n.endswith(".jpg"):
            os.remove(os.path.join(tmp, n))
    return {"ok": r["ok"], "w": W, "h": Hh, "note": r["note"], "out": out}


def digest(folder: str, kit: str = ROOT, force: bool = False, say: Callable[[str], None] = print) -> Dict[str, Any]:
    """Walk the folder, write KIT/library/library.json and the contact sheets. -> {"ok", "manifest", "lines",
    "problems": [{"note", "fix"}]}"""
    t0 = time.time()
    res: Dict[str, Any] = {"ok": False, "manifest": None, "problems": []}
    folder = os.path.abspath(os.path.expanduser(folder))
    if not os.path.isdir(folder):
        res["problems"].append({"note": "%s is not a folder" % folder,
                                "fix": "give the folder's full path (the one that holds the books and exams)"})
        return res
    broad = _too_broad(folder)
    if broad:
        res["problems"].append({"note": broad, "fix": "make ONE folder with only the child's books (PDF) and exam "
                                "photos (e.g. %s) and digest that one" % os.path.join(os.path.expanduser("~"), "Downloads",
                                                                                     "revision")})
        return res
    files, skipped, too_much = _walk(folder, kit)
    if too_much:
        res["problems"].append({"note": too_much, "fix": "make ONE folder with only the child's books (PDF) and exam "
                                "photos, and digest that one"})
        return res
    lib = lib_dir(kit)
    os.makedirs(os.path.join(lib, "sheets"), exist_ok=True)
    old = read_manifest(kit) or {}
    other = bool(old) and os.path.abspath(old.get("folder") or "") != folder
    prev_files: Dict[str, Dict[str, Any]] = {}
    for s in old.get("sources") or []:
        for f in s.get("files") or ([{"path": s.get("path"), "size": s.get("size"), "mtime": s.get("mtime"),
                                      "sha1": s.get("sha1")}] if s.get("type") == "pdf" else []):
            if f.get("path"):
                prev_files[f["path"]] = f

    facts: Dict[str, Dict[str, Any]] = {}
    for rel in files:
        ab = os.path.join(folder, rel)
        try:
            stt = os.stat(ab)
        except OSError:
            continue
        pv = prev_files.get(rel)
        if pv and not force and not other and pv.get("size") == stt.st_size and \
                pv.get("mtime") == round(stt.st_mtime, 3) and pv.get("sha1"):
            sha = pv["sha1"]
        else:
            sha = _sha1(ab)
        facts[rel] = {"path": rel, "size": stt.st_size, "mtime": round(stt.st_mtime, 3), "sha1": sha}

    if other:
        # the same books in another place (the folder was moved or renamed): the library and the plan stay;
        # another child's or another term's folder: a new library, and the plan written for the old one is set aside
        books = {s.get("sha1") for s in old.get("sources") or [] if s.get("type") == "pdf" and s.get("sha1")}
        if books and 2 * len(books & {f["sha1"] for f in facts.values()}) >= len(books):
            say("note: the folder moved (%s -> %s): the library and its plan are kept" % (old.get("folder"), folder))
        else:
            say("note: the library was made from another folder (%s); it is replaced by %s" % (old.get("folder"), folder))
            old, force = {}, True
            plan_p = os.path.join(lib, "plan.json")
            if os.path.isfile(plan_p):
                os.replace(plan_p, os.path.join(lib, "plan.old.json"))
                try:
                    os.remove(os.path.join(lib, "index.html"))
                except OSError:
                    pass
                res["plan_set_aside"] = os.path.join(lib, "plan.old.json")
                say("note: plan.json was written for the other folder: it is now %s; write a new plan for this one "
                    "(python3 %s card plan)" % (res["plan_set_aside"], os.path.join(kit, "slk.py")))
    prev_src = {s.get("id"): s for s in old.get("sources") or []}
    prev_by_sha = {s.get("sha1"): s for s in old.get("sources") or [] if s.get("type") == "pdf"}

    # identical files: the plainest name is kept (x.jpg before "x (1).jpg"), the others are listed as duplicates
    dups: List[Dict[str, str]] = []
    by_hash: Dict[str, List[str]] = {}
    for rel in facts:
        by_hash.setdefault(facts[rel]["sha1"], []).append(rel)
    keep = set()
    for rels in by_hash.values():
        rels.sort(key=_canon_key)
        keep.add(rels[0])
        for r in rels[1:]:
            dups.append({"path": r, "same_as": rels[0], "how": "identical"})

    # group: each PDF is a source; the photos of one folder with the same subject and kind are one source
    groups: Dict[Tuple[Any, ...], Dict[str, Any]] = {}
    order: List[Tuple[Any, ...]] = []
    for rel in sorted(keep, key=_natural):
        subject, kind = _classify(rel)
        if rel.lower().endswith(".pdf"):
            key: Tuple[Any, ...] = ("pdf", rel)
        else:
            key = ("photos", subject, kind, os.path.dirname(rel))
        if key not in groups:
            groups[key] = {"subject": subject, "kind": kind, "files": []}
            order.append(key)
        groups[key]["files"].append(rel)
    # sources in a stable order: by subject, then book, activity book, exams, list, photos
    rank = {"book": 0, "activity_book": 1, "exams": 2, "teacher_list": 3, "photos": 4}
    order.sort(key=lambda k: (groups[k]["subject"] is None, groups[k]["subject"] or "", rank[groups[k]["kind"]],
                              _natural(k[1] if k[0] == "pdf" else k[3])))

    pdf_be, pdf_note = P.pdf_backend()
    sheet_be = _sheet_backend()
    sticky = _sticky_ids(order, groups, facts, old.get("sources") or [])
    taken: set = set(sticky.values())
    sources: List[Dict[str, Any]] = []
    for key in order:
        g = groups[key]
        if key[0] == "pdf":
            rel = key[1]
            f = facts[rel]
            src = {"id": None, "kind": g["kind"], "subject": g["subject"], "name": os.path.basename(rel), "path": rel,
                   "type": "pdf", "size": f["size"], "mtime": f["mtime"], "sha1": f["sha1"]}
            pv = prev_by_sha.get(f["sha1"])
            if pv and not force and pv.get("pages") and "pictured" in pv:
                src.update({"pages": pv["pages"], "scanned": pv.get("scanned", 0), "pictured": pv["pictured"]})
            else:
                inf = P.info(os.path.join(folder, rel))
                pages = inf["pages"]
                if not inf["ok"] and P.has_pdfkit():
                    r = P.jxa([{"op": "info", "pdf": os.path.join(folder, rel)}])[0]
                    pages = int(r.get("pages") or 0) if r.get("ok") else 0
                if not pages:
                    skipped.append({"path": rel, "why": "the PDF could not be read (%s)" % (inf["note"] or "no pages")})
                    continue
                src.update({"pages": pages, "scanned": sum(1 for x in inf["scanned"] if x),
                            "pictured": sum(1 for x in inf.get("pictured") or [] if x)})
            src["id"] = sticky.get(key) or _source_id(g["subject"], g["kind"], taken)
        else:
            fl = []
            for n, rel in enumerate(g["files"], 1):
                f = dict(facts[rel])
                f["n"] = n
                pv = prev_files.get(rel)
                if pv and pv.get("sha1") == f["sha1"] and pv.get("w"):
                    f["w"], f["h"] = pv["w"], pv["h"]
                    if pv.get("dhash"):
                        f["dhash"] = pv["dhash"]
                else:
                    z = _picture_size(os.path.join(folder, rel))
                    if z:
                        f["w"], f["h"] = z
                fl.append(f)
            src = {"id": sticky.get(key) or _source_id(g["subject"], g["kind"], taken), "kind": g["kind"], "subject": g["subject"],
                   "path": key[3], "type": "photos",
                   "pages": len(fl), "files": fl}
            if g["subject"] is None or g["kind"] == "teacher_list":
                src["hint"] = ("the teacher's lesson list? LOOK at it: the lessons on the exam, and its handwritten "
                               "notes are exam requirements (e.g. «مكتوبة» = a writing task)")
        sources.append(src)

    # near-identical photos (the same picture sent twice, re-compressed): within one source only
    need = [os.path.join(folder, f["path"]) for s in sources if s["type"] == "photos" for f in s["files"]
            if not f.get("dhash")]
    hs = _hashes(need)
    similar: List[Dict[str, Any]] = []
    for s in sources:
        if s["type"] != "photos":
            continue
        for f in s["files"]:
            h = hs.get(os.path.join(folder, f["path"]))
            if h:
                f["dhash"] = h
        kept: List[Dict[str, Any]] = []
        for f in s["files"]:
            twin = None
            for k in kept:
                if f.get("dhash") and k.get("dhash") and len(f["dhash"]) == len(k["dhash"]):
                    d = _dist(f["dhash"], k["dhash"])
                    if d <= NEAR:
                        twin = k
                        break
                    if d <= SIMILAR:
                        similar.append({"path": f["path"], "like": k["path"], "bits": d})
            if twin:
                dups.append({"path": f["path"], "same_as": twin["path"], "how": "near"})
            else:
                kept.append(f)
        for n, f in enumerate(kept, 1):
            f["n"] = n
        s["files"], s["pages"] = kept, len(kept)

    # contact sheets (incremental: a source whose files and layout are unchanged keeps its sheets)
    tmp = tempfile.mkdtemp(prefix="slk-sheets-")
    jobs: List[Dict[str, Any]] = []
    job_src: List[Tuple[Dict[str, Any], int]] = []
    try:
        for s in sources:
            most = 20 if s["type"] == "pdf" else 12
            # pages spread evenly over the sheets (81 pages: 5 sheets of 16-17, never a last sheet of 1 page)
            per = -(-s["pages"] // max(1, -(-s["pages"] // most))) if s["pages"] else most
            cols, cw, chh = (5, 300, 400) if s["type"] == "pdf" else (4, 375, 500)
            sig = hashlib.sha1(json.dumps([SHEET_VERSION, sheet_be, per, s.get("sha1"),
                                           [(f["path"], f["sha1"]) for f in s.get("files") or []]]).encode()).hexdigest()[:16]
            s["per_sheet"] = per
            pv = prev_src.get(s["id"]) or {}
            want = -(-s["pages"] // per) if s["pages"] else 0
            if not force and pv.get("sig") == sig and pv.get("sheets") and len(pv["sheets"]) == want and all(
                    os.path.isfile(os.path.join(lib, x)) for x in pv["sheets"]):
                s["sheets"], s["sig"] = pv["sheets"], sig
                continue
            s["sheets"], s["sig"] = [], sig
            if sheet_be == "none":
                continue
            for k in range(0, s["pages"], per):
                last = min(s["pages"], k + per)
                name = "sheets/%s-%02d.jpg" % (s["id"], k // per + 1)
                if s["type"] == "pdf":
                    cells = [{"label": str(n), "pdf": os.path.join(folder, s["path"]), "page": n - 1}
                             for n in range(k + 1, last + 1)]
                else:
                    cells = [{"label": str(f["n"]), "image": os.path.join(folder, f["path"])} for f in s["files"][k:last]]
                title = "%s · %s %d-%d of %d" % (s["id"], "pages" if s["type"] == "pdf" else "photos", k + 1, last, s["pages"])
                jobs.append({"op": "sheet", "out": os.path.join(lib, name), "title": title, "cols": cols,
                             "cell_w": cw, "cell_h": chh, "cells": cells})
                job_src.append((s, len(s["sheets"])))
                s["sheets"].append(name)
        results, sheets_used = _compose_all(jobs, tmp) if jobs else ([], [])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    failed = []
    for (s, i), r in zip(job_src, results):
        if not r.get("ok"):
            failed.append("%s: %s" % (s["sheets"][i], r.get("note") or "not written"))
            s["sheets"][i] = None
    for s in sources:
        s["sheets"] = [x for x in s.get("sheets") or [] if x]
    # sheets of sources that are gone, or written by another backend
    wanted = {x for s in sources for x in s["sheets"]}
    for n in os.listdir(os.path.join(lib, "sheets")):
        if "sheets/" + n not in wanted:
            try:
                os.remove(os.path.join(lib, "sheets", n))
            except OSError:
                pass

    subjects: Dict[str, Any] = {}
    for s in sources:
        if s["subject"]:
            subjects.setdefault(s["subject"], {"name": SUBJECTS.get(s["subject"], {}).get("ar", s["subject"]),
                                               "sources": []})["sources"].append(s["id"])
    man = {"slk": 1, "kind": "library", "folder": folder,
           "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
           "backend": {"pdf": pdf_be, "sheets": sheet_be, "note": pdf_note,
                       "sheets_made_by": sheets_used},
           "subjects": subjects, "sources": sources, "duplicates": dups, "similar": similar, "skipped": skipped}
    _write_json(os.path.join(lib, "library.json"), man)
    res["manifest"] = man
    res["seconds"] = round(time.time() - t0, 1)
    slk = os.path.join(kit, "slk.py")
    if failed:
        made = sum(len(s["sheets"]) for s in sources)
        refused = any("cannot write" in f or "not permitted" in f.lower() for f in failed)
        go_on = ("go on without them: read a book's table of contents and lesson pages with python3 %s digest --look "
                 "<source>:<pages> (at most 6 pages at a time) and LOOK at the exam photos themselves (their paths "
                 "are in %s)" % (slk, os.path.join(lib, "library.json")))
        res["problems"].append({"note": "%d of %d contact sheet(s) not made (tried %s): %s" % (
            len(failed), len(failed) + made, ", ".join(_sheet_backends()) or "none", "; ".join(failed[:2])),
            "fix": ("the picture tools may not write in %s here (the assistant's sandbox?); %s; never ask the parent to "
                    "run a command" % (os.path.join(lib, "sheets"), go_on)) if refused else
                   ("run python3 %s digest \"%s\" once more (only the missing sheets are made); if they are still "
                    "missing, %s" % (slk, folder, go_on))})
    if sheets_used and sheets_used[0] != sheet_be and not sheets_used[0].endswith("(failed)"):
        res["problems"].append({"note": "%s could not make the contact sheets here; %s made them instead" % (
            sheet_be, " then ".join(sheets_used)),
            "fix": "nothing to do; a page that shows \"?\" on a sheet: read it with python3 %s digest --look "
                   "<source>:<page>" % slk})
    if sheet_be == "none":
        res["problems"].append({"note": "no contact sheets: this computer has no picture tool the kit can use "
                                "(macOS, PyMuPDF or a Chrome/Edge browser)",
                                "fix": "open the PDFs and exam photos yourself to find the lessons' pages"})
    for s in sources:
        if s["type"] != "pdf" or pdf_be not in ("jpeg", "chromium"):
            continue
        can = s.get("scanned", 0) if pdf_be == "jpeg" else s.get("pictured", s.get("scanned", 0))
        if can < s["pages"]:
            res["problems"].append({"note": "%s: %d of %d pages are not scans and cannot become pictures on this "
                                    "computer (they show \"?\" on the contact sheets)" % (s["id"], s["pages"] - can, s["pages"]),
                                    "fix": "photograph those pages (make --photos) when a lesson needs them"})
    # library.json is the result; missing sheets are listed with a way to go on (--look), not a dead end
    res["ok"] = bool(sources)
    res["sheets_missing"] = len(failed)
    if not sources:
        res["problems"].append({"note": "no book PDF or photo in %s" % folder,
                                "fix": "put the books (PDF) and the exam photos in that folder, then digest again"})
    return res


def report(res: Dict[str, Any], kit: str = ROOT) -> List[str]:
    """The lines digest prints."""
    man = res.get("manifest") or {}
    lines: List[str] = []
    lib = lib_dir(kit)
    for s in man.get("sources") or []:
        sh = s.get("sheets") or []
        where = "none"
        if len(sh) > 1:
            where = "%s to -%s%s (%d)" % (os.path.join(lib, sh[0]), sh[-1].rsplit("-", 1)[-1].split(".")[0],
                                          os.path.splitext(sh[-1])[1], len(sh))
        elif sh:
            where = os.path.join(lib, sh[0])
        lines.append("  %-20s %-13s %-9s %3d %s  sheets: %s" % (
            s["id"], s["kind"], s["subject"] or "-", s["pages"], "pages " if s["type"] == "pdf" else "photos", where))
        if s.get("hint"):
            lines.append("      %s" % s["hint"])
            lines.append("      read it: python3 %s digest --look %s:1%s" % (
                os.path.join(kit, "slk.py"), s["id"], ("-%d" % min(6, s["pages"])) if s["pages"] > 1 else ""))
            for f in (s.get("files") or [])[:3]:
                lines.append("      photo %d: %s" % (f["n"], os.path.join(man.get("folder") or "", f["path"])))
    d = man.get("duplicates") or []
    if d:
        lines.append("  %d duplicate(s) left out (%d identical, %d the same photo again)" % (
            len(d), sum(1 for x in d if x["how"] == "identical"), sum(1 for x in d if x["how"] == "near")))
    for x in man.get("skipped") or []:
        lines.append("  skipped %s: %s" % (x["path"], x["why"]))
    be = man.get("backend") or {}
    if be:
        lines.append("  pictures: %s (contact sheets: %s)" % (be.get("note"), be.get("sheets")))
    for p in res.get("problems") or []:
        lines.append("  - %s\n    fix: %s" % (p["note"], p["fix"]))
    if res.get("ok"):
        slk = os.path.join(kit, "slk.py")
        if any(s.get("sheets") for s in man.get("sources") or []):
            look = ("LOOK at the contact sheets (the big numbers are the page numbers to use), read a table of "
                    "contents with: python3 %s digest --look <source>:<pages>" % slk)
        else:  # no picture tool here: the files themselves
            look = ("there are no contact sheets on this computer: open the PDFs and photos themselves (folder %s; "
                    "page numbers = the PDF's own pages)" % (man.get("folder") or "?"))
        lines.append("NEXT: %s; LOOK at the exams and the teacher's list; then write %s (python3 %s card plan) and run: "
                     "python3 %s plan check" % (look, os.path.join(lib, "plan.json"), slk, slk))
        lines.append("DIGEST OK %d sources, %d subjects -> %s (%ss)%s" % (
            len(man["sources"]), len(man["subjects"]), os.path.join(lib, "library.json"), res.get("seconds"),
            ("; %d contact sheet(s) missing: do the fix line above" % res["sheets_missing"])
            if res.get("sheets_missing") else ""))
    else:
        lines.append("DIGEST NOT OK: %s" % ((res.get("problems") or [{"note": "?"}])[0]["note"]))
    return lines


# ------------------------------------------------------------------ pages

PAGES_RE = re.compile(r"^\s*([a-z0-9][a-z0-9-]*)\s*:\s*([0-9][0-9,\s-]*)\s*$")


def parse_pages(spec: Any) -> Tuple[Optional[str], List[int], str]:
    """'history-book:21-24' -> ('history-book', [21, 22, 23, 24], ''); a problem -> (None, [], why)."""
    if not isinstance(spec, str):
        return None, [], "a text like \"history-book:21-24\""
    m = PAGES_RE.match(spec)
    if not m:
        return None, [], "<source>:<pages>, e.g. \"history-book:21-24\" or \"arabic-book:30,32-33\""
    out: List[int] = []
    for part in m.group(2).replace(" ", "").split(","):
        if not part:
            continue
        a, _, b = part.partition("-")
        if not a.isdigit() or (b and not b.isdigit()):
            return None, [], "page numbers like 21-24 or 21,23"
        lo, hi = int(a), int(b or a)
        if lo < 1:
            return None, [], "page numbers from 1 (the big numbers on the contact sheets; there is no page 0)"
        if hi < lo or hi - lo > 60:
            return None, [], "a range from the smaller page to the larger (%s)" % part
        out += [n for n in range(lo, hi + 1) if n not in out]
    if not out:
        return None, [], "at least one page number"
    return m.group(1), out, ""


def source(man: Dict[str, Any], sid: str) -> Optional[Dict[str, Any]]:
    for s in man.get("sources") or []:
        if s.get("id") == sid:
            return s
    return None


def _source_list(man: Dict[str, Any]) -> str:
    return ", ".join("%s (%d)" % (s["id"], s["pages"]) for s in man.get("sources") or [])


def page_files(man: Dict[str, Any], specs: List[str], outs_dir: str, prefix: str = "",
               long_side: int = 1600, kit: str = ROOT) -> Dict[str, Any]:
    """Page pictures for specs into outs_dir as <source>-pNNN.jpg. -> {"files", "skipped", "problems"}"""
    out: Dict[str, Any] = {"files": [], "skipped": [], "problems": []}
    slk = os.path.join(kit, "slk.py")
    folder = man.get("folder") or ""
    plan_jobs: List[Tuple[Dict[str, Any], List[int]]] = []
    for spec in specs:
        sid, pages, why = parse_pages(spec)
        if not sid:
            out["problems"].append("  - %s: expected %s.\n    fix: --pages <source>:<pages> (sources: %s)" % (
                spec, why, _source_list(man)))
            continue
        s = source(man, sid)
        if not s:
            out["problems"].append("  - %s: no source %s in the library.\n    fix: one of %s (python3 %s digest "
                                   "<folder> first when the folder changed)" % (spec, sid, _source_list(man), slk))
            continue
        bad = [n for n in pages if n > s["pages"] or n < 1]
        if bad:
            out["problems"].append("  - %s: %s has %d %s (page %s is not there).\n    fix: use the numbers on its "
                                   "contact sheets" % (spec, sid, s["pages"], "pages" if s["type"] == "pdf" else "photos",
                                                       bad[0]))
            continue
        plan_jobs.append((s, pages))
    if out["problems"]:
        return out
    os.makedirs(outs_dir, exist_ok=True)
    for s, pages in plan_jobs:
        if s["type"] == "pdf":
            pdf = os.path.join(folder, s["path"])
            if not os.path.isfile(pdf):
                out["problems"].append("  - %s is not in %s any more.\n    fix: python3 %s digest <the folder's "
                                       "new place>" % (s["path"], folder, slk))
                continue
            names = [os.path.join(outs_dir, "%s%s-p%03d.jpg" % (prefix, s["id"], n)) for n in pages]
            todo = [(n, p) for n, p in zip(pages, names) if not os.path.isfile(p)]
            out["skipped"] += [os.path.basename(p) for n, p in zip(pages, names) if os.path.isfile(p)]
            if todo:
                r = P.render(pdf, [n for n, _ in todo], [p for _, p in todo], long_side=long_side)
                out["files"] += [os.path.basename(f) for f in r["files"] if f]
                if not r["ok"]:
                    out["problems"].append("  - %s: %s.\n    fix: photograph those pages and use --photos" % (
                        s["id"], r["note"]))
        else:
            for n in pages:
                f = s["files"][n - 1]
                src = os.path.join(folder, f["path"])
                ext = os.path.splitext(src)[1].lower()
                ext = ".jpg" if ext in (".jpeg", ".heic", ".heif") else ext
                dest = os.path.join(outs_dir, "%s%s-p%03d%s" % (prefix, s["id"], n, ext))
                if os.path.isfile(dest):
                    out["skipped"].append(os.path.basename(dest))
                    continue
                if not os.path.isfile(src):
                    out["problems"].append("  - %s is not in %s any more.\n    fix: python3 %s digest <the "
                                           "folder's new place>" % (f["path"], folder, slk))
                    continue
                big = max(f.get("w") or 0, f.get("h") or 0) > 2400
                heic = src.lower().endswith((".heic", ".heif"))
                if (big or heic) and P.has_pdfkit():
                    P.jxa([{"op": "scale", "image": src, "out": dest, "long": long_side}])
                if not os.path.isfile(dest) and heic and shutil.which("sips"):
                    subprocess.run(["sips", "-s", "format", "jpeg", src, "--out", dest], capture_output=True)
                if not os.path.isfile(dest) and not heic:  # as it is when it could not be made smaller here
                    shutil.copyfile(src, dest)
                if os.path.isfile(dest):
                    out["files"].append(os.path.basename(dest))
                else:
                    out["problems"].append("  - %s could not be copied.\n    fix: send it as JPEG" % f["path"])
    return out


def look(spec: str, kit: str = ROOT) -> Dict[str, Any]:
    """Readable pictures of a few pages in KIT/library/look/ (emptied first: one copy only)."""
    man = read_manifest(kit)
    if not man:
        return {"ok": False, "files": [], "note": "no library yet",
                "fix": "python3 %s digest <folder>" % os.path.join(kit, "slk.py")}
    sid, pages, why = parse_pages(spec)
    if sid and len(pages) > 6:
        return {"ok": False, "files": [], "note": "%d pages: at most 6 at a time" % len(pages),
                "fix": "--look %s:%d-%d" % (sid, pages[0], pages[0] + 5)}
    d = os.path.join(lib_dir(kit), "look")
    shutil.rmtree(d, ignore_errors=True)
    r = page_files(man, [spec], d, kit=kit)
    files = [os.path.join(d, f) for f in r["files"]]
    if r["problems"]:
        return {"ok": False, "files": files, "note": "\n".join(r["problems"]).strip(), "fix": ""}
    return {"ok": True, "files": files, "note": "", "fix": ""}


def copy_pages(specs: List[str], unit: str, kit: str = ROOT) -> Dict[str, Any]:
    """make --pages: the page pictures into <unit>/sources/. -> {"copied", "skipped", "problems", "note"}"""
    man = read_manifest(kit)
    if not man:
        return {"copied": [], "skipped": [], "problems": [
            "  - there is no library yet (KIT/library/library.json).\n    fix: python3 " + os.path.join(kit, "slk.py") +
            " digest <the folder with "
            "the books>, then make again"]}
    r = page_files(man, specs, os.path.join(unit, "sources"), kit=kit)
    return {"copied": r["files"], "skipped": r["skipped"], "problems": r["problems"]}


# ------------------------------------------------------------------ the plan

def _components(kit: str = ROOT) -> List[str]:
    try:
        import slk_lesson as L
        reg = L.load_registry(os.path.join(kit, "components")) or L.load_registry(os.path.join(ROOT, "components"))
        # question types only (a callout or a diagram is read, never asked)
        return sorted(k for k, v in reg.items() if not (isinstance(v, dict) and v.get("answer") == "none"))
    except Exception:
        return []


def _unit_order(plan: Dict[str, Any]) -> List[Tuple[str, str]]:
    units = []
    for s in _list(plan.get("subjects")):
        if isinstance(s, dict) and isinstance(s.get("id"), str) and isinstance(s.get("lessons"), list):
            for l in s["lessons"]:
                if isinstance(l, dict) and isinstance(l.get("unit"), str):
                    units.append((s["id"], l["unit"]))
    order = plan.get("order")
    if isinstance(order, list) and order:
        got: List[Tuple[str, str]] = []
        for o in order:
            if isinstance(o, str) and "/" in o:
                a, b = o.split("/", 1)
                if (a, b) in units and (a, b) not in got:
                    got.append((a, b))
        return got + [u for u in units if u not in got]
    return units


def _list(v: Any) -> List[Any]:
    return v if isinstance(v, list) else []


def on_exam(lesson: Dict[str, Any], subject: Dict[str, Any]) -> Optional[bool]:
    """True: on the teacher's list; False: not on the exam; None: not known (the subject is not on the teacher's
    list, "on_list": false, or "on_exam": null): still revised, after the exam's lessons."""
    if "on_exam" in lesson and lesson["on_exam"] in (True, False, None):
        return lesson["on_exam"]
    return None if subject.get("on_list") is False else True


def lessons_in_order(plan: Any) -> List[Dict[str, Any]]:
    """The plan's lessons in working order; a malformed part is left out (plan check names it), never a crash."""
    if not isinstance(plan, dict):
        return []
    by: Dict[Tuple[str, str], Dict[str, Any]] = {}
    for s in _list(plan.get("subjects")):
        if not isinstance(s, dict) or not isinstance(s.get("id"), str):
            continue
        for l in _list(s.get("lessons")):
            if isinstance(l, dict) and isinstance(l.get("unit"), str):
                pages = l.get("pages")
                pages = [pages] if isinstance(pages, str) else [p for p in _list(pages) if isinstance(p, str)]
                title = l.get("title") if isinstance(l.get("title"), str) and l["title"].strip() else l["unit"]
                by[(s["id"], l["unit"])] = {
                    "subject": s["id"], "unit": l["unit"], "title": title,
                    "pages": pages, "on_exam": on_exam(l, s),
                    "requirements": [r for r in _list(l.get("requirements")) if isinstance(r, str)],
                    "path": "subjects/%s/%s" % (s["id"], l["unit"])}
    return [by[u] for u in _unit_order(plan) if u in by]


def lesson_status(kit: str, subject: str, unit: str) -> str:
    d = os.path.join(kit, "subjects", subject, unit)
    st = _json(os.path.join(d, "state.json"))
    if isinstance(st, dict) and st.get("stage") == "pack":
        return "ready"
    if isinstance(st, dict) or os.path.isfile(os.path.join(d, "lesson.json")):
        return "making"
    return "todo"


def plan_weights(subject: str, kit: str = ROOT) -> Optional[Dict[str, float]]:
    plan = read_plan(kit)
    if not isinstance(plan, dict):
        return None
    known = set(_components(kit))
    for s in _list(plan.get("subjects")):
        if isinstance(s, dict) and s.get("id") == subject and isinstance(s.get("exam_formats"), dict):
            w = {k: float(v) for k, v in s["exam_formats"].items()
                 if isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v <= 5 and (not known or k in known)}
            return w or None
    return topic_weights(plan, subject, known)


def exam_sources(man: Optional[Dict[str, Any]], subject: str) -> List[str]:
    """The library's exam sources of a subject (photos of real exams, tests, worksheets)."""
    return [x["id"] for x in (man or {}).get("sources") or [] if isinstance(x, dict) and x.get("kind") == "exams"
            and x.get("subject") == subject and isinstance(x.get("id"), str)]


TOPIC_EG = ('{"id": "plurals", "title": "<what the exams ask, in their words>", "skills": ["<an ability the questions '
            'test, e.g. turn a singular into its plural>"], "formats": ["classify", "cloze"], "weight": 3, '
            '"seen": ["<subject>-exams:3,8"]}')


def check_exams(s: Dict[str, Any], at: str, exam_srcs: List[str], srcs: Dict[str, Any], comps: set,
                bad: Callable[[str, str, str], None], warn: Callable[..., None]) -> Dict[str, int]:
    """A subject's "exams": what its real exams assess (plan-from-exams). -> {topic id: 0} in the plan's order.
    No exam in the library and no "exams": planned from the book's content only, which is normal (no problem)."""
    ex = s.get("exams")
    topics: Dict[str, int] = {}
    if ex is None:
        if exam_srcs:
            bad(at + ".exams", "the library has this subject's exams (%s) but the plan does not say what they assess"
                % ", ".join(exam_srcs),
                "LOOK at each exam (its contact sheets, `digest --look %s:<n>`) and write \"exams\": {\"sources\": [%s], "
                "\"topics\": [%s, …]}: every topic, skill and question format the exams test; the lessons then aim at "
                "them (\"exam_topics\"). No real exam among those photos: \"exams\": {\"topics\": [], \"note\": \"<what "
                "they are>\"}" % (exam_srcs[0], ", ".join('"%s"' % x for x in exam_srcs), TOPIC_EG))
        return topics
    if not isinstance(ex, dict):
        bad(at + ".exams", "expected an object", '"exams": {"sources": [...], "topics": [%s]}' % TOPIC_EG)
        return topics
    for x in _list(ex.get("sources")) if ex.get("sources") is not None else []:
        if not isinstance(x, str) or x not in srcs:
            bad(at + ".exams.sources", "%r is not a source of the library" % (x,),
                "one of: %s" % (", ".join(exam_srcs) or ", ".join(srcs)))
    if ex.get("sources") is not None and not isinstance(ex.get("sources"), list):
        bad(at + ".exams.sources", "expected a list of source ids", '"sources": ["%s"]' % (exam_srcs[0] if exam_srcs else "history-exams"))
    tl = ex.get("topics")
    if not isinstance(tl, list):
        bad(at + ".exams.topics", "expected a list of what the exams assess", '"topics": [%s]' % TOPIC_EG)
        return topics
    if not tl and not (isinstance(ex.get("note"), str) and ex["note"].strip()):
        bad(at + ".exams.topics", "no topic: what do the exams ask?",
            "write each topic (%s), or, when none of the photos is a real exam, \"note\": \"<what they are>\"" % TOPIC_EG)
    for k, t in enumerate(tl):
        ta = "%s.exams.topics[%d]" % (at, k)
        if not isinstance(t, dict):
            bad(ta, "expected an object", TOPIC_EG)
            continue
        tid = t.get("id")
        if not isinstance(tid, str) or not NAME_RE.match(tid):
            bad(ta + ".id", "expected a short ASCII id (a-z, 0-9, -); got %r" % (tid,), 'e.g. "plurals", "t-spelling"')
            continue
        ta = "%s.exams.topics[%d] (%s)" % (at, k, tid)
        if tid in topics:
            bad(ta + ".id", "%s is there twice" % tid, "one entry per topic: merge their skills and formats")
        topics[tid] = 0
        if not isinstance(t.get("title"), str) or not t["title"].strip():
            bad(ta + ".title", "expected what the exams ask, in their words", '"title": "<the topic as the exams name it>"')
        sk = t.get("skills")
        if not (isinstance(sk, list) and sk and all(isinstance(x, str) and x.strip() for x in sk)):
            bad(ta + ".skills", "expected the abilities its questions test (a list of texts)",
                '"skills": ["<e.g. explain why the t is written open or closed>"]')
        fm = t.get("formats")
        if not (isinstance(fm, list) and fm):
            bad(ta + ".formats", "expected the question types the exams use for it", '"formats": ["classify", "cloze"]')
        else:
            for f in fm:
                if not isinstance(f, str) or (comps and f not in comps):
                    bad(ta + ".formats", "%r is not a question type of the kit" % (f,), "one of: %s" % ", ".join(sorted(comps)))
        w = t.get("weight")
        if w is not None and (isinstance(w, bool) or not isinstance(w, int) or not 1 <= w <= 3):
            bad(ta + ".weight", "expected 1 (sometimes), 2 (often) or 3 (in most exams); got %r" % (w,), '"weight": 2')
        seen = t.get("seen")
        if seen is not None:
            for p in [seen] if isinstance(seen, str) else _list(seen) if isinstance(seen, list) else [None]:
                psid, nums, why = parse_pages(p)
                if not psid:
                    bad(ta + ".seen", "%r: expected %s" % (p, why), 'the exam photos that ask it: ["%s:3,8"]' % (
                        exam_srcs[0] if exam_srcs else "history-exams"))
                elif psid not in srcs or max(nums) > srcs[psid]["pages"]:
                    bad(ta + ".seen", "%r: no such page in the library" % (p,), "one of: %s" % ", ".join(
                        "%s (%d)" % (x, srcs[x]["pages"]) for x in exam_srcs or srcs))
    return topics


def lesson_aims(plan: Any, subject: str, unit: str) -> List[Dict[str, Any]]:
    """The exam topics a lesson of the plan prepares (plan-from-exams), each {id, title, skills, formats}: what the
    lesson's skills and question types aim at. [] when the subject has no exams (planned from the book's content)."""
    for s in _list(plan.get("subjects") if isinstance(plan, dict) else None):
        if not isinstance(s, dict) or s.get("id") != subject:
            continue
        ex = s.get("exams") if isinstance(s.get("exams"), dict) else {}
        by = {t["id"]: t for t in _list(ex.get("topics")) if isinstance(t, dict) and isinstance(t.get("id"), str)}
        for l in _list(s.get("lessons")):
            if isinstance(l, dict) and l.get("unit") == unit:
                out = []
                for tid in _list(l.get("exam_topics")):
                    t = by.get(tid) if isinstance(tid, str) else None
                    if t:
                        out.append({"id": tid, "title": str(t.get("title") or tid),
                                    "skills": [x for x in _list(t.get("skills")) if isinstance(x, str)],
                                    "formats": [x for x in _list(t.get("formats")) if isinstance(x, str)]})
                return out
    return []


def aims_lines(aims: List[Dict[str, Any]]) -> List[str]:
    """`plan next` / `make`: what the lesson aims at, one line per exam topic."""
    if not aims:
        return []
    out = ["  the exams assess (aim the lesson's skills and question types at it):"]
    for a in aims:
        out.append("    - %s%s%s" % (a["title"], (": " + "; ".join(a["skills"])) if a["skills"] else "",
                                     (" [%s]" % ", ".join(a["formats"])) if a["formats"] else ""))
    return out


def topic_weights(plan: Any, subject: str, known: Optional[set] = None) -> Optional[Dict[str, float]]:
    """Question-type weights from the exam topics when the plan has no "exam_formats": each topic's formats count its
    weight (1 when not given), scaled so the most used type weighs 3."""
    for s in _list(plan.get("subjects") if isinstance(plan, dict) else None):
        if not isinstance(s, dict) or s.get("id") != subject or not isinstance(s.get("exams"), dict):
            continue
        n: Dict[str, float] = {}
        for t in _list(s["exams"].get("topics")):
            if not isinstance(t, dict):
                continue
            w = t.get("weight") if isinstance(t.get("weight"), int) and not isinstance(t.get("weight"), bool) else 1
            for f in _list(t.get("formats")):
                if isinstance(f, str) and (not known or f in known):
                    n[f] = n.get(f, 0.0) + max(1, min(3, w))
        if n:
            top = max(n.values())
            return {k: round(max(1.0, 3.0 * v / top), 1) for k, v in n.items()}
    return None


# ------------------------------------------------------------------ book page references (from-the-book)

def library_pages(unit: str, kit: str = ROOT) -> List[str]:
    """The BOOK pages (book or activity book of the library) a unit was made from: state.json "pages" written by
    `make --pages` or the plan's pages. Exam photos alone do not count (a lesson written from the exams)."""
    st = _json(os.path.join(unit, "state.json"))
    pages = [p for p in _list(st.get("pages") if isinstance(st, dict) else None) if isinstance(p, str)]
    if not pages:
        return []
    man = read_manifest(kit) or {}
    srcs = {x.get("id"): x for x in man.get("sources") or [] if isinstance(x, dict)}
    out = []
    for p in pages:
        sid = parse_pages(p)[0]
        kind = (srcs.get(sid) or {}).get("kind")
        if sid and (kind in ("book", "activity_book") or (kind is None and not sid.endswith(("-exams", "-list")))):
            out.append(p)
    return out


def page_refs(lesson: Any, unit: str, kit: str = ROOT) -> List[Dict[str, str]]:
    """A lesson made from the library's book pages: every skill its items use names the book's printed "pages" (the
    lesson was written from the book, never from general knowledge). -> [{path, note, fix}] ([] = fine, or not a
    library lesson). `slk.py check` lists them as warnings; `make` (auto mode) stops on them."""
    pages = library_pages(unit, kit)
    if not pages or not isinstance(lesson, dict):
        return []
    used = {it.get("skill") for it in _list(lesson.get("items")) if isinstance(it, dict)}
    out = []
    for i, s in enumerate(_list(lesson.get("skills"))):
        if not isinstance(s, dict) or (used and s.get("id") not in used):
            continue
        p = s.get("pages")
        if isinstance(p, bool) or not (isinstance(p, int) or (isinstance(p, str) and re.search(r"\d", p))):
            out.append({"path": "skills[%d] (%s)" % (i, s.get("id")),
                        "note": "no book page reference: this lesson is made from %s, so each skill says where the "
                                "book teaches it" % ", ".join(pages),
                        "fix": "write the numbers printed on the book's pages you read in sources/ (e.g. \"pages\": "
                               "\"30-31\"), and take its wording, examples and questions from those pages, not from "
                               "general knowledge"})
    if not used and not out and not _list(lesson.get("skills")):
        out.append({"path": "skills", "note": "no skills", "fix": "add the skills, each with its book \"pages\""})
    return out


def check_plan(plan: Any, man: Optional[Dict[str, Any]], kit: str = ROOT) -> Dict[str, Any]:
    probs: List[Dict[str, str]] = []
    warns: List[Dict[str, str]] = []

    def bad(path: str, note: str, fix: str) -> None:
        probs.append({"path": path, "note": note, "fix": fix})

    def warn(path: str, note: str, fix: str = "") -> None:
        warns.append({"path": path, "note": note, "fix": fix})

    out = {"ok": False, "problems": probs, "warnings": warns, "subjects": 0, "lessons": 0, "on_exam": 0,
           "exam_topics": 0}
    slk = os.path.join(kit, "slk.py")
    if man is None:
        bad("library.json", "there is no library yet", "python3 %s digest <the folder with the books and exams>" % slk)
        return out
    if plan is None:
        bad("plan.json", "there is no plan yet", "write %s (python3 %s card plan)" %
            (os.path.join(lib_dir(kit), "plan.json"), slk))
        return out
    if not isinstance(plan, dict) or plan.get("__error__"):
        bad("plan.json", "it is not one JSON object", "write one JSON object (python3 %s card plan)" % slk)
        return out
    srcs = {s["id"]: s for s in man.get("sources") or [] if isinstance(s, dict) and isinstance(s.get("id"), str)}
    lib_subjects = set((man.get("subjects") or {}).keys())
    comps = set(_components(kit))
    lang = plan.get("lang")
    if lang is not None and lang not in ("ar", "fr", "en"):
        bad("lang", "expected \"ar\", \"fr\" or \"en\" (the parent's language: the revision page and the notes); "
            "got %r" % (lang,), '"lang": "ar"')
    ed = plan.get("exam_date")
    if ed is not None and not (isinstance(ed, str) and re.match(r"^\d{4}-\d{2}-\d{2}$", ed)):
        bad("exam_date", "expected a date YYYY-MM-DD; got %r" % (ed,), 'write "exam_date": "2026-12-14" or leave it out')
    te = plan.get("teacher")
    if te is not None:
        if not isinstance(te, dict):
            bad("teacher", "expected an object", '"teacher": {"source": "list:1", "notes": ["…"]}')
        else:
            if te.get("source") is not None:
                sid, pages, why = parse_pages(te.get("source"))
                photo_srcs = [x for x in man.get("sources") or [] if x.get("type") == "photos"]
                eg = next((x["id"] for x in photo_srcs if x.get("hint")), photo_srcs[0]["id"] if photo_srcs else "photos")
                if not sid:
                    bad("teacher.source", "%r: expected %s" % (te.get("source"), why),
                        '"source": "%s:1" (the source id digest printed for the list photo, then its photo number)' % eg)
                elif sid not in srcs:
                    bad("teacher.source", "%r: the library has no source %s" % (te.get("source"), sid),
                        '"source": "%s:1"; the photo sources: %s' % (eg, ", ".join(
                            "%s (%d)" % (x["id"], x["pages"]) for x in photo_srcs) or "none"))
                elif max(pages) > srcs[sid]["pages"]:
                    bad("teacher.source", "%r: %s has %d" % (te.get("source"), sid, srcs[sid]["pages"]),
                        "use the photo's number on the contact sheet of %s" % sid)
            if te.get("notes") is not None and not (isinstance(te["notes"], list) and all(isinstance(x, str) for x in te["notes"])):
                bad("teacher.notes", "expected a list of texts", '"notes": ["«مكتوبة»: a writing task"]')
    sc = plan.get("scope")
    if sc is not None and sc not in ("all", "list") and not (isinstance(sc, list) and sc and all(isinstance(x, str) for x in sc)):
        bad("scope", "expected \"all\", \"list\" or a list of subjects / \"<subject>/<unit>\"; got %r" % (sc,),
            "leave it out (the teacher's list first, then ONE question to the parent), or write the parent's own word: "
            "\"all\" (everything), \"list\" (the teacher's list only), [\"history\"] (only those)")
    mk = plan.get("marks")
    if mk is not None:
        good = isinstance(mk, list) and all(isinstance(m, dict) and isinstance(m.get("pages"), str) and
                                            re.match(r"^[a-z0-9][a-z0-9-]*:[0-9]+(-[0-9]+)?(,[0-9]+(-[0-9]+)?)*$", m["pages"].replace(" ", ""))
                                            and m.get("where", "across") in ("top", "bottom", "left", "right", "across")
                                            for m in mk)
        if not good:
            bad("marks", "expected [{\"pages\": \"<source>:<a>-<b>\", \"where\": top|bottom|left|right|across}]; got %r"
                % (mk,), '"marks": [{"pages": "science-book:1-120", "where": "across"}] (pages carrying a website\'s mark)')
    subs = plan.get("subjects")
    if not isinstance(subs, list) or not subs:
        bad("subjects", "expected a list of subjects", '"subjects": [{"id": "history", "books": [...], "lessons": [...]}]')
        return out
    seen_sub: Dict[str, int] = {}
    units_all: List[Tuple[str, str]] = []
    for i, s in enumerate(subs):
        at = "subjects[%d]" % i
        if not isinstance(s, dict):
            bad(at, "expected an object", "{\"id\": \"history\", \"books\": [...], \"lessons\": [...]}")
            continue
        sid = s.get("id")
        if not isinstance(sid, str) or not NAME_RE.match(sid):
            bad(at + ".id", "expected a short ASCII subject id (a-z, 0-9, -); got %r" % (sid,),
                "one of: %s" % ", ".join(sorted(lib_subjects | set(SUBJECTS))))
            continue
        at = "subjects[%d] (%s)" % (i, sid)
        if sid in seen_sub:
            bad(at + ".id", "%s is there twice" % sid, "one entry per subject: merge their lessons")
        seen_sub[sid] = i
        if s.get("on_list") is not None and not isinstance(s.get("on_list"), bool):
            bad(at + ".on_list", "expected false (the teacher's list does not name this subject) or nothing",
                '"on_list": false')
        if sid not in lib_subjects and sid not in SUBJECTS:
            bad(at + ".id", "%s is not a subject of the library" % sid,
                "one of: %s" % ", ".join(sorted(lib_subjects) or sorted(SUBJECTS)))
        books = s.get("books")
        if books is not None:
            if not isinstance(books, list):
                bad(at + ".books", "expected a list of source ids", '"books": ["%s-book"]' % sid)
            else:
                for b in books:
                    if not isinstance(b, str) or b not in srcs:
                        bad(at + ".books", "%r is not a source of the library" % (b,), "one of: %s" % _source_list(man))
        ef = s.get("exam_formats")
        exam_srcs = exam_sources(man, sid)
        topics = check_exams(s, at, exam_srcs, srcs, comps, bad, warn)
        if ef is None:
            if exam_srcs and not topics:  # no exams at all: planned from the book's content, which is normal
                warn(at + ".exam_formats", "no exam formats: the test sheet mixes question types without the exam's "
                     "weights", "LOOK at the subject's exams and write e.g. \"exam_formats\": {\"match\": 3, \"truefalse\": 2}")
        elif not isinstance(ef, dict) or not ef:
            bad(at + ".exam_formats", "expected {component: weight}", '"exam_formats": {"match": 3, "truefalse": 2, "cloze": 2}')
        else:
            for k, v in ef.items():
                if comps and k not in comps:
                    bad(at + ".exam_formats." + k, "%s is not a question type of the kit" % k,
                        "one of: %s" % ", ".join(sorted(comps)))
                if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= 5:
                    bad(at + ".exam_formats." + k, "expected a weight from 0 to 5; got %r" % (v,),
                        "3 = most questions of the exams, 1 = a few, 0 = only when a lesson has no other question type")
        lessons = s.get("lessons")
        if not isinstance(lessons, list) or not lessons:
            bad(at + ".lessons", "expected a list of lessons", '"lessons": [{"unit": "t1-time", "title": "…", "pages": '
                '["%s-book:21-24"], "on_exam": true}]' % sid)
            continue
        seen_unit: Dict[str, int] = {}
        for j, l in enumerate(lessons):
            la = "%s.lessons[%d]" % (at, j)
            if not isinstance(l, dict):
                bad(la, "expected an object", '{"unit": "t1-time", "title": "…", "pages": ["…"], "on_exam": true}')
                continue
            u = l.get("unit")
            if not isinstance(u, str) or not NAME_RE.match(u):
                bad(la + ".unit", "expected a short ASCII folder name (a-z, 0-9, -); got %r" % (u,),
                    'e.g. "t1-time" (it becomes subjects/%s/<unit>)' % sid)
                continue
            la = "%s.lessons[%d] (%s)" % (at, j, u)
            if u in seen_unit:
                bad(la + ".unit", "%s is used twice in %s" % (u, sid), "give each lesson its own unit name")
            seen_unit[u] = j
            units_all.append((sid, u))
            if not isinstance(l.get("title"), str) or not l["title"].strip():
                bad(la + ".title", "expected the lesson's title as in the book", '"title": "<the title in the book>"')
            pages = l.get("pages")
            pages = [pages] if isinstance(pages, str) else pages
            if not isinstance(pages, list):
                bad(la + ".pages", "expected the lesson's pages", '"pages": ["%s-book:21-24"] (the big numbers on the '
                    'contact sheets)' % sid)
            elif not pages:
                warn(la + ".pages", "no pages: the lesson is not in these books (another edition?)",
                     "keep it when the teacher's list names it: the pages of the exams that ask about it (e.g. "
                     "\"%s-exams:3\") or none; make then has no book pictures and the lesson is written from the "
                     "teacher's list, the exams and the curriculum" % sid)
            else:
                total = 0
                for p in pages:
                    psid, nums, why = parse_pages(p)
                    if not psid:
                        bad(la + ".pages", "%r: expected %s" % (p, why), "e.g. \"%s-book:21-24\"" % sid)
                        continue
                    sr = srcs.get(psid)
                    if not sr:
                        bad(la + ".pages", "%r: no source %s in the library" % (p, psid), "one of: %s" % _source_list(man))
                        continue
                    if max(nums) > sr["pages"] or min(nums) < 1:
                        bad(la + ".pages", "%r: %s has %d pages" % (p, psid, sr["pages"]),
                            "use the big numbers on the contact sheets of %s" % psid)
                    if sr.get("subject") and sr["subject"] != sid:
                        warn(la + ".pages", "%r is a %s source, in the %s plan" % (p, sr["subject"], sid))
                    total += len(nums)
                if total > 12:
                    warn(la + ".pages", "%d pages: a lesson of the kit is 2 to 8 book pages" % total,
                         "split it into two lessons (two units)")
                elif total == 1 and all((srcs.get(parse_pages(p)[0]) or {}).get("type") == "pdf" for p in pages):
                    warn(la + ".pages", "1 book page: a lesson is usually 2 to 8 (its exercises, the next page?)",
                         "LOOK at the next page on the contact sheet; keep 1 page if the lesson really is that short")
            if l.get("on_exam") is not None and not isinstance(l.get("on_exam"), bool):
                bad(la + ".on_exam", "expected true, false or null (not known)", '"on_exam": true')
            rq = l.get("requirements")
            if rq is not None and not (isinstance(rq, list) and all(isinstance(x, str) for x in rq)):
                bad(la + ".requirements", "expected a list of texts", '"requirements": ["مكتوبة"]')
            et = l.get("exam_topics")
            if et is not None and not (isinstance(et, list) and all(isinstance(x, str) for x in et)):
                bad(la + ".exam_topics", "expected a list of the subject's exam topic ids", '"exam_topics": ["%s"]' % (
                    next(iter(topics), "plurals")))
            elif et:
                for x in et:
                    if x not in topics:
                        bad(la + ".exam_topics", "%r is not a topic of %s.exams.topics" % (x, sid),
                            "one of: %s" % (", ".join(topics) or "(none yet: LOOK at the exams and write exams.topics)"))
                    else:
                        topics[x] += 1
            elif topics:
                warn(la + ".exam_topics", "this lesson aims at none of the exams' topics",
                     "name the topics it prepares (\"exam_topics\": [\"%s\"]), or keep it only if the teacher's list "
                     "names it" % next(iter(topics)))
            out["lessons"] += 1
            out["on_exam"] += 1 if on_exam(l, s) is True else 0
        for tid, n in topics.items():
            if not n:
                bad(at + ".exams.topics (%s)" % tid, "the exams assess %s but no lesson prepares it" % tid,
                    "add \"%s\" to the exam_topics of the lesson that teaches it, or add a lesson for it with the book's "
                    "pages where it is taught (several places allowed: \"%s-book:30,45-46\")" % (tid, sid))
        out["exam_topics"] = out.get("exam_topics", 0) + len(topics)
        out["subjects"] += 1
    order = plan.get("order")
    if order is not None:
        if not isinstance(order, list):
            bad("order", "expected a list of \"<subject>/<unit>\"", '"order": ["history/t1-time", …]')
        else:
            seen_o = set()
            for k, o in enumerate(order):
                if not isinstance(o, str) or "/" not in o or tuple(o.split("/", 1)) not in units_all:
                    bad("order[%d]" % k, "%r is not a lesson of the plan" % (o,),
                        "write \"<subject>/<unit>\" of a lesson above, e.g. %s" % ("/".join(units_all[0]) if units_all else "history/t1-time"))
                    continue
                if o in seen_o:
                    bad("order[%d]" % k, "%s is there twice" % o, "keep it once")
                seen_o.add(o)
            missing = ["%s/%s" % u for u in units_all if "%s/%s" % u not in seen_o]
            if missing:
                warn("order", "%d lesson(s) not in the order (they come last): %s" % (len(missing), ", ".join(missing[:4])))
    if isinstance(sc, list):
        for k, x in enumerate(sc):
            if isinstance(x, str) and x not in seen_sub and tuple(x.split("/", 1)) not in units_all:
                bad("scope[%d]" % k, "%r is not a subject or lesson of the plan" % x,
                    "a subject id (%s) or \"<subject>/<unit>\"" % ", ".join(seen_sub))
    for sub in sorted(lib_subjects):
        has_book = any(srcs[x]["kind"] in ("book", "activity_book") for x in man["subjects"][sub]["sources"])
        if has_book and sub not in seen_sub:
            # every book is revised: a subject the teacher's list does not name still gets its lessons, after the others
            bad("subjects", "the library has %s books but the plan has no %s lessons" % (sub, sub),
                'add {"id": "%s", "on_list": false, "lessons": [...]} with its first lessons from the book\'s table of '
                'contents (2-8 pages each; they come after the listed ones)' % sub)
    out["ok"] = not probs
    return out


def check_lines(r: Dict[str, Any]) -> List[str]:
    lines = []
    for p in r["problems"]:
        lines.append("  - %s: %s.\n    fix: %s" % (p["path"], p["note"], p["fix"]))
    for w in r["warnings"]:
        lines.append("  warning %s: %s%s" % (w["path"], w["note"], (".\n    fix: " + w["fix"]) if w["fix"] else ""))
    if r["ok"]:
        lines.append("PLAN OK %d subjects, %d lessons (%d on the exam)%s" % (
            r["subjects"], r["lessons"], r["on_exam"],
            ", every exam topic prepared (%d)" % r["exam_topics"] if r.get("exam_topics") else ""))
    else:
        lines.append("PLAN NOT OK: %d problem(s)" % len(r["problems"]))
    return lines


PLAN_CARD = """PLAN (KIT/library/plan.json): the map of the child's revision, written by you after `slk.py digest`.
Everything is in the folder: never ask the parent for photos of its pages; ask only for what is truly missing.
LOOK first: the EXAMS of each subject (they show what is assessed), then each book's contact sheets (the BIG number on
a page = its page number here, not the number printed on it), its table of contents (`slk.py digest --look
<id>:<pages>`), and the teacher's list (the loose photo digest flags; `digest --look <its id>:1`). Its handwritten
notes = requirements. One JSON object:
{"slk": 1, "kind": "plan", "lang": "ar", "exam_date": "2026-12-14",
 "teacher": {"source": "photos:1", "notes": ["«مكتوبة»: الدرس سؤال كتابي في الاختبار"]},
 "subjects": [
  {"id": "arabic", "books": ["arabic-book", "arabic-activity"],
   "exams": {"sources": ["arabic-exams"], "topics": [
     {"id": "plurals", "title": "الجمع بأنواعه", "skills": ["أحوّل المفرد إلى الجمع", "أصنّف الجموع"],
      "formats": ["classify", "cloze"], "weight": 3, "seen": ["arabic-exams:3,8"]}]},
   "exam_formats": {"cloze": 3, "classify": 2, "passage": 2},
   "lessons": [
    {"unit": "plurals", "title": "<the title in the book>", "pages": ["arabic-book:30,45-46", "arabic-activity:12"],
     "exam_topics": ["plurals"], "on_exam": true, "requirements": ["مكتوبة"]}]}],
 "order": ["arabic/plurals", "history/t1-time"]}
- exams (plan from the exams): every topic the subject's real exams test, with the skills/abilities its questions
  check and their question types; weight 3 = in most exams, 2 often, 1 sometimes. Then the lessons: each names the
  "exam_topics" it prepares; together they cover every topic (a grammar point is a lesson even when the book spreads
  it over several places: list them all). No exams for a subject: leave "exams" out and plan from the book's
  contents (normal). Photos that are not real exams (lesson summaries): "exams": {"topics": [], "note": "…"}.
- lang: the parent's language (ar, fr or en): the revision page and the notes. exam_date: only when known.
- teacher.source: the id digest printed for the list photo + its number ("photos:1"; never a made-up id).
- subjects: one per subject of the library. Not named by the teacher's list: "on_list": false (revised after the
  listed ones); "on_exam": false only when you KNOW a lesson is not examined.
- lessons: the teacher's list first, 2-8 book pages each; "unit" = a-z 0-9 - (subjects/<id>/<unit>); "pages":
  "<source>:<a>-<b>" or "<source>:30,45-46", several sources allowed. Listed but NOT in these books: "pages": []
  or the exam photos that ask it; never invent pages.
- exam_formats: the question kinds of the real exams, 0-5 per kit type: صل/اربط -> match · صح أم خطأ -> truefalse ·
  أكمل -> cloze · اختر -> choice · رتب -> sequence · صنف -> classify · أجب/اشرح -> passage · سمّ على الصورة ->
  label_image · اكتب/انقل -> copy_text · أحط/سطر/لوّن -> do_the_verb. The test sheets ask those first.
- scope: the parent's own word, when given ("do everything" -> "all"; "only history" -> ["history"]; "only the
  teacher's list" -> "list"). Left out: the teacher's list first, then `plan next` says ASK: ONE short question.
- order: the order you make the packs (exam lessons first; alternate subjects when the exam is near).
- marks: pages carrying a website's mark (a URL or logo stamped on the scan): [{"pages": "science-book:1-120",
  "where": "top|bottom|left|right|across"}]; film-check then warns on a crop near it.
Then: `python3 slk.py plan check` until PLAN OK; `python3 slk.py plan next` names the next pack to make."""
