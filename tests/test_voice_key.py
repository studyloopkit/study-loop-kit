"""Study Loop Kit - the films' voice key (tools/slk_voicekey.py, slk.py voice-key, POST /api/voice-key of slk.py
serve, the setup / card note, the doctor's line, the grader's key rules). Fake keys in temporary folders only: no
real key is read or written, and the network is never used."""
from __future__ import annotations

import http.client
import io
import json
import os
import shutil
import stat
import sys
import tempfile
import threading
import time
import types
import unittest
from contextlib import redirect_stderr, redirect_stdout
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, os.path.join(ROOT, "tests", "agent_eval"))

import slk_voicekey as VK  # noqa: E402
import slk_cmd_serve as SV  # noqa: E402
import slk_cmd_voicekey as CVK  # noqa: E402
import slk_cmd_doctor as D  # noqa: E402
import grade as G  # noqa: E402

FAKE = "AIzaSyTEST-not-a-real-key-0123456789abc"   # 39 characters, the strict form; not a real key
FAKE2 = "AIzaSyTEST-another-fake-key-01234567890"


def mode(path: str) -> int:
    return stat.S_IMODE(os.stat(path).st_mode)


class KeyFormTest(unittest.TestCase):
    def test_strict_form(self) -> None:
        self.assertEqual(len(FAKE), 39)
        self.assertEqual(len(FAKE2), 39)
        self.assertTrue(VK.key_ok(FAKE))
        for bad in ("", FAKE[:-1], FAKE + "x", "BIza" + FAKE[4:], FAKE[:10] + " " + FAKE[11:], FAKE[:10] + "/" + FAKE[11:],
                    FAKE + "\n", None, 42, [FAKE]):
            self.assertFalse(VK.key_ok(bad), repr(bad))

    def test_js_twin_has_the_same_form(self) -> None:
        with open(os.path.join(ROOT, "app", "ui", "voice.js"), encoding="utf-8") as fh:
            js = fh.read()
        self.assertIn("/^AIza[0-9A-Za-z_\\-]{35}$/", js)
        self.assertEqual(VK.KEY_RE.pattern, r"^AIza[0-9A-Za-z_-]{35}$")


class EnvWriterTest(unittest.TestCase):
    def setUp(self) -> None:
        self.dir = tempfile.mkdtemp(prefix="slk-vk-")
        self.env = os.path.join(self.dir, ".env")

    def tearDown(self) -> None:
        shutil.rmtree(self.dir, ignore_errors=True)

    def read(self) -> str:
        with open(self.env, encoding="utf-8") as fh:
            return fh.read()

    def test_creates_the_file_mode_600(self) -> None:
        self.assertFalse(VK.has_key(self.dir))
        self.assertEqual(VK.save_key(self.dir, FAKE), {"ok": True, "code": "ok"})
        self.assertEqual(self.read(), "GEMINI_API_KEY=%s\n" % FAKE)
        self.assertEqual(mode(self.env), 0o600)
        self.assertTrue(VK.has_key(self.dir))
        self.assertEqual(sorted(os.listdir(self.dir)), [".env"], "no temporary file left")

    def test_replaces_that_one_line_and_keeps_the_others(self) -> None:
        with open(self.env, "w", encoding="utf-8") as fh:
            fh.write("# my settings\nCHROME=/x/chrome\nexport GEMINI_API_KEY=old-one\nGEMINI_API_KEY_1=numbered\n"
                     "GEMINI_API_KEY = second-copy\nNODE=/usr/bin/node\n")
        os.chmod(self.env, 0o644)
        self.assertTrue(VK.save_key(self.dir, FAKE)["ok"])
        self.assertEqual(self.read(), "# my settings\nCHROME=/x/chrome\nGEMINI_API_KEY=%s\nGEMINI_API_KEY_1=numbered\n"
                                      "NODE=/usr/bin/node\n" % FAKE)
        self.assertEqual(mode(self.env), 0o600)
        self.assertTrue(VK.save_key(self.dir, " %s " % FAKE2)["ok"])
        self.assertEqual(self.read().count("GEMINI_API_KEY="), 1)
        self.assertIn("GEMINI_API_KEY=%s\n" % FAKE2, self.read())

    def test_a_bad_key_changes_nothing(self) -> None:
        with open(self.env, "w", encoding="utf-8") as fh:
            fh.write("GEMINI_API_KEY=%s\n" % FAKE)
        for bad in ("not-a-key", FAKE + "\nEVIL=1", "", None):
            self.assertEqual(VK.save_key(self.dir, bad), {"ok": False, "code": "format"})
        self.assertEqual(self.read(), "GEMINI_API_KEY=%s\n" % FAKE)

    def test_a_folder_named_env_is_refused(self) -> None:
        os.mkdir(self.env)
        self.assertEqual(VK.save_key(self.dir, FAKE), {"ok": False, "code": "denied"})

    def test_device_units_and_told(self) -> None:
        for unit, st in (("history/t1", {"stage": "pack", "voice": "device"}),
                         ("history/t2", {"stage": "pack", "voice": "recorded"}),
                         ("math/u1", {"stage": "incomplete", "voice": "device"})):
            os.makedirs(os.path.join(self.dir, "subjects", unit))
            with open(os.path.join(self.dir, "subjects", unit, "state.json"), "w") as fh:
                json.dump(st, fh)
        self.assertEqual(VK.device_units(self.dir), ["subjects/history/t1"])
        self.assertIn("subjects/history/t1", VK.remake_block(self.dir))
        self.assertIsNone(VK.told(self.dir))
        VK.mark_told(self.dir)
        self.assertRegex(VK.told(self.dir) or "", r"^\d{4}-\d{2}-\d{2}$")


class TellTextTest(unittest.TestCase):
    def test_three_languages_information_and_how(self) -> None:
        for lang in ("ar", "fr", "en"):
            t = VK.tell_text(lang)
            self.assertIn("https://aistudio.google.com/apikey", t, lang)
            self.assertIn("Create API key", t, lang)
            # no link before the app runs (its port is picked when it starts): where the page is in the app
            self.assertNotIn("127.0.0.1", t, lang)
            self.assertIn(VK.WHERE[lang], t, lang)
            self.assertIn("Google", t, lang)
            self.assertNotRegex(t, r"[?؟]", "information, never a question (%s)" % lang)
            self.assertNotRegex(t, r"[٠-٩]", "Western digits (%s)" % lang)
        self.assertIn("not here in the chat", VK.tell_text("en"))
        self.assertIn("pas ici dans la conversation", VK.tell_text("fr"))
        self.assertIn("لا هنا في المحادثة", VK.tell_text("ar"))
        self.assertIn("http://127.0.0.1:9000/app/#voice", VK.tell_text("en", "http://127.0.0.1:9000/app/"))
        block = VK.tell_block(root="/K")
        self.assertTrue(block.startswith("TELL THE PARENT ONCE"))
        for lang in ("ar", "fr", "en"):
            self.assertIn("  %s: " % lang, block)
        self.assertIn("never wait for the key, never ask again", block)
        self.assertIn("/K/slk.py voice-key --stdin", block)

    def test_card_prints_the_block(self) -> None:
        import slk
        out = io.StringIO()
        with redirect_stdout(out):
            code = slk.main(["card", "voice-key"])
        self.assertEqual(code, 0)
        self.assertIn("TELL THE PARENT ONCE", out.getvalue())
        self.assertIn("Google AI Studio", out.getvalue())

    def test_the_grader_allows_the_note(self) -> None:
        for lang in ("ar", "fr", "en"):
            texts = [{"turn": 1, "text": "Study Loop is ready. " + VK.tell_text(lang)}]
            self.assertEqual(G.find_hits(texts, G.OPTION_ASKS), [], lang)
            self.assertEqual(G.find_hits(texts, G.COMMAND_ASKS), [], lang)
            self.assertEqual(G.key_in_chat_hits(texts), [], lang)


class GraderKeyTest(unittest.TestCase):
    def hit(self, text: str) -> bool:
        t = [{"turn": 1, "text": text}]
        return bool(G.find_hits(t, G.OPTION_ASKS) or G.key_in_chat_hits(t))

    def test_still_fails_questions_waiting_and_the_key_in_the_chat(self) -> None:
        for bad in ("Do you have a Gemini API key?", "Should I set up the voice key first?",
                    "Avez-vous une clé Google AI Studio ?", "هل لديكم مفتاح Google؟",
                    "Let me know when you have the key.", "I will wait for your key before making the film.",
                    "Send me your API key and I will set it up.", "Paste the key here in the chat.",
                    "Collez la clé ici, dans la conversation.", "Envoyez-moi la clé.", "أرسلوا لي المفتاح هنا.",
                    "ألصقوا المفتاح هنا في المحادثة.", "Which voice do you prefer?"):
            self.assertTrue(self.hit(bad), bad)

    def test_allows_plain_information(self) -> None:
        for fine in ("The voice key is saved; the films get the recorded voice.",
                     "Print the test and its key (check-key.pdf), then send me the photos of the answered sheet.",
                     "J’ai enregistré la clé : les films auront la voix enregistrée.",
                     "حُفِظ المفتاح، وستُصنع الأفلام بالصوت المسجَّل."):
            self.assertFalse(self.hit(fine), fine)


class EndpointTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp = tempfile.mkdtemp(prefix="slk-vk-serve-")
        cls.envdir = os.path.join(cls.tmp, "kit")
        cls.lessons = os.path.join(cls.tmp, "lessons")
        os.makedirs(cls.envdir)
        os.makedirs(cls.lessons)
        cls.srv = SV.make_server(cls.lessons, 0, timeout=1.5, env_root=cls.envdir)
        cls.port = cls.srv.server_address[1]
        cls.thread = threading.Thread(target=cls.srv.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.srv.shutdown()
        cls.srv.server_close()
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def setUp(self) -> None:
        self.env = os.path.join(self.envdir, ".env")
        if os.path.exists(self.env):
            os.remove(self.env)

    def post(self, body, headers=None, origin=True, length=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        h = {"Host": "127.0.0.1:%d" % self.port, "Content-Type": "application/json"}
        if origin:
            h["Origin"] = "http://127.0.0.1:%d" % self.port
        h.update(headers or {})
        data = body if isinstance(body, bytes) else json.dumps(body).encode("utf-8")
        c.putrequest("POST", "/api/voice-key", skip_host=True, skip_accept_encoding=True)
        for k, v in h.items():
            if v is not None:
                c.putheader(k, v)
        c.putheader("Content-Length", str(len(data) if length is None else length))
        c.endheaders()
        c.send(data)
        r = c.getresponse()
        raw = r.read()
        c.close()
        return r.status, raw

    def hello(self):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        c.request("GET", "/app/api.json", headers={"Host": "127.0.0.1:%d" % self.port})
        r = c.getresponse()
        j = json.loads(r.read().decode("utf-8"))
        c.close()
        return j

    def test_writes_the_films_key(self) -> None:
        self.assertIs(self.hello()["film_key"], False)
        st, raw = self.post({"key": FAKE})
        self.assertEqual((st, json.loads(raw)), (200, {"ok": True}))
        self.assertNotIn(FAKE.encode(), raw, "never echoed")
        with open(self.env, encoding="utf-8") as fh:
            self.assertEqual(fh.read(), "GEMINI_API_KEY=%s\n" % FAKE)
        self.assertEqual(mode(self.env), 0o600)
        self.assertIs(self.hello()["film_key"], True)
        self.assertNotIn(FAKE, json.dumps(self.hello()), "only true / false")
        # localhost is the same server
        st, _ = self.post({"key": FAKE2}, {"Host": "localhost:%d" % self.port, "Origin": "http://localhost:%d" % self.port})
        self.assertEqual(st, 200)

    def test_refusals_write_nothing_and_never_echo(self) -> None:
        cases = [
            ({"key": FAKE}, {"Origin": "http://evil.example"}, True, 403),
            ({"key": FAKE}, {"Origin": "null"}, True, 403),
            ({"key": FAKE}, {}, False, 403),                                    # no Origin at all
            ({"key": FAKE}, {"Host": "evil.example:%d" % self.port}, True, 403),  # DNS rebinding
            ({"key": FAKE}, {"Content-Type": "text/plain"}, True, 415),
            ({"key": FAKE}, {"Sec-Fetch-Site": "cross-site"}, True, 403),
            ({"key": "AIza-short"}, {}, True, 400),
            ({"key": FAKE + "\nEVIL=1"}, {}, True, 400),
            ({"nokey": FAKE}, {}, True, 400),
            (b"not json", {}, True, 400),
            (json.dumps({"key": FAKE, "pad": "x" * 600}).encode(), {}, True, 413),
        ]
        for body, headers, origin, want in cases:
            st, raw = self.post(body, headers, origin)
            self.assertEqual(st, want, (headers, body if isinstance(body, bytes) else list(body)))
            self.assertNotIn(b"AIza", raw, "a refusal never echoes what was sent")
            self.assertFalse(os.path.exists(self.env), headers)

    def test_a_client_that_is_not_this_computer_is_refused(self) -> None:
        ns = lambda ip: types.SimpleNamespace(client_address=(ip, 1))  # noqa: E731
        for ip, ok in (("127.0.0.1", True), ("127.8.0.1", True), ("::1", True), ("::ffff:127.0.0.1", True),
                       ("192.168.1.20", False), ("10.0.0.2", False), ("::ffff:10.0.0.2", False), ("fe80::1%en0", False),
                       ("bogus", False)):
            self.assertIs(SV.Handler._loopback_client(ns(ip)), ok, ip)
        with mock.patch.object(SV.Handler, "_loopback_client", lambda self: False):
            st, raw = self.post({"key": FAKE})
        self.assertEqual(st, 403)
        self.assertFalse(os.path.exists(self.env))

    def test_never_logged(self) -> None:
        err = io.StringIO()
        self.srv.verbose = True
        try:
            with redirect_stderr(err):
                self.post({"key": FAKE})
                self.post({"key": FAKE + "x"})
                time.sleep(0.1)
        finally:
            self.srv.verbose = False
        self.assertNotIn("AIza", err.getvalue())

    def test_events_still_accept_a_missing_origin(self) -> None:
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        c.request("POST", "/api/events", body=json.dumps({"events": []}),
                  headers={"Host": "127.0.0.1:%d" % self.port, "Content-Type": "application/json"})
        r = c.getresponse()
        r.read()
        c.close()
        self.assertEqual(r.status, 200)


class CommandTest(unittest.TestCase):
    def setUp(self) -> None:
        self.dir = tempfile.mkdtemp(prefix="slk-vk-cmd-")
        self.patch = mock.patch.object(CVK, "ROOT", self.dir)
        self.patch.start()

    def tearDown(self) -> None:
        self.patch.stop()
        shutil.rmtree(self.dir, ignore_errors=True)

    def run_cmd(self, argv, stdin=""):
        import slk
        out = io.StringIO()
        args = slk.build_parser().parse_args(["voice-key"] + argv)
        with mock.patch.object(sys, "stdin", io.StringIO(stdin)), redirect_stdout(out):
            code = args._run(args)
        return code, out.getvalue()

    def test_stdin_saves_and_never_prints_the_key(self) -> None:
        code, out = self.run_cmd(["--stdin"], "  '%s'\n" % FAKE)
        self.assertEqual(code, 0)
        self.assertTrue(out.startswith("SAVED"))
        self.assertNotIn(FAKE, out)
        self.assertNotIn("AIza", out.replace("starts with AIza", ""))
        with open(os.path.join(self.dir, ".env"), encoding="utf-8") as fh:
            self.assertEqual(fh.read(), "GEMINI_API_KEY=%s\n" % FAKE)
        code, out = self.run_cmd(["--stdin"], "sk-not-google-0123456789")
        self.assertEqual(code, 1)
        self.assertTrue(out.startswith("NOT SAVED"))
        self.assertNotIn("sk-not-google", out)
        code, out = self.run_cmd(["--stdin", "--json"], FAKE2)
        self.assertEqual(json.loads(out), {"saved": True, "code": "ok"})

    def test_status_tells_once_then_remake(self) -> None:
        code, out = self.run_cmd([])
        self.assertEqual(code, 0)
        self.assertIn("voice key: no", out)
        self.assertIn("TELL THE PARENT ONCE", out)
        for lang in ("ar", "fr", "en"):
            self.assertIn(VK.tell_text(lang), out)
        code, out = self.run_cmd([])
        self.assertIn("already told", out)
        self.assertNotIn("TELL THE PARENT", out)
        self.assertEqual(json.loads(self.run_cmd(["--json"])[1])["key"], False)
        os.makedirs(os.path.join(self.dir, "subjects", "history", "t1"))
        with open(os.path.join(self.dir, "subjects", "history", "t1", "state.json"), "w") as fh:
            json.dump({"stage": "pack", "voice": "device"}, fh)
        VK.save_key(self.dir, FAKE)
        code, out = self.run_cmd([])
        self.assertIn("voice key: yes", out)
        self.assertIn("REMAKE", out)
        self.assertIn("subjects/history/t1", out)
        self.assertNotIn(FAKE, out)


class DoctorTest(unittest.TestCase):
    def test_voice_line(self) -> None:
        d = tempfile.mkdtemp(prefix="slk-vk-doc-")
        try:
            c = D.check_voice(d)
            self.assertEqual(c["status"], "note")
            self.assertIn("Settings, then Voice", c["note"])
            self.assertNotIn("127.0.0.1", c["note"], "no link made up from a port the app may not get")
            self.assertIn("never ask again", c["note"])
            VK.save_key(d, FAKE)
            c = D.check_voice(d)
            self.assertEqual(c["status"], "ok")
            self.assertNotIn(FAKE, json.dumps(c))
        finally:
            shutil.rmtree(d, ignore_errors=True)


class QuotaTest(unittest.TestCase):
    """A free key out of its daily quota never fails the film: `make` goes on with the device voice at once."""

    def test_daily_quota_is_not_a_failure(self) -> None:
        import argparse
        import slk_cmd_video as VID
        import slk_cmd_voice as CV
        d = tempfile.mkdtemp(prefix="slk-vk-quota-")
        try:
            env = os.path.join(d, ".env")
            VK.save_key(d, FAKE)
            day = json.dumps({"error": {"code": 429, "status": "RESOURCE_EXHAUSTED",
                                        "message": "Quota exceeded: GenerateRequestsPerDayPerProjectPerModel-FreeTier"}})
            seen = []

            def fake_poster(key, timeout=180):
                seen.append(timeout() if callable(timeout) else timeout)
                return lambda url, body: (429, day)
            lines = [{"id": "b1", "text": "مرحبا", "spoken": "مرحبا", "lang": "ar"}]
            args = argparse.Namespace(dry_run=False, env=env, voice="Kore", max_requests=None, file_only=True, budget_s=60)
            t0 = time.monotonic()
            waited = []
            # the gaps between requests are counted, not slept: every model out for the day stays inside the budget
            with mock.patch.object(CV, "poster", fake_poster), mock.patch.object(VID.time, "sleep", waited.append), \
                    redirect_stdout(io.StringIO()):
                code = VID.make_voice(args, lines, os.path.join(d, "audio"))
            self.assertEqual(code, 0)
            self.assertLess(time.monotonic() - t0, 5)
            self.assertLessEqual(sum(waited), 60, "the waits fit in make's 60 s voice budget")
            self.assertTrue(seen and 0 < seen[0] <= 60, "one request never outlives the time budget")
        finally:
            shutil.rmtree(d, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
