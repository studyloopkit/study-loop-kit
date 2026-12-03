"""Study Loop Kit - Python twin of the lesson files and links (contract section 8; plan 15.1 A1, A3, H1, H2).

    python3 -m unittest discover tests

Runs tests/fixtures/pack/*.json through tools/slk_pack.py, then asks Node for app/core/pack.js's results on the same
fixtures and requires both languages to agree case by case. Also checks `slk.py pack`, `pack check` and `unpack`.
"""
from __future__ import annotations

import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, "tests", "fixtures", "pack")
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_lesson as L  # noqa: E402
import slk_pack as P  # noqa: E402

REG = L.load_registry(os.path.join(ROOT, "tests", "fixtures", "components"))


def read(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as fh:
        return json.load(fh)


PATHS, ZIPS, LINKS, CHECK = read("paths.json")["cases"], read("zips.json")["cases"], read("links.json"), read("check.json")["cases"]


def zip_result(r):
    return {"ok": r["ok"], "files": sorted(r["files"]) if r["ok"] else [], "skipped": r["skipped"],
            "errors": [[e["code"], e["path"]] for e in r["errors"]]}


def check_result(r):
    return {"ok": r["ok"], "errors": [[e["code"], e["path"], e["detail"]] for e in r["errors"]],
            "warnings": [[e["code"], e["path"], e["detail"]] for e in r["warnings"]], "sizes": r["sizes"]}


def py_results():
    return {
        "paths": [P.path_problem(c["path"], c["kind"]) for c in PATHS],
        "zips": [zip_result(P.unzip(base64.b64decode(c["b64"]), c["kind"], c["limits"])) for c in ZIPS],
        "links": [P.parse_hash(c["hash"]) for c in LINKS["parse"]],
        "check": [check_result(P.check(c["lesson"], c["assets"], REG, c.get("opts"))) for c in CHECK],
        "plain": [P.link(c["lesson"], c["base"], plain=True) for c in LINKS["make"]],
        "referenced": [P.referenced(c["lesson"]) for c in CHECK],
    }


NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const root = process.argv[1];
const ctx = vm.createContext({});
for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "pack.js"]) {
  const file = path.join(root, "app", "core", f);
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
}
const P = ctx.SLK.pack;
const fx = (n) => JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "pack", n), "utf8"));
const reg = {};
for (const f of fs.readdirSync(path.join(root, "tests", "fixtures", "components")).filter((x) => x.endsWith(".json"))) {
  const s = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "components", f), "utf8")); reg[s.name] = s;
}
const J = (v) => JSON.parse(JSON.stringify(v));
const links = fx("links.json");
const out = {
  paths: fx("paths.json").cases.map((c) => P.pathProblem(c.path, c.kind)),
  zips: fx("zips.json").cases.map((c) => {
    const r = P.unzipSync(new Uint8Array(Buffer.from(c.b64, "base64")), c.kind, c.limits);
    return { ok: r.ok, files: r.ok ? Object.keys(r.files).sort() : [], skipped: J(r.skipped), errors: J(r.errors).map((e) => [e.code, e.path]) };
  }),
  links: links.parse.map((c) => J(P.parseHash(c.hash))),
  check: fx("check.json").cases.map((c) => {
    const r = J(P.check(c.lesson, c.assets, reg, c.opts || {}));
    return { ok: r.ok, errors: r.errors.map((e) => [e.code, e.path, e.detail]), warnings: r.warnings.map((e) => [e.code, e.path, e.detail]), sizes: r.sizes };
  }),
  plain: links.make.map((c) => J(P.linkSync(c.lesson, c.base))),
  referenced: fx("check.json").cases.map((c) => J(P.referenced(c.lesson)))
};
process.stdout.write(JSON.stringify(out));
"""


class TestPackFixtures(unittest.TestCase):
    def test_paths(self):
        for c in PATHS:
            with self.subTest(c["path"][:40]):
                self.assertEqual(P.path_problem(c["path"], c["kind"]), c["expect"])

    def test_zips(self):
        for c in ZIPS:
            with self.subTest(c["name"]):
                got = zip_result(P.unzip(base64.b64decode(c["b64"]), c["kind"], c["limits"]))
                exp = c["expect"]
                self.assertEqual(got["ok"], exp["ok"])
                self.assertEqual(got["files"], exp["files"])
                self.assertEqual(got["errors"], exp["errors"])
                if "skipped" in exp:
                    self.assertEqual(got["skipped"], exp["skipped"])

    def test_check_H2(self):
        for c in CHECK:
            with self.subTest(c["name"]):
                r = P.check(c["lesson"], c["assets"], REG, c.get("opts"))
                self.assertEqual({"ok": r["ok"], "errors": [[e["code"], e["path"]] for e in r["errors"]],
                                  "warnings": [[e["code"], e["path"]] for e in r["warnings"]]}, c["expect"])

    def test_without_child_data_H2(self):
        for c in read("strip.json")["cases"]:
            with self.subTest(c["name"]):
                got = P.without_child_data(c["input"])
                self.assertEqual(got, c["expect"])
                self.assertEqual([e for e in P.check(got, {}, REG)["errors"] if e["code"] == "child_data"], [])

    def test_links_A1_A3(self):
        for c in LINKS["parse"]:
            with self.subTest(c["name"]):
                self.assertEqual(P.parse_hash(c["hash"]), c["expect"])

    def test_link_make_H1(self):
        for c in LINKS["make"]:
            with self.subTest(c["name"]):
                for plain in (False, True):
                    r = P.link(c["lesson"], c["base"], plain=plain)
                    for k, v in c["expect"].items():
                        self.assertEqual(r.get(k), v)
                    if r["ok"]:
                        self.assertLessEqual(r["length"], 1800)
                        back = P.parse_hash(r["url"])
                        self.assertEqual(json.loads(back["text"]), c["lesson"])

    def test_make_and_read_back(self):
        les = read("links.json")["make"][1]["lesson"]
        m = P.make(les, {"assets/clock.png": b"\x89PNG", "assets/extra.png": b"x", "assets/v.mp3": b"a"}, REG)
        self.assertTrue(m["ok"])
        self.assertEqual(m["skipped"], [{"path": "assets/extra.png", "code": "unused"},
                                        {"path": "assets/v.mp3", "code": "audio"}])
        r = P.read(m["bytes"])
        self.assertTrue(r["ok"])
        self.assertEqual(sorted(r["assets"]), ["assets/clock.png"])
        self.assertEqual(json.loads(r["text"])["needs"], {"cloze": 1})
        self.assertEqual(P.make(les, {"../x.png": b"x"})["errors"], [{"code": "unsafe:dot_segment", "path": "../x.png"}])

    def test_js_stringify_matches_javascript_rules(self):
        self.assertEqual(P.js_stringify({"b": 1.0, "2": [True, None, 0.5, 1e21], "a": "\u0007\"\\\ud800"}),
                         '{"2":[true,null,0.5,1e+21],"b":1,"a":"\\u0007\\"\\\\\\ud800"}')


class TestPackParity(unittest.TestCase):
    """app/core/pack.js and tools/slk_pack.py agree on every fixture (C5)."""

    def test_js_and_python_agree(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        out = subprocess.run([node, "-e", NODE, ROOT], capture_output=True, text=True, timeout=120)
        self.assertEqual(out.returncode, 0, out.stderr)
        js = json.loads(out.stdout)
        py = json.loads(json.dumps(py_results()))
        for k in py:
            for i, (a, b) in enumerate(zip(py[k], js[k])):
                with self.subTest(k + "#" + str(i)):
                    self.assertEqual(a, b)
            self.assertEqual(len(py[k]), len(js[k]), k)


class TestPackCommands(unittest.TestCase):
    """slk.py pack · pack check · unpack · pack --link."""

    def run_slk(self, *args):
        return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), capture_output=True,
                              text=True, timeout=120)

    def test_pack_check_unpack(self):
        with tempfile.TemporaryDirectory() as tmp:
            les = dict(read("links.json")["make"][1]["lesson"])
            os.makedirs(os.path.join(tmp, "src", "assets"))
            with open(os.path.join(tmp, "src", "lesson.json"), "w", encoding="utf-8") as fh:
                json.dump(les, fh, ensure_ascii=False)
            ck = self.run_slk("pack", "check", os.path.join(tmp, "src", "lesson.json"), "--components",
                              os.path.join(ROOT, "tests", "fixtures", "components"))
            self.assertEqual(ck.returncode, 1, ck.stdout)
            self.assertIn("assets/clock.png", ck.stdout)
            with open(os.path.join(tmp, "src", "assets", "clock.png"), "wb") as fh:
                fh.write(b"\x89PNG....")
            out = os.path.join(tmp, "x.slkpack")
            mk = self.run_slk("pack", os.path.join(tmp, "src", "lesson.json"), "-o", out, "--components",
                              os.path.join(ROOT, "tests", "fixtures", "components"))
            self.assertEqual(mk.returncode, 0, mk.stdout + mk.stderr)
            ck2 = self.run_slk("pack", "check", out, "--components", os.path.join(ROOT, "tests", "fixtures", "components"))
            self.assertEqual(ck2.returncode, 0, ck2.stdout + ck2.stderr)
            un = self.run_slk("unpack", out, "-o", os.path.join(tmp, "back"))
            self.assertEqual(un.returncode, 0, un.stdout + un.stderr)
            with open(os.path.join(tmp, "back", "assets", "clock.png"), "rb") as fh:
                self.assertEqual(fh.read(), b"\x89PNG....")
            again = self.run_slk("unpack", out, "-o", os.path.join(tmp, "back"))
            self.assertEqual(again.returncode, 1, "never overwrites without --force")

    def test_unpack_refuses_path_tricks(self):
        case = [c for c in ZIPS if c["name"].startswith("path trick")][0]
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "evil.slkpack")
            with open(p, "wb") as fh:
                fh.write(base64.b64decode(case["b64"]))
            un = self.run_slk("unpack", p, "-o", os.path.join(tmp, "out"))
            self.assertEqual(un.returncode, 1)
            self.assertFalse(os.path.exists(os.path.join(tmp, "evil.png")))
            self.assertFalse(os.path.exists(os.path.join(tmp, "out")))

    def test_H1_link_of_the_history_lesson_is_too_long(self):
        r = self.run_slk("pack", os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json"), "--link")
        self.assertEqual(r.returncode, 1)
        self.assertIn("file", r.stdout.lower())


if __name__ == "__main__":
    unittest.main()
