"""Study Loop Kit - components, cards, bundle and serve (contract sections 4, 10, 11). Python 3.9 stdlib.

    python3 -m unittest discover tests

Every components/<name>/ folder is discovered: a new component needs no edit here.
"""
from __future__ import annotations

import http.client
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from contextlib import redirect_stderr, redirect_stdout

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_cmd_bundle as BUNDLE  # noqa: E402
import slk_cmd_card as CARD  # noqa: E402
import slk_cmd_serve as SERVE  # noqa: E402
import slk_lesson as L  # noqa: E402
import slk_schema as S  # noqa: E402

SLK = os.path.join(ROOT, "slk.py")


def components():
    return BUNDLE.find_components(BUNDLE.COMPONENTS_DIR)


def lesson_with(items, **extra):
    d = {"slk": 1, "kind": "lesson", "id": "xx/1/test/u1", "version": "1.0.0", "title": "test", "lang": "ar",
         "skills": [{"id": "S1", "name": "s1"}, {"id": "S2", "name": "s2"}], "items": items}
    d.update(extra)
    return d


def slk(*args):
    return subprocess.run([sys.executable, SLK] + list(args), cwd=ROOT, capture_output=True, text=True)


class TestComponentFolders(unittest.TestCase):
    def test_there_is_a_component(self):
        self.assertGreaterEqual(len(components()), 1)

    def test_each_folder(self):
        reg = CARD.registry()
        for name, folder in components():
            with self.subTest(component=name):
                spec = BUNDLE.read_spec(folder)
                self.assertEqual(BUNDLE.check_spec(name, folder, spec), [])
                # the example is a valid item for the Python loader too (same rules as JS)
                r = L.load(lesson_with([spec["example"]]), {name: spec})
                self.assertEqual(r["rejected"], [], json.dumps(r["rejected"], ensure_ascii=False))
                self.assertEqual(r["accepted"], [spec["example"]["id"]])
                # a display-only example alone leaves its skill nothing to practise: that warning on the skill is expected
                warns = [w for w in r["warnings"] if not (L.is_display(spec) and str(w.get("path") or "").startswith("skills["))]
                self.assertEqual(warns, [])
                self.assertIn(name, reg)
                self.assertTrue(os.path.isdir(os.path.join(folder, "golden")), "golden/ cases are required")

    def test_bad_specs_are_refused(self):
        name, folder = components()[0]
        spec = BUNDLE.read_spec(folder)
        bad = dict(spec, name="other", answer="typed")
        del bad["card"]
        probs = BUNDLE.check_spec(name, folder, bad)
        text = "\n".join(probs)
        self.assertIn("card", text)
        self.assertIn("answer", text)
        self.assertIn("folder", text)

    def test_display_only_and_summary_top(self):
        # a display-only component (contract section 4): "answer" and "marking" both "none", or neither
        name, folder = next((n, f) for n, f in components() if not L.is_display(BUNDLE.read_spec(f)))
        spec = BUNDLE.read_spec(folder)
        self.assertEqual(BUNDLE.check_spec(name, folder, dict(spec, answer="none", marking="none")), [])
        half = "\n".join(BUNDLE.check_spec(name, folder, dict(spec, answer="none")))
        self.assertIn("display-only", half)
        self.assertTrue(L.is_display(dict(spec, answer="none")))
        self.assertFalse(L.is_display(spec))
        # "summary_top": true needs a summary.js
        nosum = next(f for n, f in components() if not os.path.isfile(os.path.join(f, "summary.js")))
        nname = os.path.basename(nosum)
        top = "\n".join(BUNDLE.check_spec(nname, nosum, dict(BUNDLE.read_spec(nosum), summary_top=True)))
        self.assertIn("summary_top", top)

    def test_summary_css_is_bundled(self):
        text, probs = BUNDLE.bundle_text()
        self.assertEqual(probs, [])
        for name, folder in components():
            if os.path.isfile(os.path.join(folder, "summary.css")):
                self.assertIn("/* components/%s/component.json + style.css + summary.css */" % name, text)
                self.assertIn("c.summaryCss = ", text.split("/* ================================================================ %s */" % name)[1].split("/* ====")[0])
            if os.path.isfile(os.path.join(folder, "summary.js")):
                self.assertIn("/* components/%s/summary.js */" % name, text)


class TestCards(unittest.TestCase):
    def test_every_card_is_15_lines_at_most(self):
        for name, folder in components():
            with self.subTest(component=name):
                lines = CARD.card_lines(BUNDLE.read_spec(folder))
                self.assertLessEqual(len(lines), CARD.MAX_LINES)
                self.assertTrue(lines[0].startswith("## %s " % name))
                self.assertTrue(lines[-1].startswith("example: {"))
                ex = json.loads(lines[-1][len("example: "):])
                self.assertEqual(ex["type"], name)
                self.assertIn("fields:", lines[2])

    def test_card_command(self):
        name = components()[0][0]
        r = slk("card", name)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertLessEqual(len(r.stdout.strip().split("\n")), CARD.MAX_LINES)
        self.assertEqual(r.stdout.strip(), CARD.card_text(BUNDLE.read_spec(components()[0][1])))
        bad = slk("card", "no_such_thing")
        self.assertEqual(bad.returncode, 1)
        self.assertIn("no component named", bad.stderr)

    def test_alias_finds_the_card(self):
        for name, folder in components():
            spec = BUNDLE.read_spec(folder)
            for alias in spec.get("aliases", [])[:1]:
                buf = io.StringIO()
                with redirect_stdout(buf):
                    code = CARD.run(CARD_ARGS(names=[alias]))
                self.assertEqual(code, 0)
                self.assertTrue(buf.getvalue().startswith("## %s " % name))

    def test_index_all_and_for(self):
        r = slk("card", "--index")
        self.assertEqual(r.returncode, 0)
        self.assertEqual(len(r.stdout.strip().split("\n")), len(components()))
        r = slk("card", "--all")
        self.assertEqual(r.returncode, 0)
        self.assertEqual(r.stdout.count("\n## "), len(components()) - 1)
        name, folder = components()[0]
        spec = BUNDLE.read_spec(folder)
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "lesson.json")
            other = dict(spec["example"], id="z9", type="no_such_type")
            with open(p, "w", encoding="utf-8") as fh:
                fh.write("Here is the lesson:\n```json\n" + json.dumps(lesson_with([spec["example"], other]),
                                                                        ensure_ascii=False) + "\n```")
            r = slk("card", "--for", p)
            self.assertEqual(r.returncode, 1)  # one unknown type
            self.assertIn("no_such_type", r.stderr)
            # the lesson's own facts and the lesson format come first, then only the cards it uses
            self.assertTrue(r.stdout.startswith("# THIS LESSON: xx/1/test/u1 (version 1.0.0, lang ar"))
            self.assertIn("skills: S1 = s1; S2 = s2", r.stdout)
            self.assertIn("item ids in use (a new item needs a new id): %s, z9" % spec["example"]["id"], r.stdout)
            self.assertIn(CARD.LESSON_FORMAT, r.stdout)
            self.assertIn("\n## %s " % name, r.stdout)
            self.assertEqual(r.stdout.count("\n## "), 1)
        r = slk("card", "--lesson")
        self.assertEqual((r.returncode, r.stdout.strip()), (0, CARD.LESSON_FORMAT))
        self.assertLessEqual(len(CARD.LESSON_FORMAT.encode("utf-8")), 1400)


def CARD_ARGS(**kw):  # noqa: N802
    import argparse
    d = {"names": [], "for_lesson": None, "all": False, "index": False, "lesson": False, "components": None}
    d.update(kw)
    return argparse.Namespace(**d)


class TestBundle(unittest.TestCase):
    def test_app_components_js_is_fresh(self):
        r = slk("bundle", "--check")
        self.assertEqual(r.returncode, 0, "app/components.js is stale: run `python3 slk.py bundle`\n" + r.stderr)

    def test_deterministic_and_complete(self):
        a, pa = BUNDLE.bundle_text()
        b, pb = BUNDLE.bundle_text()
        self.assertEqual(a, b)
        self.assertEqual(pa, [])
        self.assertIn("GENERATED", a.split("\n")[0])
        for name, folder in components():
            for f in BUNDLE.js_files(folder):
                with open(os.path.join(folder, f), encoding="utf-8") as fh:
                    self.assertIn(fh.read().strip(), a)

    def test_check_detects_a_stale_file_and_out_writes_elsewhere(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "c.js")
            self.assertEqual(slk("bundle", "--out", out).returncode, 0)
            self.assertEqual(slk("bundle", "--check", "--out", out).returncode, 0)
            with open(out, "a", encoding="utf-8") as fh:
                fh.write("// edited by hand\n")
            r = slk("bundle", "--check", "--out", out)
            self.assertEqual(r.returncode, 1)
            self.assertIn("stale", r.stderr)

    def test_a_new_folder_is_picked_up(self):
        # copy the components into a scratch folder, add one more, bundle it: no code change needed
        with tempfile.TemporaryDirectory() as tmp:
            cdir = os.path.join(tmp, "components")
            shutil.copytree(BUNDLE.COMPONENTS_DIR, cdir, ignore=shutil.ignore_patterns("README.md"))
            src = os.path.join(cdir, components()[0][0])
            dst = os.path.join(cdir, "zz_copy")
            shutil.copytree(src, dst)
            spec = BUNDLE.read_spec(dst)
            spec["name"] = "zz_copy"
            spec["aliases"] = []
            spec["example"]["type"] = "zz_copy"
            with open(os.path.join(dst, "component.json"), "w", encoding="utf-8") as fh:
                json.dump(spec, fh, ensure_ascii=False)
            text, probs = BUNDLE.bundle_text(cdir)
            self.assertEqual(probs, [])
            self.assertIn('SLK.specs["zz_copy"]', text)
            r = slk("card", "--index", "--components", cdir)
            self.assertIn("zz_copy:", r.stdout)


class TestServe(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        os.makedirs(os.path.join(cls.tmp, "history"))
        name, folder = components()[0]
        cls.lesson = lesson_with([BUNDLE.read_spec(folder)["example"]])
        with open(os.path.join(cls.tmp, "history", "lesson.json"), "w", encoding="utf-8") as fh:
            json.dump(cls.lesson, fh, ensure_ascii=False)
        with open(os.path.join(cls.tmp, "notes.txt"), "w", encoding="utf-8") as fh:
            fh.write("private")
        with open(os.path.join(cls.tmp, "profile.json"), "w", encoding="utf-8") as fh:
            fh.write('{"child": "profile"}')
        os.makedirs(os.path.join(cls.tmp, "history", "assets"))
        with open(os.path.join(cls.tmp, "history", "assets", "map.png"), "wb") as fh:
            fh.write(b"\x89PNG\r\n\x1a\n" + b"0" * 16)
        with open(os.path.join(cls.tmp, "history", "assets", "page.svg"), "w", encoding="utf-8") as fh:
            fh.write("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>")
        outside = os.path.join(os.path.dirname(cls.tmp), "outside-%s.json" % os.path.basename(cls.tmp))
        cls.outside = outside
        with open(outside, "w", encoding="utf-8") as fh:
            fh.write("{}")
        cls.srv = SERVE.make_server(cls.tmp, 0, timeout=1.5, env_root=cls.tmp)
        cls.port = cls.srv.server_address[1]
        cls.thread = threading.Thread(target=cls.srv.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        shutil.rmtree(cls.tmp, ignore_errors=True)
        try:
            os.remove(cls.outside)
        except OSError:
            pass

    def req(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        h = {"Host": "127.0.0.1:%d" % self.port}
        h.update(headers or {})
        c.request(method, path, body=body, headers=h)
        r = c.getresponse()
        data = r.read()
        c.close()
        try:
            return r.status, json.loads(data.decode("utf-8"))
        except ValueError:
            return r.status, data

    def post_events(self, events, headers=None):
        h = {"Content-Type": "application/json"}
        h.update(headers or {})
        return self.req("POST", "/api/events", json.dumps({"events": events}), h)

    def test_ping_and_static(self):
        hello = {"ok": True, "app": "slk", "api": "/api/", "version": "1", "film_key": False}
        self.assertEqual(self.req("GET", "/api/ping"), (200, hello))
        # the page asks app/api.json: this server answers ok; static hosting serves the kit's file (ok false)
        self.assertEqual(self.req("GET", "/app/api.json"), (200, hello))
        with open(os.path.join(ROOT, "app", "api.json"), encoding="utf-8") as fh:
            static = json.load(fh)
        self.assertEqual((static["app"], static["ok"]), ("slk", False))
        st, body = self.req("GET", "/app/index.html")
        self.assertEqual(st, 200)
        self.assertIn(b"components.js", body)
        self.assertEqual(self.req("GET", "/assets/fonts/readex-arabic-400.woff2")[0], 200)
        for bad in ("/slk.py", "/tools/slk_cmd_serve.py", "/app/../slk.py", "/assets/", "/app/%2e%2e/slk.py",
                    "/tests/run.mjs"):
            self.assertEqual(self.req("GET", bad)[0], 404, bad)
        self.assertEqual(self.req("GET", "/")[0], 302)

    def test_lessons_and_lesson(self):
        st, j = self.req("GET", "/api/lessons")
        self.assertEqual(st, 200)
        self.assertEqual([x["path"] for x in j["lessons"]], ["history/lesson.json"])
        self.assertEqual(j["lessons"][0]["id"], "xx/1/test/u1")
        st, j = self.req("GET", "/api/lesson?path=history/lesson.json")
        self.assertEqual(st, 200)
        self.assertEqual(json.loads(j["text"])["id"], "xx/1/test/u1")
        name = os.path.basename(self.outside)
        for bad in ("../" + name, "/etc/passwd", "history/../../" + name, "notes.txt", "", "history/missing.json",
                    "C:/x.json", self.outside, "profile.json", "evidence.jsonl"):
            st, j = self.req("GET", "/api/lesson?path=" + bad)
            self.assertEqual(st, 404, bad)

    def test_asset_pictures_only(self):
        st, body = self.req("GET", "/api/asset?path=history/assets/map.png")
        self.assertEqual(st, 200)
        self.assertTrue(body.startswith(b"\x89PNG"))
        for bad in ("history/assets/page.svg", "profile.json", "history/lesson.json", "../x.png", "",
                    "history/assets/missing.png", "/etc/hosts"):
            self.assertEqual(self.req("GET", "/api/asset?path=" + bad)[0], 404, bad)

    def _event(self, **extra):
        from slk_evidence import make_event
        ev = make_event({"lesson": "xx/1/test/u1", "skill": "S1", "item": "a1#k7f2", "component": "classify",
                         "score": 1, "max": 1, "support": "none", "response": "selected", "where": "app",
                         "by": "auto"})
        ev.update(extra)
        return ev

    def _lines(self):
        with open(os.path.join(self.tmp, "evidence.jsonl"), encoding="utf-8") as fh:
            return fh.read()

    def test_events_keep_only_contract_fields(self):
        ev = self._event(child_name="REALNAME", blob="x" * 5000, detail=float("inf"))
        st, j = self.req("POST", "/api/events", json.dumps({"events": [ev]}).replace("Infinity", "1e400"),
                         {"Content-Type": "application/json"})
        self.assertEqual((st, j["written"]), (200, 1))
        text = self._lines()
        self.assertIn(ev["id"], text)
        for word in ("REALNAME", "xxxxx", "Infinity", "detail"):
            self.assertNotIn(word, text)
        long_item = self._event(item="a" * 500)
        st, j = self.post_events([long_item])
        self.assertEqual((j["written"], j["invalid"][0]["errors"][0]["path"]), (0, "item"))
        st, j = self.post_events([self._event(note="n" * 2000)])
        self.assertEqual(j["written"], 0)

    def test_silent_request_is_dropped(self):
        import socket
        s = socket.create_connection(("127.0.0.1", self.port), timeout=10)
        s.sendall(b"POST /api/events HTTP/1.1\r\nHost: 127.0.0.1:%d\r\nContent-Type: application/json\r\n"
                  b"Content-Length: 2000000\r\n\r\nabcd" % self.port)
        # the server closes the connection after its timeout (1.5 s here) instead of waiting forever
        s.settimeout(8)
        try:
            data = s.recv(100)
        except socket.timeout:
            data = None
        s.close()
        self.assertEqual(data, b"")

    def test_events(self):
        from slk_evidence import make_event
        ev = make_event({"lesson": "xx/1/test/u1", "skill": "S1", "item": "a1#k7f2", "component": "classify",
                         "score": 3, "max": 4, "support": "none", "response": "selected", "where": "app",
                         "by": "auto"})
        st, j = self.post_events([ev, {"id": "bad"}])
        self.assertEqual(st, 200)
        self.assertEqual((j["received"], j["written"], j["duplicate"], len(j["invalid"])), (2, 1, 0, 1))
        st, j = self.post_events([ev])
        self.assertEqual((j["written"], j["duplicate"]), (0, 1))
        with open(os.path.join(self.tmp, "evidence.jsonl"), encoding="utf-8") as fh:
            lines = [ln for ln in fh if ln.strip()]
        self.assertEqual(len(lines), 1)
        self.assertEqual(json.loads(lines[0])["id"], ev["id"])
        # guards
        self.assertEqual(self.req("POST", "/api/events", json.dumps({"events": [ev]}),
                                  {"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.post_events([ev], {"Origin": "http://evil.example"})[0], 403)
        self.assertEqual(self.post_events([ev], {"Origin": "http://127.0.0.1:%d" % self.port})[0], 200)
        self.assertEqual(self.req("GET", "/api/ping", headers={"Host": "evil.example"})[0], 403)
        self.assertEqual(self.req("POST", "/api/events", "{oops", {"Content-Type": "application/json"})[0], 400)


class TestPython39(unittest.TestCase):
    def test_new_tools_compile_with_the_system_python(self):
        py = "/usr/bin/python3"
        if not os.path.exists(py):
            self.skipTest("no /usr/bin/python3")
        files = [os.path.join(ROOT, "tools", f) for f in ("slk_cmd_bundle.py", "slk_cmd_card.py", "slk_cmd_serve.py")]
        r = subprocess.run([py, "-c", "import sys,ast\nfor f in sys.argv[1:]: ast.parse(open(f).read(), f)"] + files,
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
