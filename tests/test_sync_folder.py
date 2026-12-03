"""Study Loop Kit - Stage 4 final fixes on the laptop side (contract section 8; plan 15.1 D5, E4; 15.3 hostile input).

    python3 -m unittest discover tests

`slk.py sync import` on a folder: a phone backup brings its lessons too (E4), copies kept in .slk-old never share a
name, a file moved to inbox/done never replaces an earlier one, the same marks resent are not recorded twice (D5).
`slk.py unpack` never writes outside the current folder whatever the lesson id says. Hostile replies (deep nesting,
thousands of object starts) are refused quickly, without a traceback.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_evidence as E  # noqa: E402
import slk_exchange as X  # noqa: E402
import slk_pack as P  # noqa: E402

with open(os.path.join(ROOT, "tests", "fixtures", "exchange", "scenario.json"), encoding="utf-8") as _fh:
    SC = json.load(_fh)
LES = SC["state"]["lessons"][0]
LID = LES["id"]


def write(path, value):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(value if isinstance(value, str) else json.dumps(value, ensure_ascii=False))


def slk(*args, cwd=None):
    return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), capture_output=True, text=True,
                          timeout=120, cwd=cwd)


def folder(tmp):
    write(os.path.join(tmp, "t1-d1.lesson.json"), LES)
    E.append_jsonl(os.path.join(tmp, "evidence.jsonl"), SC["state"]["events"])
    write(os.path.join(tmp, ".slk-sync.json"), {"child": SC["state"]["child"], "requests": SC["state"]["pending"]["requests"]})


def patch(lid, ids, skill="S3"):
    return {"slk": 1, "kind": "sync", "from": "assistant", "note": "x",
            "new_lessons": [{"extends": lid, "items": [{"id": i, "skill": skill, "type": "cloze",
                                                        "text": "الماضي زَمَنٌ {مَضى} " + i} for i in ids]}]}


class TestFolderFixes(unittest.TestCase):
    def test_old_copies_of_two_lesson_json_files_never_share_a_name(self):
        with tempfile.TemporaryDirectory() as tmp:
            a, b = dict(LES, title="ORIGINAL A"), dict(LES, id="dz/3ap/history/t1-d2", title="ORIGINAL B")
            write(os.path.join(tmp, "a", "lesson.json"), a)
            write(os.path.join(tmp, "b", "lesson.json"), b)
            write(os.path.join(tmp, "pa.json"), patch(a["id"], ["z1"]))
            write(os.path.join(tmp, "pb.json"), patch(b["id"], ["z2"]))
            r = slk("sync", "import", os.path.join(tmp, "pa.json"), os.path.join(tmp, "pb.json"), "--dir", tmp)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            old = sorted(os.listdir(os.path.join(tmp, ".slk-old")))
            self.assertEqual(old, ["a__lesson.1.0.0.json", "b__lesson.1.0.0.json"])
            with open(os.path.join(tmp, ".slk-old", old[0]), encoding="utf-8") as fh:
                self.assertIn("ORIGINAL A", fh.read())

    def test_E4_a_phone_backup_brings_its_lessons_into_the_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder(tmp)
            more = dict(LES, version="1.0.1", items=LES["items"] + [
                {"id": "c20", "skill": "S3", "type": "cloze", "text": "الماضي زَمَنٌ {مَضى}."}])
            other = {"slk": 1, "kind": "lesson", "id": "xx/3ap/test/links", "version": "1.0.0", "title": "Links",
                     "lang": "en", "skills": [{"id": "S1", "name": "Words"}],
                     "items": [{"id": "a1", "skill": "S1", "type": "cloze", "text": "Yesterday {was} Monday."}]}
            ev = dict(SC["state"]["events"][0], id="e-phone0000009", lesson="xx/3ap/test/links", skill="S1", item="a1",
                      component="cloze", t="2026-12-06T09:00:00Z")
            snap = {"slk": 1, "kind": "snapshot", "v": 2, "created": "2026-12-06T10:00:00Z",
                    "lessons": {LID: {"current": "1.0.1", "order": ["1.0.0", "1.0.1"],
                                      "versions": {"1.0.0": {"lesson": LES}, "1.0.1": {"lesson": more}}},
                                "xx/3ap/test/links": {"current": "1.0.0", "order": ["1.0.0"],
                                                      "versions": {"1.0.0": {"lesson": other}}}},
                    "events": SC["state"]["events"] + [ev], "requests": []}
            backup = {"slk": 1, "kind": "sync", "from": "app", "id": "s-phonebackup1", "events": snap["events"],
                      "requests": [], "answers": [], "new_lessons": [], "snapshot": snap}
            write(os.path.join(tmp, "inbox", "backup.json"), backup)
            r = slk("sync", "import", "--dir", tmp)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("new lessons: 1", r.stdout)
            self.assertIn("lessons updated: 1", r.stdout)
            self.assertIn("answers added: 1", r.stdout)
            lessons = {x["lesson"]["id"]: x["lesson"] for x in X.folder_lessons(tmp)}
            self.assertIn("xx/3ap/test/links", lessons)
            self.assertIn("c20", [i["id"] for i in lessons[LID]["items"]])

    def test_inbox_done_never_replaces_an_earlier_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder(tmp)
            for note in ("FIRST", "SECOND"):
                write(os.path.join(tmp, "inbox", "reply.json"), dict(patch(LID, ["k" + note[0]]), note=note))
                r = slk("sync", "import", "--dir", tmp)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            done = sorted(os.listdir(os.path.join(tmp, "inbox", "done")))
            self.assertEqual(done, ["reply-2.json", "reply.json"])
            with open(os.path.join(tmp, "inbox", "done", "reply.json"), encoding="utf-8") as fh:
                self.assertIn("FIRST", fh.read())

    def test_D5_the_same_marks_resent_with_another_note_are_not_recorded_twice(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder(tmp)
            marks = [{"lesson": LID, "item": "c%d" % i, "score": 1, "t": "2026-12-05T10:00:00Z"} for i in (1, 2, 3)]
            for note in ("one", "two"):
                write(os.path.join(tmp, "r-%s.json" % note), {"slk": 1, "kind": "sync", "from": "assistant",
                                                             "events": marks, "note": note})
            n0 = len(E.read_jsonl(os.path.join(tmp, "evidence.jsonl")))
            slk("sync", "import", os.path.join(tmp, "r-one.json"), "--dir", tmp)
            self.assertEqual(len(E.read_jsonl(os.path.join(tmp, "evidence.jsonl"))), n0 + 3)
            r = slk("sync", "import", os.path.join(tmp, "r-two.json"), "--dir", tmp)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertEqual(len(E.read_jsonl(os.path.join(tmp, "evidence.jsonl"))), n0 + 3)

    def test_H2_hostile_replies_are_refused_quickly_without_a_traceback(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder(tmp)
            deep = '{"slk":1,"kind":"sync","from":"assistant","new_lessons":[{"x":' + "[" * 3000 + "]" * 3000 + "}]}"
            write(os.path.join(tmp, "deep.json"), deep)
            r = slk("sync", "import", os.path.join(tmp, "deep.json"), "--dir", tmp)
            self.assertEqual(r.returncode, 1)
            self.assertNotIn("Traceback", r.stderr)
            self.assertIn("does not look like an answer", r.stdout)
            t0 = time.time()
            self.assertFalse(X.read('{"slk":1,' * 2000)["ok"])
            self.assertLess(time.time() - t0, 5.0)


def slkpack(lesson):
    return P.zip_bytes([{"path": "lesson.json", "data": json.dumps(lesson).encode("utf-8")}])


class TestUnpackFolder(unittest.TestCase):
    def test_an_id_ending_in_dot_dot_never_writes_outside_the_current_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = os.path.join(tmp, "work")
            os.makedirs(work)
            for ident in ("x/y/z/..", 5, ["a"], "x/.", ""):
                with open(os.path.join(tmp, "p.slkpack"), "wb") as fh:
                    fh.write(slkpack(dict(LES, id=ident)))
                r = slk("unpack", os.path.join(tmp, "p.slkpack"), "--force", cwd=work)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                self.assertNotIn("Traceback", r.stderr)
                self.assertFalse(os.path.exists(os.path.join(tmp, "lesson.json")), ident)
                self.assertTrue(os.path.exists(os.path.join(work, "lesson", "lesson.json")), ident)
            with open(os.path.join(tmp, "p.slkpack"), "wb") as fh:
                fh.write(slkpack(LES))
            r = slk("unpack", os.path.join(tmp, "p.slkpack"), cwd=work)
            self.assertTrue(os.path.exists(os.path.join(work, "t1-d1", "lesson.json")), r.stdout)

    def test_trailing_bytes_after_a_deflate_stream_are_refused_as_in_browsers(self):
        raw = zlib.compressobj(6, zlib.DEFLATED, -15)
        data = json.dumps(LES).encode("utf-8")
        body = raw.compress(data) + raw.flush() + b"junk"
        self.assertFalse(P.unzip(_zip_deflated("lesson.json", data, body))["ok"])


def _zip_deflated(name, data, body):
    import struct
    n = name.encode("utf-8")
    crc = zlib.crc32(data) & 0xFFFFFFFF
    local = struct.pack("<IHHHHHIIIHH", 0x04034b50, 20, 0x800, 8, 0, 0x21, crc, len(body), len(data), len(n), 0) + n + body
    cen = struct.pack("<IHHHHHHIIIHHHHHII", 0x02014b50, 20, 20, 0x800, 8, 0, 0x21, crc, len(body), len(data), len(n),
                      0, 0, 0, 0, 0, 0) + n
    end = struct.pack("<IHHHHIIH", 0x06054b50, 0, 0, 1, 1, len(cen), len(local), 0)
    return local + cen + end


if __name__ == "__main__":
    unittest.main()
