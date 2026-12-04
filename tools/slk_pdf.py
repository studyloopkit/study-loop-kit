"""PDF pages as pictures with nothing to install (slk.py digest, make --pages). Python 3.9 stdlib only.

    info(pdf) -> {"ok", "pages", "sizes": [(w, h) pt], "scanned": [bool], "note"}
        a small PDF reader (objects, object streams, the page tree, each page's drawing): a page is "scanned" when it
        draws ONE embedded JPEG (DCTDecode) over most of the page, upright, with no visible text or drawing on top:
        that JPEG IS the page picture and is copied as it is (no render, no quality loss).
    jpeg(pdf, page) -> bytes | None          the scanned page's JPEG (page from 1)
    layouts(pdf, pages) -> {page: layout}    pages drawn only with JPEG pictures (a scan, or a scan cut in strips,
        turned or not): where each picture goes, so a browser can put the page together (page_html)
    page_html(layout, srcs, scale) -> html   that page as positioned <img> (Chromium sheets and renders)
    backends() -> {"pdfkit", "fitz", "pdftoppm", "chromium"}  what this computer has (SLK_PDF_BACKENDS="a,b" limits
        it, for tests: jpeg, pdfkit, fitz, pdftoppm, chromium)
    pdf_backend() -> (name, note)            the best renderer for any page: pdfkit (macOS PDFKit through osascript,
        built in) · fitz (PyMuPDF, when present) · pdftoppm (poppler, when present) · chromium (pages made of JPEG
        pictures only, put together by a Chrome/Edge already here) · jpeg (single-JPEG scans only) · none
    render(pdf, pages, outs, long_side=1600) -> {"ok", "files", "backend", "note"}   page pictures (JPEG files)
    jxa(jobs) -> [result]                    the macOS helper (tools/slk_pdfkit.js): sheets, renders, hashes

Nothing is downloaded or installed; a backend that is missing is skipped. Python 3.9 stdlib only.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zlib
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
JXA = os.path.join(HERE, "slk_pdfkit.js")

# ------------------------------------------------------------------ a small PDF reader

WS = b" \t\r\n\x0c\x00"
DELIM = b"()<>[]{}/%"


class Ref:
    __slots__ = ("num", "gen")

    def __init__(self, num: int, gen: int = 0) -> None:
        self.num, self.gen = num, gen

    def __repr__(self) -> str:
        return "Ref(%d)" % self.num


class Name(str):
    pass


class Stream:
    __slots__ = ("dict", "start", "end_hint")

    def __init__(self, d: Dict[str, Any], start: int, end_hint: int) -> None:
        self.dict, self.start, self.end_hint = d, start, end_hint


class Parser:
    """Recursive descent over PDF object syntax in a bytes buffer."""

    def __init__(self, data: bytes, pos: int = 0) -> None:
        self.d, self.p = data, pos

    def ws(self) -> None:
        d, n = self.d, len(self.d)
        while self.p < n:
            c = d[self.p]
            if c in WS:
                self.p += 1
            elif c == 0x25:  # % comment
                e = d.find(b"\n", self.p)
                f = d.find(b"\r", self.p)
                e = min(x for x in (e, f, n) if x >= 0)
                self.p = e
            else:
                break

    def token(self) -> bytes:
        self.ws()
        d, s = self.d, self.p
        while self.p < len(d) and d[self.p] not in WS and d[self.p] not in DELIM:
            self.p += 1
        return d[s:self.p]

    def obj(self) -> Any:
        self.ws()
        d = self.d
        if self.p >= len(d):
            raise ValueError("end of data")
        c = d[self.p:self.p + 1]
        if c == b"<":
            if d[self.p:self.p + 2] == b"<<":
                self.p += 2
                out: Dict[str, Any] = {}
                while True:
                    self.ws()
                    if d[self.p:self.p + 2] == b">>":
                        self.p += 2
                        return out
                    k = self.obj()
                    if not isinstance(k, Name):
                        raise ValueError("dictionary key is not a name")
                    out[str(k)] = self.obj()
            e = d.find(b">", self.p)
            hx = re.sub(rb"[^0-9A-Fa-f]", b"", d[self.p + 1:e])
            self.p = e + 1
            if len(hx) % 2:
                hx += b"0"
            return bytes.fromhex(hx.decode("ascii"))
        if c == b"[":
            self.p += 1
            arr: List[Any] = []
            while True:
                self.ws()
                if d[self.p:self.p + 1] == b"]":
                    self.p += 1
                    return arr
                arr.append(self.obj())
        if c == b"/":
            self.p += 1
            s = self.p
            while self.p < len(d) and d[self.p] not in WS and d[self.p] not in DELIM:
                self.p += 1
            raw = d[s:self.p]
            raw = re.sub(rb"#([0-9A-Fa-f]{2})", lambda m: bytes([int(m.group(1), 16)]), raw)
            return Name(raw.decode("latin-1"))
        if c == b"(":
            return self.string()
        t = self.token()
        if not t:
            self.p += 1
            raise ValueError("unexpected %r" % c)
        if t == b"true":
            return True
        if t == b"false":
            return False
        if t == b"null":
            return None
        if re.match(rb"^[+-]?\d+$", t):
            # a reference "n g R"?
            save = self.p
            self.ws()
            m = re.match(rb"(\d+)\s+R(?=[\s/<>\[\]()%]|$)", d[self.p:self.p + 24])
            if m:
                self.p += m.end()
                return Ref(int(t), int(m.group(1)))
            self.p = save
            return int(t)
        try:
            return float(t)
        except ValueError:
            return t  # an operator (content streams) or junk

    def string(self) -> bytes:
        d = self.d
        self.p += 1
        depth, out = 1, bytearray()
        while self.p < len(d):
            c = d[self.p]
            if c == 0x5C:  # backslash
                self.p += 1
                e = d[self.p:self.p + 1]
                m = {b"n": b"\n", b"r": b"\r", b"t": b"\t", b"b": b"\b", b"f": b"\f"}.get(e)
                if m:
                    out += m
                elif e.isdigit():
                    o = re.match(rb"[0-7]{1,3}", d[self.p:self.p + 3])
                    out.append(int(o.group(0), 8) & 255)
                    self.p += len(o.group(0)) - 1
                elif e in (b"\r", b"\n"):
                    pass
                else:
                    out += e
                self.p += 1
                continue
            if c == 0x28:
                depth += 1
            elif c == 0x29:
                depth -= 1
                if depth == 0:
                    self.p += 1
                    return bytes(out)
            out.append(c)
            self.p += 1
        return bytes(out)


OBJ_RE = re.compile(rb"(?<![0-9])(\d+)\s+(\d+)\s+obj\b")


def _predictor(data: bytes, parms: Any) -> bytes:
    """PNG predictors (xref and object streams sometimes use them)."""
    if not isinstance(parms, dict) or int(parms.get("Predictor") or 1) < 10:
        return data
    cols = int(parms.get("Columns") or 1) * int(parms.get("Colors") or 1) * int(parms.get("BitsPerComponent") or 8) // 8
    out, prev = bytearray(), bytearray(cols)
    for i in range(0, len(data), cols + 1):
        ft, row = data[i], bytearray(data[i + 1:i + 1 + cols])
        for j in range(len(row)):
            a = row[j - 1] if j else 0
            if ft == 1:
                row[j] = (row[j] + a) & 255
            elif ft == 2:
                row[j] = (row[j] + prev[j]) & 255
            elif ft == 3:
                row[j] = (row[j] + ((a + prev[j]) >> 1)) & 255
            elif ft == 4:
                b, c = prev[j], (prev[j - 1] if j else 0)
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                row[j] = (row[j] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        out += row
        prev = row
    return bytes(out)


class PDF:
    def __init__(self, path: str) -> None:
        with open(path, "rb") as fh:
            self.d = fh.read()
        if not self.d.startswith(b"%PDF") and b"%PDF" not in self.d[:1024]:
            raise ValueError("not a PDF file")
        if re.search(rb"/Encrypt\s", self.d[-4096:]) or re.search(rb"trailer[\s\S]{0,400}/Encrypt", self.d):
            raise ValueError("the PDF is encrypted")
        self.offsets: Dict[int, int] = {}       # object number -> offset just after "obj"
        self.in_stm: Dict[int, Tuple[int, int]] = {}  # object number -> (object stream number, index)
        self.cache: Dict[int, Any] = {}
        self._scan()

    def _scan(self) -> None:
        d, pos = self.d, 0
        stms: List[int] = []
        while True:
            m = OBJ_RE.search(d, pos)
            if not m:
                break
            num = int(m.group(1))
            self.offsets[num] = m.end()
            pos = m.end()
            # skip a stream's data so its bytes are never read as objects
            p = Parser(d, pos)
            try:
                v = p.obj()
                p.ws()
                if isinstance(v, dict) and d[p.p:p.p + 6] == b"stream":
                    if v.get("Type") == "ObjStm":
                        stms.append(num)
                    e = d.find(b"endstream", p.p)
                    pos = e + 9 if e > 0 else p.p
                else:
                    pos = p.p
            except (ValueError, IndexError, AttributeError):
                pos = m.end()
        for snum in stms:
            try:
                st = self.get(snum)
                raw = self.stream_data(st)
                n, first = int(st.dict.get("N") or 0), int(st.dict.get("First") or 0)
                head = Parser(raw, 0)
                for i in range(n):
                    onum, _off = int(head.obj()), int(head.obj())
                    if onum not in self.offsets:
                        self.in_stm[onum] = (snum, i)
            except (ValueError, IndexError, TypeError, zlib.error):
                continue

    def get(self, num: int) -> Any:
        if num in self.cache:
            return self.cache[num]
        if num in self.offsets:
            p = Parser(self.d, self.offsets[num])
            v = p.obj()
            p.ws()
            if isinstance(v, dict) and self.d[p.p:p.p + 6] == b"stream":
                s = p.p + 6
                if self.d[s:s + 2] == b"\r\n":
                    s += 2
                elif self.d[s:s + 1] in (b"\n", b"\r"):
                    s += 1
                v = Stream(v, s, self.d.find(b"endstream", s))
        elif num in self.in_stm:
            snum, idx = self.in_stm[num]
            st = self.get(snum)
            raw = self.stream_data(st)
            first = int(st.dict.get("First") or 0)
            head = Parser(raw, 0)
            off = 0
            for i in range(idx + 1):
                head.obj()
                off = int(head.obj())
            v = Parser(raw, first + off).obj()
        else:
            v = None
        self.cache[num] = v
        return v

    def r(self, v: Any) -> Any:
        """Resolve a reference (any depth)."""
        guard = 0
        while isinstance(v, Ref) and guard < 32:
            v = self.get(v.num)
            guard += 1
        return v

    def raw_stream(self, st: Stream) -> bytes:
        ln = self.r(st.dict.get("Length"))
        if isinstance(ln, int) and 0 <= ln and st.start + ln <= len(self.d):
            end = st.start + ln
            # a wrong /Length: trust "endstream" when it is not right after the data
            if self.d[end:end + 30].lstrip(WS)[:9] == b"endstream":
                return self.d[st.start:end]
        end = st.end_hint if st.end_hint > 0 else len(self.d)
        data = self.d[st.start:end]
        return data.rstrip(b"\r\n") if not data.endswith(b"\xff\xd9\n") else data[:-1]

    def filters(self, st: Stream) -> List[str]:
        f = self.r(st.dict.get("Filter"))
        if f is None:
            return []
        if isinstance(f, list):
            return [str(self.r(x)) for x in f]
        return [str(f)]

    def stream_data(self, st: Stream) -> bytes:
        """Decoded data (Flate only; anything else raises ValueError)."""
        data = self.raw_stream(st)
        fl = self.filters(st)
        parms = self.r(st.dict.get("DecodeParms"))
        for i, f in enumerate(fl):
            if f in ("FlateDecode", "Fl"):
                try:
                    data = zlib.decompress(data)
                except zlib.error:
                    data = zlib.decompressobj().decompress(data)
                p = parms[i] if isinstance(parms, list) and i < len(parms) else parms
                data = _predictor(data, self.r(p))
            else:
                raise ValueError("filter %s" % f)
        return data

    def catalog(self) -> Optional[Dict[str, Any]]:
        tr = re.findall(rb"trailer\s*(<<[\s\S]*?>>)\s*startxref", self.d)
        roots: List[Any] = []
        for t in tr:
            try:
                roots.append(Parser(t).obj().get("Root"))
            except (ValueError, AttributeError):
                pass
        for num in sorted(self.offsets):
            v = self.get(num)
            if isinstance(v, Stream) and v.dict.get("Type") == "XRef" and v.dict.get("Root"):
                roots.append(v.dict.get("Root"))
        for root in reversed(roots):
            c = self.r(root)
            if isinstance(c, dict) and c.get("Pages"):
                return c
        for num in list(self.offsets) + list(self.in_stm):
            v = self.get(num)
            if isinstance(v, dict) and v.get("Type") == "Catalog":
                return v
        return None

    def pages(self) -> List[Dict[str, Any]]:
        cat = self.catalog()
        if not cat:
            raise ValueError("no page tree")
        out: List[Dict[str, Any]] = []
        seen = set()

        def walk(node: Any, inh: Dict[str, Any], depth: int) -> None:
            ref = node.num if isinstance(node, Ref) else None
            if ref is not None:
                if ref in seen or depth > 64:
                    return
                seen.add(ref)
            n = self.r(node)
            if not isinstance(n, dict):
                return
            inh = dict(inh)
            for k in ("Resources", "MediaBox", "CropBox", "Rotate"):
                if k in n:
                    inh[k] = n[k]
            kids = self.r(n.get("Kids"))
            if n.get("Type") == "Pages" or (isinstance(kids, list) and n.get("Type") != "Page"):
                for k in kids or []:
                    walk(k, inh, depth + 1)
            else:
                pg = dict(n)
                pg.update({k: v for k, v in inh.items() if k not in n})
                out.append(pg)
        walk(cat.get("Pages"), {}, 0)
        return out


# content stream operators that paint something visible
PAINT = {b"f", b"F", b"f*", b"B", b"B*", b"b", b"b*", b"S", b"s", b"sh"}
TEXT = {b"Tj", b"TJ", b"'", b'"'}


def _mul(m: List[float], n: List[float]) -> List[float]:
    a, b, c, d, e, f = m
    A, B, C, D, E, F = n
    return [a * A + b * C, a * B + b * D, c * A + d * C, c * B + d * D, e * A + f * C + E, e * B + f * D + F]


def _content_ops(data: bytes):
    """(operator, operands) from a content stream; strings and inline images are skipped safely."""
    p = Parser(data, 0)
    args: List[Any] = []
    n = len(data)
    while True:
        p.ws()
        if p.p >= n:
            return
        try:
            if data[p.p:p.p + 2] == b"BI":
                e = data.find(b"EI", p.p)
                p.p = n if e < 0 else e + 2
                args = []
                continue
            v = p.obj()
        except (ValueError, IndexError, AttributeError):
            p.p += 1
            args = []
            continue
        if isinstance(v, bytes) and not isinstance(v, Name) and re.match(rb"^[A-Za-z'\"*]+[0-9]?\*?$", v or b"-"):
            yield v, args
            args = []
        else:
            args.append(v)


def _page_drawing(pdf: PDF, page: Dict[str, Any]) -> Dict[str, Any]:
    """What a page draws: images placed (with their matrix), text shown visibly, paths painted. Form drawings
    (XObject /Form) are followed (3 levels), so a scan wrapped in a form is still found."""
    out: Dict[str, Any] = {"images": [], "text": 0, "paint": 0}

    def walk(res: Any, data: bytes, ctm: List[float], depth: int) -> None:
        res = pdf.r(res) or {}
        xo = pdf.r(res.get("XObject")) if isinstance(res, dict) else None
        xo = xo if isinstance(xo, dict) else {}
        stack: List[List[float]] = []
        tr = 0
        marks: List[bool] = []  # marked content; True = a watermark artifact (an uploader's stamp: not the page)
        for op, a in _content_ops(data):
            if op in (b"BMC", b"BDC"):
                props = a[-1] if a else None
                wm = isinstance(props, dict) and (props.get("Subtype") == "Watermark" or props.get("Type") == "Pagination")
                marks.append(bool(wm) or (bool(marks) and marks[-1]))
                continue
            if op == b"EMC":
                if marks:
                    marks.pop()
                continue
            skip = bool(marks) and marks[-1]
            if skip and op not in (b"q", b"Q", b"cm"):
                continue
            if op == b"q":
                stack.append(ctm)
            elif op == b"Q":
                ctm = stack.pop() if stack else ctm
            elif op == b"cm" and len(a) >= 6 and all(isinstance(x, (int, float)) for x in a[-6:]):
                ctm = _mul([float(x) for x in a[-6:]], ctm)
            elif op == b"Tr" and a and isinstance(a[-1], (int, float)):
                tr = int(a[-1])
            elif op in TEXT and tr != 3:
                out["text"] += 1
            elif op in PAINT:
                out["paint"] += 1
            elif op == b"Do" and a and isinstance(a[-1], Name):
                x = pdf.r(xo.get(str(a[-1])))
                if isinstance(x, Stream) and x.dict.get("Subtype") == "Image":
                    out["images"].append({"name": str(a[-1]), "ctm": ctm, "x": x})
                elif isinstance(x, Stream) and x.dict.get("Subtype") == "Form" and depth < 3:
                    m = pdf.r(x.dict.get("Matrix"))
                    m = [float(pdf.r(v)) for v in m[:6]] if isinstance(m, list) and len(m) >= 6 else [1.0, 0.0, 0.0, 1.0, 0.0, 0.0]
                    try:
                        walk(x.dict.get("Resources") or res, pdf.stream_data(x), _mul(m, ctm), depth + 1)
                    except ValueError:
                        out["paint"] += 99  # a drawing the kit cannot read: never call the page a plain scan
                elif isinstance(x, Stream):
                    out["paint"] += 1

    cont = pdf.r(page.get("Contents"))
    parts = cont if isinstance(cont, list) else [cont] if cont is not None else []
    data = b""
    for c in parts:
        c = pdf.r(c)
        if isinstance(c, Stream):
            data += pdf.stream_data(c) + b"\n"
    walk(page.get("Resources"), data, [1.0, 0.0, 0.0, 1.0, 0.0, 0.0], 0)
    return out


def _box(pdf: PDF, page: Dict[str, Any]) -> Tuple[float, float, float, float]:
    b = pdf.r(page.get("CropBox")) or pdf.r(page.get("MediaBox")) or [0, 0, 612, 792]
    try:
        x0, y0, x1, y1 = [float(pdf.r(v)) for v in b[:4]]
    except (TypeError, ValueError):
        x0, y0, x1, y1 = 0.0, 0.0, 612.0, 792.0
    return min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)


def _scanned_image(pdf: PDF, page: Dict[str, Any]) -> Optional[Stream]:
    """The one upright JPEG that is the whole page, or None."""
    try:
        rot = int(pdf.r(page.get("Rotate")) or 0) % 360
        dr = _page_drawing(pdf, page)
    except (ValueError, TypeError, IndexError, zlib.error, RecursionError):
        return None
    if rot or dr["text"] or dr["paint"] > 4 or not dr["images"]:
        return None
    x0, y0, x1, y1 = _box(pdf, page)
    parea = max(1.0, (x1 - x0) * (y1 - y0))
    # small pictures over a scan (a publisher's or uploader's logo, a stamp) are left out: the scan is the page
    big = []
    for im in dr["images"]:
        a, b, c, d = im["ctm"][:4]
        share = abs(a * d - b * c) / parea
        if share > 0.08:
            big.append((share, im))
    if len(big) != 1:
        return None
    share, im = big[0]
    a, b, c, d = im["ctm"][:4]
    if share < 0.80 or abs(b) > 1e-6 or abs(c) > 1e-6 or a <= 0 or d <= 0:
        return None
    x = im["x"]
    if pdf.filters(x) != ["DCTDecode"] or x.dict.get("Decode") is not None or x.dict.get("SMask") is not None \
            or x.dict.get("ImageMask"):
        return None
    head = pdf.raw_stream(x)[:3]
    return x if head[:2] == b"\xff\xd8" else None


def _plain_jpeg(pdf: PDF, x: Stream) -> bool:
    """An embedded picture a browser shows as it is: a JPEG with no mask, no inverted colours."""
    return pdf.filters(x) == ["DCTDecode"] and x.dict.get("Decode") is None and x.dict.get("SMask") is None \
        and not x.dict.get("ImageMask") and pdf.raw_stream(x)[:2] == b"\xff\xd8"


def _layout(pdf: PDF, page: Dict[str, Any], data: bool = True) -> Optional[Dict[str, Any]]:
    """A page drawn only with JPEG pictures (no text, no drawing to speak of): {"w", "h" (pt), "rotate",
    "images": [{"ctm" (from the box's lower left corner), "data", "px": (w, h)}]}, or None."""
    try:
        rot = int(pdf.r(page.get("Rotate")) or 0) % 360
        dr = _page_drawing(pdf, page)
    except (ValueError, TypeError, IndexError, zlib.error, RecursionError):
        return None
    if dr["text"] or dr["paint"] > 4 or not dr["images"] or rot % 90:
        return None
    x0, y0, x1, y1 = _box(pdf, page)
    parea = max(1.0, (x1 - x0) * (y1 - y0))
    ims, cover = [], 0.0
    for im in dr["images"]:
        a, b, c, d, e, f = im["ctm"]
        share = abs(a * d - b * c) / parea
        try:
            plain = _plain_jpeg(pdf, im["x"])
        except (ValueError, TypeError):
            plain = False
        if not plain:
            if share > 0.08:
                return None  # a big picture of another kind: only a real renderer draws it
            continue
        cover += share
        if data:
            raw = pdf.raw_stream(im["x"])
            ims.append({"ctm": [a, b, c, d, e - x0, f - y0], "data": raw, "px": jpeg_size(raw) or (
                int(pdf.r(im["x"].dict.get("Width")) or 1), int(pdf.r(im["x"].dict.get("Height")) or 1))})
        else:
            ims.append({"ctm": [a, b, c, d, e - x0, f - y0]})
    if not ims or cover < 0.5:
        return None
    return {"w": x1 - x0, "h": y1 - y0, "rotate": rot, "images": ims}


_DOCS: Dict[Tuple[str, int, float], Tuple[PDF, List[Dict[str, Any]]]] = {}


def _open(path: str) -> Tuple[PDF, List[Dict[str, Any]]]:
    """The parsed PDF and its pages, kept for the next call on the same unchanged file (a contact sheet asks for
    20 pages, a book has several sheets: one parse per run, not one per page). Two documents at most."""
    st = os.stat(path)
    key = (os.path.abspath(path), st.st_size, st.st_mtime)
    if key not in _DOCS:
        pdf = PDF(path)
        pages = pdf.pages()
        if len(_DOCS) >= 2:
            _DOCS.pop(next(iter(_DOCS)))
        _DOCS[key] = (pdf, pages)
    return _DOCS[key]


def info(path: str) -> Dict[str, Any]:
    try:
        pdf, pages = _open(path)
    except (OSError, ValueError, TypeError, IndexError, zlib.error, RecursionError) as exc:
        return {"ok": False, "pages": 0, "sizes": [], "scanned": [], "pictured": [], "note": str(exc)[:160]}
    sizes, scanned, pictured = [], [], []
    for pg in pages:
        x0, y0, x1, y1 = _box(pdf, pg)
        sizes.append((round(x1 - x0, 1), round(y1 - y0, 1)))
        sc = _scanned_image(pdf, pg) is not None
        scanned.append(sc)
        pictured.append(sc or _layout(pdf, pg, data=False) is not None)
    return {"ok": True, "pages": len(pages), "sizes": sizes, "scanned": scanned, "pictured": pictured, "note": ""}


def layouts(path: str, pages: List[int]) -> Dict[int, Dict[str, Any]]:
    """{page: layout} for the pages among `pages` (from 1) that are JPEG pictures only (see _layout)."""
    out: Dict[int, Dict[str, Any]] = {}
    try:
        pdf, all_pages = _open(path)
    except (OSError, ValueError, TypeError, IndexError, zlib.error, RecursionError):
        return out
    for n in pages:
        if 1 <= n <= len(all_pages):
            lay = _layout(pdf, all_pages[n - 1])
            if lay:
                out[n] = lay
    return out


def page_html(lay: Dict[str, Any], srcs: List[str], scale: float) -> Tuple[str, float, float]:
    """(html, width, height): the page at `scale` CSS px per point, each picture an <img> placed by its PDF matrix
    (srcs: one URL per picture of lay["images"]); the page's /Rotate turns the whole page."""
    import html as H
    w, h = lay["w"], lay["h"]
    imgs = []
    for im, src in zip(lay["images"], srcs):
        a, b, c, d, e, f = im["ctm"]
        iw, ih = im["px"]
        # the unit square (row 0 at the top = v 1) -> PDF space (y up) -> CSS space (y down), all times scale
        m = (scale * a / iw, -scale * b / iw, -scale * c / ih, scale * d / ih, scale * (c + e), scale * (h - d - f))
        imgs.append('<img src="%s" style="position:absolute;left:0;top:0;width:%dpx;height:%dpx;transform-origin:0 0;'
                    'transform:matrix(%s)">' % (H.escape(src), iw, ih, ",".join("%.6f" % v for v in m)))
    W, Hh = w * scale, h * scale
    rot = lay.get("rotate", 0)
    turn = {0: "none", 90: "translate(%.3fpx,0) rotate(90deg)" % Hh, 180: "translate(%.3fpx,%.3fpx) rotate(180deg)" % (W, Hh),
            270: "translate(0,%.3fpx) rotate(270deg)" % W}[rot]
    dw, dh = (Hh, W) if rot in (90, 270) else (W, Hh)
    inner = ('<div style="position:absolute;left:0;top:0;width:%.3fpx;height:%.3fpx;overflow:hidden;background:#fff;'
             'transform-origin:0 0;transform:%s">%s</div>' % (W, Hh, turn, "".join(imgs)))
    return ('<div style="position:relative;width:%.3fpx;height:%.3fpx;overflow:hidden">%s</div>' % (dw, dh, inner), dw, dh)


def jpegs(path: str, pages: List[int]) -> Dict[int, bytes]:
    """{page: JPEG bytes} for the scanned pages among `pages` (from 1)."""
    out: Dict[int, bytes] = {}
    try:
        pdf, all_pages = _open(path)
    except (OSError, ValueError, TypeError, IndexError, zlib.error, RecursionError):
        return out
    for n in pages:
        if 1 <= n <= len(all_pages):
            st = _scanned_image(pdf, all_pages[n - 1])
            if st is not None:
                out[n] = pdf.raw_stream(st)
    return out


def jpeg(path: str, page: int) -> Optional[bytes]:
    return jpegs(path, [page]).get(page)


# ------------------------------------------------------------------ picture facts (stdlib)

def jpeg_size(data: bytes) -> Optional[Tuple[int, int]]:
    i = 2
    while i + 9 < len(data):
        if data[i] != 0xFF:
            i += 1
            continue
        m = data[i + 1]
        if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
            h, w = int.from_bytes(data[i + 5:i + 7], "big"), int.from_bytes(data[i + 7:i + 9], "big")
            return (w, h)
        if m in (0xD8, 0x01) or 0xD0 <= m <= 0xD7:
            i += 2
            continue
        i += 2 + int.from_bytes(data[i + 2:i + 4], "big")
    return None


# ------------------------------------------------------------------ backends

def _allowed() -> Optional[List[str]]:
    v = os.environ.get("SLK_PDF_BACKENDS")
    return [x.strip() for x in v.split(",") if x.strip()] if v is not None else None


def _ok(name: str) -> bool:
    a = _allowed()
    return a is None or name in a


def has_pdfkit() -> bool:
    return _ok("pdfkit") and sys.platform == "darwin" and bool(shutil.which("osascript")) and os.path.isfile(JXA)


def has_fitz() -> bool:
    if not _ok("fitz"):
        return False
    try:
        import fitz  # type: ignore  # noqa: F401
        return True
    except Exception:
        return False


def has_pdftoppm() -> bool:
    return _ok("pdftoppm") and bool(shutil.which("pdftoppm"))


def chromium() -> Optional[str]:
    if not _ok("chromium"):
        return None
    try:
        import slk_chromium as C
        return C.find()
    except Exception:
        return None


def backends() -> Dict[str, Any]:
    return {"pdfkit": has_pdfkit(), "fitz": has_fitz(), "pdftoppm": has_pdftoppm(), "chromium": chromium(),
            "jpeg": _ok("jpeg")}


def pdf_backend() -> Tuple[str, str]:
    """(name, note) of the best renderer for any PDF page on this computer."""
    if has_pdfkit():
        return "pdfkit", "macOS PDFKit (built in): every PDF page becomes a picture"
    if has_fitz():
        return "fitz", "PyMuPDF (already installed): every PDF page becomes a picture"
    if has_pdftoppm():
        return "pdftoppm", "pdftoppm (already installed): every PDF page becomes a picture"
    if _ok("jpeg") and chromium():
        return "chromium", ("PDF pages made of scanned pictures (JPEG), put together by the browser; a page drawn as "
                            "text and shapes cannot become a picture here (photograph it instead)")
    if _ok("jpeg"):
        return "jpeg", ("scanned PDF pages only (their own JPEG, read by the kit); a page drawn as text and shapes "
                        "cannot become a picture here (photograph it instead)")
    return "none", "no PDF reader"


# ------------------------------------------------------------------ the macOS helper

def jxa(jobs: List[Dict[str, Any]], timeout: int = 600) -> List[Dict[str, Any]]:
    """Run tools/slk_pdfkit.js (JavaScript for Automation, built into macOS) on a list of jobs; one result per job
    ({"ok": false, "note"} each when it could not run)."""
    if not jobs:
        return []
    fd, path = tempfile.mkstemp(prefix="slk-jobs-", suffix=".json")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump({"jobs": jobs}, fh, ensure_ascii=False)
        r = subprocess.run(["osascript", "-l", "JavaScript", JXA, path], capture_output=True, text=True,
                           encoding="utf-8", timeout=timeout)
        out = json.loads((r.stdout or "").strip() or "null")
        if isinstance(out, list) and len(out) == len(jobs):
            return out
        note = (r.stderr or "").strip().splitlines()[-1:] or ["no answer"]
        return [{"ok": False, "note": "osascript: " + note[0][:200]} for _ in jobs]
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        return [{"ok": False, "note": "osascript: %s" % str(exc)[:200]} for _ in jobs]
    finally:
        try:
            os.remove(path)
        except OSError:
            pass


# ------------------------------------------------------------------ page pictures

def _fitz_render(pdf: str, page: int, out: str, long_side: int) -> bool:
    import fitz  # type: ignore
    doc = fitz.open(pdf)
    try:
        pg = doc[page - 1]
        r = pg.rect
        z = float(long_side) / max(r.width, r.height, 1)
        pix = pg.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False)
        pix.save(out, jpg_quality=85) if "jpg_quality" in pix.save.__code__.co_varnames else pix.save(out)
        return os.path.isfile(out)
    finally:
        doc.close()


def _pdftoppm_render(pdf: str, page: int, out: str, long_side: int) -> bool:
    tmp = tempfile.mkdtemp(prefix="slk-ppm-")
    try:
        subprocess.run([shutil.which("pdftoppm") or "pdftoppm", "-jpeg", "-f", str(page), "-l", str(page),
                        "-scale-to", str(long_side), pdf, os.path.join(tmp, "p")], capture_output=True, timeout=120)
        got = [n for n in os.listdir(tmp) if n.endswith(".jpg")]
        if got:
            shutil.move(os.path.join(tmp, got[0]), out)
        return os.path.isfile(out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def _chromium_render(pdf: str, pages: List[int], outs: List[str], long_side: int) -> List[bool]:
    """Pages made only of JPEG pictures, put together by the browser and photographed (JPEG)."""
    import slk_chromium as C
    from urllib.request import pathname2url
    lays = layouts(pdf, pages)
    done = [False] * len(pages)
    for k, (n, out) in enumerate(zip(pages, outs)):
        lay = lays.get(n)
        if not lay:
            continue
        tmp = tempfile.mkdtemp(prefix="slk-page-")
        try:
            srcs = []
            for i, im in enumerate(lay["images"]):
                f = os.path.join(tmp, "i%d.jpg" % i)
                with open(f, "wb") as fh:
                    fh.write(im["data"])
                srcs.append("file://" + pathname2url(f))
            scale = float(long_side) / max(lay["w"], lay["h"], 1)
            body, dw, dh = page_html(lay, srcs, scale)
            page = os.path.join(tmp, "page.html")
            with open(page, "w", encoding="utf-8") as fh:
                fh.write("<!doctype html><meta charset=utf-8><style>body{margin:0;background:#fff}</style>" + body)
            jpg = out if out.lower().endswith((".jpg", ".jpeg")) else out + ".jpg"
            r = C.shot(page, jpg, int(round(dw)), int(round(dh)))
            if r["ok"] and jpg != out:
                os.replace(jpg, out)
            done[k] = r["ok"] and os.path.isfile(out)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    return done


def render(pdf: str, pages: List[int], outs: List[str], long_side: int = 1600, max_side: int = 2400) -> Dict[str, Any]:
    """Page pictures: a scanned page is its own JPEG (made smaller with PDFKit when it is over max_side px and
    PDFKit is here); any other page is drawn by the best renderer. -> {"ok", "files", "backend", "note"}"""
    files: List[Optional[str]] = [None] * len(pages)
    used: List[str] = []
    notes: List[str] = []
    scanned = jpegs(pdf, pages) if _ok("jpeg") else {}
    shrink: List[Dict[str, Any]] = []
    todo: List[int] = []
    for k, (n, out) in enumerate(zip(pages, outs)):
        os.makedirs(os.path.dirname(os.path.abspath(out)) or ".", exist_ok=True)
        if n in scanned:
            with open(out, "wb") as fh:
                fh.write(scanned[n])
            files[k] = out
            z = jpeg_size(scanned[n])
            if z and max(z) > max_side and has_pdfkit():
                shrink.append({"op": "scale", "image": out, "out": out, "long": long_side})
            if "jpeg" not in used:
                used.append("jpeg")
        else:
            todo.append(k)
    if shrink:
        jxa(shrink)
    if todo:
        if has_pdfkit():
            rs = jxa([{"op": "render", "pdf": os.path.abspath(pdf), "page": pages[k] - 1, "out": os.path.abspath(outs[k]),
                       "long": long_side} for k in todo])
            for k, r in zip(todo, rs):
                if r.get("ok") and os.path.isfile(outs[k]):
                    files[k] = outs[k]
                elif r.get("note"):
                    notes.append(r["note"])
            used.append("pdfkit")
        left = [k for k in todo if not files[k]]
        for name, fn, have in (("fitz", _fitz_render, has_fitz), ("pdftoppm", _pdftoppm_render, has_pdftoppm)):
            if not left or not have():
                continue
            for k in left:
                try:
                    if fn(pdf, pages[k], outs[k], long_side):
                        files[k] = outs[k]
                except Exception as exc:  # a backend's own failure never stops the others
                    notes.append("%s: %s" % (name, str(exc)[:120]))
            used.append(name)
            left = [k for k in todo if not files[k]]
        if left and _ok("jpeg") and chromium():
            try:
                got = _chromium_render(pdf, [pages[k] for k in left], [outs[k] for k in left], long_side)
                for k, ok in zip(left, got):
                    if ok:
                        files[k] = outs[k]
                if any(got):
                    used.append("chromium")
            except Exception as exc:
                notes.append("chromium: %s" % str(exc)[:120])
    missing = [pages[k] for k in range(len(pages)) if not files[k]]
    if missing:
        notes.insert(0, "page(s) %s could not become pictures here (%s)" % (
            ", ".join(str(n) for n in missing), pdf_backend()[1]))
    return {"ok": not missing, "files": files, "backend": "+".join(used) or "none", "note": "; ".join(notes)}
