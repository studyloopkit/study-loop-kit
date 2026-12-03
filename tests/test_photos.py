"""Study Loop Kit - photos of a sheet, the Python side (plan 15.1 C4, C5, D1; contract section 8).

    python3 -m unittest discover tests

tests/fixtures/photos/scenario.json (made by the app's own code, tests/fixtures/photos/make_cases.cjs): a photographed
11-item history sheet with its waiting marks and "read" request. Python and app/core/exchange.js must give the same
digest, paste text, requests and plans for the assistant's marks; each language reads the other's .slksync file with
photos; `slk.py sync import` puts the photos in inbox/photos/<date>/ and `sync make --mark` writes marks that replace
the waiting ones.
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
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_exchange as X  # noqa: E402
import slk_lesson as L  # noqa: E402
import slk_pack as P  # noqa: E402

with open(os.path.join(ROOT, "tests", "fixtures", "photos", "scenario.json"), encoding="utf-8") as _fh:
    F = json.load(_fh)
with open(os.path.join(ROOT, F["lesson_path"]), encoding="utf-8") as _fh:
    LESSON = json.load(_fh)
REAL = L.load_registry(os.path.join(ROOT, "components"))
with open(os.path.join(ROOT, "tests", "fixtures", "photos", "paste_rules.json"), encoding="utf-8") as _fh:
    RULES = json.load(_fh)
STATE = dict(F["state"], lessons=[LESSON])
SHEET_PHOTOS = {"photos/p-gate0history1-1.jpg": b"\xff\xd8\xff\xe0 synthetic 1", "photos/p-gate0history1-2.jpg": b"\xff\xd8\xff\xe0 two"}


def view_of(events):
    return {"lessons": [LESSON], "events": events, "requests": F["state"]["pending"]["requests"], "profile": F["state"]["child"]}


def norm(v):
    return json.loads(X.stringify(v))


NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const root = process.argv[1], mode = process.argv[2];
const ctx = vm.createContext({});
for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "scheduler.js", "store.js", "pack.js", "exchange.js", "photos.js"])
  vm.runInContext(fs.readFileSync(path.join(root, "app", "core", f), "utf8"), ctx, { filename: f });
vm.runInContext(fs.readFileSync(path.join(root, "app", "components.js"), "utf8"), ctx);
const S = ctx.SLK, X = S.exchange, J = (v) => JSON.parse(JSON.stringify(v));
const F = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "photos", "scenario.json"), "utf8"));
const LESSON = JSON.parse(fs.readFileSync(path.join(root, F.lesson_path), "utf8"));
const state = Object.assign({}, F.state, { lessons: [LESSON] });
const view = (events) => ({ lessons: [LESSON], events: events, requests: F.state.pending.requests, profile: F.state.child });
if (mode === "results") {
  const sync = X.make(state, F.now, { tzOffsetMinutes: 60 });
  const p0 = X.plan(F.replies[0].reply, view(F.state.events), "2026-12-01T19:30:00Z", {});
  const after = F.state.events.concat(p0.events);
  const st1 = Object.assign({}, state, { events: after });
  process.stdout.write(JSON.stringify({
    sync: J(sync), paste: ["ar", "en"].map((lg) => X.pasteText(sync, lg)),
    requests_after: J(X.requests(st1, "2026-12-01T19:30:00Z", {})),
    digest_after: X.digest(st1, "2026-12-01T19:30:00Z", { tzOffsetMinutes: 60 }),
    plans: [J(p0), J(X.plan(F.replies[1].reply, view(after), "2026-12-02T08:00:00Z", {})),
      J(X.plan(F.replies[2].reply, view(F.state.events), "2026-12-01T19:30:00Z", {}))]
  }));
} else if (mode === "zip") {
  const sync = X.make(state, F.now, { tzOffsetMinutes: 60 });
  const photos = { "photos/p-gate0history1-1.jpg": new Uint8Array(Buffer.from("\xff\xd8\xff\xe0 synthetic 1", "latin1")),
    "photos/p-gate0history1-2.jpg": new Uint8Array(Buffer.from("\xff\xd8\xff\xe0 two", "latin1")) };
  fs.writeFileSync(process.argv[3], X.fileBytes(sync, photos));
  const r = X.readFile(new Uint8Array(fs.readFileSync(process.argv[4])));
  const ph = {};
  Object.keys(r.photos || {}).forEach((k) => { ph[k] = Buffer.from(r.photos[k]).toString("latin1"); });
  process.stdout.write(JSON.stringify({ ok: r.ok, value: J(r.value), photos: ph }));
} else if (mode === "apply") {
  const st = S.store.open(null, { clock: () => Date.parse("2026-12-01T20:00:00Z"), tz: 60 });
  st.lessons.add(LESSON, F.now);
  st.events.add(F.state.events);
  F.state.pending.requests.forEach((q) => st.requests.add(q));
  const text = fs.readFileSync(process.argv[3], "utf8");
  const a = X.apply(text, st, "2026-12-01T20:00:00Z", { lang: "en" });
  const b = X.apply(text, st, "2026-12-01T20:05:00Z", { lang: "en" });
  process.stdout.write(JSON.stringify({ added: a.plan.counts.events_added, already: b.already,
    replaces: a.plan.events.map((e) => e.replaces || null), open: J(X.requests(X.stateOf(st), "2026-12-01T20:05:00Z", {}).filter((q) => q.kind === "read").map((q) => q.items)) }));
}
"""


def node(*args):
    out = subprocess.run(["node", "-e", NODE, ROOT] + list(args), capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def has_node():
    return shutil.which("node") is not None


class TestPhotosParity(unittest.TestCase):
    @unittest.skipUnless(has_node(), "node is needed for the parity test")
    def test_digest_paste_requests_and_plans_C5_D1(self):
        js = node("results")
        sync = X.make(STATE, F["now"], {"tzOffsetMinutes": 60, "registry": REAL})
        self.assertEqual(norm(sync), js["sync"])
        self.assertEqual([X.paste_text(sync, lg, {"registry": REAL}) for lg in ("ar", "en")], js["paste"])
        p0 = X.plan(F["replies"][0]["reply"], view_of(F["state"]["events"]), "2026-12-01T19:30:00Z", {"registry": REAL})
        after = F["state"]["events"] + p0["events"]
        st1 = dict(STATE, events=after)
        self.assertEqual(norm(X.requests(st1, "2026-12-01T19:30:00Z", {"registry": REAL})), js["requests_after"])
        self.assertEqual(X.digest(st1, "2026-12-01T19:30:00Z", {"tzOffsetMinutes": 60, "registry": REAL}), js["digest_after"])
        plans = [p0, X.plan(F["replies"][1]["reply"], view_of(after), "2026-12-02T08:00:00Z", {"registry": REAL}),
                 X.plan(F["replies"][2]["reply"], view_of(F["state"]["events"]), "2026-12-01T19:30:00Z", {"registry": REAL})]
        self.assertEqual([norm(p) for p in plans], js["plans"])

    def test_paste_text_says_a_blank_answer_scores_0_and_the_note_is_for_the_parent_D1(self):
        # gate sheet, cold reply: a blank answer was left waiting as unreadable; the answer's note used field names
        sync = X.make(STATE, F["now"], {"tzOffsetMinutes": 60, "registry": REAL})
        text = X.paste_text(sync, RULES["lang"], {"registry": REAL})
        for line in RULES["must_include"]:
            self.assertIn(line, text)

    def test_marks_replace_waiting_ones_and_the_request_closes_when_all_came_C5(self):
        q = F["request"]
        p0 = X.plan(F["replies"][0]["reply"], view_of(F["state"]["events"]), "2026-12-01T19:30:00Z", {"registry": REAL})
        self.assertEqual(p0["counts"]["events_added"], 10)
        self.assertEqual([e["replaces"] for e in p0["events"]][2], q["key"][2]["replaces"], "linked from the item")
        self.assertTrue(all(e["by"] == "assistant" and e["status"] == "final" for e in p0["events"]))
        self.assertEqual(p0["close"], [])
        st1 = dict(STATE, events=F["state"]["events"] + p0["events"])
        reads = [r for r in X.requests(st1, "2026-12-01T19:30:00Z", {"registry": REAL}) if r["kind"] == "read"]
        self.assertEqual([r["items"] for r in reads], [F["replies"][0]["expect"]["still"]])
        self.assertIn("The photos show sheet numbers 7.", X.digest(st1, "2026-12-01T19:30:00Z", {"registry": REAL}))
        p1 = X.plan(F["replies"][1]["reply"], {"lessons": [LESSON], "events": st1["events"],
                                               "requests": F["state"]["pending"]["requests"]}, "2026-12-02T08:00:00Z",
                    {"registry": REAL})
        self.assertEqual([c["id"] for c in p1["close"]], F["replies"][1]["expect"]["close"])
        bad = X.plan(F["replies"][2]["reply"], view_of(F["state"]["events"]), "2026-12-01T19:30:00Z", {"registry": REAL})
        self.assertEqual(len(bad["events"]), 0)
        self.assertEqual(len(bad["rejectedEvents"]), 1)

    @unittest.skipUnless(has_node(), "node is needed for the parity test")
    def test_slksync_with_photos_both_ways_D1(self):
        tmp = tempfile.mkdtemp(prefix="slk-photos-")
        try:
            sync = X.make(STATE, F["now"], {"tzOffsetMinutes": 60, "registry": REAL})
            py_file = os.path.join(tmp, "py.slksync")
            with open(py_file, "wb") as fh:
                fh.write(X.file_bytes(sync, SHEET_PHOTOS))
            js_file = os.path.join(tmp, "js.slksync")
            js = node("zip", js_file, py_file)
            # the app reads Python's file
            self.assertTrue(js["ok"])
            self.assertEqual(js["value"], norm(sync))
            self.assertEqual({k: v.encode("latin1") for k, v in js["photos"].items()}, SHEET_PHOTOS)
            # Python reads the app's file
            with open(js_file, "rb") as fh:
                data = fh.read()
            z = P.unzip(data, "sync")
            self.assertTrue(z["ok"])
            self.assertEqual(sorted(z["files"]), ["photos/p-gate0history1-1.jpg", "photos/p-gate0history1-2.jpg", "sync.json"])
            self.assertEqual(json.loads(P.from_utf8(z["files"]["sync.json"])), norm(sync))
            self.assertEqual(bytes(z["files"]["photos/p-gate0history1-2.jpg"]), SHEET_PHOTOS["photos/p-gate0history1-2.jpg"])
        finally:
            shutil.rmtree(tmp)


class TestSyncFolderPhotos(unittest.TestCase):
    """slk sync import of a .slksync with photos, the digest's photo list, and sync make --mark."""

    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="slk-photo-folder-")
        shutil.copy(os.path.join(ROOT, F["lesson_path"]), os.path.join(self.dir, "t1-d1.lesson.json"))
        os.makedirs(os.path.join(self.dir, "inbox"))
        snap = {"slk": 1, "kind": "snapshot", "events": F["state"]["events"], "requests": F["state"]["pending"]["requests"],
                "sheets": [F["sheet"]], "settings": {"child": F["state"]["child"]}}
        sync = X.make(STATE, F["now"], {"tzOffsetMinutes": 60, "registry": REAL, "snapshot": snap})
        self.app_file = os.path.join(self.dir, "inbox", "study-loop-for-my-assistant-2026-12-01.slksync")
        with open(self.app_file, "wb") as fh:
            fh.write(X.file_bytes(sync, SHEET_PHOTOS))
        self.sync = sync

    def tearDown(self):
        shutil.rmtree(self.dir)

    def slk(self, *args):
        out = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), capture_output=True, text=True)
        return out.returncode, out.stdout + out.stderr

    def test_import_puts_photos_in_inbox_and_marks_go_back(self):
        code, out = self.slk("sync", "digest", self.app_file, "--dir", self.dir, "--tz", "60")
        self.assertEqual(code, 0, out)
        self.assertIn("## Photos to mark", out)
        self.assertIn("photos/p-gate0history1-1.jpg (in study-loop-for-my-assistant-2026-12-01.slksync)", out)
        self.assertIn("Key (number. item", out)
        code, out = self.slk("sync", "import", "--dir", self.dir)
        self.assertEqual(code, 0, out)
        day = os.path.join(self.dir, "inbox", "photos", "2026-12-01")
        self.assertEqual(sorted(os.listdir(day)), ["p-gate0history1-1.jpg", "p-gate0history1-2.jpg"])
        with open(os.path.join(day, "p-gate0history1-2.jpg"), "rb") as fh:
            self.assertEqual(fh.read(), SHEET_PHOTOS["photos/p-gate0history1-2.jpg"])
        self.assertIn("photo inbox/photos/2026-12-01/p-gate0history1-1.jpg", out)
        self.assertTrue(os.path.exists(os.path.join(self.dir, "inbox", "done", os.path.basename(self.app_file))))
        code, out = self.slk("sync", "digest", "--dir", self.dir, "--tz", "60", "--now", "2026-12-01T19:00:00Z")
        self.assertEqual(code, 0, out)
        self.assertIn("## Photos to mark (open each one)", out)
        self.assertIn("inbox/photos/2026-12-01/p-gate0history1-2.jpg", out)
        # marks for 10 items; number 7 (c4#g106) unreadable
        marks = ["%s=%s" % (r["item"], "1") for r in F["request"]["key"] if r["n"] != 7]
        args = ["sync", "make", "--dir", self.dir, "--reply-to", os.path.join(self.dir, "inbox", "done", os.path.basename(self.app_file)),
                "--answer", F["request"]["id"] + ":number 7 cannot be read", "--note", "10 of 11 marked", "--now", "2026-12-01T19:30:00Z"]
        for m in marks:
            args += ["--mark", m]
        code, out = self.slk(*args)
        self.assertEqual(code, 0, out)
        outbox = os.path.join(self.dir, "outbox")
        reply_path = os.path.join(outbox, [f for f in os.listdir(outbox) if f.startswith("reply-")][0])
        with open(reply_path, encoding="utf-8") as fh:
            reply = json.load(fh)
        self.assertEqual(len(reply["events"]), 10)
        want = {r["item"]: r["replaces"] for r in F["request"]["key"]}
        self.assertTrue(all(e["replaces"] == want[e["item"]] for e in reply["events"]))
        self.assertTrue(all(e["lesson"] == LESSON["id"] for e in reply["events"]))
        # the folder takes the marks once
        code, out = self.slk("sync", "import", reply_path, "--dir", self.dir, "--now", "2026-12-01T19:40:00Z")
        self.assertEqual(code, 0, out)
        code, out2 = self.slk("sync", "import", reply_path, "--dir", self.dir, "--now", "2026-12-01T19:45:00Z")
        self.assertEqual(code, 0, out2)
        self.assertIn("already", out2.lower())
        with open(os.path.join(self.dir, "evidence.jsonl"), encoding="utf-8") as fh:
            evs = [json.loads(x) for x in fh if x.strip()]
        self.assertEqual(len([e for e in evs if e.get("by") == "assistant"]), 10)
        if has_node():
            # the phone takes the same reply file once: 10 marks, the scribble stays asked
            js = node("apply", reply_path)
            self.assertEqual(js["added"], 10)
            self.assertTrue(js["already"])
            self.assertEqual(js["open"], [["c4#g106"]])

    def test_bad_mark_is_refused(self):
        code, out = self.slk("sync", "make", "--dir", self.dir, "--mark", "a1=x")
        self.assertEqual(code, 1)
        self.assertIn("--mark a1=x", out)


if __name__ == "__main__":
    unittest.main()
