"""The films' illustrations and moments, Python side (contract section 8.23): the art packs' checks and bundle
(tools/slk_art.py), a unit's own art/ folder with its art.json, make's own choice by a tag match, the page's data,
the outline's "art" key (twin of app/core/film.js), the narration-driven moments of the rule table
(tools/slk_filmauto.py: sound_word, counted, key_words, auto_moments) and film-qa's raised standards."""
import contextlib
import io
import json
import os
import struct
import sys
import tempfile
import unittest
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_art as ART  # noqa: E402
import slk_cmd_film_qa as Q  # noqa: E402
import slk_film as F  # noqa: E402
import slk_filmauto as A  # noqa: E402
import slk_filmkit as FK  # noqa: E402

SVG = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160" width="120" height="160">'
       '<circle cx="60" cy="80" r="50" fill="#e2456c"/></svg>')


def png(w: int, h: int, alpha: bool = True) -> bytes:
    """A tiny valid PNG (RGBA or RGB), one colour."""
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    px = (b"\xe2\x45\x6c\xff" if alpha else b"\xe2\x45\x6c") * w
    raw = b"".join(b"\x00" + px for _ in range(h))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6 if alpha else 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def pack(folder: str, name: str = "tiny", **over) -> str:
    d = os.path.join(folder, name)
    os.makedirs(d)
    spec = {"name": name, "version": 1, "label": {"ar": "رُسوم", "fr": "Dessins", "en": "Drawings"},
            "about": "A tiny pack made by a test: one drawing.", "licence": {"name": "CC0", "credit": "a test"}, "drawing": True,
            "sprites": {"drop": {"file": "drop.svg", "size": [120, 160], "tags": {"ar": ["ماء", "قطرة"], "fr": ["eau", "goutte"], "en": ["water", "drop"]}}}}
    spec.update(over)
    with open(os.path.join(d, "pack.json"), "w", encoding="utf-8") as fh:
        json.dump(spec, fh, ensure_ascii=False)
    with open(os.path.join(d, "drop.svg"), "w", encoding="utf-8") as fh:
        fh.write(SVG)
    return d


LESSON = {"slk": 1, "kind": "lesson", "id": "dz/3ap/science/pulse", "title": "النَّبْضُ وَدَقّاتُ القَلْب", "lang": "ar", "dir": "rtl",
          "subject": "science", "skills": [{"id": "S1", "name": "أَقيسُ نَبْضي", "pages": "18-19"}],
          "items": [{"id": "k1", "skill": "S1", "type": "callout", "kind": "remember", "text": "النَّبْضُ = عَدَدُ دَقّاتِ القَلْبِ في دَقيقَةٍ واحِدَة."},
                    {"id": "k2", "skill": "S1", "type": "callout", "kind": "trick", "text": "إِصْبَعانِ عَلى المِعْصَم: السَّبّابَةُ وَالوُسْطى."},
                    {"id": "a1", "skill": "S1", "type": "choice", "question": "كَمْ نَبْضي؟", "options": ["60", "30"], "answer": "60"}]}


def outline(beats):
    return {"slk": 1, "kind": "outline", "lesson": LESSON["id"], "beats": [dict({"intent": "x"}, **b) for b in beats]}


class Packs(unittest.TestCase):
    def test_the_kits_own_pack_is_sound_and_bundled(self):
        self.assertEqual(ART.problems(), [])
        reg = ART.registry()
        self.assertIn("demo", reg)
        for name in ("heart", "child_sit_girl", "child_sit_boy", "child_sleep", "stopwatch", "fingers", "stethoscope"):
            sp = reg["demo"]["sprites"][name]
            self.assertEqual(list(ART.picture_size(os.path.join(ART.ART_DIR, "demo", sp["file"]))), sp["size"], name)
            for lang in ("ar", "fr", "en"):
                self.assertGreaterEqual(len(sp["tags"][lang]), 3, name)
        with open(os.path.join(ROOT, "app", "filmkit.js"), encoding="utf-8") as fh:
            js = fh.read()
        self.assertIn('SLK.filmkit.art["demo"]', js)
        self.assertIn('"heart": "data:image/svg+xml;base64,', js)
        self.assertIn(" * Art: demo@", js)

    def test_a_broken_pack_is_refused_with_what_to_fix(self):
        with tempfile.TemporaryDirectory() as tmp:
            pack(tmp)
            self.assertEqual(ART.problems(tmp), [])
            d = pack(tmp, "bad", drawing=False)
            with open(os.path.join(d, "drop.svg"), "w", encoding="utf-8") as fh:
                fh.write(SVG.replace("<circle", '<script>alert(1)</script><circle').replace("0 0 120 160", "0 0 100 100"))
            probs = "\n".join(ART.problems(tmp))
            self.assertIn("film/art/bad", probs)
            self.assertIn("drawing", probs)
            self.assertIn("a <script>", probs)
            self.assertIn("is not its viewBox (100 × 100)", probs)
            d2 = pack(tmp, "lost")
            os.remove(os.path.join(d2, "drop.svg"))
            self.assertIn("film/art/lost: sprite drop: drop.svg is not an SVG or PNG file of this folder", ART.problems(tmp))
            d3 = pack(tmp, "flat", sprites={"dot": {"file": "dot.png", "size": [40, 40], "tags": {"ar": ["نقطة"], "fr": ["point"], "en": ["dot"]}}})
            with open(os.path.join(d3, "dot.png"), "wb") as fh:
                fh.write(png(40, 40, alpha=False))
            self.assertIn("film/art/flat: sprite dot: dot.png has no transparent background", ART.problems(tmp))
            # the bundle leaves a broken pack out and keeps the good one; a page keeps only the sprites it shows
            parts, names = ART.bundle_parts(tmp)
            self.assertEqual(names, ["tiny@1"])
            self.assertEqual(ART.bundle_parts(tmp, only=["heart"])[1], [])
            self.assertEqual(ART.bundle_parts(tmp, only=["tiny/drop"])[1], ["tiny@1"])
            self.assertIn("data:image/svg+xml;base64,", "".join(parts))

    def test_the_card_lists_every_sprite(self):
        card = ART.card()
        self.assertIn('"art": [{"sprite": "<name>"}]', card)
        self.assertIn("  heart — heart, pulse", card)
        self.assertIn("art/ folder first", card)


class UnitArt(unittest.TestCase):
    def test_a_units_own_pictures_come_first_with_their_art_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(ART.unit_art(tmp), {})
            os.makedirs(os.path.join(tmp, "art"))
            with open(os.path.join(tmp, "art", "heart.png"), "wb") as fh:
                fh.write(png(6, 8))
            with open(os.path.join(tmp, "art", "my-cat.svg"), "w", encoding="utf-8") as fh:
                fh.write(SVG)
            with open(os.path.join(tmp, "art", "evil.svg"), "w", encoding="utf-8") as fh:
                fh.write(SVG.replace("<circle", "<script>x</script><circle"))
            with open(os.path.join(tmp, "art", "notes.txt"), "w") as fh:
                fh.write("x")
            with open(os.path.join(tmp, "art", "art.json"), "w", encoding="utf-8") as fh:
                json.dump({"sprites": {"heart": {"tags": {"ar": ["قلب"], "fr": ["coeur"], "en": ["heart"]}, "credit": "drawn at home", "source": "generated",
                                                 "glow": [0.5, 0.4], "beat": True, "faces": "front", "anchor": [2, 0]}}}, fh, ensure_ascii=False)
            own = ART.unit_art(tmp)
            self.assertEqual(sorted(own), ["heart", "my-cat"], "a drawing with a script is never shown")
            self.assertEqual(own["heart"]["size"], [6, 8])
            self.assertEqual(own["heart"]["source"], "generated")
            self.assertEqual(own["heart"]["credit"], "drawn at home")
            self.assertEqual(own["heart"]["glow"], [0.5, 0.4])
            self.assertNotIn("anchor", own["heart"], "a bad point is left out")
            self.assertEqual(own["my-cat"]["size"], [120, 160])
            self.assertEqual(own["my-cat"]["source"], "parent")
            page = ART.page_art(["heart", "stopwatch", "my-cat"], tmp, tmp)
            self.assertEqual(page["heart"], {"src": "art/heart.png", "size": [6, 8], "glow": [0.5, 0.4], "faces": "front", "beat": True, "credit": "drawn at home"})
            self.assertEqual(sorted(page), ["heart", "my-cat"], "a pack's sprite comes with the bundle, not by address")
            self.assertEqual(ART.missing(["heart", "stopwatch", "demo/heart", "nope", "other/heart"], tmp), ["nope", "other/heart"])
            # make prefers the unit's own picture of the same tags
            names = [c["name"] for c in ART.candidates(tmp, "ar")]
            self.assertEqual(names[:2], ["heart", "my-cat"])
            self.assertEqual(names.count("heart"), 1)


class AutoArt(unittest.TestCase):
    def pick(self, beats, texts, lesson=None, gender=None, base=None):
        o = outline(beats)
        got = ART.auto_art(o, lesson or LESSON, texts, base, gender)
        return o, dict(got)

    def test_drawings_whose_tags_the_voice_says(self):
        beats = [{"id": "b1", "items": []}, {"id": "b2", "items": ["k1"]}, {"id": "b3", "items": []},
                 {"id": "b4", "items": ["a1"]}, {"id": "b5", "items": ["k1", "k2"]}, {"id": "b6", "items": []}]
        texts = {"b1": "اليَوْمَ نَكْتَشِفُ القَلْب!", "b2": "هذا قَلْبُكِ يَدُقّ: هذا هُوَ النَّبْض.",
                 "b3": "ضَعي يَدَكِ عَلى صَدْرِكِ. هَلْ تَسْمَعينَ القَلْب؟", "b4": "كَمْ نَبْضُ القَلْب؟",
                 "b5": "القَلْبُ يَدُقّ. تَذَكَّري القَلْب.", "b6": "أَحْسَنْتِ! القَلْبُ يَدُقّ."}
        o, got = self.pick(beats, texts, gender="f")
        self.assertEqual(got["b2"], ["heart"])
        self.assertEqual(o["beats"][1]["art"], [{"sprite": "heart"}])
        self.assertEqual(got["b3"][0], "child_sit_girl", "the child's own gender; two drawings on a beat with no card")
        self.assertIn("heart", got["b3"])
        self.assertEqual(o["beats"][2]["art"][0], {"sprite": "child_sit_girl", "glow": True}, "a glow where the beat speaks of the heart")
        for bid in ("b1", "b4", "b5", "b6"):
            self.assertNotIn(bid, got, "never on the title, a question, two cards or the recap")
        self.assertEqual(self.pick(beats, texts, gender="m")[1]["b3"][0], "child_sit_boy")

    def test_never_by_one_stray_word_never_in_maths_never_over_named_art(self):
        other = dict(LESSON, title="الفِعْلُ الماضي", skills=[{"id": "S1", "name": "أَتَعَرَّفُ عَلى الفِعْل"}])
        beats = [{"id": "b1", "items": []}, {"id": "b2", "items": ["k1"]}, {"id": "b3", "items": []}]
        self.assertEqual(self.pick(beats, {"b2": "أُفَكِّرُ في الوَقْت."}, lesson=other)[1], {}, "one tag, and the lesson is not about it")
        self.assertEqual(self.pick(beats, {"b2": "نَعُدُّ الثَّواني في دَقيقَة."}, lesson=other)[1], {"b2": ["stopwatch"]}, "two tags of one picture")
        maths = dict(LESSON, subject="math")
        self.assertEqual(self.pick(beats, {"b2": "هذا قَلْبُكِ يَدُقّ: النَّبْض."}, lesson=maths)[1], {})
        named = [{"id": "b1", "items": []}, {"id": "b2", "items": ["k1"], "art": [{"sprite": "stopwatch"}]}, {"id": "b3", "items": ["k2"]}, {"id": "b4", "items": []}]
        self.assertEqual(self.pick(named, {"b3": "القَلْبُ يَدُقّ: النَّبْض."})[1], {}, "a script that names art keeps its own choice")
        busy = [{"id": "b1", "items": []}, {"id": "b2", "items": ["k1"], "effect": "spotlight"}, {"id": "b3", "items": []}]
        self.assertEqual(self.pick(busy, {"b2": "القَلْبُ يَدُقّ: النَّبْض."})[1], {}, "an effect that owns the board")

    def test_the_outline_keeps_art_as_the_js_reader_does(self):
        o = F.outline(json.dumps(outline([{"id": "b1", "items": [], "art": ["heart", {"sprite": "stopwatch", "size": 0.5, "nope": 1}, {"sprite": "../x"}]}])), lesson=LESSON)
        self.assertTrue(o["ok"])
        self.assertEqual(o["outline"]["beats"][0]["art"], [{"sprite": "heart"}, {"sprite": "stopwatch", "size": 0.5}])
        self.assertEqual([w["path"] for w in o["warnings"] if "illustration" in w["note"]], ["beats[0].art[2]"])
        self.assertEqual(ART.used(o["outline"], LESSON), ["heart", "stopwatch"])
        with_item = dict(LESSON, items=[dict(LESSON["items"][0], art=["fingers"])] + LESSON["items"][1:])
        self.assertEqual(ART.used(outline([{"id": "b1", "items": ["k1"]}]), with_item), ["fingers"], "an item's own art")


class Moments(unittest.TestCase):
    def test_what_the_narration_asks_for(self):
        self.assertEqual(A.sound_word("هَلْ تَسْمَعينَه؟ دُق، دُق، دُق!"), ("دُق", 3))
        self.assertEqual(A.sound_word("Toc, toc, toc, toc ! Qui est là ?"), ("Toc", 4))
        self.assertIsNone(A.sound_word("دُق، دُق. القَلْب."))
        self.assertIsNone(A.sound_word("2, 2, 2"))
        self.assertEqual(A.counted("نَعُدُّ: عَشَرَة، عِشْرون، ثَلاثون، أَرْبَعون! إِذَنْ ثَمانونَ في الدَّقيقَة!", "ar"),
                         {"from": 10, "to": 40, "step": 10, "equals": "80 = 2 × 40"})
        self.assertEqual(A.counted("dix, vingt, trente, quarante", "fr"), {"from": 10, "to": 40, "step": 10})
        self.assertEqual(A.counted("2, 4, 6, 8 then 16", "en"), {"from": 2, "to": 8, "step": 2, "equals": "16 = 2 × 8"})
        self.assertIsNone(A.counted("في 30 ثانِيَة، 40 دَقَّة", "ar"), "numbers apart are not a count")
        self.assertIsNone(A.counted("10, 20", "en"))
        self.assertEqual(A.key_words(LESSON["items"][1]), "السَّبّابَةُ وَالوُسْطى")
        self.assertIsNone(A.key_words(LESSON["items"][0]))
        self.assertIsNone(A.key_words({"text": "حيلَتي: أَعُدُّ الدَّقّاتِ في 30 ثانِيَة ثُمَّ أَضْرِبُ العَدَدَ في 2."}), "too long to be key words")

    def test_the_rule_table_stages_them(self):
        beats = [{"id": "b1", "items": []}, {"id": "b2", "items": []}, {"id": "b3", "items": []}, {"id": "b4", "items": ["k2"]},
                 {"id": "b5", "items": ["a1"]}, {"id": "b6", "items": ["k1"]}, {"id": "b7", "items": ["k1"]}, {"id": "b8", "items": []}]
        texts = {"b1": "العُنْوان.", "b2": "هَلْ تَسْمَعينَه؟ دُق، دُق، دُق!", "b3": "نَعُدُّ: عَشَرَة، عِشْرون، ثَلاثون، أَرْبَعون! إِذَنْ ثَمانون!",
                 "b4": "ضَعي إِصْبَعَيْنِ هُنا.", "b5": "دُق، دُق، دُق: كَمْ؟", "b6": "قاعِدَة.", "b7": "قاعِدَة.", "b8": "أَحْسَنْتِ."}
        o = outline(beats)
        got = dict(A.auto_pick(o, LESSON, "f", texts))
        self.assertEqual(got["b2"], "sound_pills")
        self.assertEqual(o["beats"][1]["params"], {"word": "دُق", "count": 3})
        self.assertEqual(got["b3"], "counter")
        self.assertEqual(o["beats"][2]["params"], {"from": 10, "to": 40, "step": 10, "equals": "80 = 2 × 40"})
        self.assertEqual(got["b4"], "key_pill")
        self.assertEqual(o["beats"][3]["params"], {"words": ["السَّبّابَةُ وَالوُسْطى"]})
        self.assertNotIn("b5", got, "never on a question beat")
        # a path between two drawings, after the illustrations are chosen
        o2 = outline([{"id": "b1", "items": []}, {"id": "b2", "items": ["k1"], "art": [{"sprite": "heart"}, {"sprite": "child_sit_girl"}]}, {"id": "b3", "items": []}])
        self.assertEqual(A.auto_moments(o2, LESSON, {"b2": "مَعَ كُلِّ دَقَّة، يَخْرُجُ الدَّمُ إِلى الجِسْمِ كُلِّه."}), [("b2", "dot_trail")])
        self.assertEqual(o2["beats"][1]["params"], {"from": 0, "to": 1})
        o3 = outline([{"id": "b1", "items": []}, {"id": "b2", "items": ["k1"]}, {"id": "b3", "items": []}])
        self.assertEqual(A.auto_moments(o3, LESSON, {"b2": "يَخْرُجُ الدَّمُ إِلى الجِسْم."}), [], "no drawing, no path")

    def test_film_check_takes_a_scene_for_what_it_shows(self):
        import slk_cmd_film_check as CK
        self.assertTrue(CK._scene({"id": "b", "items": [], "art": [{"sprite": "heart"}]}))
        self.assertTrue(CK._scene({"id": "b", "items": [], "effect": "counter"}), "a moment that draws in its own room")
        self.assertFalse(CK._scene({"id": "b", "items": []}))
        self.assertFalse(CK._scene({"id": "b", "items": [], "effect": "wipe"}))
        # an illustration on the explain beat shows the thing, as a book picture does
        beats = [{"id": "b1", "items": []}, {"id": "b2", "items": ["k1", "k2"], "art": [{"sprite": "heart"}]}, {"id": "b3", "items": []}]
        self.assertEqual([f["rule"] for f in A.teach_findings(beats, LESSON)], [])
        beats[1].pop("art")
        f = A.teach_findings(beats, LESSON)
        self.assertEqual([x["rule"] for x in f], ["teach_parts"])
        self.assertIn("no book picture or illustration", f[0]["note"])

    def test_effects_say_their_room(self):
        fx = FK.registry()["effects"]
        self.assertEqual(fx["sound_pills"]["room"]["side"], "bottom")
        self.assertEqual(fx["counter"]["room"], {"side": "all"})
        self.assertTrue(fx["key_pill"]["room"]["wide"])
        self.assertTrue(fx["part_banner"]["top"])
        self.assertEqual(FK.problems(), [])


class FilmWithArt(unittest.TestCase):
    def test_make_picks_stages_and_the_page_carries_only_what_it_shows(self):
        import slk_cmd_film as CF
        with tempfile.TemporaryDirectory() as tmp:
            unit = os.path.join(tmp, "subjects", "science", "pulse")
            os.makedirs(os.path.join(unit, "art"))
            with open(os.path.join(unit, "lesson.json"), "w", encoding="utf-8") as fh:
                json.dump(dict(LESSON, version="1.0.0", digits="western"), fh, ensure_ascii=False)
            with open(os.path.join(unit, "art", "mascot.png"), "wb") as fh:
                fh.write(png(8, 10))
            with open(os.path.join(unit, "art", "art.json"), "w", encoding="utf-8") as fh:
                json.dump({"sprites": {"mascot": {"tags": {"ar": ["نبض", "قلب"], "fr": [], "en": []}, "source": "parent"}}}, fh, ensure_ascii=False)
            script = {"slk": 1, "kind": "script", "lesson": LESSON["id"], "beats": [
                {"id": "b1", "items": [], "text": "اليَوْمَ نَكْتَشِفُ النَّبْض!"},
                {"id": "b2", "items": ["k1"], "text": "هذا قَلْبُكِ يَدُقّ. عَدَدُ دَقّاتِهِ في دَقيقَةٍ هُوَ النَّبْض."},
                {"id": "b3", "items": [], "text": "ضَعي يَدَكِ عَلى صَدْرِكِ. هَلْ تَسْمَعينَه؟ دُق، دُق، دُق!"},
                {"id": "b4", "items": ["a1"], "text": "كَمْ نَبْضي في الدَّقيقَة؟"},
                {"id": "b5", "items": [], "text": "أَحْسَنْتِ! عَرَفْنا النَّبْض."}]}
            sp = os.path.join(unit, "film-script.json")
            with open(sp, "w", encoding="utf-8") as fh:
                json.dump(script, fh, ensure_ascii=False)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                r = CF.build(sp, voice=False, say=lambda s: buf.write(s + "\n"))
            self.assertTrue(r["ok"], buf.getvalue())
            self.assertIn("Illustrations picked by their tags:", buf.getvalue())
            with open(os.path.join(unit, "film.json"), encoding="utf-8") as fh:
                film = json.load(fh)
            beats = {b["id"]: b for b in film["outline"]["beats"]}
            self.assertEqual(beats["b3"]["effect"], "sound_pills")
            self.assertEqual(beats["b2"]["art"], [{"sprite": "mascot"}], "the unit's own picture before the pack's heart")
            self.assertNotIn("art", beats["b4"])
            with open(os.path.join(unit, "film.html"), encoding="utf-8") as fh:
                page = fh.read()
            import re
            data = json.loads(re.search(r"window\.SLK_FILM_PAGE = (.*?);</script>", page, re.S).group(1))
            self.assertEqual(data["art"], {"mascot": {"src": "art/mascot.png", "size": [8, 10]}}, "the unit's own picture, by address")
            self.assertIn("/* app/core/filmscene.js */", page)
            used = ART.used(film["outline"], LESSON)
            for name in ART.registry()["demo"]["sprites"]:
                self.assertEqual('"%s": "data:image/svg+xml;base64,' % name in page, name in used, name)
            # a sprite nobody has: one warning, the film still builds
            script["beats"][1]["art"] = [{"sprite": "unicorn"}]
            with open(sp, "w", encoding="utf-8") as fh:
                json.dump(script, fh, ensure_ascii=False)
            lines = []
            with contextlib.redirect_stdout(io.StringIO()):
                r2 = CF.build(sp, voice=False, say=lines.append)
            self.assertIn("warning art: no picture named «unicorn»", "\n".join(lines))
            self.assertTrue(os.path.isfile(r2["film_html"]))


class Standards(unittest.TestCase):
    def report(self, samples):
        return {"look": "clean", "beats": [{"beat": "b1", "samples": samples}], "caption": {"px": 39, "contrast": 15.2}}

    def s(self, **over):
        base = {"u": 0.5, "content": 80, "body": 60, "cards": 1, "ink": 9, "pics": 0, "small": [], "dashed": [], "ans": {}, "asking": [], "said": True,
                "roles": {}, "count": {}, "rlen": 0, "cover": 70, "up": 0}
        base.update(over)
        return base

    def rules(self, samples):
        return [f["rule"] for f in Q.findings(self.report(samples))]

    def test_the_type_scale(self):
        ok = self.s(roles={"rule": 60}, count={"rule": 1}, rlen=60)
        self.assertEqual(self.rules([ok] * 12), [])
        self.assertEqual(self.rules([self.s(roles={"rule": 50}, count={"rule": 1}, rlen=60)] * 12), ["small_rule"])
        self.assertEqual(self.rules([self.s(roles={"rule": 50}, count={"rule": 1}, rlen=200)] * 12), [], "a long rule may go down to 44")
        self.assertEqual(self.rules([self.s(roles={"rule": 46}, count={"rule": 2}, rlen=60)] * 12), [], "two cards are not each the subject")
        self.assertEqual(self.rules([self.s(roles={"rule": 40}, count={"rule": 3}, rlen=60)] * 12), ["small_rule"])
        self.assertEqual(self.rules([self.s(roles={"question": 54, "option": 46}, count={"option": 3})] * 12), [])
        self.assertEqual(self.rules([self.s(roles={"question": 48, "option": 46}, count={"option": 3})] * 12), ["small_question"])
        self.assertEqual(self.rules([self.s(roles={"question": 54, "option": 40}, count={"option": 4})] * 12), ["small_question"])
        self.assertEqual(self.rules([self.s(roles={"question": 54, "option": 36}, count={"option": 6})] * 12), [], "six options may go down to 33")
        self.assertEqual(self.rules([self.s(roles={"big": 150})] * 12), [])
        self.assertEqual(self.rules([self.s(roles={"big": 96})] * 12), ["small_key"])
        # sized where the narration ends: a card caught small while it flies in is not a small rule
        self.assertEqual(self.rules([self.s(roles={"rule": 20}, count={"rule": 1})] * 3 + [ok] * 9), [])

    def test_the_fill_and_honest_pictures(self):
        self.assertEqual(self.rules([self.s(cover=20)] * 12), ["sparse_board"])
        self.assertEqual(self.rules([self.s(cover=20)] * 9 + [self.s(cover=62)] * 3), [], "filled when the narration ends")
        self.assertEqual(self.rules([self.s(cover=62)] * 9 + [self.s(cover=20, said=False)] * 3), [], "the thinking time is not measured")
        self.assertEqual(self.rules([self.s(up=1.25)] * 12), [])
        f = Q.findings(self.report([self.s(up=2.4)] + [self.s()] * 11))
        self.assertEqual([x["rule"] for x in f], ["upscaled_picture"])
        self.assertIn("2.40 times", f[0]["note"])
        self.assertEqual(Q.MIN_TEXT_PX, 24)
        with open(os.path.join(ROOT, "app", "ui", "film.js"), encoding="utf-8") as fh:
            self.assertIn("var QA_MIN = 24;", fh.read())


if __name__ == "__main__":
    unittest.main()
