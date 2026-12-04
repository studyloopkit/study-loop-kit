"""Study Loop Kit - the default pack (contract section 8.13): book pictures (tools/slk_media.py), `slk.py film` (one
script, no storyboard), `slk.py film-check`, `slk.py sheet`, `slk.py make` (the unit folder, index.html, state.json),
and the app server listing a lesson's film. Photos here are tiny PNGs made by the test (never a real book page).
With a Chromium browser on the machine, one test also prints the PDFs and photographs the film (skipped otherwise)."""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import shutil
import struct
import sys
import tempfile
import threading
import unittest
import zlib
from contextlib import redirect_stdout
from urllib.request import urlopen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_chromium as C  # noqa: E402
import slk_cmd_film as CF  # noqa: E402
import slk_cmd_film_check as FC  # noqa: E402
import slk_cmd_make as MK  # noqa: E402
import slk_cmd_serve as SV  # noqa: E402
import slk_media as M  # noqa: E402

LESSON = os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")


def png(w: int, h: int) -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + bytes([200, 180, 150]) * w for _ in range(h))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def unit_with(tmp: str, script_beats=None, lesson_edit=None) -> str:
    unit = os.path.join(tmp, "subjects", "history", "t1-d1")
    os.makedirs(os.path.join(unit, "sources"))
    with open(os.path.join(unit, "sources", "p21.png"), "wb") as fh:
        fh.write(png(120, 160))
    with open(LESSON, encoding="utf-8") as fh:
        lesson = json.load(fh)
    if lesson_edit:
        lesson_edit(lesson)
    with open(os.path.join(unit, "lesson.json"), "w", encoding="utf-8") as fh:
        json.dump(lesson, fh, ensure_ascii=False)
    beats = script_beats if script_beats is not None else [
        {"id": "b1", "items": [], "text": "اليَوْمَ نَتَعَلَّمُ الحَدَث."},
        {"id": "b2", "items": ["a7"], "media": {"image": "sources/p21.png", "crop": [10, 20, 60, 35], "alt": "صورة"},
         "text": "هذِهِ صورَةٌ مِنَ الكِتاب."},
        {"id": "b3", "items": ["a1"], "text": "نُصَنِّفُ الأَحْداث."},
        {"id": "b4", "items": [], "text": "تَذَكَّرْ ما تَعَلَّمْناه."}]
    with open(os.path.join(unit, "film-script.json"), "w", encoding="utf-8") as fh:
        json.dump({"slk": 1, "kind": "script", "lesson": lesson["id"], "beats": beats}, fh, ensure_ascii=False)
    return unit


def quiet(fn, *a, **k):
    buf = io.StringIO()
    with redirect_stdout(buf):
        r = fn(*a, **k)
    return r, buf.getvalue()


def make_args(unit: str, **kw) -> argparse.Namespace:
    d = {"unit": unit, "photos": None, "no_voice": True, "no_pdf": True, "no_frames": True, "no_serve": True,
         "no_open": True, "open": False, "port": 8765, "json": False}
    d.update(kw)
    return argparse.Namespace(**d)


class TestMedia(unittest.TestCase):
    def test_sizes_from_headers(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "a.png")
            with open(p, "wb") as fh:
                fh.write(png(31, 17))
            self.assertEqual(M.size(p), (31, 17))
            v = {"items": [{"media": {"image": "a.png", "crop": [0, 0, 50, 50]}}],
                 "beats": [{"media": [{"image": "a.png"}, {"image": "../x.png"}]}]}
            self.assertEqual(M.fill_sizes(v, tmp), 2)
            self.assertEqual(v["items"][0]["media"]["size"], [31, 17])
            self.assertNotIn("size", v["beats"][0]["media"][1])
            self.assertEqual(M.pictures(v), ["a.png", "../x.png"])
            self.assertEqual(M.page_urls(M.pictures(v), tmp, tmp), {"a.png": "a.png"})

    def test_safe_paths(self):
        for ok in ("sources/p.jpg", "p.png", "a b/c.jpg"):
            self.assertTrue(M.safe(ok), ok)
        for bad in ("../p.jpg", "/etc/p", "a/../../b", "C:\\x.jpg", "https://x/y.jpg", "", None):
            self.assertFalse(M.safe(bad), bad)


class TestFilmFromScript(unittest.TestCase):
    def test_script_becomes_film_with_pictures(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            r, text = quiet(CF.build, os.path.join(unit, "film-script.json"), voice=False)
            self.assertEqual(r["code"], 0, text)
            self.assertEqual(r["pictures"], 1)
            with open(os.path.join(unit, "film.json"), encoding="utf-8") as fh:
                film = json.load(fh)
            self.assertEqual(film["kind"], "film")
            b2 = film["outline"]["beats"][1]
            self.assertEqual(b2["media"][0]["size"], [120, 160])
            self.assertTrue(b2["intent"])
            self.assertEqual([b["id"] for b in film["narration"]["beats"]], ["b1", "b2", "b3", "b4"])
            with open(os.path.join(unit, "film.html"), encoding="utf-8") as fh:
                page = fh.read()
            data = json.loads(re.search(r"window\.SLK_FILM_PAGE = (.*?);</script>", page).group(1))
            self.assertEqual(data["pictures"], {"sources/p21.png": "sources/p21.png"})
            self.assertEqual([s["id"] for s in data["lesson"]["skills"]][:1], ["S1"])
            with open(os.path.join(unit, "film-script.json"), encoding="utf-8") as fh:
                self.assertEqual(json.load(fh)["beats"][1]["media"]["size"], [120, 160])

    def test_a_beat_without_text_or_with_a_pixel_crop_is_listed(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp, [{"id": "b1", "items": [], "text": "عُنْوان"},
                                   {"id": "b2", "items": ["a7"]},
                                   {"id": "b3", "items": [], "media": {"image": "sources/p21.png", "crop": [120, 300, 800, 500]},
                                    "text": "صورة"}])
            r, text = quiet(CF.build, os.path.join(unit, "film-script.json"), voice=False)
            self.assertEqual(r["code"], 1)
            self.assertIn("b2 text", text)
            self.assertIn("not in pixels", text)
            # the beat dropped for its crop is not reported a second time as "not a beat of the outline" (F4)
            self.assertNotIn("a beat of the outline", text)


class TestFilmCheck(unittest.TestCase):
    def check(self, beats, edit=None):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp, True)
        unit = unit_with(tmp, beats, edit)
        quiet(CF.build, os.path.join(unit, "film-script.json"), voice=False)
        return FC.run_check(unit, stills=False)

    def test_ok_film(self):
        r = self.check(None)
        self.assertTrue(r["ok"], r["findings"])
        self.assertEqual((r["beats"], r["pictures"]), (4, 1))

    def test_a_whole_page_photo_and_a_page_sized_crop(self):
        beats = [{"id": "b1", "items": [], "text": "عُنْوان"},
                 {"id": "b2", "items": [], "media": {"image": "sources/p21.png"}, "text": "صورَة."},
                 {"id": "b3", "items": ["a7"], "media": {"image": "sources/p21.png", "crop": [2, 2, 96, 96]},
                  "text": "صورَة. حَقيقَة."}]
        r = self.check(beats)
        got = {(f["rule"], f["level"]) for f in r["findings"]}
        self.assertIn(("no_crop", "warn"), got)
        self.assertIn(("big_crop", "warn"), got)
        self.assertTrue(r["ok"])
        unit = os.path.dirname(r["film"])
        strict = FC.run_check(unit, stills=False, strict=True)
        self.assertFalse(strict["ok"])
        self.assertEqual([f["beat"] for f in strict["findings"] if f["level"] == "fail"], ["b2"])

    def test_sync_warns_when_the_sentences_do_not_match_the_parts(self):
        r = self.check(None)  # b2: a picture and an item, one sentence
        sync = [f for f in r["findings"] if f["rule"] == "sync"]
        self.assertEqual([f["beat"] for f in sync], ["b2"])
        self.assertEqual(sync[0]["level"], "warn")
        beats = [{"id": "b1", "items": [], "text": "عُنْوان"},
                 {"id": "b2", "items": ["a7"], "media": {"image": "sources/p21.png", "crop": [10, 20, 60, 35]},
                  "text": "هذِهِ صورَةٌ مِنَ الكِتاب. وَهذِهِ حَقيقَة."}]
        self.assertEqual([f for f in self.check(beats)["findings"] if f["rule"] == "sync"], [])

    def _fake_browser(self, html):
        import slk_chromium as CC
        calls = []
        saved = (CC.find, CC.dom, CC.shot)

        def shot(page, out, w, h, query="", browser=None, budget_ms=8000):
            calls.append(query)
            with open(out, "wb") as fh:
                fh.write(png(4, 4))
            return {"ok": True, "note": ""}
        CC.find = lambda: "/fake/chrome"
        CC.dom = lambda page, query="", browser=None, budget_ms=8000: {"ok": True, "note": "", "html": html}
        CC.shot = shot
        self.addCleanup(lambda: setattr(CC, "find", saved[0]) or setattr(CC, "dom", saved[1]) or setattr(CC, "shot", saved[2]))
        return calls

    def test_a_page_that_draws_nothing_fails(self):
        r0 = self.check(None)
        unit = os.path.dirname(r0["film"])
        os.makedirs(os.path.join(unit, "frames"))
        with open(os.path.join(unit, "frames", "old-beat.png"), "wb") as fh:
            fh.write(png(2, 2))
        self._fake_browser("<html><body>error</body></html>")
        r = FC.run_check(unit)
        self.assertFalse(r["ok"])
        self.assertIn("not_drawn", [f["rule"] for f in r["findings"]])
        self.assertFalse(os.path.exists(os.path.join(unit, "frames", "old-beat.png")), "stills of an earlier run are removed")

    def test_a_browser_that_cannot_run_is_not_a_film_fault(self):
        r0 = self.check(None)
        unit = os.path.dirname(r0["film"])
        import slk_chromium as CC
        saved = (CC.find, CC.dom)
        self.addCleanup(lambda: setattr(CC, "find", saved[0]) or setattr(CC, "dom", saved[1]))
        CC.find = lambda: "/fake/chrome"
        CC.dom = lambda page, query="", browser=None, budget_ms=8000: {
            "ok": False, "html": "", "failed": True,
            "note": "the browser printed nothing (exit code 97: eval chromium broker: flag not allowed)"}
        r = FC.run_check(unit)
        self.assertTrue(r["ok"], r["findings"])
        ns = [f for f in r["findings"] if f["rule"] == "no_stills"]
        self.assertEqual([f["level"] for f in ns], ["warn"])
        self.assertIn("exit code 97", ns[0]["note"])  # the browser's own words reach the assistant
        self.assertNotIn("not_drawn", [f["rule"] for f in r["findings"]])
        self.assertEqual(r["frames"], [])

    def test_page_report_broken_picture_and_one_still_per_part(self):
        r0 = self.check(None)
        unit = os.path.dirname(r0["film"])
        rows = [{"beat": "b1", "part": 1, "at": 1, "letters": 9, "pictures": 0, "broken": 0},
                {"beat": "b2", "part": 1, "at": 0.4, "letters": 4, "pictures": 1, "broken": 1},
                {"beat": "b2", "part": 2, "at": 1, "letters": 30, "pictures": 0, "broken": 0},
                {"beat": "b3", "part": 1, "at": 1, "letters": 30, "pictures": 0, "broken": 0},
                {"beat": "b4", "part": 1, "at": 1, "letters": 30, "pictures": 0, "broken": 0}]
        esc = json.dumps(rows).replace("&", "&amp;").replace('"', "&quot;")
        calls = self._fake_browser('<pre id="fu-sheet-report" hidden="">%s</pre>' % esc)
        r = FC.run_check(unit)
        self.assertEqual([f["rule"] for f in r["findings"] if f["level"] == "fail"], ["broken_picture"])
        names = sorted(os.path.basename(x) for x in r["frames"])
        self.assertEqual(names, ["b1.png", "b2-1.png", "b2-2.png", "b3.png", "b4.png", "sheet.png"])
        self.assertIn("still=b2&at=0.4000", calls)

    def test_empty_beat_and_no_picture(self):
        r = self.check([{"id": "b1", "items": [], "text": "عُنْوان"}, {"id": "b2", "items": [], "text": "لا شَيْءَ هُنا"},
                        {"id": "b3", "items": ["a7"], "text": "حَقيقَة"}, {"id": "b4", "items": [], "text": "خُلاصَة"}])
        # (two warnings aside: the explain beats' parts, and an opening of three words that asks nothing)
        rules = sorted(f["rule"] for f in r["findings"] if f["rule"] not in ("teach_parts", "no_hook"))
        self.assertFalse(r["ok"])
        self.assertEqual(rules, ["empty", "no_picture"])
        self.assertTrue(all(f["fix"] for f in r["findings"]))

    def test_text_only_pages_that_teach_pass_with_a_warning(self):
        # a grammar page or a surah has no picture to show: teaching with the lesson's cards is enough
        r = self.check([{"id": "b1", "items": [], "text": "عُنْوان"}, {"id": "b2", "items": ["a7"], "text": "القاعِدَة."},
                        {"id": "b3", "items": ["a1"], "text": "نُصَنِّفُ الأَحْداث."}])
        np = [f for f in r["findings"] if f["rule"] == "no_picture"]
        self.assertEqual([f["level"] for f in np], ["warn"])
        self.assertIn("Never ask the parent", np[0]["fix"])
        self.assertNotIn("no_picture", [f["rule"] for f in r["findings"] if f["level"] == "fail"])

    def test_no_picture_and_no_teaching_still_fails(self):
        r = self.check([{"id": "b1", "items": [], "text": "عُنْوان"}, {"id": "b2", "items": ["a1"], "text": "نُصَنِّف."}])
        np = [f for f in r["findings"] if f["rule"] == "no_picture"]
        self.assertEqual([f["level"] for f in np], ["fail"])
        self.assertFalse(r["ok"])

    def test_item_picture_counts_and_missing_picture_fails(self):
        def edit(lesson):
            for it in lesson["items"]:
                if it["id"] == "a7":
                    it["media"] = {"image": "sources/p21.png", "crop": [0, 0, 50, 50]}
                if it["id"] == "a8":
                    it["media"] = {"image": "sources/gone.png"}
        r = self.check([{"id": "b1", "items": [], "text": "عُنْوان"}, {"id": "b2", "items": ["a7", "a8"], "text": "حَقيقَتان"}], edit)
        self.assertEqual([f["rule"] for f in r["findings"] if f["level"] == "fail"], ["picture_missing"])
        self.assertEqual(r["pictures"], 2)

    def test_unreadable(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "film.json")
            with open(p, "w") as fh:
                fh.write("{}")
            r = FC.run_check(p, stills=False)
            self.assertEqual(r["findings"][0]["rule"], "unreadable")


class TestMake(unittest.TestCase):
    def test_stage_sources_then_pack(self):
        with tempfile.TemporaryDirectory() as tmp:
            photos = os.path.join(tmp, "photos")
            os.makedirs(photos)
            with open(os.path.join(photos, "Page 21.PNG"), "wb") as fh:
                fh.write(png(40, 60))
            unit = os.path.join(tmp, "subjects", "history", "u1")
            r, text = quiet(MK.make, make_args(unit, photos=[photos]))
            self.assertTrue(r["ok"], text)
            self.assertEqual(r["stage"], "sources")
            self.assertIn("sources/page-21.png  40 x 60 px", text)
            self.assertIn("NEXT: write lesson.json and film-script.json", text)
            self.assertEqual(MK.read_state(unit)["stage"], "sources")
            # the same photo again: skipped, not copied twice
            r2, _ = quiet(MK.make, make_args(unit, photos=[os.path.join(photos, "Page 21.PNG")]))
            self.assertEqual(sorted(os.listdir(os.path.join(unit, "sources"))), ["page-21.png"])

    def test_pack_without_browser_or_server(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            r, text = quiet(MK.make, make_args(unit))
            self.assertTrue(r["ok"], text)
            self.assertEqual(r["stage"], "pack")
            for name in ("film.json", "film.html", "summary.html", "check.html", "index.html", "state.json"):
                self.assertTrue(os.path.isfile(os.path.join(unit, name)), name)
            st = MK.read_state(unit)
            self.assertEqual(st["parts"], {"lesson": "ok", "film": "ok", "pdf": "html-only", "index": "ok"})
            with open(os.path.join(unit, "index.html"), encoding="utf-8") as fh:
                idx = fh.read()
            self.assertIn('href="film.html"', idx)
            self.assertIn('href="summary.html"', idx)
            self.assertIn("check.html?part=key", idx)
            self.assertIn("PACK OK", text)
            with open(os.path.join(unit, "film-script.json"), encoding="utf-8") as fh:
                script = fh.read()
            # make wrote the picture sizes in, but a crop box stays on one line (the assistant can still edit it)
            self.assertIn('"crop": [10, 20, 60, 35]', script)
            self.assertIn('"size": [120, 160]', script)
            with open(os.path.join(unit, "check.html"), encoding="utf-8") as fh:
                data = json.loads(re.search(r"window\.SLK_SUMMARY_PAGE = (.*?);</script>", fh.read()).group(1))
            self.assertEqual((data["mode"], data["recipe"]), ("sheet", "check"))

    def test_the_film_for_the_child(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            with open(os.path.join(unit, "focus-script.json"), "w", encoding="utf-8") as fh:
                json.dump({"slk": 1, "kind": "script", "beats": [
                    {"id": "f1", "items": [], "text": "نُراجِعُ مَعًا."},
                    {"id": "f2", "items": ["a1"], "text": "الصَّوابُ هُنا."}]}, fh, ensure_ascii=False)
            r, text = quiet(MK.make, make_args(unit))
            self.assertTrue(r["ok"], text)
            self.assertTrue(os.path.isfile(os.path.join(unit, "focus.json")))
            self.assertEqual(MK.read_state(unit)["files"]["focus"], "focus.html")
            with open(os.path.join(unit, "index.html"), encoding="utf-8") as fh:
                self.assertIn('href="focus.html"', fh.read())
            srv = SV.make_server(os.path.dirname(unit), 0)
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            try:
                with urlopen("http://127.0.0.1:%d/api/lessons" % srv.server_address[1]) as resp:
                    self.assertEqual(json.loads(resp.read().decode("utf-8"))["lessons"][0]["focus"], "t1-d1/focus.json")
            finally:
                srv.shutdown()
                srv.server_close()

    def test_a_failing_step_stops_with_its_fix(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp, [{"id": "b1", "items": [], "text": "عُنْوان"}, {"id": "b2", "items": [], "text": "فارِغ"},
                                   {"id": "b3", "items": ["a7"], "text": "حَقيقَة"}])
            r, text = quiet(MK.make, make_args(unit))
            self.assertFalse(r["ok"])
            self.assertIn("PACK NOT OK: film-check", text)
            self.assertIn("fix:", text)
            self.assertEqual(MK.read_state(unit)["stage"], "incomplete")
            # a film problem never costs the parent the rest: printables + the unit's page are made, without the film
            for name in ("summary.html", "check.html", "index.html"):
                self.assertTrue(os.path.isfile(os.path.join(unit, name)), name)
            with open(os.path.join(unit, "index.html"), encoding="utf-8") as fh:
                self.assertNotIn('href="film.html"', fh.read())
            self.assertIn("READY (the rest of the pack)", text)
            self.assertEqual(MK.read_state(unit)["parts"]["film"], "fail")
            self.assertLess(text.index("READY (the rest"), text.index("PACK NOT OK"))
            os.remove(os.path.join(unit, "film-script.json"))
            os.remove(os.path.join(unit, "film.json"))
            r, text = quiet(MK.make, make_args(unit))
            self.assertIn("no film-script.json", text)

    def test_a_browser_that_cannot_print_gives_the_pages_that_print(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            saved = C.find
            self.addCleanup(lambda: setattr(C, "find", saved))
            C.find = lambda: os.path.join(tmp, "no-such-chrome")
            r, text = quiet(MK.make, make_args(unit, no_pdf=False))
            self.assertTrue(r["ok"], text)
            self.assertIn("the PDF files could not be made", text)
            self.assertEqual(MK.read_state(unit)["parts"]["pdf"], "html-only")
            with open(os.path.join(unit, "index.html"), encoding="utf-8") as fh:
                idx = fh.read()
            self.assertIn('href="summary.html"', idx)
            self.assertIn("check.html?part=key", idx)

    def test_the_unit_must_be_a_subjects_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            photos = os.path.join(tmp, "photos")
            os.makedirs(photos)
            with open(os.path.join(photos, "p.png"), "wb") as fh:
                fh.write(png(4, 4))
            for bad in (os.path.join(tmp, "history", "t2-u9"), "t2-u8", "subjects/history", "a/b/c/d"):
                r, text = quiet(MK.make, make_args(bad, photos=[photos]))
                self.assertFalse(r["ok"], bad)
                self.assertIn("PACK NOT OK: unit", text)
                self.assertIn("fix: python3 slk.py make subjects/", text)
            self.assertFalse(os.path.exists(os.path.join(tmp, "history")), "no photo copied outside subjects/")
        self.assertEqual(MK.unit_folder("history/t2-u1")["path"], os.path.join(MK.ROOT, "subjects", "history", "t2-u1"))
        self.assertEqual(MK.unit_folder("subjects/history/t2-u1")["path"], os.path.join(MK.ROOT, "subjects", "history", "t2-u1"))
        self.assertFalse(MK.unit_folder("../subjects/history/t2-u1")["ok"])

    def test_a_lesson_with_a_bom_and_trailing_commas(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            p = os.path.join(unit, "lesson.json")
            with open(p, encoding="utf-8") as fh:
                text = fh.read()
            with open(p, "w", encoding="utf-8") as fh:
                fh.write("\ufeff" + text[:-1] + ",}")
            r, text = quiet(MK.make, make_args(unit))
            self.assertTrue(r["ok"], text)
            self.assertIn("PACK OK", text)

    def test_a_photo_problem_is_not_pack_ok(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            r, text = quiet(MK.make, make_args(unit, photos=[os.path.join(tmp, "gone.jpg")]))
            self.assertFalse(r["ok"])
            self.assertIn("PACK NOT OK: photos", text)
            self.assertNotIn("PACK OK", text)
            self.assertNotEqual(MK.read_state(unit).get("stage"), "pack")

    def test_json_output_stays_one_object_with_a_voice_key(self):
        import slk_cmd_voice as CV
        import slk_voice as V
        saved = (CF.has_key, CV.keys_from, V.make_clips)
        CF.has_key = lambda env=None: True
        CV.keys_from = lambda env: ["test-key"]
        V.make_clips = lambda *a, **k: {"stop": "other", "made": 0, "requests": 1}
        try:
            with tempfile.TemporaryDirectory() as tmp:
                unit = unit_with(tmp)
                r, out = quiet(MK.run, make_args(unit, no_voice=False, json=True))
                j = json.loads(out)
                self.assertEqual(j["stage"], "pack")
                self.assertTrue(any("Narration:" in l for l in j["log"]), j["log"])
        finally:
            CF.has_key, CV.keys_from, V.make_clips = saved

    def test_the_voice_has_a_time_budget(self):
        import slk_cmd_video as VID
        import slk_cmd_voice as CV
        import slk_voice as V
        saved = (CV.keys_from, V.make_clips)
        CV.keys_from = lambda env: ["test-key"]

        def slow(lines, voice, have, save, post, sleep, **kw):
            sleep(22.0)
            return {"stop": None}
        V.make_clips = slow
        try:
            with tempfile.TemporaryDirectory() as tmp:
                args = argparse.Namespace(dry_run=False, env=None, voice=V.DEFAULT_VOICE, max_requests=None,
                                          file_only=True, budget_s=5)
                lines = [{"id": "b1", "spoken": "نَص", "lang": "ar", "key": "x"}]
                CV_present = CV.present
                CV.present = lambda adir, l: False
                try:
                    code, out = quiet(VID.make_voice, args, lines, tmp)
                finally:
                    CV.present = CV_present
                self.assertEqual(code, 3)
                self.assertIn("in the time allowed", out)
        finally:
            CV.keys_from, V.make_clips = saved

    def test_the_kit_page_opens_once(self):
        opened = []
        saved = MK.open_in_browser
        MK.open_in_browser = lambda p: opened.append(p) or True
        try:
            with tempfile.TemporaryDirectory() as tmp:
                unit = unit_with(tmp)
                _, first = quiet(MK.make, make_args(unit, no_open=False))
                self.assertIn("READY opened in the browser:", first)  # the assistant knows the parent sees it
                r, text = quiet(MK.make, make_args(unit, no_open=False))
                self.assertTrue(r["ok"], text)
                self.assertEqual(len(opened), 1)
                self.assertIn("already open", text)
                quiet(MK.make, make_args(unit, no_open=False, open=True))
                self.assertEqual(len(opened), 2)
        finally:
            MK.open_in_browser = saved

    def test_index_says_what_to_do_when_the_app_is_gone(self):
        html = MK.index_html({"lang": "ar", "title": "t"}, {"film": "film.html"}, "http://127.0.0.1:8765/app/", "/u")
        self.assertIn("إِنْ لَمْ يَنْفَتِحْ", html)

    def test_index_escapes_the_title(self):
        html = MK.index_html({"lang": "ar", "title": "<script>x</script>"}, {"film": "film.html"}, None, "/u")
        self.assertNotIn("<script>x", html)
        self.assertIn("&lt;script&gt;", html)


class TestServeFilm(unittest.TestCase):
    def test_lessons_list_their_film(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            quiet(CF.build, os.path.join(unit, "film-script.json"), voice=False)
            base = os.path.dirname(unit)
            srv = SV.make_server(base, 0)
            t = threading.Thread(target=srv.serve_forever, daemon=True)
            t.start()
            try:
                port = srv.server_address[1]
                with urlopen("http://127.0.0.1:%d/api/lessons" % port) as r:
                    j = json.loads(r.read().decode("utf-8"))
                self.assertEqual(j["lessons"][0]["film"], "t1-d1/film.json")
                with urlopen("http://127.0.0.1:%d/api/film?path=t1-d1/film.json" % port) as r:
                    self.assertEqual(json.loads(json.loads(r.read().decode("utf-8"))["text"])["kind"], "film")
                for bad in ("t1-d1/lesson.json", "../x/film.json"):
                    with self.assertRaises(Exception):
                        urlopen("http://127.0.0.1:%d/api/film?path=%s" % (port, bad))
            finally:
                srv.shutdown()
                srv.server_close()


def pdf_pages(path: str) -> int:
    with open(path, "rb") as fh:
        data = fh.read()
    return len(re.findall(rb"/Type\s*/Page(?![a-zA-Z])", data))


def _browser_works() -> bool:
    """A Chromium that can print here (a CI machine may have one its sandbox refuses): one tiny page to PDF."""
    if not C.find() or os.environ.get("SLK_BROWSER_TESTS", "1") == "0":
        return False
    with tempfile.TemporaryDirectory() as tmp:
        page = os.path.join(tmp, "p.html")
        with open(page, "w") as fh:
            fh.write("<!doctype html><p>ok</p>")
        return C.pdf(page, os.path.join(tmp, "p.pdf"), budget_ms=1000)["ok"]


@unittest.skipUnless(_browser_works(), "no Chromium browser that prints here")
class TestWithBrowser(unittest.TestCase):
    def test_pdfs_and_stills(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            r, text = quiet(MK.make, make_args(unit, no_pdf=False, no_frames=False))
            self.assertTrue(r["ok"], text)
            for name in ("summary.pdf", "check.pdf", "check-key.pdf", "frames/sheet.png", "frames/b2-1.png",
                         "frames/b2-2.png", "frames/b1.png"):
                p = os.path.join(unit, name)
                self.assertTrue(os.path.isfile(p) and os.path.getsize(p) > 1000, name)
            with open(os.path.join(unit, "check.pdf"), "rb") as fh:
                self.assertTrue(fh.read(5) == b"%PDF-")
            self.assertEqual(MK.read_state(unit)["parts"]["pdf"], "ok")
            # the child's test is short (one or two pages: mixed question types take more room than fill-ins) with
            # no key in it; the key file holds the key only
            self.assertIn(pdf_pages(os.path.join(unit, "check.pdf")), (1, 2))
            self.assertGreaterEqual(pdf_pages(os.path.join(unit, "check-key.pdf")), 1)
            sheet_dom = C.dom(os.path.join(unit, "check.html"), "part=sheet")["html"]
            key_dom = C.dom(os.path.join(unit, "check.html"), "part=key")["html"]
            self.assertTrue(sheet_dom and key_dom)
            self.assertNotEqual(sheet_dom, key_dom)

    def test_a_picture_that_does_not_load(self):
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            quiet(CF.build, os.path.join(unit, "film-script.json"), voice=False)
            os.remove(os.path.join(unit, "sources", "p21.png"))
            r = FC.run_check(unit)
            rules = [f["rule"] for f in r["findings"]]
            self.assertIn("picture_missing", rules)
            self.assertIn("broken_picture", rules)
            self.assertNotIn("not_drawn", rules)


if __name__ == "__main__":
    unittest.main()
