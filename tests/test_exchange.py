"""Study Loop Kit - Python twin of the exchange (contract section 8; plan 15.1 D1-D6, E3, E4).

    python3 -m unittest discover tests

Runs tests/fixtures/exchange/*.json through tools/slk_exchange.py, then asks Node for app/core/exchange.js's results
(the whole requests / read / plan output of every case, and the realistic scenario's sync object and paste text) and
requires both languages to give exactly the same. Also checks `slk.py sync digest | import | make` on a folder.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, "tests", "fixtures", "exchange")
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_evidence as E  # noqa: E402
import slk_exchange as X  # noqa: E402
import slk_lesson as L  # noqa: E402

REG = L.load_registry(os.path.join(ROOT, "tests", "fixtures", "components"))
REAL = L.load_registry(os.path.join(ROOT, "components"))


def read(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as fh:
        return json.load(fh)


REQ, RD, PLAN, HASH, SC = (read("requests.json")["cases"], read("read.json")["cases"], read("plan.json")["cases"],
                           read("hash.json")["cases"], read("scenario.json"))
COLD = read("cold.json")["cases"]
COLD_VIEW = {"lessons": SC["state"]["lessons"], "events": SC["state"]["events"],
             "requests": SC["state"]["pending"]["requests"], "profile": SC["state"]["profile"]}
COLD_NOW = "2026-12-05T19:00:00Z"


def cold_summary(P):
    return {"kind": P["kind"], "close": [x["id"] for x in P["close"]], "open": P["open"], "events": len(P["events"]),
            "lessons": [[x["id"], x["version"], x["store"], x["added"], x["changed"], x["rejected"]] for x in P["lessons"]],
            "fix": P["fix"], "note": P["note"], "notes": P["notes"], "done": P["done"]}


def req_summary(reqs):
    out = []
    for q in reqs:
        comp = q.get("component")
        if q["kind"] == "reteach":
            comp = "fact?" if q.get("facts") == 2 and q.get("count") == 3 and comp else comp
        out.append([q["kind"], q.get("skill"), comp, "derived" if q.get("derived") else "store"])
    return out


def norm(v):
    """Both languages' results as JavaScript would write them."""
    return json.loads(X.stringify(v))


def py_results():
    sc_opts = {"tzOffsetMinutes": SC["tzOffsetMinutes"], "registry": REAL}
    sync = X.make(SC["state"], SC["now"], sc_opts)
    return {
        "requests": [norm(X.requests(c["state"], c["now"], {"registry": REG})) for c in REQ],
        "read": [norm(X.read(c["text"])) for c in RD],
        "plan": [norm(X.plan(c["reply"], c["view"], c["now"], {"registry": REG})) for c in PLAN],
        "lines": [[X.line(X.plan(c["reply"], c["view"], c["now"], {"registry": REG}), lg) for lg in ("ar", "fr", "en")]
                  for c in PLAN],
        "hash": [X.hash12(c["text"]) for c in HASH],
        "digests": [X.digest(c["state"], c["now"], {"registry": REG, "tzOffsetMinutes": 60}) for c in REQ],
        "sync": norm(sync),
        "paste": [X.paste_text(sync, lg, sc_opts) for lg in ("ar", "fr", "en")],
        "cold": [norm(cold_summary(X.plan(X.read(c["text"])["value"], COLD_VIEW, COLD_NOW, {"registry": REAL,
                                                                                            "tzOffsetMinutes": 60})))
                 for c in COLD],
    }


NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const root = process.argv[1];
function load(comp) {
  const ctx = vm.createContext({});
  const files = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "scheduler.js", "store.js", "pack.js", "exchange.js"]
    .map((f) => path.join(root, "app", "core", f)).concat(comp ? [path.join(root, "app", "components.js")] : []);
  for (const file of files) vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
  return ctx.SLK;
}
const S = load(false), A = load(true);
const fx = (n) => JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "exchange", n), "utf8"));
const reg = {};
for (const f of fs.readdirSync(path.join(root, "tests", "fixtures", "components")).filter((x) => x.endsWith(".json"))) {
  const s = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "components", f), "utf8")); reg[s.name] = s;
}
const J = (v) => JSON.parse(JSON.stringify(v));
const X = S.exchange, O = { registry: reg };
const REQ = fx("requests.json").cases, PLAN = fx("plan.json").cases, SC = fx("scenario.json");
const sync = A.exchange.make(SC.state, SC.now, { tzOffsetMinutes: SC.tzOffsetMinutes });
process.stdout.write(JSON.stringify({
  requests: REQ.map((c) => J(X.requests(c.state, c.now, O))),
  read: fx("read.json").cases.map((c) => J(X.read(c.text))),
  plan: PLAN.map((c) => J(X.plan(c.reply, c.view, c.now, O))),
  lines: PLAN.map((c) => ["ar", "fr", "en"].map((lg) => X.line(X.plan(c.reply, c.view, c.now, O), lg))),
  hash: fx("hash.json").cases.map((c) => X.hash12(c.text)),
  digests: REQ.map((c) => X.digest(c.state, c.now, { registry: reg, tzOffsetMinutes: 60 })),
  sync: J(sync),
  paste: ["ar", "fr", "en"].map((lg) => A.exchange.pasteText(sync, lg)),
  cold: fx("cold.json").cases.map((c) => {
    const st = SC.state, P = J(A.exchange.plan(A.exchange.read(c.text).value,
      { lessons: st.lessons, events: st.events, requests: st.pending.requests, profile: st.profile }, "2026-12-05T19:00:00Z", { tzOffsetMinutes: 60 }));
    return { kind: P.kind, close: P.close.map((x) => x.id), open: P.open, events: P.events.length,
      lessons: P.lessons.map((x) => [x.id, x.version, x.store, x.added, x.changed, x.rejected]), fix: P.fix, note: P.note, notes: P.notes, done: P.done };
  })
}));
"""


class TestExchangeFixtures(unittest.TestCase):
    def test_requests(self):
        for c in REQ:
            with self.subTest(c["name"]):
                self.assertEqual(req_summary(X.requests(c["state"], c["now"], {"registry": REG})), c["expect"])

    def test_read_D3_D4(self):
        for c in RD:
            with self.subTest(c["name"]):
                r = X.read(c["text"])
                self.assertEqual(r["ok"], c["expect"]["ok"])
                if r["ok"]:
                    self.assertEqual(r["repairs"], c["expect"]["repairs"])
                    self.assertEqual(r["value"].get("note"), c["expect"]["note"])
                    if "from" in c["expect"]:
                        self.assertEqual(r["value"].get("from"), c["expect"]["from"])
                    if "items" in c["expect"]:
                        self.assertEqual(len(r["value"]["new_lessons"][0]["items"]), c["expect"]["items"])
                else:
                    self.assertEqual(r["error"], c["expect"]["error"])

    def test_plan_D3_D4_D5_E4(self):
        for c in PLAN:
            with self.subTest(c["name"]):
                P = X.plan(c["reply"], c["view"], c["now"], {"registry": REG})
                e = c["expect"]
                self.assertEqual(P["kind"], e["kind"])
                if "already" in e:
                    self.assertEqual(P["already"], e["already"])
                if "close" in e:
                    self.assertEqual([x["id"] for x in P["close"]], e["close"])
                if "lessons" in e:
                    self.assertEqual([[x["id"], x["version"], x["store"], len(x["added"]), len(x["changed"]),
                                       len(x["rejected"])] for x in P["lessons"]], e["lessons"])
                for k, v in (e.get("counts") or {}).items():
                    self.assertEqual(P["counts"][k], v, k)
                for w in e.get("fix_has") or []:
                    self.assertIn(w, P["fix"])
                if "line" in e:
                    self.assertEqual(X.line(P, "en"), e["line"])
                if "duplicates" in e:
                    self.assertEqual(P["duplicates"], e["duplicates"])
                if "requests" in e:
                    self.assertEqual([q["id"] for q in P["requests"]], e["requests"])
                if "events" in e:
                    self.assertEqual([[x["item"], x["skill"], x["component"], x["score"], x["max"], x["support"], x["by"]]
                                      for x in P["events"]], e["events"])
                for k in ("note", "notes"):
                    if k in e:
                        self.assertEqual(P[k], e[k])

    def test_hash(self):
        for c in HASH:
            self.assertEqual(X.hash12(c["text"]), c["expect"])

    def test_scenario_D1(self):
        # without the film made for the child (the shape before Stage 9); films: tests/test_exchange_films.py
        sync = X.make(SC["state"], SC["now"], {"tzOffsetMinutes": SC["tzOffsetMinutes"], "registry": REAL,
                                               "focusFilms": False})
        self.assertEqual([q["kind"] for q in sync["requests"]], ["reteach", "items"])
        self.assertEqual(sync["requests"][1]["component"], "cloze")
        self.assertEqual(sync["requests"][1]["count"], 5)
        self.assertEqual(len(sync["events"]), 37)
        self.assertNotIn("name", sync["child"])
        self.assertLess(len(sync["digest"]), 2500)
        text = X.paste_text(sync, "ar", {"registry": REAL})
        self.assertTrue(text.split("\n")[2].startswith("To the assistant:"))
        # the parent's own message pasted back is recognised, never applied as an answer
        self.assertEqual(X.plan(X.read(text)["value"], {}, SC["now"])["kind"], "own")


class TestColdReplies(unittest.TestCase):
    """Replies of three chat assistants with no kit and no files to the scenario's paste text (plan 12; D3-D5)."""

    def test_paste_text_asks_nothing_a_cold_assistant_cannot_do_D1(self):
        sync = X.make(SC["state"], SC["now"], {"tzOffsetMinutes": SC["tzOffsetMinutes"], "registry": REAL})
        text = X.paste_text(sync, "ar", {"registry": REAL})
        self.assertNotIn("slk.py", text)
        self.assertIn("LESSON FILE (only for a whole new lesson;", text)

    def test_cold_replies_D3_D5(self):
        for c in COLD:
            with self.subTest(c["key"]):
                r = X.read(c["text"])
                self.assertTrue(r["ok"])
                self.assertEqual(r["repairs"], c["expect"]["repairs"])
                P = X.plan(r["value"], COLD_VIEW, COLD_NOW, {"registry": REAL, "tzOffsetMinutes": 60})
                s = cold_summary(P)
                ex = c["expect"]
                self.assertEqual(s["kind"], ex["kind"])
                self.assertEqual(s["lessons"], ex["lessons"])
                self.assertEqual(s["close"], ex["close"])
                self.assertEqual(s["open"], ex["open"])
                self.assertEqual(s["events"], ex["events"])
                self.assertEqual(s["fix"], ex["fix"])
                self.assertEqual(s["note"], ex["note"])
                self.assertEqual(s["notes"], ex["notes"])
                self.assertEqual(X.line(P, "en"), ex["line_en"])
                again = dict(COLD_VIEW, requests=COLD_VIEW["requests"] + [P["done"]])
                self.assertTrue(X.plan(r["value"], again, "2026-12-05T19:05:00Z", {"registry": REAL})["already"])

    def test_cold_reply_import_twice_D5(self):
        c = next(x for x in COLD if x["key"] == "sonnet-plain")
        tmp = tempfile.mkdtemp(prefix="slk-cold-")
        try:
            st = SC["state"]
            write(os.path.join(tmp, "t1-d1.lesson.json"), st["lessons"][0])
            E.append_jsonl(os.path.join(tmp, "evidence.jsonl"), st["events"])
            write(os.path.join(tmp, ".slk-sync.json"), {"child": st["child"], "requests": st["pending"]["requests"]})
            write(os.path.join(tmp, "reply.txt"), c["text"])
            run = lambda now: subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "sync", "import",
                                              os.path.join(tmp, "reply.txt"), "--dir", tmp, "--now", now],
                                             capture_output=True, text=True, timeout=120)
            o1 = run("2026-12-05T19:00:00Z")
            self.assertEqual(o1.returncode, 0, o1.stdout + o1.stderr)
            self.assertIn(c["expect"]["line_en"], o1.stdout)
            self.assertIn(c["expect"]["notes"][0], o1.stdout)
            with open(os.path.join(tmp, "t1-d1.lesson.json"), encoding="utf-8") as fh:
                after = fh.read()
            self.assertEqual(len(json.loads(after)["items"]), 46)
            o2 = run("2026-12-05T19:05:00Z")
            self.assertIn("already added", o2.stdout)
            with open(os.path.join(tmp, "t1-d1.lesson.json"), encoding="utf-8") as fh:
                self.assertEqual(fh.read(), after)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class TestExchangeParity(unittest.TestCase):
    """app/core/exchange.js and tools/slk_exchange.py agree exactly (C5)."""

    def test_js_and_python_agree(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        out = subprocess.run([node, "-e", NODE, ROOT], capture_output=True, text=True, timeout=120)
        self.assertEqual(out.returncode, 0, out.stderr)
        js = json.loads(out.stdout)
        py = json.loads(json.dumps(py_results(), ensure_ascii=False))
        for k in py:
            if isinstance(py[k], list):
                self.assertEqual(len(py[k]), len(js[k]), k)
                for i, (a, b) in enumerate(zip(py[k], js[k])):
                    with self.subTest(k + "#" + str(i)):
                        self.assertEqual(a, b)
            else:
                self.assertEqual(py[k], js[k], k)


def write(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(obj if isinstance(obj, str) else json.dumps(obj, ensure_ascii=False))


class TestSyncCommands(unittest.TestCase):
    """slk.py sync digest | import | make on a subject folder (laptop users)."""

    def run_slk(self, *args):
        return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), capture_output=True,
                              text=True, timeout=120)

    def folder(self, tmp):
        st = SC["state"]
        write(os.path.join(tmp, "t1-d1.lesson.json"), st["lessons"][0])
        E.append_jsonl(os.path.join(tmp, "evidence.jsonl"), st["events"])
        write(os.path.join(tmp, ".slk-sync.json"), {"child": st["child"], "requests": st["pending"]["requests"]})
        return tmp

    def test_make_digest_import_D5(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.folder(tmp)
            mk = self.run_slk("sync", "make", "--dir", tmp, "--lang", "ar", "--tz", "60", "--now", SC["now"])
            self.assertEqual(mk.returncode, 0, mk.stdout + mk.stderr)
            outs = sorted(os.listdir(os.path.join(tmp, "outbox")))
            self.assertEqual([f.split("-")[0] for f in outs], ["paste", "sync"])
            with open(os.path.join(tmp, "outbox", outs[1]), encoding="utf-8") as fh:
                sync = json.load(fh)
            # the film made for the child is asked on the laptop too (Stage 9); a reply without a film leaves it open
            self.assertEqual([q["kind"] for q in sync["requests"]], ["reteach", "items", "focus_film"])
            dg = self.run_slk("sync", "digest", os.path.join(tmp, "outbox", outs[1]), "--dir", tmp, "--tz", "60")
            self.assertEqual(dg.returncode, 0, dg.stderr)
            self.assertEqual(dg.stdout.rstrip("\n"), sync["digest"])
            reply = {"slk": 1, "kind": "sync", "from": "assistant", "in_reply_to": sync["id"],
                     "answers": [{"request": q["id"], "done": True} for q in sync["requests"]],
                     "new_lessons": [{"extends": "dz/3ap/history/t1-d1", "items": [
                         {"id": "c9", "skill": "S3", "type": "cloze", "text": "الماضي زَمَنٌ {مَضى}."},
                         {"id": "c10", "skill": "S3", "type": "cloze", "text": "bad"}]}],
                     "events": [], "note": "أحسنتم"}
            write(os.path.join(tmp, "inbox", "reply.txt"), "Here you go:\n```json\n" + json.dumps(reply, ensure_ascii=False) + "\n```")
            im = self.run_slk("sync", "import", "--dir", tmp, "--now", "2026-12-05T19:00:00Z")
            self.assertEqual(im.returncode, 0, im.stdout + im.stderr)
            self.assertIn("new questions: 1", im.stdout)
            self.assertIn("questions to fix: 1", im.stdout)
            self.assertTrue(os.path.exists(os.path.join(tmp, "inbox", "done", "reply.txt")))
            self.assertTrue(os.path.exists(os.path.join(tmp, ".slk-old", "t1-d1.lesson.1.0.0.json")))
            with open(os.path.join(tmp, "t1-d1.lesson.json"), encoding="utf-8") as fh:
                les = json.load(fh)
            self.assertEqual(les["version"], "1.0.1")
            self.assertEqual(len(les["items"]), 37)
            again = self.run_slk("sync", "import", os.path.join(tmp, "inbox", "done", "reply.txt"), "--dir", tmp)
            self.assertIn("already added", again.stdout)
            state = X.folder_state(tmp)
            self.assertEqual([q["kind"] for q in state["requests"]], ["fix", "done"])

    def test_import_a_phone_file_E4(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.folder(tmp)
            phone = X.make(SC["state"], "2026-12-06T10:00:00Z", {"registry": REAL})
            extra = dict(SC["state"]["events"][0], id="e-phone0000001", t="2026-12-06T09:00:00Z")
            phone["events"].append(extra)
            write(os.path.join(tmp, "inbox", "from-phone.json"), X.file_text(phone))
            im = self.run_slk("sync", "import", "--dir", tmp)
            self.assertEqual(im.returncode, 0, im.stdout + im.stderr)
            self.assertEqual(len(E.read_jsonl(os.path.join(tmp, "evidence.jsonl"))), 38)

    def test_make_reply_for_the_phone(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.folder(tmp)
            patch = os.path.join(tmp, "patch.json")
            write(patch, {"extends": "dz/3ap/history/t1-d1", "items": [
                {"id": "c9", "skill": "S3", "type": "cloze", "text": "الماضي زَمَنٌ {مَضى}."}]})
            mk = self.run_slk("sync", "make", "--dir", tmp, "--reply-to", "s-abc", "--lesson", patch,
                              "--answer", "r-x:done", "--note", "ok")
            self.assertEqual(mk.returncode, 0, mk.stdout + mk.stderr)
            files = os.listdir(os.path.join(tmp, "outbox"))
            self.assertEqual(len(files), 1)
            with open(os.path.join(tmp, "outbox", files[0]), encoding="utf-8") as fh:
                r = X.read(fh.read())
            self.assertEqual(r["value"]["in_reply_to"], "s-abc")
            self.assertIn("new questions: 1", mk.stdout)

    def test_unreadable_reply(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.folder(tmp)
            im = self.run_slk("sync", "import", "Sorry, I cannot do that.", "--dir", tmp)
            self.assertEqual(im.returncode, 1)
            self.assertIn("does not look like an answer", im.stdout)


if __name__ == "__main__":
    unittest.main()
