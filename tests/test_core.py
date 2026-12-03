"""Study Loop Kit - Python side of the shared core tests (contract sections 4, 5, 11).

    python3 -m unittest discover tests

Runs every shared fixture in tests/fixtures/ through tools/slk_schema.py, tools/slk_lesson.py and
tools/slk_evidence.py (the same fixtures tests/run.mjs runs through app/core/*.js), then a parity test runs
`node tests/run.mjs --dump` and requires the full JavaScript results (messages included) to equal Python's.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, "tests", "fixtures")
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_evidence as E  # noqa: E402
import slk_lesson as L  # noqa: E402
import slk_schema as S  # noqa: E402


def read_json(path):
    # JavaScript's JSON.parse number rules (big integers are doubles, 1e400 is Infinity), as tests/run.mjs reads
    with open(path, encoding="utf-8") as fh:
        return S.loads(fh.read())


def js_json(v):
    """A result as JSON.stringify would write it: non-finite numbers become null."""
    if isinstance(v, float) and (v != v or v in (float("inf"), float("-inf"))):
        return None
    if isinstance(v, list):
        return [js_json(x) for x in v]
    if isinstance(v, dict):
        return {k: js_json(x) for k, x in v.items()}
    return v


def list_json(sub):
    d = os.path.join(FIX, sub)
    return sorted(f for f in os.listdir(d) if f.endswith(".json")) if os.path.isdir(d) else []


REGISTRY = L.load_registry(os.path.join(FIX, "components"))


def pairs(errors, a="rule", b="path"):
    return [[e[a], e[b]] for e in errors]


# ------------------------------------------------------------------ same structure as run.mjs --dump

def schema_results():
    out = {}
    for f in list_json("schema"):
        for i, c in enumerate(read_json(os.path.join(FIX, "schema", f))["cases"]):
            out["%s#%d" % (f, i)] = S.check(c["schema"], c["value"], defaults=bool(c.get("defaults")), path=c.get("path") or "",
                    root=c.get("root") or "")
    return out


def lesson_results():
    out = {}
    for f in list_json("lessons"):
        c = read_json(os.path.join(FIX, "lessons", f))
        r = L.load(c["input"], c.get("registry") or REGISTRY, defaults=bool((c.get("opts") or {}).get("defaults")))
        out[f] = {"result": r, "fix_request": L.fix_request(r)}
    return out


def status_results():
    out = {}
    for f in list_json("status"):
        for i, c in enumerate(read_json(os.path.join(FIX, "status", f))["cases"]):
            out["%s#%d" % (f, i)] = E.status(c["events"], c.get("skills"), c["now"], c.get("opts") or {})
    return out


def event_results():
    out = {}
    v = read_json(os.path.join(FIX, "events", "validate.json"))
    for i, c in enumerate(v["cases"]):
        out["validate#%d" % i] = E.validate(c["event"])
    m = read_json(os.path.join(FIX, "events", "merge.json"))
    for i, c in enumerate(m["merge"]):
        out["merge#%d" % i] = E.merge(*c["lists"])
    for i, c in enumerate(m["make"]):
        ev = E.make_event(c["fields"], now=c["now"])
        out["make#%d" % i] = {"event": ev, "keys": list(ev.keys())}
    return out


def dump_all():
    return {"schema": schema_results(), "lessons": lesson_results(), "status": status_results(),
            "events": event_results()}


# ------------------------------------------------------------------ fixture tests

class TestSchemaFixtures(unittest.TestCase):
    def test_cases(self):
        n = 0
        for f in list_json("schema"):
            for c in read_json(os.path.join(FIX, "schema", f))["cases"]:
                n += 1
                with self.subTest(file=f, case=c["name"]):
                    r = S.check(c["schema"], c["value"], defaults=bool(c.get("defaults")), path=c.get("path") or "",
                    root=c.get("root") or "")
                    self.assertEqual(r["valid"], c["valid"])
                    self.assertEqual(pairs(r["errors"]), c["errors"])
                    for e in r["errors"]:
                        for k in ("path", "rule", "expected", "got", "fix"):
                            self.assertIsInstance(e[k], str)
                    if "first_error" in c:
                        self.assertEqual(r["errors"][0], c["first_error"])
                    if "result" in c:
                        self.assertEqual(r["value"], c["result"])
        self.assertGreaterEqual(n, 25)

    def test_defaults_do_not_touch_input(self):
        v = {}
        S.check({"type": "object", "properties": {"show": {"default": 6}}}, v, defaults=True)
        self.assertEqual(v, {})


class TestLessonFixtures(unittest.TestCase):
    def test_cases(self):
        files = list_json("lessons")
        self.assertGreaterEqual(len(files), 10)
        for f in files:
            c = read_json(os.path.join(FIX, "lessons", f))
            with self.subTest(file=f):
                r = L.load(c["input"], c.get("registry") or REGISTRY,
                           defaults=bool((c.get("opts") or {}).get("defaults")))
                x = c["expect"]
                fix = L.fix_request(r)
                self.assertEqual(r["ok"], x["ok"])
                self.assertEqual(r["accepted"], x["accepted"])
                self.assertEqual([j["id"] for j in r["rejected"]], x["rejected"])
                self.assertEqual([pairs(j["errors"]) for j in r["rejected"]], x["rejected_errors"])
                self.assertEqual(pairs(r["repairs"], "kind", "path"), x["repairs"])
                self.assertEqual(pairs(r["errors"]), x["errors"])
                self.assertEqual([w["path"] for w in r["warnings"]], x["warnings"])
                if x.get("lesson_null"):
                    self.assertIsNone(r["lesson"])
                else:
                    self.assertEqual([i["id"] for i in r["lesson"]["items"]], x["accepted"])
                for iid, fields in (x.get("items") or {}).items():
                    item = next(i for i in r["lesson"]["items"] if i["id"] == iid)
                    for k, val in fields.items():
                        self.assertEqual(item[k], val, iid + "." + k)
                for s in x.get("fix_request_contains") or []:
                    self.assertIn(s, fix)
                if not x["rejected"] and not x["errors"]:
                    self.assertEqual(fix, "")

    def test_object_input_not_changed(self):
        c = read_json(os.path.join(FIX, "lessons", "06-missing-ids.json"))
        before = json.dumps(c["input"], sort_keys=True)
        L.load(c["input"], REGISTRY)
        self.assertEqual(json.dumps(c["input"], sort_keys=True), before)

    def test_registry_and_helpers(self):
        self.assertEqual(sorted(REGISTRY), ["choice", "classify", "cloze"])
        r = L.load(read_json(os.path.join(FIX, "lessons", "01-clean.json"))["input"], list(REGISTRY.values()))
        self.assertTrue(r["ok"])
        self.assertEqual(L.with_defaults({"id": "a1", "skill": "S1", "type": "classify", "groups": {}},
                                         REGISTRY["classify"])["show"], 6)
        self.assertEqual(L.resolve_type("Multiple Choice", REGISTRY), "choice")
        self.assertIsNone(L.resolve_type("timeline", REGISTRY))
        self.assertEqual(L.to_western("٠١٢٣٤٥٦٧٨٩ ۰۱۲۳۴۵۶۷۸۹"), "0123456789 0123456789")

    def test_builtin_patterns_are_portable(self):
        pats = []

        def walk(x):
            if isinstance(x, list):
                for v in x:
                    walk(v)
            elif isinstance(x, dict):
                for k, v in x.items():
                    if k == "pattern" and isinstance(v, str):
                        pats.append(v)
                    else:
                        walk(v)

        walk([L.ENVELOPE, L.SKILL, L.IMPLICIT, E.EVENT, REGISTRY, L.load_registry(os.path.join(ROOT, "components"))])
        self.assertGreaterEqual(len(pats), 6)
        for p in pats:
            self.assertIsNotNone(S.translate_pattern(p), p)
            self.assertIsNotNone(S.compile_pattern(p), p)

    def test_jsonl_reads_numbers_as_javascript(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "evidence.jsonl")
            with open(p, "w", encoding="utf-8") as fh:
                fh.write('{"id": "e-abcd", "score": 1%s, "max": 123456789012345678901}\n' % ("0" * 400))
                fh.write('{"id": "e-abce", "score": NaN}\n')
            evs = E.read_jsonl(p)
            self.assertEqual(len(evs), 1)
            self.assertEqual(evs[0]["max"], 123456789012345680000.0)
            self.assertEqual(S.type_of(evs[0]["score"]), "invalid")

    def test_check_exit_codes(self):
        import tempfile
        slk = os.path.join(ROOT, "slk.py")
        with tempfile.TemporaryDirectory() as d:
            for name, rc in (("01-clean", 0), ("08-one-bad-item", 1), ("12-fatal-envelope", 1)):
                p = os.path.join(d, name + ".json")
                c = read_json(os.path.join(FIX, "lessons", name + ".json"))
                with open(p, "w", encoding="utf-8") as fh:
                    fh.write(c["input"] if isinstance(c["input"], str) else json.dumps(c["input"], ensure_ascii=False))
                r = subprocess.run([sys.executable, slk, "check", p, "--components",
                                    os.path.join(FIX, "components")], capture_output=True, text=True)
                self.assertEqual(r.returncode, rc, name + "\n" + r.stdout + r.stderr)
                if name == "08-one-bad-item":
                    self.assertIn("LOADS with 1 item(s) left out", r.stdout)

    def test_repo_components_load(self):
        # components/*/component.json (written in stage 2) must be readable by the same loader.
        reg = L.load_registry(os.path.join(ROOT, "components"))
        for name, spec in reg.items():
            self.assertEqual(spec["name"], name)
            self.assertIsInstance(spec.get("schema"), dict, name)


class TestStatusFixtures(unittest.TestCase):
    def test_cases(self):
        n = 0
        for f in list_json("status"):
            for c in read_json(os.path.join(FIX, "status", f))["cases"]:
                n += 1
                with self.subTest(file=f, case=c["name"]):
                    r = E.status(c["events"], c.get("skills"), c["now"], c.get("opts") or {})
                    self.assertEqual(sorted(r), sorted(c["expect"]))
                    for sid, exp in c["expect"].items():
                        self.assertEqual(r[sid], exp, sid)
        self.assertGreaterEqual(n, 15)


class TestEventFixtures(unittest.TestCase):
    def test_validate(self):
        for c in read_json(os.path.join(FIX, "events", "validate.json"))["cases"]:
            with self.subTest(case=c["name"]):
                r = E.validate(c["event"])
                self.assertEqual(r["valid"], c["valid"])
                self.assertEqual(pairs(r["errors"]), c["errors"])

    def test_merge_and_make(self):
        m = read_json(os.path.join(FIX, "events", "merge.json"))
        for c in m["merge"]:
            with self.subTest(case=c["name"]):
                r = E.merge(*c["lists"])
                self.assertEqual([e["id"] for e in r], c["ids"])
                if "scores" in c:
                    self.assertEqual([e["score"] for e in r], c["scores"])
        for c in m["make"]:
            with self.subTest(case=c["name"]):
                ev = E.make_event(c["fields"], now=c["now"])
                self.assertEqual(ev, c["event"])
                self.assertEqual(list(ev.keys()), c["keys"])

    def test_make_now_missing_or_unreadable_is_current_time(self):
        import time
        for now in (None, "garbage"):
            before = int(time.time()) * 1000 - 1000
            ev = E.make_event({"id": "e-abcd"}, now=now)
            t = E.parse_time(ev["t"])
            self.assertIsNotNone(t, now)
            self.assertTrue(before <= t <= time.time() * 1000, now)

    def test_huge_numbers_do_not_crash(self):
        self.assertEqual(S.type_of(10 ** 400), "invalid")
        self.assertEqual(S.describe(10 ** 400), "an unreadable value")
        self.assertFalse(S.check({"type": "integer"}, 10 ** 400)["valid"])
        self.assertEqual(E.status([{"id": "e-abcd", "t": "2026-12-01T10:00:00Z", "skill": "S1", "score": 10 ** 400,
                                    "max": 1, "support": "none", "response": "produced"}], ["S1"],
                                  "2026-12-02")["S1"]["state"], "new")
        self.assertIsNone(E.parse_time(10 ** 400))

    def test_generated_ids(self):
        ev = E.make_event({"skill": "S1"}, now="2026-12-03T18:40:00Z")
        self.assertRegex(ev["id"], r"^e-[0-9a-z]{12}$")
        self.assertEqual(ev["t"], "2026-12-03T18:40:00Z")
        self.assertNotEqual(E.make_id("e"), E.make_id("e"))

    def test_jsonl_roundtrip(self):
        import tempfile
        evs = read_json(os.path.join(FIX, "status", "schedule.json"))["cases"][0]["events"]
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "evidence.jsonl")
            self.assertEqual(E.append_jsonl(p, evs), len(evs))
            self.assertEqual(E.append_jsonl(p, evs), 0)
            self.assertEqual(E.read_jsonl(p), evs)

    def test_jsonl_append_after_a_cut_line_and_no_nan(self):
        """A file without a final newline (hand edit, crash) must not glue the next event onto its last line;
        an event that is not plain JSON (Infinity) is not written."""
        import tempfile
        evs = read_json(os.path.join(FIX, "status", "schedule.json"))["cases"][0]["events"][:2]
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "evidence.jsonl")
            with open(p, "w", encoding="utf-8") as fh:
                fh.write(json.dumps(evs[0], ensure_ascii=False))  # no final newline
            self.assertEqual(E.append_jsonl(p, [evs[1]]), 1)
            self.assertEqual(E.read_jsonl(p), evs)
            bad = dict(evs[1], id="e-zzzzzzzzzzzz", detail=float("inf"))
            self.assertEqual(E.append_jsonl(p, [bad]), 0)
            self.assertEqual(E.read_jsonl(p), evs)
            with open(p, encoding="utf-8") as fh:
                self.assertNotIn("Infinity", fh.read())


class TestParity(unittest.TestCase):
    """Every shared fixture gives exactly the same full result in JavaScript and Python."""

    def test_js_and_python_agree(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        proc = subprocess.run([node, os.path.join(ROOT, "tests", "run.mjs"), "--dump"],
                              capture_output=True, text=True, encoding="utf-8", timeout=120)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        js = S.loads(proc.stdout)
        py = S.loads(json.dumps(js_json(dump_all()), ensure_ascii=False))
        for section in ("schema", "lessons", "status", "events"):
            self.assertEqual(sorted(js[section]), sorted(py[section]), section + ": same fixture keys")
            for key in py[section]:
                with self.subTest(section=section, case=key):
                    self.assertEqual(js[section][key], py[section][key])


if __name__ == "__main__":
    unittest.main()
