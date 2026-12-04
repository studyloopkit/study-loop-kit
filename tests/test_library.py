"""Study Loop Kit - the library (contract section 8.14): `slk.py digest` (walk, dedupe, classify, PDF pages as
pictures with no install, contact sheets, incremental), the plan (`slk.py plan check | next | status`, `card plan`),
`make --pages` and the exam formats reaching the check sheet, `doctor`'s PDF note.

The PDFs are made by the test (tests/fixtures/library/page.jpg is a 120 x 160 test pattern, never a book page): a
scanned PDF (one JPEG per page, an uploader's logo and a watermark artifact on top), the same with its objects in a
compressed object stream and an xref stream, a scan wrapped in a form drawing, a rotated scan and a vector PDF (text
and shapes, no picture). PDFKit (macOS) and PyMuPDF tests run only where those exist."""
from __future__ import annotations

import argparse
import io
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
import zlib
from contextlib import redirect_stdout
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_library as LB  # noqa: E402
import slk_pdf as P  # noqa: E402

JPG = os.path.join(ROOT, "tests", "fixtures", "library", "page.jpg")
with open(JPG, "rb") as _fh:
    JPEG = _fh.read()


# ------------------------------------------------------------------ fixture PDFs

def make_pdf(pages, objstm=False):
    """pages: [(content bytes, {name: image object dict text}, extra page dict text)] -> PDF bytes.
    Images get the fixture JPEG as their data. objstm: the dictionaries (not streams) go in an object stream and
    the cross-reference table is an xref stream."""
    objs = {}  # num -> (body bytes, stream bytes | None)
    n = [0]

    def new(body, stream=None):
        n[0] += 1
        objs[n[0]] = (body, stream)
        return n[0]

    cat = new(b"")
    tree = new(b"")
    kids = []
    for content, images, extra in pages:
        xo = []
        for name, idict in images.items():
            inum = new(idict.encode() if idict else
                       b"<< /Type /XObject /Subtype /Image /Width 120 /Height 160 /ColorSpace /DeviceRGB "
                       b"/BitsPerComponent 8 /Filter /DCTDecode /Length %d >>" % len(JPEG), JPEG)
            xo.append(b"/%s %d 0 R" % (name.encode(), inum))
        data = zlib.compress(content)
        cnum = new(b"<< /Length %d /Filter /FlateDecode >>" % len(data), data)
        pnum = new(b"<< /Type /Page /Parent %d 0 R /MediaBox [0 0 300 400] /Resources << /XObject << %s >> >> "
                   b"/Contents %d 0 R %s >>" % (tree, b" ".join(xo), cnum, extra.encode()))
        kids.append(pnum)
    objs[cat] = (b"<< /Type /Catalog /Pages %d 0 R >>" % tree, None)
    objs[tree] = (b"<< /Type /Pages /Kids [%s] /Count %d >>" % (b" ".join(b"%d 0 R" % k for k in kids), len(kids)), None)
    out = bytearray(b"%PDF-1.5\n%\xe2\xe3\xcf\xd3\n")
    offs = {}
    if not objstm:
        for k in sorted(objs):
            body, st = objs[k]
            offs[k] = len(out)
            out += b"%d 0 obj\n%s\n" % (k, body)
            if st is not None:
                out += b"stream\n" + st + b"\nendstream\n"
            out += b"endobj\n"
        x = len(out)
        out += b"xref\n0 %d\n0000000000 65535 f \n" % (max(objs) + 1)
        for k in range(1, max(objs) + 1):
            out += b"%010d 00000 n \n" % offs[k]
        out += b"trailer\n<< /Size %d /Root %d 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (max(objs) + 1, cat, x)
        return bytes(out)
    inside = [k for k in sorted(objs) if objs[k][1] is None]
    head, body = b"", b""
    for k in inside:
        head += b"%d %d " % (k, len(body))
        body += objs[k][0] + b"\n"
    stm = zlib.compress(head + body)
    snum = max(objs) + 1
    objs[snum] = (b"<< /Type /ObjStm /N %d /First %d /Length %d /Filter /FlateDecode >>" % (len(inside), len(head), len(stm)), stm)
    for k in sorted(objs):
        if k in inside:
            continue
        b2, st = objs[k]
        offs[k] = len(out)
        out += b"%d 0 obj\n%s\nstream\n%s\nendstream\nendobj\n" % (k, b2, st)
    xnum = snum + 1
    rows = b""
    for k in range(0, xnum + 1):
        if k == 0:
            rows += b"\x00" + (0).to_bytes(4, "big") + b"\xff\xff"
        elif k in inside:
            rows += b"\x02" + snum.to_bytes(4, "big") + inside.index(k).to_bytes(2, "big")
        elif k == xnum:
            rows += b"\x01" + len(out).to_bytes(4, "big") + b"\x00\x00"
        else:
            rows += b"\x01" + offs[k].to_bytes(4, "big") + b"\x00\x00"
    x = len(out)
    out += b"%d 0 obj\n<< /Type /XRef /Size %d /W [1 4 2] /Root %d 0 R /Length %d >>\nstream\n%s\nendstream\nendobj\n" % (
        xnum, xnum + 1, cat, len(rows), rows)
    out += b"startxref\n%d\n%%%%EOF\n" % x
    return bytes(out)


SCAN = b"q 300 0 0 400 0 0 cm /Im0 Do Q"
# a logo in a corner (2 % of the page) and an uploader's watermark text marked as an artifact: still a plain scan
SCAN_LOGO = SCAN + (b"\nq 40 0 0 30 250 360 cm /Im1 Do Q\n/Artifact <</Subtype /Watermark /Type /Pagination>> BDC "
                    b"BT /F1 20 Tf 10 10 Td (www.example) Tj ET EMC")
VECTOR = (b"0.2 0.4 0.8 rg 20 300 260 60 re f 0 0 0 RG 2 w 20 280 m 280 280 l S 20 200 m 280 200 l S "
          b"20 120 m 280 120 l S 0.9 0.2 0.2 rg 40 40 220 50 re f BT /F1 28 Tf 30 330 Td (Lesson 1) Tj ET")


def scanned_pdf(objstm=False):
    return make_pdf([(SCAN, {"Im0": None}, ""), (SCAN_LOGO, {"Im0": None, "Im1": None}, ""), (SCAN, {"Im0": None}, "")],
                    objstm)


def vector_pdf():
    font = "/Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >>"
    pdf = make_pdf([(VECTOR, {}, ""), (VECTOR, {}, "")])
    # the page dictionaries name their own font (Resources are replaced: the vector page has no XObject)
    return pdf.replace(b"/Resources << /XObject <<  >> >>", font.encode())


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(data)


class TmpCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="slk-lib-")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)


# ------------------------------------------------------------------ the PDF reader

class PdfReaderTest(TmpCase):
    def test_scanned_pages_are_their_own_jpeg(self):
        for objstm in (False, True):
            p = os.path.join(self.tmp, "scan%d.pdf" % objstm)
            write(p, scanned_pdf(objstm))
            i = P.info(p)
            self.assertTrue(i["ok"], i["note"])
            self.assertEqual(i["pages"], 3)
            self.assertEqual(i["scanned"], [True, True, True], "objstm=%s" % objstm)
            self.assertEqual(i["sizes"][0], (300.0, 400.0))
            self.assertEqual(P.jpeg(p, 2), JPEG, "the page's JPEG, byte for byte")
            self.assertEqual(P.jpeg_size(P.jpeg(p, 1)), (120, 160))

    def test_vector_and_rotated_pages_are_not_scans(self):
        v = os.path.join(self.tmp, "vector.pdf")
        write(v, vector_pdf())
        i = P.info(v)
        self.assertEqual((i["pages"], i["scanned"]), (2, [False, False]))
        self.assertIsNone(P.jpeg(v, 1))
        r = os.path.join(self.tmp, "rot.pdf")
        write(r, make_pdf([(b"q 0 400 -300 0 300 0 cm /Im0 Do Q", {"Im0": None}, ""),
                           (SCAN, {"Im0": None}, "/Rotate 90"),
                           (SCAN + b"\nBT /F1 12 Tf 10 10 Td (visible) Tj ET", {"Im0": None}, ""),
                           (b"q 150 0 0 400 0 0 cm /Im0 Do Q q 150 0 0 400 150 0 cm /Im1 Do Q", {"Im0": None, "Im1": None}, "")]))
        self.assertEqual(P.info(r)["scanned"], [False, False, False, False],
                         "a turned picture, a turned page, visible text on top, two halves")
        # but a browser can put together a page made only of JPEG pictures (turned, or in strips)
        self.assertEqual(P.info(r)["pictured"], [True, True, False, True])
        self.assertEqual(P.info(v)["pictured"], [False, False], "a drawn page needs a real renderer")
        lays = P.layouts(r, [1, 2, 3, 4])
        self.assertEqual(sorted(lays), [1, 2, 4])
        self.assertEqual(lays[2]["rotate"], 90)
        self.assertEqual(len(lays[4]["images"]), 2)
        self.assertEqual(lays[4]["images"][1]["px"], (120, 160))

    def test_page_html_places_each_picture_by_its_matrix(self):
        lay = {"w": 300.0, "h": 400.0, "rotate": 0, "images": [{"ctm": [300, 0, 0, 400, 0, 0], "px": (120, 160)}]}
        html, w, h = P.page_html(lay, ["a.jpg"], 1.0)
        self.assertEqual((w, h), (300.0, 400.0))
        self.assertIn("matrix(2.500000,-0.000000,-0.000000,2.500000,0.000000,0.000000)", html)
        # turned a quarter: the picture's top left corner lands at the page's bottom left (CSS y down)
        lay["images"][0]["ctm"] = [0, 400, -300, 0, 300, 0]
        html, _, _ = P.page_html(lay, ["a.jpg"], 1.0)
        self.assertIn("matrix(0.000000,-3.333333,1.875000,0.000000,0.000000,400.000000)", html)
        lay["rotate"] = 90
        html, w, h = P.page_html(lay, ['x".jpg'], 2.0)
        self.assertEqual((w, h), (800.0, 600.0), "a /Rotate 90 page is shown landscape")
        self.assertIn("rotate(90deg)", html)
        self.assertIn("x&quot;.jpg", html)

    @unittest.skipUnless(P.chromium(), "a Chromium browser only")
    def test_render_strips_and_turned_pages_with_chromium(self):
        r = os.path.join(self.tmp, "rot.pdf")
        write(r, make_pdf([(b"q 150 0 0 400 0 0 cm /Im0 Do Q q 150 0 0 400 150 0 cm /Im1 Do Q", {"Im0": None, "Im1": None}, ""),
                           (SCAN, {"Im0": None}, "/Rotate 90"), (VECTOR, {}, "")]))
        outs = [os.path.join(self.tmp, "o", "p%d.jpg" % k) for k in (1, 2, 3)]
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg,chromium"}):
            self.assertEqual(P.pdf_backend()[0], "chromium")
            res = P.render(r, [1, 2, 3], outs, long_side=400)
        self.assertEqual(res["files"][:2], outs[:2])
        self.assertIsNone(res["files"][2], "a drawn page cannot be put together from pictures")
        self.assertIn("chromium", res["backend"])
        self.assertEqual(LB._picture_size(outs[0]), (300, 400))
        self.assertEqual(LB._picture_size(outs[1]), (400, 300))

    def test_scan_inside_a_form_drawing(self):
        form = zlib.compress(SCAN)
        pdf = make_pdf([(b"q 1 0 0 1 0 0 cm /Fm0 Do Q", {"Fm0": "<< /Type /XObject /Subtype /Form /BBox [0 0 300 400] "
                         "/Resources << /XObject << /Im0 99 0 R >> >> /Length %d /Filter /FlateDecode >>" % len(form)}, "")])
        # the form's data is the compressed scan drawing, and object 99 is the picture
        pdf = pdf.replace(b"stream\n" + JPEG + b"\nendstream", b"stream\n" + form + b"\nendstream", 1)
        pdf = pdf.replace(b"%%EOF\n", b"%%EOF\n99 0 obj\n<< /Type /XObject /Subtype /Image /Width 120 /Height 160 "
                          b"/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %d >>\nstream\n%s\n"
                          b"endstream\nendobj\n" % (len(JPEG), JPEG))
        p = os.path.join(self.tmp, "form.pdf")
        write(p, pdf)
        self.assertEqual(P.info(p)["scanned"], [True])
        self.assertEqual(P.jpeg(p, 1), JPEG)

    def test_not_a_pdf(self):
        p = os.path.join(self.tmp, "x.pdf")
        write(p, b"hello")
        self.assertFalse(P.info(p)["ok"])

    def test_render_with_the_stdlib_only(self):
        s, v = os.path.join(self.tmp, "s.pdf"), os.path.join(self.tmp, "v.pdf")
        write(s, scanned_pdf(True))
        write(v, vector_pdf())
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            self.assertEqual(P.pdf_backend()[0], "jpeg")
            r = P.render(s, [1, 3], [os.path.join(self.tmp, "o", "a.jpg"), os.path.join(self.tmp, "o", "b.jpg")])
            self.assertTrue(r["ok"], r["note"])
            self.assertEqual(r["backend"], "jpeg")
            with open(r["files"][1], "rb") as fh:
                self.assertEqual(fh.read(), JPEG)
            r = P.render(v, [1], [os.path.join(self.tmp, "o", "c.jpg")])
            self.assertFalse(r["ok"])
            self.assertIn("could not become pictures", r["note"])
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": ""}):
            self.assertEqual(P.pdf_backend()[0], "none")

    @unittest.skipUnless(P.has_pdfkit(), "macOS PDFKit only")
    def test_render_and_sheet_with_pdfkit(self):
        v = os.path.join(self.tmp, "v.pdf")
        write(v, vector_pdf())
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "pdfkit"}):
            out = os.path.join(self.tmp, "v1.jpg")
            r = P.render(v, [1], [out], long_side=800)
            self.assertTrue(r["ok"], r["note"])
            self.assertEqual(r["backend"], "pdfkit")
            self.assertEqual(LB._picture_size(out), (600, 800))
            res = P.jxa([{"op": "info", "pdf": v}, {"op": "hash", "image": JPG},
                         {"op": "sheet", "out": os.path.join(self.tmp, "s.jpg"), "title": "t", "cols": 2, "cell_w": 100,
                          "cell_h": 120, "cells": [{"label": "1", "pdf": v, "page": 0}, {"label": "2", "image": JPG}]},
                         {"op": "render", "pdf": v, "page": 7, "out": os.path.join(self.tmp, "no.jpg")}])
            self.assertEqual(int(res[0]["pages"]), 2)
            self.assertEqual(len(res[1]["hash"]), 64)
            self.assertTrue(res[2]["ok"])
            self.assertEqual(LB._picture_size(os.path.join(self.tmp, "s.jpg")), (200, 176))
            self.assertFalse(res[3]["ok"], "a page that is not there is a failed job, not a crash")

    @unittest.skipUnless(P.has_fitz(), "PyMuPDF only")
    def test_render_with_fitz(self):
        v = os.path.join(self.tmp, "v.pdf")
        write(v, vector_pdf())
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "fitz"}):
            r = P.render(v, [2], [os.path.join(self.tmp, "f.jpg")], long_side=400)
            self.assertTrue(r["ok"], r["note"])
            self.assertEqual(r["backend"], "fitz")
            out = os.path.join(self.tmp, "sheet.jpg")
            res = LB._compose([{"op": "sheet", "out": out, "title": "t", "cols": 2, "cell_w": 100, "cell_h": 120,
                                "cells": [{"label": "1", "pdf": v, "page": 0}, {"label": "2", "image": JPG}]}], "fitz", self.tmp)
            self.assertTrue(res[0]["ok"], res)
            self.assertTrue(os.path.isfile(out))


    @unittest.skipUnless(P.chromium(), "a Chromium browser only")
    def test_sheet_with_chromium(self):
        s = os.path.join(self.tmp, "s.pdf")
        write(s, scanned_pdf())
        out = os.path.join(self.tmp, "sheet.jpg")
        res = LB._compose([{"op": "sheet", "out": out, "title": "t", "cols": 2, "cell_w": 100, "cell_h": 120,
                            "cells": [{"label": "1", "pdf": s, "page": 0}, {"label": "2", "image": JPG}]}], "chromium", self.tmp)
        self.assertTrue(res[0]["ok"], res)
        self.assertEqual(res[0]["out"], out, "a JPEG sheet (half the size of a PNG)")
        with open(out, "rb") as fh:
            self.assertEqual(fh.read(2), b"\xff\xd8")
        self.assertEqual(LB._picture_size(out), (200, 176), "at the sheet's size")

    @unittest.skipUnless(P.has_fitz(), "PyMuPDF only")
    def test_fitz_hash_finds_a_recompressed_copy(self):
        import fitz  # type: ignore
        copy = os.path.join(self.tmp, "copy.jpg")
        pix = fitz.Pixmap(JPG)
        pix.save(copy, jpg_quality=60)
        a, b = LB._fitz_hash(JPG), LB._fitz_hash(copy)
        self.assertEqual(len(a), 64)
        self.assertLessEqual(LB._dist(a, b), LB.NEAR)


# ------------------------------------------------------------------ digest

def materials(root):
    """A parent's folder: Arabic folder names, an activity book, exams with copies, a loose list photo, a .docx."""
    write(os.path.join(root, "تاريخ", "كتابي في التاريخ.pdf"), scanned_pdf())
    write(os.path.join(root, "تاريخ", "اختبارات", "a.jpg"), JPEG)
    write(os.path.join(root, "تاريخ", "اختبارات", "a (1).jpg"), JPEG)          # the same file again
    write(os.path.join(root, "تاريخ", "اختبارات", "b.jpg"), JPEG + b"\x00")    # another file, the same picture
    write(os.path.join(root, "عربية", "كراس النشاطات في اللغة العربية.pdf"), vector_pdf())
    write(os.path.join(root, "عربية", "كتاب اللغة العربية (1).pdf"), scanned_pdf(True))
    write(os.path.join(root, "Sciences", "devoirs", "x.jpeg"), JPEG + b"\x02")
    write(os.path.join(root, "photo_1.jpg"), JPEG + b"\x01")
    write(os.path.join(root, "notes.docx"), b"PK")
    write(os.path.join(root, ".DS_Store"), b"x")


class ServerReuseTest(TmpCase):
    def test_a_new_unit_reuses_its_subjects_app(self):
        """The app serves the whole subject folder: a new unit's make reuses the server an earlier unit started
        (one server per subject, not one per lesson)."""
        import slk_cmd_make as MK
        sub = os.path.join(self.tmp, "subjects", "science")
        for unit, port in (("t1-food", 50101), ("t2-heart", 50202)):
            write(os.path.join(sub, unit, "state.json"), json.dumps({"app_port": port}).encode())
        os.makedirs(os.path.join(sub, "t3-new"))
        self.assertEqual(sorted(MK.sibling_ports(sub)), [50101, 50202])
        asked = []

        def lists(port, rel, subject="", folder=None):
            asked.append(port)
            return port == 50101
        with mock.patch.object(MK, "lists", side_effect=lists), \
                mock.patch.object(MK, "_start", side_effect=AssertionError("a second server was started")):
            r = MK.ensure_server(sub, "t3-new/lesson.json", 8765)
        self.assertTrue(r["ok"])
        self.assertEqual((r["port"], r["started"]), (50101, False))
        self.assertNotIn(8765, asked[:1], "the subject's own server is tried before the default port")


@unittest.skipUnless(sys.platform == "darwin" and shutil.which("sandbox-exec") and P.has_pdfkit(),
                     "macOS sandbox-exec + PDFKit only")
class SandboxTest(TmpCase):
    """An assistant's sandbox (Claude Code, Codex on macOS) lets the kit write in ONE folder only. PDFKit's atomic
    save writes a temporary file elsewhere first, which such a sandbox refuses: digest must still make its sheets."""

    def test_digest_and_look_inside_a_write_sandbox(self):
        real = os.path.realpath(self.tmp)
        prof = os.path.join(self.tmp, "p.sb")
        with open(prof, "w", encoding="utf-8") as fh:
            fh.write('(version 1)\n(allow default)\n(deny file-write*)\n(allow file-write* (subpath "%s"))\n'
                     '(allow file-write* (literal "/dev/null"))\n' % real)
        probe = __import__("subprocess").run(["sandbox-exec", "-f", prof, "/usr/bin/true"], capture_output=True)
        if probe.returncode != 0:  # already inside a sandbox (nested sandboxes are refused)
            self.skipTest("sandbox-exec cannot run here: %s" % probe.stderr.decode(errors="replace")[:80])
        folder, kit = os.path.join(real, "m"), os.path.join(real, "kit")
        write(os.path.join(folder, "تاريخ", "book.pdf"), vector_pdf())
        write(os.path.join(folder, "تاريخ", "اختبارات", "a.jpg"), JPEG)
        code = ("import json,sys; sys.path.insert(0, %r); import slk_library as LB; r = LB.digest(%r, kit=%r, "
                "say=lambda *a: None); l = LB.look('history-book:1-2', kit=%r); "
                "print(json.dumps({'ok': r['ok'], 'problems': r['problems'], 'man': r['manifest'], 'look': l}))"
                % (os.path.join(ROOT, "tools"), folder, kit, kit))
        env = dict(os.environ, TMPDIR=real + "/", SLK_PDF_BACKENDS="jpeg,pdfkit")
        r = __import__("subprocess").run(["sandbox-exec", "-f", prof, sys.executable, "-B", "-c", code],
                                         capture_output=True, text=True, env=env, timeout=300)
        self.assertEqual(r.returncode, 0, r.stderr[-400:])
        out = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertTrue(out["ok"], out["problems"])
        self.assertEqual(out["problems"], [], "PDFKit writes its sheets inside the sandbox (no fallback needed)")
        self.assertEqual(out["man"]["backend"]["sheets_made_by"], ["pdfkit"])
        for s in out["man"]["sources"]:
            self.assertTrue(s["sheets"], s["id"])
            for x in s["sheets"]:
                self.assertEqual(LB._picture_size(os.path.join(kit, "library", x))[0], 1500, x)
        self.assertTrue(out["look"]["ok"], out["look"])
        self.assertEqual(len(out["look"]["files"]), 2)
        self.assertFalse([n for n in os.listdir(os.path.join(kit, "library", "sheets")) if n.endswith(".part")])


class ClassifyTest(unittest.TestCase):
    def test_subjects_in_three_languages(self):
        cases = {"تاريخ": "history", "التربية العلمية": "science", "تربية علمية": "science", "عربية": "arabic",
                 "تربية اسلامية": "islamic", "التربية الإسلامية": "islamic", "رياضيات": "math", "Histoire": "history",
                 "Mathématiques": "math", "SCIENCE": "science", "islamique_3ap": "islamic", "Français": "french",
                 "كتاب اللغة العربية للسنة الثالثة": "arabic", "التربية المدنية": "civics", "Photos": None}
        for text, want in cases.items():
            self.assertEqual(LB.subject_of(text), want, text)

    def test_kinds(self):
        self.assertEqual(LB._classify("عربية/كراس النشاطات.pdf"), ("arabic", "activity_book"))
        self.assertEqual(LB._classify("عربية/كتاب.pdf"), ("arabic", "book"))
        self.assertEqual(LB._classify("تاريخ/اختبارات/1.jpg"), ("history", "exams"))
        self.assertEqual(LB._classify("History/exams/1.jpg"), ("history", "exams"))
        self.assertEqual(LB._classify("maths/devoir 1.jpg"), ("math", "exams"))
        self.assertEqual(LB._classify("liste des leçons.jpg"), (None, "teacher_list"))
        self.assertEqual(LB._classify("photo_1.jpg"), (None, "photos"))
        self.assertEqual(LB._classify("تاريخ/x.pdf"), ("history", "book"), "a PDF is a book by default")
        # the words go through norm() too: «قائمة» (ئ) is a teacher's list
        self.assertEqual(LB._classify("التاريخ/قائمة الدروس.jpg"), ("history", "teacher_list"))
        for folder in ("Évaluations", "Contrôles", "Compositions", "Quizzes", "Worksheets", "Interrogations"):
            self.assertEqual(LB._classify("Histoire/%s/1.jpg" % folder), ("history", "exams"), folder)

    def test_pages_spec(self):
        self.assertEqual(LB.parse_pages("history-book:21-24"), ("history-book", [21, 22, 23, 24], ""))
        self.assertEqual(LB.parse_pages("a:3, 5-6")[1], [3, 5, 6])
        for bad in ("history-book", "x:9-3", "X:1", "a:1-200", 7, "a:0", "a:0-3", "a:2,0"):
            self.assertIsNone(LB.parse_pages(bad)[0], bad)


class DigestTest(TmpCase):
    def run_digest(self, folder, kit, **kw):
        out = []
        r = LB.digest(folder, kit=kit, say=out.append, **kw)
        return r, LB.report(r, kit=kit)

    def test_digest_a_folder(self):
        folder, kit = os.path.join(self.tmp, "مراجعة"), os.path.join(self.tmp, "kit")
        materials(folder)
        r, lines = self.run_digest(folder, kit)
        man = r["manifest"]
        ids = [s["id"] for s in man["sources"]]
        self.assertEqual(ids[:4], ["arabic-book", "arabic-activity", "history-book", "history-exams"], ids)
        self.assertIn("science-exams", ids)
        self.assertIn("photos", ids)
        src = {s["id"]: s for s in man["sources"]}
        self.assertEqual(src["arabic-book"]["pages"], 3)
        self.assertEqual(src["arabic-book"]["scanned"], 3)
        self.assertEqual(src["arabic-activity"]["scanned"], 0)
        self.assertEqual(src["history-exams"]["path"], "تاريخ/اختبارات")
        self.assertEqual(src["photos"]["subject"], None)
        self.assertIn("teacher", src["photos"]["hint"])
        dup = {d["path"]: d for d in man["duplicates"]}
        self.assertEqual(dup["تاريخ/اختبارات/a (1).jpg"]["same_as"], "تاريخ/اختبارات/a.jpg")
        self.assertEqual(dup["تاريخ/اختبارات/a (1).jpg"]["how"], "identical")
        if LB._hashes([JPG]):  # a picture reader is here: the same picture in another file is found too
            self.assertEqual(dup["تاريخ/اختبارات/b.jpg"]["how"], "near")
            self.assertEqual(src["history-exams"]["pages"], 1)
        self.assertEqual([x["path"] for x in man["skipped"]], ["notes.docx"])
        self.assertEqual(sorted(man["subjects"]), ["arabic", "history", "science"])
        self.assertTrue(os.path.isfile(os.path.join(kit, "library", "library.json")))
        self.assertTrue(lines[-1].startswith("DIGEST OK 6 sources, 3 subjects"), lines[-1])
        if man["backend"]["sheets"] != "none":
            for s in man["sources"]:
                self.assertTrue(s["sheets"], s["id"])
                for x in s["sheets"]:
                    self.assertTrue(os.path.isfile(os.path.join(kit, "library", x)), x)
            # incremental: nothing changed -> the same sheets, not made again
            sheet = os.path.join(kit, "library", src["arabic-book"]["sheets"][0])
            before = os.path.getmtime(sheet)
            time.sleep(0.05)
            r2, _ = self.run_digest(folder, kit)
            self.assertEqual(os.path.getmtime(sheet), before)
            self.assertEqual([s["id"] for s in r2["manifest"]["sources"]], ids)
            # a source that is gone loses its sheets
            os.remove(os.path.join(folder, "photo_1.jpg"))
            r3, _ = self.run_digest(folder, kit)
            self.assertNotIn("photos", [s["id"] for s in r3["manifest"]["sources"]])
            self.assertFalse([n for n in os.listdir(os.path.join(kit, "library", "sheets")) if n.startswith("photos-")])

    def test_digest_without_any_picture_tool(self):
        folder, kit = os.path.join(self.tmp, "m"), os.path.join(self.tmp, "kit")
        materials(folder)
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            r, lines = self.run_digest(folder, kit)
        man = r["manifest"]
        self.assertEqual(man["backend"]["pdf"], "jpeg")
        self.assertEqual(man["backend"]["sheets"], "none")
        # the library is still written (the assistant opens the files itself), and the lines say what is missing
        self.assertTrue(r["ok"])
        self.assertTrue(any("no contact sheets" in p["note"] for p in r["problems"]), r["problems"])
        self.assertTrue(any("cannot become pictures" in p["note"] for p in r["problems"]), r["problems"])
        self.assertIn("fix:", "\n".join(lines))
        self.assertTrue(lines[-1].startswith("DIGEST OK"), lines[-1])
        self.assertIn("no contact sheets on this computer", lines[-2], "NEXT never says to look at sheets that are not there")

    def _fake_compose(self, broken):
        def compose(jobs, backend, tmp):
            out = []
            for j in jobs:
                if backend in broken:  # what PDFKit said inside an assistant's sandbox (atomic write refused)
                    out.append({"ok": False, "note": "cannot write " + j["out"]})
                else:
                    write(j["out"], JPEG)
                    out.append({"ok": True, "w": 1, "h": 1})
            return out
        return compose

    def test_a_sheet_backend_that_fails_hands_its_sheets_to_the_next(self):
        folder, kit = os.path.join(self.tmp, "m"), os.path.join(self.tmp, "kit")
        materials(folder)
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}), \
                mock.patch.object(LB, "_sheet_backends", return_value=["pdfkit", "chromium"]), \
                mock.patch.object(LB, "_compose", side_effect=self._fake_compose({"pdfkit"})):
            r, lines = self.run_digest(folder, kit)
        man = r["manifest"]
        self.assertTrue(r["ok"])
        self.assertEqual(man["backend"]["sheets_made_by"], ["chromium"])
        for s in man["sources"]:
            self.assertTrue(s["sheets"], s["id"])
        self.assertTrue(any("chromium made them instead" in p["note"] for p in r["problems"]), r["problems"])
        self.assertFalse(any("not made" in p["note"] for p in r["problems"]), r["problems"])
        self.assertTrue(lines[-1].startswith("DIGEST OK"), lines[-1])
        self.assertNotIn("missing", lines[-1])

    def test_sheets_no_backend_can_write_are_not_a_dead_end(self):
        folder, kit = os.path.join(self.tmp, "m"), os.path.join(self.tmp, "kit")
        materials(folder)
        slk = os.path.join(kit, "slk.py")
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}), \
                mock.patch.object(LB, "_sheet_backends", return_value=["pdfkit", "chromium"]), \
                mock.patch.object(LB, "_compose", side_effect=self._fake_compose({"pdfkit", "chromium"})):
            r, lines = self.run_digest(folder, kit)
        self.assertTrue(r["ok"], "library.json is written: the assistant goes on with --look")
        p = [x for x in r["problems"] if "not made" in x["note"]]
        self.assertEqual(len(p), 1, r["problems"])
        self.assertIn("tried pdfkit, chromium", p[0]["note"])
        self.assertIn("python3 %s digest --look" % slk, p[0]["fix"], "the kit in full, a way to go on")
        self.assertIn("never ask the parent", p[0]["fix"])
        self.assertNotIn("--force", p[0]["fix"], "running the same failing tool again fixes nothing")
        self.assertTrue(lines[-1].startswith("DIGEST OK") and "missing" in lines[-1], lines[-1])
        # the next digest (nothing changed in the folder) makes the missing sheets: no --force needed
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}), \
                mock.patch.object(LB, "_sheet_backends", return_value=["pdfkit", "chromium"]), \
                mock.patch.object(LB, "_compose", side_effect=self._fake_compose({"pdfkit"})):
            r2, lines2 = self.run_digest(folder, kit)
        for s in r2["manifest"]["sources"]:
            self.assertTrue(s["sheets"], s["id"])
        self.assertNotIn("missing", lines2[-1])

    def test_ids_are_sticky_and_a_changed_file_is_read_again(self):
        folder, kit = os.path.join(self.tmp, "m"), os.path.join(self.tmp, "kit")
        materials(folder)
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            r1, _ = self.run_digest(folder, kit)
            book = LB.source(r1["manifest"], "history-book")
            # a new PDF whose name sorts first never takes the id the plan uses
            write(os.path.join(folder, "تاريخ", "أطلس.pdf"), vector_pdf())
            r2, _ = self.run_digest(folder, kit)
            src = {s["id"]: s for s in r2["manifest"]["sources"]}
            self.assertEqual(src["history-book"]["path"], book["path"])
            self.assertEqual(src["history-book-2"]["path"], "تاريخ/أطلس.pdf")
            # renamed: the same content keeps its id
            os.rename(os.path.join(folder, book["path"]), os.path.join(folder, "تاريخ", "كتاب التاريخ.pdf"))
            r3, _ = self.run_digest(folder, kit)
            self.assertEqual(LB.source(r3["manifest"], "history-book")["path"], "تاريخ/كتاب التاريخ.pdf")
            # a photo changed in place: hashed again, its source's sheets signature changes
            ex = LB.source(r3["manifest"], "science-exams")
            time.sleep(0.02)
            write(os.path.join(folder, "Sciences", "devoirs", "x.jpeg"), JPEG + b"\x03\x04")
            os.utime(os.path.join(folder, "Sciences", "devoirs", "x.jpeg"), (time.time() + 5, time.time() + 5))
            r4, _ = self.run_digest(folder, kit)
            ex2 = LB.source(r4["manifest"], "science-exams")
            self.assertNotEqual(ex["files"][0]["sha1"], ex2["files"][0]["sha1"])
            self.assertNotEqual(ex["sig"], ex2["sig"])

    def test_the_kit_and_big_folders_are_never_digested(self):
        folder = os.path.join(self.tmp, "m")
        materials(folder)
        kit = os.path.join(folder, "StudyLoop")  # the folder holds the kit: its own sheets are never read
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            write(os.path.join(kit, "library", "sheets", "history-book-01.jpg"), JPEG + b"\x09")
            r, _ = self.run_digest(folder, kit)
            paths = [f["path"] for s in r["manifest"]["sources"] for f in s.get("files") or []]
            self.assertFalse([p for p in paths if p.startswith("StudyLoop/")], paths)
            with mock.patch.object(LB, "MAX_FILES", 3):
                r, lines = self.run_digest(folder, os.path.join(self.tmp, "kit2"))
            self.assertFalse(r["ok"])
            self.assertIn("not one child's revision", lines[-1])
            self.assertIn("fix:", "\n".join(lines))
            home = os.path.join(self.tmp, "home")
            os.makedirs(os.path.join(home, "Downloads"))
            with mock.patch.dict(os.environ, {"HOME": home}):
                for f in (home, os.path.join(home, "Downloads")):
                    r, lines = self.run_digest(f, os.path.join(self.tmp, "kit3"))
                    self.assertFalse(r["ok"], f)
                    self.assertIn("ONE folder", "\n".join(lines))
                self.assertIsNone(LB._too_broad(os.path.join(home, "Downloads", "revision")))

    def test_moved_folder_keeps_the_plan_another_folder_sets_it_aside(self):
        folder, kit = os.path.join(self.tmp, "m"), os.path.join(self.tmp, "kit")
        materials(folder)
        notes = []
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            LB.digest(folder, kit=kit, say=notes.append)
            plan = os.path.join(kit, "library", "plan.json")
            write(plan, json.dumps(good_plan()).encode())
            moved = os.path.join(self.tmp, "moved")
            shutil.move(folder, moved)
            r = LB.digest(moved, kit=kit, say=notes.append)
            self.assertTrue(r["ok"])
            self.assertTrue(os.path.isfile(plan), "the same books elsewhere: the plan stays")
            self.assertIn("the folder moved", "\n".join(notes))
            other = os.path.join(self.tmp, "other")
            write(os.path.join(other, "Histoire", "livre.pdf"), vector_pdf())
            r = LB.digest(other, kit=kit, say=notes.append)
            self.assertFalse(os.path.isfile(plan))
            self.assertEqual(r["plan_set_aside"], os.path.join(kit, "library", "plan.old.json"))
            self.assertTrue(os.path.isfile(r["plan_set_aside"]))
            self.assertIn("write a new plan", "\n".join(notes))

    def test_not_a_folder(self):
        r, lines = self.run_digest(os.path.join(self.tmp, "nothing"), self.tmp)
        self.assertFalse(r["ok"])
        self.assertIn("fix:", "\n".join(lines))

    def test_look_and_copy_pages(self):
        folder, kit = os.path.join(self.tmp, "m"), os.path.join(self.tmp, "kit")
        materials(folder)
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            self.run_digest(folder, kit)
            r = LB.look("history-book:2-3", kit=kit)
            self.assertTrue(r["ok"], r)
            self.assertEqual([os.path.basename(f) for f in r["files"]], ["history-book-p002.jpg", "history-book-p003.jpg"])
            r = LB.look("history-book:1", kit=kit)
            self.assertEqual(os.listdir(os.path.join(kit, "library", "look")), ["history-book-p001.jpg"], "one copy only")
            self.assertFalse(LB.look("history-book:1-9", kit=kit)["ok"])
            unit = os.path.join(kit, "subjects", "history", "t1")
            r = LB.copy_pages(["history-book:1-2", "history-exams:1"], unit, kit=kit)
            self.assertEqual(r["problems"], [])
            self.assertEqual(sorted(os.listdir(os.path.join(unit, "sources"))),
                             ["history-book-p001.jpg", "history-book-p002.jpg", "history-exams-p001.jpg"])
            r = LB.copy_pages(["history-book:1-2"], unit, kit=kit)
            self.assertEqual((r["copied"], len(r["skipped"])), ([], 2))
            r = LB.copy_pages(["history-book:9", "nope:1", "bad"], unit, kit=kit)
            self.assertEqual(len(r["problems"]), 3)
            self.assertTrue(all("fix:" in p for p in r["problems"]))
            r = LB.copy_pages(["arabic-activity:1"], unit, kit=kit)
            self.assertIn("could not become pictures", r["problems"][0])
            # page 0 is no page (never the last photo, never the back cover)
            for spec in ("history-exams:0", "history-book:0", "history-book:0-2"):
                r = LB.look(spec, kit=kit)
                self.assertFalse(r["ok"], spec)
                self.assertIn("from 1", r["note"])
            self.assertTrue(LB.copy_pages(["history-book:0"], unit, kit=kit)["problems"])


# ------------------------------------------------------------------ the plan

def good_plan():
    return {"slk": 1, "kind": "plan", "lang": "ar", "exam_date": "2026-12-14",
            "teacher": {"source": "photos:1", "notes": ["«مكتوبة»"]},
            "subjects": [
                {"id": "history", "books": ["history-book"], "exam_formats": {"match": 3, "truefalse": 2},
                 "exams": {"sources": ["history-exams"], "topics": [
                     {"id": "time", "title": "الماضي والحاضر", "skills": ["أميّز الماضي من الحاضر"],
                      "formats": ["match", "truefalse"], "weight": 3, "seen": ["history-exams:1"]},
                     {"id": "timeline", "title": "الخط الزمني", "skills": ["أرتّب الأحداث على الخط الزمني"],
                      "formats": ["sequence"], "weight": 2}]},
                 "lessons": [{"unit": "t1-time", "title": "الزمن", "pages": ["history-book:1-2"], "on_exam": True,
                              "requirements": ["مكتوبة"], "exam_topics": ["time"]},
                             {"unit": "t1-line", "title": "الخط الزمني", "pages": "history-book:3",
                              "exam_topics": ["timeline"]}]},
                {"id": "arabic", "books": ["arabic-book", "arabic-activity"],
                 "lessons": [{"unit": "u1-brothers", "title": "الأخوان", "pages": ["arabic-book:1-2", "arabic-activity:1"]}]}],
            "order": ["arabic/u1-brothers", "history/t1-time"]}


class PlanTest(TmpCase):
    def setUp(self):
        super().setUp()
        self.folder, self.kit = os.path.join(self.tmp, "m"), os.path.join(self.tmp, "kit")
        materials(self.folder)
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            LB.digest(self.folder, kit=self.kit, say=lambda s: None)
        self.man = LB.read_manifest(self.kit)

    def test_every_subject_with_a_book_is_planned(self):
        plan = good_plan()
        plan["subjects"] = plan["subjects"][:1]  # the teacher's list names history only: arabic left out
        plan["order"] = ["history/t1-time"]
        r = LB.check_plan(plan, self.man, kit=self.kit)
        self.assertFalse(r["ok"])
        p = [x for x in r["problems"] if x["path"] == "subjects"]
        self.assertEqual(len(p), 1, r["problems"])
        self.assertIn("arabic", p[0]["note"])
        self.assertIn('"on_list": false', p[0]["fix"])

    def test_a_good_plan(self):
        r = LB.check_plan(good_plan(), self.man, kit=ROOT)
        self.assertTrue(r["ok"], r["problems"])
        self.assertEqual((r["subjects"], r["lessons"], r["on_exam"]), (2, 3, 3))
        notes = " ".join(w["note"] for w in r["warnings"])
        self.assertNotIn("exam formats", notes, "arabic has no exams: planned from the book's content, never a warning")
        self.assertNotIn("exams", " ".join(p["path"] for p in r["warnings"]))
        self.assertEqual(LB.check_lines(r)[-1], "PLAN OK 2 subjects, 3 lessons (3 on the exam), every exam topic prepared (2)")
        order = [l["path"] for l in LB.lessons_in_order(good_plan())]
        self.assertEqual(order, ["subjects/arabic/u1-brothers", "subjects/history/t1-time", "subjects/history/t1-line"])
        self.assertEqual(LB.lessons_in_order(good_plan())[2]["pages"], ["history-book:3"])

    def test_problems_have_fix_lines(self):
        p = good_plan()
        p["exam_date"] = "14/12/2026"
        p["subjects"][0]["lessons"].append({"unit": "t1-time", "title": "x", "pages": ["history-book:9"]})
        p["subjects"][0]["lessons"].append({"unit": "T 2", "title": "x", "pages": ["history-book:1"]})
        p["subjects"][0]["exam_formats"] = {"fill": 2, "match": 9}
        p["subjects"][1]["books"] = ["nope"]
        p["subjects"].append({"id": "astrology", "lessons": [{"unit": "a", "title": "a", "pages": ["zz:1"]}]})
        p["order"] = ["history/t1-time", "history/t1-time", "x/y"]
        r = LB.check_plan(p, self.man, kit=ROOT)
        self.assertFalse(r["ok"])
        text = "\n".join(LB.check_lines(r))
        for want in ("exam_date", "t1-time is used twice", "history-book has 3 pages", "'T 2'", "fill is not a question type",
                     "expected a weight from 0 to 5", "'nope' is not a source", "astrology is not a subject",
                     "no source zz", "is there twice", "'x/y' is not a lesson"):
            self.assertIn(want, text)
        self.assertEqual(text.count("fix:"), len(r["problems"]) + sum(1 for w in r["warnings"] if w["fix"]))
        self.assertTrue(text.endswith("PLAN NOT OK: %d problem(s)" % len(r["problems"])))
        self.assertNotIn("callout", text, "only question types are offered as exam formats")

    def test_malformed_plans_give_fix_lines_never_a_crash(self):
        p = good_plan()
        p["lang"] = []
        p["subjects"][0]["books"] = [["history-book"]]
        p["order"] = [["history", "t1-time"], "history/t1-time"]
        p["subjects"][1]["lessons"][0]["pages"] = 12
        p["subjects"].append({"id": "science", "lessons": 1})
        r = LB.check_plan(p, self.man, kit=ROOT)
        self.assertFalse(r["ok"])
        text = "\n".join(LB.check_lines(r))
        for want in ("lang", "['history-book'] is not a source", "order[0]", "expected the lesson's pages", "(science).lessons", "expected a list of lessons"):
            self.assertIn(want, text)
        self.assertEqual(text.count("fix:"), len(r["problems"]) + sum(1 for w in r["warnings"] if w["fix"]))
        for bad in (p, {"subjects": 3, "order": 4}, {"subjects": [{"id": "history", "lessons": [{"unit": "a", "pages": [3],
                                                                                           "requirements": 7}]}]}):
            LB.lessons_in_order(bad)  # never raises
        self.assertEqual([l["unit"] for l in LB.lessons_in_order(p)], ["t1-time", "t1-line", "u1-brothers"])
        self.assertEqual(LB.lessons_in_order(p)[2]["pages"], [])

    def test_teacher_source_missing_pages_and_unlisted_subjects(self):
        p = good_plan()
        p["teacher"]["source"] = "list:1"
        r = LB.check_plan(p, self.man, kit=ROOT)
        text = "\n".join(LB.check_lines(r))
        self.assertIn("the library has no source list", text)
        self.assertIn('"photos:1"', text, "the fix names the id digest printed")
        p["teacher"]["source"] = "photos:2"
        self.assertIn("photos has 1", "\n".join(LB.check_lines(LB.check_plan(p, self.man, kit=ROOT))))
        p = good_plan()
        p["subjects"][0]["lessons"][1]["pages"] = []        # on the teacher's list, not in this edition of the book
        p["subjects"][1]["on_list"] = False                 # the teacher's list does not name Arabic
        p["subjects"][1]["lessons"][0]["pages"] = ["arabic-book:2"]
        r = LB.check_plan(p, self.man, kit=ROOT)
        self.assertTrue(r["ok"], r["problems"])
        warns = " ".join(w["note"] for w in r["warnings"])
        self.assertIn("no pages: the lesson is not in these books", warns)
        self.assertIn("1 book page", warns)
        self.assertEqual(r["on_exam"], 2, "an unlisted subject's lessons are not counted as on the exam")
        self.assertEqual([l["on_exam"] for l in LB.lessons_in_order(p)], [None, True, True])
        p["subjects"][1]["on_list"] = "no"
        self.assertIn("on_list", "\n".join(LB.check_lines(LB.check_plan(p, self.man, kit=ROOT))))

    def test_no_library_no_plan(self):
        self.assertIn("digest", LB.check_plan({}, None)["problems"][0]["fix"])
        self.assertIn("card plan", LB.check_plan(None, self.man)["problems"][0]["fix"])
        self.assertFalse(LB.check_plan([1], self.man)["ok"])

    def test_status_weights_and_the_check_sheet(self):
        os.makedirs(os.path.join(self.kit, "library"), exist_ok=True)
        with open(os.path.join(self.kit, "library", "plan.json"), "w", encoding="utf-8") as fh:
            json.dump(good_plan(), fh, ensure_ascii=False)
        self.assertEqual(LB.lesson_status(self.kit, "history", "t1-time"), "todo")
        unit = os.path.join(self.kit, "subjects", "history", "t1-time")
        os.makedirs(unit)
        with open(os.path.join(unit, "state.json"), "w") as fh:
            json.dump({"stage": "sources"}, fh)
        self.assertEqual(LB.lesson_status(self.kit, "history", "t1-time"), "making")
        with open(os.path.join(unit, "state.json"), "w") as fh:
            json.dump({"stage": "pack"}, fh)
        self.assertEqual(LB.lesson_status(self.kit, "history", "t1-time"), "ready")
        with mock.patch.object(LB, "_components", return_value=["match", "truefalse", "cloze"]):
            self.assertEqual(LB.plan_weights("history", kit=self.kit), {"match": 3.0, "truefalse": 2.0})
            self.assertIsNone(LB.plan_weights("arabic", kit=self.kit))
            import slk_cmd_summary as SUM
            lesson = os.path.join(unit, "lesson.json")
            shutil.copyfile(os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json"), lesson)
            self.assertEqual(SUM.exam_weights(lesson), {"match": 3.0, "truefalse": 2.0})
            w = SUM.write_page(lesson, os.path.join(unit, "check.html"), "t1", mode="sheet", recipe="check")
            self.assertEqual(w["weights"], {"match": 3.0, "truefalse": 2.0})
            with open(w["html"], encoding="utf-8") as fh:
                self.assertIn('"weights":{"match":3.0,"truefalse":2.0}', fh.read().replace(" ", ""))
            w = SUM.write_page(lesson, os.path.join(unit, "summary.html"), "t1")
            self.assertIsNone(w["weights"], "the summary's practice sheet is not the exam")
        self.assertIsNone(SUM.exam_weights(os.path.join(self.tmp, "lesson.json")), "a lesson outside subjects/")

    def test_make_pages_and_the_plan_pages(self):
        import slk_cmd_make as MK
        os.makedirs(os.path.join(self.kit, "library"), exist_ok=True)
        with open(os.path.join(self.kit, "library", "plan.json"), "w", encoding="utf-8") as fh:
            json.dump(good_plan(), fh, ensure_ascii=False)

        def make(unit, *extra):
            p = argparse.ArgumentParser()
            MK._add_args(p)
            args = p.parse_args([os.path.join(self.kit, "subjects", *unit.split("/"))] + list(extra) + ["--no-serve", "--no-open"])
            out = []
            with mock.patch.object(MK, "ROOT", self.kit), mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
                res = MK.make(args, say=out.append)
            return res, "\n".join(out)

        res, out = make("history/t1-x", "--pages", "history-book:2-3")
        self.assertTrue(res["ok"], out)
        self.assertEqual(res["stage"], "sources")
        self.assertIn("sources/history-book-p002.jpg  120 x 160 px", out)
        with open(os.path.join(self.kit, "subjects", "history", "t1-x", "state.json")) as fh:
            st = json.load(fh)
        self.assertEqual(st["pages"], ["history-book:2-3"])
        # no --pages, nothing in sources/: the plan's pages for this unit
        res, out = make("history/t1-time")
        self.assertIn("the pages of the plan for this unit: history-book:1-2", out)
        self.assertEqual(sorted(os.listdir(os.path.join(self.kit, "subjects", "history", "t1-time", "sources"))),
                         ["history-book-p001.jpg", "history-book-p002.jpg"])
        self.assertIn("card --lesson", out)
        self.assertIn("python3 %s make %s" % (os.path.join(ROOT, "slk.py"), os.path.join(self.kit, "subjects", "history", "t1-time")),
                      out.replace(os.path.join(self.kit, "slk.py"), os.path.join(ROOT, "slk.py")))
        # a plan with a malformed lesson never stops make (plan check names it)
        with open(os.path.join(self.kit, "library", "plan.json"), "w", encoding="utf-8") as fh:
            json.dump({"subjects": [{"id": "history", "lessons": 1, "pages": 12}], "lang": []}, fh)
        res, out = make("history/t1-z")
        self.assertTrue(res["ok"], out)
        res, out = make("history/t1-y", "--pages", "history-book:7")
        self.assertFalse(res["ok"])
        self.assertIn("PACK NOT OK: pages", out)
        self.assertIn("fix:", out)


class CommandsTest(unittest.TestCase):
    def test_card_plan(self):
        import slk_cmd_card as CC
        p = argparse.ArgumentParser()
        CC._add_args(p)
        buf = io.StringIO()
        with redirect_stdout(buf):
            self.assertEqual(CC.run(p.parse_args(["plan"])), 0)
        text = buf.getvalue()
        for want in ("plan.json", "exam_formats", "BIG number", "صح أم خطأ -> truefalse", "plan check", "requirements"):
            self.assertIn(want, text)
        self.assertLess(len(text), 4000, "a short card")

    def test_doctor_pdf_note(self):
        import slk_cmd_doctor as D
        c = D.check_pdf()
        self.assertEqual(c["id"], "pdf")
        self.assertIn(c["status"], ("ok", "note"))
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            c = D.check_pdf()
            self.assertEqual(c["status"], "note")
            self.assertIn("scanned", c["note"])

    def test_commands_are_registered(self):
        import slk
        names = set(slk._discover())
        self.assertTrue({"digest", "plan"} <= names)

    def test_library_is_private(self):
        with open(os.path.join(ROOT, ".gitignore"), encoding="utf-8") as fh:
            self.assertIn("/library/", fh.read().split())


if __name__ == "__main__":
    unittest.main()
